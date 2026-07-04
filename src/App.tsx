import { useEffect } from 'react'
import { Routes, Route } from 'react-router-dom'
import ChatListScreen from './screens/ChatListScreen'
import ChatScreen from './screens/ChatScreen'
import ImageScreen from './screens/ImageScreen'
import HistoryScreen from './screens/HistoryScreen'
import SettingsScreen from './screens/SettingsScreen'
import { aiEngine } from './lib/ai/engine'
import { useSettingsStore } from './store/useSettingsStore'

export default function App() {
  const { setModelStatus, setDownloadProgress, setCurrentFile, setDownloadedMB, setErrorMessage, theme, fontSize } =
    useSettingsStore()

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  useEffect(() => {
    const scale = { small: '14px', medium: '16px', large: '18px' }[fontSize]
    document.documentElement.style.fontSize = scale
  }, [fontSize])

  useEffect(() => {
    // Auto-load on every app start. If the model was already downloaded
    // in a previous session, the browser's Cache API already has the
    // files, so this resolves quickly (no real download) — it just
    // re-creates the in-memory model session, which is lost on every
    // page reload (e.g. navigating by URL, or the tab being backgrounded
    // and reloaded by Android to save memory).
    aiEngine.init(
      (percent, file, loaded, total) => {
        setDownloadProgress(percent)
        if (file) setCurrentFile(file)
        if (typeof loaded === 'number' && typeof total === 'number') {
          setDownloadedMB(loaded, total)
        }
      },
      (status, errorMessage) => {
        if (status === 'loading') setModelStatus('downloading')
        else if (status === 'ready') setModelStatus('ready')
        else if (status === 'error') {
          setModelStatus('error')
          setErrorMessage(errorMessage ?? 'Unknown error loading the AI model')
        }
      }
    )
  }, [setModelStatus, setDownloadProgress, setCurrentFile, setDownloadedMB, setErrorMessage])

  return (
    <div className="relative mx-auto h-[100dvh] max-w-md overflow-hidden bg-black">
      <Routes>
        <Route path="/" element={<ChatListScreen />} />
        <Route path="/chat/:chatId" element={<ChatScreen />} />
        <Route path="/image" element={<ImageScreen />} />
        <Route path="/history" element={<HistoryScreen />} />
        <Route path="/settings" element={<SettingsScreen />} />
      </Routes>
    </div>
  )
}
