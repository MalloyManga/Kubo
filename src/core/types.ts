export interface ImagePayload {
  dataUrl: string
  mimeType: 'image/png' | 'image/jpeg'
  width?: number
  height?: number
}

export interface AnalysisResult {
  sourceLanguage: string
  originalText: string
  summary: string
  translation: string
  confidence?: number
}

export interface ProviderInput {
  image: ImagePayload
}

export interface InferenceProvider {
  readonly name: string
  analyze(input: ProviderInput): Promise<AnalysisResult>
}

export interface KuboWindowControlsBridge {
  minimize(): Promise<void>
  toggleMaximize(): Promise<void>
  close(): Promise<void>
  isMaximized(): Promise<boolean>
  onMaximizedChanged(callback: (maximized: boolean) => void): () => void
}

export interface KuboBridge {
  platform: 'electron'
  os: 'darwin' | 'win32' | 'linux'
  windowControls: KuboWindowControlsBridge
}
