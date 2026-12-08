import { z } from 'zod'
import type { AnalysisResult } from './types'

export const analysisResultSchema = z.object({
  sourceLanguage: z.string().min(1),
  originalText: z.string().min(1),
  summary: z.string().min(1),
  translation: z.string().min(1),
  confidence: z.number().min(0).max(1).optional()
})

export const analysisResultJsonSchema = z.toJSONSchema(analysisResultSchema)

export function parseAnalysisResult(value: unknown): AnalysisResult {
  return analysisResultSchema.parse(value)
}
