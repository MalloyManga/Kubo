import { computed, ref, watch } from 'vue'
import { filterAnalysis } from '../core/filter'
import {
  addWordToReview,
  createDefaultProfile,
  markWordKnown,
  parseUserProfile,
  removeReviewItem,
  setReviewMastered
} from '../core/profile'
import type { AnalysisResult, JapaneseLevel, UserProfile, WordAnalysis } from '../core/types'
import { PROFILE_STORAGE_KEY } from '../core/storage-keys'

function loadProfile(): UserProfile {
  try {
    const stored = localStorage.getItem(PROFILE_STORAGE_KEY)
    return stored ? parseUserProfile(JSON.parse(stored)) : createDefaultProfile()
  } catch {
    return createDefaultProfile()
  }
}

export function useLearningProfile(
  result: ReturnType<typeof ref<AnalysisResult | null>>,
  onNotice: (message: string) => void
) {
  const profile = ref<UserProfile>(loadProfile())
  const level = ref<JapaneseLevel>(profile.value.level)
  const reviewCount = computed(() => profile.value.reviewItems.length)
  const unknownWordCount = computed(() => result.value?.words.filter((word) => !word.isKnown).length ?? 0)

  watch(profile, (value) => {
    try {
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(value))
    } catch {
      onNotice('学习记录无法保存，本次使用不受影响。')
    }
  }, { deep: true })

  watch(level, (value) => {
    profile.value = { ...profile.value, level: value }
  })

  function markKnown(word: WordAnalysis) {
    profile.value = markWordKnown(profile.value, word)
    if (result.value) result.value = filterAnalysis(result.value, profile.value)
    onNotice(`已掌握：${word.surface}`)
  }

  function addReview(word: WordAnalysis) {
    if (!result.value) return
    profile.value = addWordToReview(profile.value, word, result.value.originalText)
    onNotice(`已加入复习：${word.surface}`)
  }

  function handleMasteryChange(payload: { id: string; mastered: boolean }) {
    profile.value = setReviewMastered(profile.value, payload.id, payload.mastered)
  }

  function handleRemoveReview(id: string) {
    profile.value = removeReviewItem(profile.value, id)
  }

  function handleOpenSource(item: UserProfile['reviewItems'][number]) {
    onNotice(`来源：${item.originalText}`)
  }

  return {
    addReview,
    handleMasteryChange,
    handleOpenSource,
    handleRemoveReview,
    level,
    markKnown,
    profile,
    reviewCount,
    unknownWordCount
  }
}
