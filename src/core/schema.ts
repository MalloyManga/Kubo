import { z } from 'zod'
import type { AnalysisResult } from './types'

export const analysisResultSchema = z.object({
  sourceLanguage: z.string().min(1),
  originalText: z.string().min(1),
  summary: z.string().min(1),
  translation: z.string().min(1),
  words: z.array(z.object({
    surface: z.string().min(1),
    reading: z.string().optional(),
    lemma: z.string().optional(),
    partOfSpeech: z.string().optional(),
    meaning: z.string().min(1),
    isKnown: z.boolean().default(false)
  })),
  grammarPoints: z.array(z.object({
    pattern: z.string().min(1),
    evidence: z.string().min(1),
    explanation: z.string().min(1),
    isKnown: z.boolean().default(false)
  })),
  confidence: z.number().min(0).max(1).optional()
})

export const analysisResultJsonSchema = z.toJSONSchema(analysisResultSchema)

export function parseAnalysisResult(value: unknown): AnalysisResult {
  return analysisResultSchema.parse(value)
}
