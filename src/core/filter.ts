import type { AnalysisResult, UserProfile } from './types'

export function normalizeTerm(value: string): string {
  return value.normalize('NFKC').trim().toLocaleLowerCase('ja')
}

export function filterAnalysis(result: AnalysisResult, profile: UserProfile): AnalysisResult {
  const knownWords = new Set(profile.knownWords.map(normalizeTerm))
  const knownGrammar = new Set(profile.knownGrammar.map(normalizeTerm))

  return {
    ...result,
    words: result.words.map((word) => ({
      ...word,
      isKnown: knownWords.has(normalizeTerm(word.surface))
        || knownWords.has(normalizeTerm(word.lemma ?? ''))
    })),
    grammarPoints: result.grammarPoints.map((point) => ({
      ...point,
      isKnown: knownGrammar.has(normalizeTerm(point.pattern))
    }))
  }
}
