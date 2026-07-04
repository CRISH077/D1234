import { useRef, useState } from 'react'
import { Paperclip, ArrowUp, X } from 'lucide-react'

interface MessageInputProps {
  onSend: (text: string, image?: File) => void
  disabled?: boolean
}

export default function MessageInput({ onSend, disabled }: MessageInputProps) {
  const [text, setText] = useState('')
  const [attachedImage, setAttachedImage] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setAttachedImage(file)
    setPreviewUrl(URL.createObjectURL(file))
    e.target.value = '' // allow re-selecting the same file later
  }

  const removeAttachment = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setAttachedImage(null)
    setPreviewUrl(null)
  }

  const handleSend = () => {
    if ((!text.trim() && !attachedImage) || disabled) return
    onSend(text.trim(), attachedImage ?? undefined)
    setText('')
    removeAttachment()
  }

  return (
    <div>
      {previewUrl && (
        <div className="flex items-center gap-2 px-4 pb-2">
          <div className="relative">
            <img src={previewUrl} alt="attachment preview" className="h-16 w-16 rounded-lg object-cover" />
            <button
              onClick={removeAttachment}
              aria-label="Remove attachment"
              className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-black"
            >
              <X size={12} strokeWidth={2.5} />
            </button>
          </div>
        </div>
      )}
      <div className="flex items-center gap-2 px-4 py-3">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFileChange}
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={disabled}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-card text-primary disabled:opacity-40"
          aria-label="Attach image"
        >
          <Paperclip size={18} strokeWidth={1.75} />
        </button>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSend()}
          disabled={disabled}
          placeholder={disabled ? 'Waiting for AI model...' : 'Message KISU...'}
          className="flex-1 rounded-full bg-card px-4 py-3 text-sm text-primary placeholder:text-muted outline-none disabled:opacity-40"
        />
        <button
          onClick={handleSend}
          disabled={disabled}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-primary text-black disabled:opacity-40"
          aria-label="Send"
        >
          <ArrowUp size={18} strokeWidth={2} />
        </button>
      </div>
    </div>
  )
}
