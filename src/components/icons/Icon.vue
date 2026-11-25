<script setup lang="ts">
import { computed } from 'vue'

type IconName = 'agent' | 'camera' | 'sparkles' | 'scan' | 'bell' | 'chat' | 'link' | 'settings' | 'send' | 'arrow-left' | 'close'

const props = defineProps<{
  name: IconName
}>()

const paths: Record<IconName, string[]> = {
  agent: ['M12 3v3', 'M5 7h14v12H5z', 'M9 12h.01', 'M15 12h.01', 'M9 16h6'],
  camera: ['M8 6 9.5 4h5L16 6h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h3Z'],
  sparkles: ['M12 3 14.2 9.8 21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2L12 3Z'],
  scan: ['M4 8V4h4', 'M16 4h4v4', 'M20 16v4h-4', 'M8 20H4v-4', 'M8 12h8', 'M12 8v8'],
  bell: ['M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9', 'M10 21h4'],
  chat: ['M21 11.5a8.4 8.4 0 0 1-9 8.5 9.5 9.5 0 0 1-4-.9L3 21l1.8-4.7A8.4 8.4 0 1 1 21 11.5Z'],
  link: ['M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1.1 1', 'M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1.1-1'],
  settings: ['M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z', 'M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2 3.4-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4v-.2a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1-2-3.4.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 4.6 14H4.4v-4h.2a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1 2-3.4.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.6v-.2h4v.2a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1 2 3.4-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4h-.2a1.7 1.7 0 0 0-1.6 1Z'],
  send: ['m4 4 17 8-17 8 3-8-3-8Z', 'M7 12h14'],
  'arrow-left': ['m15 18-6-6 6-6'],
  close: ['m6 6 12 12', 'M18 6 6 18']
}

const iconPaths = computed(() => paths[props.name])
</script>

<template>
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.7"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    class="size-5 shrink-0"
  >
    <path v-for="(path, index) in iconPaths" :key="index" :d="path" />
    <circle v-if="name === 'camera'" cx="12" cy="13" r="4" />
  </svg>
</template>
