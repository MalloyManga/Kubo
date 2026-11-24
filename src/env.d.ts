/// <reference types="vite/client" />

import type { StudyLensBridge } from './core/types'

declare global {
  interface Window {
    studyLens?: StudyLensBridge
  }
}

export {}
