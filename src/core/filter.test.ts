import { describe, expect, it } from 'vitest'
import { filterAnalysis } from './filter'
import type { AnalysisResult, UserProfile } from './types'

const result: AnalysisResult = {
  sourceLanguage: '日语',
  originalText: '文章を選択します。',
  summary: '选择一段文章。',
  translation: '选择文章。',
  words: [
    { surface: '文章', lemma: '文章', meaning: '文章', isKnown: false },
    { surface: '選択', lemma: '選択する', meaning: '选择', isKnown: false }
  ],
  grammarPoints: [
    { pattern: '名词 + を + 他动词', evidence: '文章を選択', explanation: '选择文章', isKnown: false }
  ]
}

const profile: UserProfile = {
  level: 'N5',
  knownWords: ['文章'],
  knownGrammar: ['名词 + を + 他动词'],
  reviewItems: []
}

describe('filterAnalysis', () => {
  it('marks known words and grammar without mutating the source result', () => {
    const filtered = filterAnalysis(result, profile)

    expect(filtered.words[0]?.isKnown).toBe(true)
    expect(filtered.words[1]?.isKnown).toBe(false)
    expect(filtered.grammarPoints[0]?.isKnown).toBe(true)
    expect(result.words[0]?.isKnown).toBe(false)
  })

  it('matches a known lemma even when the surface form differs', () => {
    const filtered = filterAnalysis(result, {
      ...profile,
      knownWords: ['選択する'],
      knownGrammar: []
    })

    expect(filtered.words[1]?.isKnown).toBe(true)
  })
})
