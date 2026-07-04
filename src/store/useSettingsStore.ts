import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type ModelStatus = 'not-downloaded' | 'downloading' | 'ready' | 'error'
export type FontSize = 'small' | 'medium' | 'large'
export type Theme = 'dark' | 'light'

interface SettingsState {
  modelStatus: ModelStatus
  downloadProgress: number // 0-100
  currentFile: string | null
  loadedMB: number
  totalMB: number
  fontSize: FontSize
  theme: Theme
  errorMessage: string | null
  setModelStatus: (status: ModelStatus) => void
  setDownloadProgress: (progress: number) => void
  setCurrentFile: (file: string | null) => void
  setDownloadedMB: (loaded: number, total: number) => void
  setFontSize: (size: FontSize) => void
  setTheme: (theme: Theme) => void
  setErrorMessage: (message: string | null) => void
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      modelStatus: 'not-downloaded',
      downloadProgress: 0,
      currentFile: null,
      loadedMB: 0,
      totalMB: 0,
      fontSize: 'medium',
      theme: 'dark',
      errorMessage: null,
      setModelStatus: (modelStatus) => set({ modelStatus }),
      setDownloadProgress: (downloadProgress) => set({ downloadProgress }),
      setCurrentFile: (currentFile) => set({ currentFile }),
      setDownloadedMB: (loadedMB, totalMB) => set({ loadedMB, totalMB }),
      setFontSize: (fontSize) => set({ fontSize }),
      setTheme: (theme) => set({ theme }),
      setErrorMessage: (errorMessage) => set({ errorMessage }),
    }),
    {
      name: 'kisu-settings',
      partialize: (state) => ({ theme: state.theme, fontSize: state.fontSize }),
    }
  )
)
