<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check } from 'lucide-vue-next'
import {
  KUBO_AGENT_PRESET_DEFINITIONS,
  KUBO_AGENT_PRESET_IDS,
  type KuboAgentPresetId,
  type KuboAgentPresetsState
} from '../../core/kubo-agent-presets'
import { getCompassOffset, snapCompassIndex } from '../../core/kubo-agent-compass'
import KuboOrb from './KuboOrb.vue'

const props = defineProps<{
  agentPresets: KuboAgentPresetsState
}>()

const emit = defineEmits<{
  focus: [KuboAgentPresetId]
  unlock: [KuboAgentPresetId]
}>()

const { t } = useI18n()
const compassRef = ref<HTMLElement | null>(null)
const dragging = ref(false)
const dragDistance = ref(0)
const visualFocus = ref(KUBO_AGENT_PRESET_IDS.indexOf(props.agentPresets.focusedPresetId))
const moved = ref(false)
let startX = 0
let startFocus = 0
let startPresetId: KuboAgentPresetId | null = null

watch(() => props.agentPresets.focusedPresetId, (id) => {
  if (!dragging.value) visualFocus.value = KUBO_AGENT_PRESET_IDS.indexOf(id)
})

const choices = computed(() => KUBO_AGENT_PRESET_DEFINITIONS.map((definition, index) => {
  const offset = getCompassOffset(index, visualFocus.value, KUBO_AGENT_PRESET_DEFINITIONS.length)
  return {
    definition,
    preset: props.agentPresets.presets[definition.id],
    showDynamicOrb: definition.id === 'kubor'
      && props.agentPresets.focusedPresetId === 'kubor'
      && props.agentPresets.presets.kubor.avatarMode === 'orb',
    staticAvatarUrl: props.agentPresets.presets[definition.id].agentAvatarUrl || definition.avatarUrl,
    offset,
    style: {
      top: `${54 - Math.min(2, Math.abs(offset)) * 22}px`,
      transform: `translateX(calc(-50% + ${offset * 78}px)) scale(${1 - Math.min(2, Math.abs(offset)) * 0.12})`,
      zIndex: String(5 - Math.round(Math.abs(offset)))
    }
  }
}))

function startDrag(event: PointerEvent) {
  if (event.button !== 0) return
  startX = event.clientX
  startFocus = KUBO_AGENT_PRESET_IDS.indexOf(props.agentPresets.focusedPresetId)
  startPresetId = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-testid^="agent-preset-"]')?.dataset.testid?.replace('agent-preset-', '') as KuboAgentPresetId | null ?? null
  visualFocus.value = startFocus
  dragDistance.value = 0
  moved.value = false
  dragging.value = true
  compassRef.value?.setPointerCapture(event.pointerId)
}

function moveDrag(event: PointerEvent) {
  if (!dragging.value) return
  dragDistance.value = event.clientX - startX
  moved.value = Math.abs(dragDistance.value) > 6
  visualFocus.value = startFocus - dragDistance.value / 78
}

function endDrag(event: PointerEvent) {
  if (!dragging.value) return
  dragging.value = false
  compassRef.value?.releasePointerCapture(event.pointerId)
  const nextIndex = snapCompassIndex(startFocus, -dragDistance.value / 78, KUBO_AGENT_PRESET_DEFINITIONS.length)
  visualFocus.value = nextIndex
  if (!moved.value) {
    if (startPresetId) selectPreset(startPresetId)
    return
  }
  if (nextIndex === startFocus) return
  emit('focus', KUBO_AGENT_PRESET_IDS[nextIndex])
  window.setTimeout(() => {
    moved.value = false
  }, 0)
}

function cancelDrag() {
  dragging.value = false
  visualFocus.value = KUBO_AGENT_PRESET_IDS.indexOf(props.agentPresets.focusedPresetId)
}

function selectPreset(id: KuboAgentPresetId) {
  if (moved.value) {
    moved.value = false
    return
  }
  const definition = KUBO_AGENT_PRESET_DEFINITIONS.find((item) => item.id === id)
  if (!definition) return
  if (definition.locked) emit('unlock', id)
  else emit('focus', id)
}

function stepFocus(direction: -1 | 1) {
  const index = KUBO_AGENT_PRESET_IDS.indexOf(props.agentPresets.focusedPresetId)
  emit('focus', KUBO_AGENT_PRESET_IDS[snapCompassIndex(index, direction, KUBO_AGENT_PRESET_IDS.length)])
}

onBeforeUnmount(() => cancelDrag())
</script>

<template>
  <div
    ref="compassRef"
    role="group"
    :aria-label="t('settings.agentPresetsLabel')"
    data-testid="agent-preset-compass"
    tabindex="0"
    class="relative mx-auto h-[148px] w-full max-w-[430px] touch-none select-none focus:outline-none"
    @pointerdown="startDrag"
    @pointermove="moveDrag"
    @pointerup="endDrag"
    @pointercancel="cancelDrag"
    @keydown.left.prevent="stepFocus(-1)"
    @keydown.right.prevent="stepFocus(1)"
  >
    <button
      v-for="choice in choices"
      :key="choice.definition.id"
      type="button"
      :data-testid="`agent-preset-${choice.definition.id}`"
      :data-active="agentPresets.activePresetId === choice.definition.id"
      :data-focused="agentPresets.focusedPresetId === choice.definition.id"
      :aria-label="`${choice.preset.agentName} · ${t(choice.definition.roleKey)}`"
      :aria-pressed="agentPresets.focusedPresetId === choice.definition.id"
      class="kubo-glass absolute left-1/2 w-[78px] rounded-[20px] border px-1 pt-2.5 pb-2 transition-[top,transform,opacity,box-shadow,border-color]"
      :class="[
        dragging ? 'duration-0' : 'duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
        choice.definition.locked ? 'opacity-55' : '',
        agentPresets.focusedPresetId === choice.definition.id ? 'opacity-100' : ''
      ]"
      :style="{
        ...choice.style,
        borderColor: agentPresets.focusedPresetId === choice.definition.id ? `${choice.definition.color}66` : 'transparent',
        boxShadow: agentPresets.focusedPresetId === choice.definition.id ? `0 8px 24px ${choice.definition.color}22` : 'none'
      }"
      @click="selectPreset(choice.definition.id)"
    >
      <span
        class="mx-auto flex h-10 w-10 items-center justify-center overflow-hidden rounded-[14px]"
        :style="{ backgroundColor: `${choice.definition.color}12` }"
      >
        <KuboOrb
          v-if="choice.showDynamicOrb"
          size="sm"
          mood="idle"
          :interactive="false"
          class="!h-10 !w-10 !shadow-none !ring-0"
        />
        <img
          v-else
          :src="choice.staticAvatarUrl"
          :alt="choice.preset.agentName"
          draggable="false"
          class="h-full w-full object-cover"
        />
      </span>
      <span class="mt-1.5 block w-full truncate text-[10px] font-semibold text-zinc-900 dark:text-white">
        {{ choice.preset.agentName }}
      </span>
      <span class="mt-0.5 block w-full truncate text-[8px] font-medium text-zinc-500 dark:text-zinc-400">
        {{ t(choice.definition.roleKey) }}
      </span>
      <span
        v-if="agentPresets.activePresetId === choice.definition.id"
        class="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full text-white"
        :style="{ backgroundColor: choice.definition.color }"
      >
        <Check class="h-2.5 w-2.5" />
      </span>
    </button>
  </div>
</template>
