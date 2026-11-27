<script setup lang="ts">
const props = withDefaults(defineProps<{
  modelValue: number
  label: string
  description?: string
  options: readonly string[]
  testId?: string
}>(), {
  description: '',
  testId: undefined
})

const emit = defineEmits<{
  'update:modelValue': [value: number]
}>()

function select(index: number) {
  emit('update:modelValue', index)
}
</script>

<template>
  <div class="py-4" :data-testid="testId">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <p class="text-sm font-medium text-zinc-900 dark:text-zinc-100">{{ label }}</p>
        <p v-if="description" class="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{{ description }}</p>
      </div>
      <span class="rounded-full bg-[#02A3FE]/10 px-3 py-1 text-xs font-semibold text-[#02A3FE] dark:bg-[#02A3FE]/15">
        {{ options[modelValue] }}
      </span>
    </div>

    <div class="mt-4 flex gap-1.5" role="radiogroup" :aria-label="label">
      <button
        v-for="(option, index) in options"
        :key="option"
        type="button"
        role="radio"
        :aria-checked="modelValue === index"
        :aria-label="option"
        class="h-3 flex-1 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#02A3FE]"
        :class="index <= modelValue ? 'bg-[#02A3FE]' : 'bg-zinc-200 hover:bg-zinc-300 dark:bg-zinc-700 dark:hover:bg-zinc-600'"
        @click="select(index)"
      ></button>
    </div>

    <div class="mt-2 flex justify-between text-[11px] text-zinc-400 dark:text-zinc-500">
      <span>{{ options[0] }}</span>
      <span>{{ options[options.length - 1] }}</span>
    </div>
  </div>
</template>
