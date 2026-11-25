import { z } from 'zod'
import { normalizeTerm } from './filter'
import type { ReviewItem, UserProfile, WordAnalysis } from './types'

const reviewItemSchema = z.object({
  id: z.string().min(1),
  surface: z.string().min(1),
  reading: z.string().optional(),
  meaning: z.string().min(1),
  originalText: z.string(),
  createdAt: z.string().min(1),
  mastered: z.boolean()
})

export const userProfileSchema = z.object({
  level: z.enum(['N5', 'N4', 'N3']).default('N5'),
  knownWords: z.array(z.string()).default([]),
  knownGrammar: z.array(z.string()).default([]),
  reviewItems: z.array(reviewItemSchema).default([])
})

export function parseUserProfile(value: unknown): UserProfile {
  return userProfileSchema.parse(value)
}

export function createDefaultProfile(): UserProfile {
  return {
    level: 'N5',
    knownWords: [],
    knownGrammar: [],
    reviewItems: []
  }
}

export function markWordKnown(profile: UserProfile, word: WordAnalysis): UserProfile {
  const terms = [word.surface, word.lemma].filter((value): value is string => Boolean(value))
  const knownWords = [...profile.knownWords]

  for (const term of terms) {
    const normalized = normalizeTerm(term)
    if (!knownWords.some((known) => normalizeTerm(known) === normalized)) {
      knownWords.push(term)
    }
  }

  return { ...profile, knownWords }
}

function createId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export function addWordToReview(profile: UserProfile, word: WordAnalysis, originalText: string): UserProfile {
  const existing = profile.reviewItems.find((item) => normalizeTerm(item.surface) === normalizeTerm(word.surface))
  const reviewItem: ReviewItem = {
    id: existing?.id ?? createId(),
    surface: word.surface,
    reading: word.reading,
    meaning: word.meaning,
    originalText,
    createdAt: existing?.createdAt ?? new Date().toISOString(),
    mastered: existing?.mastered ?? false
  }

  return {
    ...profile,
    reviewItems: [reviewItem, ...profile.reviewItems.filter((item) => item.id !== reviewItem.id)]
  }
}

export function setReviewMastered(profile: UserProfile, id: string, mastered: boolean): UserProfile {
  return {
    ...profile,
    reviewItems: profile.reviewItems.map((item) => item.id === id ? { ...item, mastered } : item)
  }
}

export function removeReviewItem(profile: UserProfile, id: string): UserProfile {
  return {
    ...profile,
    reviewItems: profile.reviewItems.filter((item) => item.id !== id)
  }
}
