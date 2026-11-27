/// <reference types="vite/client" />

import type { KuboBridge } from './core/types'

declare global {
  interface Window {
    kubo?: KuboBridge
    studyLens?: KuboBridge
  }
}

export {}
