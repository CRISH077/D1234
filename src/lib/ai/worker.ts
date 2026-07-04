/**
 * KISU AI Worker
 * ------------------------------------------------------------------
 * Runs entirely in a Web Worker so the UI never freezes during
 * model download or inference.
 *
 * Strategy: try WebGPU first (10-15x faster). If WebGPU is
 * unavailable or errors (known issue on some Android/Chrome builds
 * with SmolVLM — see huggingface/transformers.js#1205), fall back
 * to WASM automatically. The caller doesn't need to know which
 * backend ended up being used.
 * ------------------------------------------------------------------
 */
import {
  AutoProcessor,
  AutoModelForImageTextToText,
  TextStreamer,
  type Processor,
  type PreTrainedModel,
} from '@huggingface/transformers'

const MODEL_ID = 'HuggingFaceTB/SmolVLM2-256M-Video-Instruct'

// Optional: a Hugging Face read token significantly raises download rate
// limits vs. anonymous requests. Set VITE_HF_TOKEN in Vercel's
// Environment Variables (Project Settings → Environment Variables).
// The app still works without it — just slower on the initial download.
const HF_TOKEN = import.meta.env.VITE_HF_TOKEN as string | undefined
const authHeaders = HF_TOKEN ? { Authorization: `Bearer ${HF_TOKEN}` } : undefined

let processor: Processor | null = null
let model: PreTrainedModel | null = null
let activeBackend: 'webgpu' | 'wasm' | null = null

// Track download progress per-file using actual bytes (loaded/total),
// not per-file percentage — percentage-averaging was misleading because
// small files finish instantly and skew the average upward while the
// large file is still mostly undownloaded.
const fileBytes: Record<string, { loaded: number; total: number }> = {}

type WorkerRequest =
  | { type: 'init' }
  | { type: 'generate'; id: string; prompt: string; imageBitmap?: ImageBitmap }

type WorkerResponse =
  | { type: 'progress'; percent: number; file?: string; loadedMB?: number; totalMB?: number }
  | { type: 'ready'; backend: 'webgpu' | 'wasm' }
  | { type: 'error'; message: string }
  | { type: 'token'; id: string; text: string }
  | { type: 'done'; id: string; text: string }
  | { type: 'generate_error'; id: string; message: string }

function post(msg: WorkerResponse) {
  ;(self as unknown as Worker).postMessage(msg)
}

interface ProgressInfo {
  status: string
  file?: string
  progress?: number
  loaded?: number
  total?: number
}

function handleProgress(info: ProgressInfo) {
  if (!info.file) return

  if (typeof info.loaded === 'number' && typeof info.total === 'number' && info.total > 0) {
    fileBytes[info.file] = { loaded: info.loaded, total: info.total }
  } else if (info.status === 'initiate') {
    // Register the file so it's accounted for even before byte info arrives.
    fileBytes[info.file] = fileBytes[info.file] ?? { loaded: 0, total: 0 }
  } else if (info.status === 'done' && fileBytes[info.file]) {
    // Mark fully loaded in case the final progress tick was missed.
    fileBytes[info.file].loaded = fileBytes[info.file].total || fileBytes[info.file].loaded
  }

  const entries = Object.values(fileBytes)
  const totalBytes = entries.reduce((sum, f) => sum + f.total, 0)
  const loadedBytes = entries.reduce((sum, f) => sum + f.loaded, 0)

  if (totalBytes > 0) {
    const percent = Math.round((loadedBytes / totalBytes) * 100)
    post({
      type: 'progress',
      percent,
      file: info.file,
      loadedMB: Math.round((loadedBytes / (1024 * 1024)) * 10) / 10,
      totalMB: Math.round((totalBytes / (1024 * 1024)) * 10) / 10,
    })
  }
}

function resetProgressTracking() {
  for (const key of Object.keys(fileBytes)) delete fileBytes[key]
}

async function loadModel(device: 'webgpu' | 'wasm') {
  processor = await AutoProcessor.from_pretrained(MODEL_ID, {
    // @ts-expect-error - headers is supported at runtime but not in older type defs
    headers: authHeaders,
  })

  // A quantized ("q8") variant exists for this model's ONNX files —
  // confirmed by seeing "onnx/vision_encoder_quantized.onnx" actually
  // download successfully in testing. This is significantly smaller
  // than the default fp32 weights (~1.2GB). Single attempt only — no
  // fallback here, since a fallback caused two attempts' bytes to get
  // counted together in an earlier version.
  model = await AutoModelForImageTextToText.from_pretrained(MODEL_ID, {
    device,
    dtype: 'q8',
    progress_callback: handleProgress,
    // @ts-expect-error - headers is supported at runtime but not in older type defs
    headers: authHeaders,
  })

  activeBackend = device
}

async function init() {
  try {
    // NOTE: WebGPU detection was causing "no available backend found"
    // errors on devices where WebGPU isn't actually supported — the
    // failed WebGPU attempt seems to leave the ONNX Runtime session in
    // a bad state that also breaks the WASM fallback. Going straight
    // to WASM is more reliable for now. We can revisit WebGPU once
    // this baseline is confirmed working everywhere.
    await loadModel('wasm')
    post({ type: 'ready', backend: activeBackend! })
  } catch (err) {
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) })
  }
}

async function generate(id: string, prompt: string, imageBitmap?: ImageBitmap) {
  if (!processor || !model) {
    post({ type: 'generate_error', id, message: 'Model not loaded yet' })
    return
  }

  try {
    let inputs: Record<string, unknown>
    const tokenizer = processor.tokenizer!

    if (imageBitmap) {
      // Multimodal path: image + text, goes through the full processor
      // (vision encoder + text decoder).
      const messages = [
        { role: 'user', content: [{ type: 'image' }, { type: 'text', text: prompt }] },
      ]
      const text = processor.apply_chat_template(messages as never, {
        add_generation_prompt: true,
      }) as string
      inputs = (await processor(text, [imageBitmap], { return_tensors: 'pt' })) as unknown as Record<
        string,
        unknown
      >
    } else {
      // Text-only path: bypass the multimodal processor entirely and use
      // the tokenizer directly (avoids the vision pipeline code that was
      // crashing when no image is supplied). IMPORTANT: SmolVLM's chat
      // template always expects content to be an ARRAY of {type, text}
      // objects — even for text-only messages — since it does
      // message["content"][0]["type"] internally. Passing a plain
      // string here was the actual cause of the crash.
      const messages = [{ role: 'user', content: [{ type: 'text', text: prompt }] }]
      const text = tokenizer.apply_chat_template(messages as never, {
        add_generation_prompt: true,
        tokenize: false,
      }) as string
      inputs = (await tokenizer(text, { return_tensors: 'pt' })) as unknown as Record<string, unknown>
    }

    let fullText = ''
    const streamer = new TextStreamer(tokenizer, {
      skip_prompt: true,
      skip_special_tokens: true,
      callback_function: (chunk: string) => {
        fullText += chunk
        post({ type: 'token', id, text: chunk })
      },
    })

    await (model as unknown as { generate: (opts: Record<string, unknown>) => Promise<unknown> }).generate({
      ...inputs,
      max_new_tokens: 512,
      streamer,
    })

    post({ type: 'done', id, text: fullText })
  } catch (err) {
    post({ type: 'generate_error', id, message: err instanceof Error ? err.message : String(err) })
  }
}

self.onmessage = async (e: MessageEvent<WorkerRequest>) => {
  const msg = e.data
  if (msg.type === 'init') {
    await init()
  } else if (msg.type === 'generate') {
    await generate(msg.id, msg.prompt, msg.imageBitmap)
  }
}
