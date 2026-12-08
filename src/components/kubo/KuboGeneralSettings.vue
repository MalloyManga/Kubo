<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { LanguagePreference } from '../../core/locale'

defineProps<{ language: LanguagePreference }>()
const emit = defineEmits<{ 'update:language': [value: LanguagePreference] }>()
const { t } = useI18n()
const options = ['auto', 'en', 'zh'] as const
</script>

<template>
  <div class="py-4" data-testid="settings-language-section">
    <p class="text-sm font-medium text-zinc-900 dark:text-zinc-100">{{ t('language.title') }}</p>
    <p class="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{{ t('language.description') }}</p>
    <div class="mt-3 inline-flex rounded-full bg-white p-1 shadow-2xs dark:bg-kubo-surface-raised">
      <button
        v-for="option in options"
        :key="option"
        type="button"
        :data-testid="`language-${option}`"
        class="rounded-full px-3 py-1 text-xs font-medium transition"
        :class="language === option ? 'bg-zinc-900 text-white dark:bg-kubo-accent' : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white'"
        @click="emit('update:language', option)"
      >
        {{ t(`language.${option}`) }}
      </button>
    </div>
  </div>
</template>
