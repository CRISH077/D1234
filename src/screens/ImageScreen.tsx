import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Camera, Image as ImageIcon, Sparkles, List, Type, MapPin } from 'lucide-react'
import { useChatStore } from '../store/useChatStore'
import { useSettingsStore } from '../store/useSettingsStore'
import { aiEngine } from '../lib/ai/engine'
import BottomNav from '../components/layout/BottomNav'

const suggestions = [
  { icon: Sparkles, label: 'What is in this image?' },
  { icon: List, label: 'Describe this image in detail' },
  { icon: Type, label: 'Extract text from image' },
  { icon: MapPin, label: 'What is the location?' },
]

export default function ImageScreen() {
  const navigate = useNavigate()
  const { createChat, addMessage, openChat } = useChatStore()
  const modelStatus = useSettingsStore((s) => s.modelStatus)
  const [image, setImage] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const galleryInputRef = useRef<HTMLInputElement>(null)

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setImage(file)
    setPreviewUrl(URL.createObjectURL(file))
    e.target.value = ''
  }

  const handleAsk = async (prompt: string) => {
    if (!image || sending) return
    if (modelStatus !== 'ready') {
      alert('AI model not downloaded yet. Go to Settings → Model → Download.')
      return
    }

    setSending(true)
    try {
      const chatId = await createChat()
      await openChat(chatId)
      await addMessage({ chatId, role: 'user', text: prompt, imageBlob: image })

      const imageBitmap = await createImageBitmap(image)
      const fullText = await aiEngine.generate(prompt, imageBitmap, () => {})
      await addMessage({ chatId, role: 'assistant', text: fullText })

      navigate(`/chat/${chatId}`)
    } catch (err) {
      console.error(err)
      alert('Something went wrong analyzing the image.')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="flex h-full flex-col bg-black">
      <header className="flex items-center justify-center px-4 py-4">
        <h1 className="tracking-widest text-sm font-semibold text-primary">KISU</h1>
      </header>

      <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={handleFile} />
      <input ref={galleryInputRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />

      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-4 text-center">
        {previewUrl ? (
          <img src={previewUrl} alt="selected" className="max-h-64 rounded-2xl object-contain" />
        ) : (
          <>
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-card">
              <ImageIcon size={26} className="text-muted" strokeWidth={1.5} />
            </div>
            <p className="text-sm text-muted">Pick an image, then ask a question below</p>
          </>
        )}
      </div>

      <div className="space-y-2 px-4 pb-4">
        {suggestions.map(({ icon: Icon, label }) => (
          <button
            key={label}
            onClick={() => handleAsk(label)}
            disabled={!image || sending}
            className="flex w-full items-center gap-3 rounded-xl bg-card px-4 py-3 text-left text-sm text-primary disabled:opacity-40"
          >
            <Icon size={18} strokeWidth={1.75} />
            {sending ? 'Analyzing...' : label}
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between gap-3 px-4 pb-4">
        <button
          onClick={() => cameraInputRef.current?.click()}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-card py-3 text-sm text-primary"
        >
          <Camera size={18} strokeWidth={1.75} />
          Camera
        </button>
        <button
          onClick={() => galleryInputRef.current?.click()}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-card py-3 text-sm text-primary"
        >
          <ImageIcon size={18} strokeWidth={1.75} />
          Gallery
        </button>
      </div>

      <BottomNav />
    </div>
  )
}
