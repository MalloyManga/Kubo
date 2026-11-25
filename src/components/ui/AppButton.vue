<script setup lang="ts">
import { computed, useAttrs } from 'vue'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
type Size = 'sm' | 'md' | 'icon'

const props = withDefaults(defineProps<{
  variant?: Variant
  size?: Size
  type?: 'button' | 'submit' | 'reset'
  disabled?: boolean
  loading?: boolean
}>(), {
  variant: 'secondary',
  size: 'md',
  type: 'button',
  disabled: false,
  loading: false
})

defineOptions({ inheritAttrs: false })

const attrs = useAttrs()
const classes = computed(() => [
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-site font-semibold transition-colors',
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-default disabled:opacity-50',
  props.size === 'sm' && 'min-h-9 px-3 text-xs',
  props.size === 'md' && 'px-4 text-[13px]',
  props.size === 'icon' && 'size-11 p-0',
  props.variant === 'primary' && 'border border-accent bg-accent text-on-accent hover:border-[#91b8ff] hover:bg-[#91b8ff]',
  props.variant === 'secondary' && 'border border-line-strong bg-raised text-content hover:border-[#4a5a6d] hover:bg-[#1d2733]',
  props.variant === 'ghost' && 'border border-transparent bg-transparent text-muted hover:border-accent hover:bg-accent-soft hover:text-content',
  props.variant === 'danger' && 'border border-danger/25 bg-transparent text-danger hover:border-danger/50 hover:bg-danger/10',
  attrs.class
])
</script>

<template>
  <button
    v-bind="attrs"
    :type="type"
    :class="classes"
    :disabled="disabled || loading"
    :aria-busy="loading || undefined"
  >
    <span v-if="loading" class="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
    <slot />
  </button>
</template>
