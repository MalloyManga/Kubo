export type JapaneseLevel = 'N5' | 'N4' | 'N3'

export interface CaptureRect {
  x: number
  y: number
  width: number
  height: number
}

export interface ImagePayload {
  dataUrl: string
  mimeType: 'image/png' | 'image/jpeg'
  width?: number
  height?: number
}

export interface WordAnalysis {
  surface: string
  reading?: string
  lemma?: string
  partOfSpeech?: string
  meaning: string
  isKnown: boolean
}

export interface GrammarAnalysis {
  pattern: string
  evidence: string
  explanation: string
  isKnown: boolean
}

export interface AnalysisResult {
  sourceLanguage: string
  originalText: string
  summary: string
  translation: string
  words: WordAnalysis[]
  grammarPoints: GrammarAnalysis[]
  confidence?: number
}

export interface ReviewItem {
  id: string
  surface: string
  reading?: string
  meaning: string
  originalText: string
  createdAt: string
  mastered: boolean
}

export interface UserProfile {
  level: JapaneseLevel
  knownWords: string[]
  knownGrammar: string[]
  reviewItems: ReviewItem[]
}

export interface ProviderInput {
  image: ImagePayload
  level: JapaneseLevel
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
  showCapture(): Promise<void>
  hideCapture(): Promise<void>
  setInteractive(interactive: boolean): Promise<void>
  captureScreen(rect: CaptureRect): Promise<ImagePayload>
  onCaptureTriggered(callback: () => void): () => void
  showAgent?(): Promise<void>
  hideAgent?(): Promise<void>
  getAgentContext?(): Promise<AnalysisResult | null>
  setAgentContext?(context: AnalysisResult | null): Promise<void>
  onAgentContext?(callback: (context: AnalysisResult | null) => void): () => void
}
