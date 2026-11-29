<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { Bug, Check, Download, Plus, Save, Trash2, Upload, X } from 'lucide-vue-next'
import {
  KUBO_AGENT_PRESET_DEFINITIONS,
  type KuboAgentPresetId
} from '../../core/kubo-agent-presets'
import type {
  KuboCardActivityState,
  KuboShowcaseWorkspace,
  KuboWorkspaceState
} from '../../core/kubo-canvas-types'
import { createShowcaseWorkspace } from '../../core/kubo-showcase'

const props = defineProps<{
  workspace: KuboWorkspaceState
  busy?: boolean
  syncing?: boolean
}>()

const emit = defineEmits<{
  'update:showcase-workspaces': [workspaces: KuboShowcaseWorkspace[]]
  'update:card-activity': [payload: { cardId: string; state: KuboCardActivityState; agentId: string; color: string }]
  'save-template': []
  'load-template': []
  'sync-site': []
  'saved-feedback': [message: string]
}>()

const open = ref(false)
const selectedAgentId = ref<KuboAgentPresetId>('kubor')
const workspaceName = ref('')
const selectedCardId = ref('')
const selectedState = ref<KuboCardActivityState>('attention')

const selectedAgent = computed(() => (
  KUBO_AGENT_PRESET_DEFINITIONS.find((agent) => agent.id === selectedAgentId.value)
  ?? KUBO_AGENT_PRESET_DEFINITIONS[0]
))
const workspaces = computed(() => props.workspace.showcaseWorkspaces ?? [])
const selectedCard = computed(() => props.workspace.cards.find((card) => card.id === selectedCardId.value) ?? null)

function toggleOpen() {
  open.value = !open.value
}

function addWorkspace() {
  if (workspaces.value.length >= 20) {
    emit('saved-feedback', '最多创建 20 个展示 Workspace')
    return
  }
  const workspace = createShowcaseWorkspace(
    props.workspace.cards,
    workspaces.value.length,
    workspaceName.value || selectedAgent.value.name,
    selectedAgent.value.color
  )
  emit('update:showcase-workspaces', [...workspaces.value, workspace])
  workspaceName.value = ''
}

function removeWorkspace(id: string) {
  emit('update:showcase-workspaces', workspaces.value.filter((workspace) => workspace.id !== id))
}

function selectCard(cardId: string) {
  selectedCardId.value = cardId
  const card = props.workspace.cards.find((item) => item.id === cardId)
  selectedState.value = card?.agentState ?? 'attention'
  if (card?.agentId && KUBO_AGENT_PRESET_DEFINITIONS.some((agent) => agent.id === card.agentId)) {
    selectedAgentId.value = card.agentId as KuboAgentPresetId
  }
}

function applyCardState() {
  if (!selectedCardId.value || props.busy) return
  emit('update:card-activity', {
    cardId: selectedCardId.value,
    state: selectedState.value,
    agentId: selectedAgent.value.id,
    color: selectedAgent.value.color
  })
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && open.value) open.value = false
}

window.addEventListener('keydown', handleKeydown)
onBeforeUnmount(() => window.removeEventListener('keydown', handleKeydown))
</script>

<template>
  <div class="fixed bottom-24 left-6 z-50" data-testid="local-showcase-control">
    <Transition
      enter-active-class="transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
      enter-from-class="opacity-0 translate-y-3 scale-95"
      enter-to-class="opacity-100 translate-y-0 scale-100"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="opacity-100 translate-y-0 scale-100"
      leave-to-class="opacity-0 translate-y-2 scale-95"
    >
      <section
        v-if="open"
        class="kubo-glass mb-3 w-[340px] max-w-[calc(100vw-3rem)] rounded-[26px] border border-white/70 p-4 text-zinc-900 shadow-[0_24px_70px_rgba(24,24,27,0.2)] dark:border-white/10 dark:text-zinc-100"
        aria-label="Local showcase controls"
      >
        <header class="mb-4 flex items-center justify-between">
          <div class="flex items-center gap-2">
            <Bug class="h-4 w-4 text-[#8B5CF6]" />
            <div>
              <p class="text-sm font-semibold">Local Showcase</p>
              <p class="text-[10px] text-zinc-500 dark:text-zinc-400">Development only</p>
            </div>
          </div>
          <button type="button" class="flex h-7 w-7 items-center justify-center rounded-full text-zinc-500 hover:bg-white/70 dark:hover:bg-white/10" @click="open = false">
            <X class="h-4 w-4" />
          </button>
        </header>

        <div class="space-y-4">
          <section>
            <div class="mb-2 flex items-center justify-between">
              <h3 class="text-xs font-semibold text-zinc-700 dark:text-zinc-200">Kubor Workspaces</h3>
              <span class="text-[10px] text-zinc-400">{{ workspaces.length }}/20</span>
            </div>
            <div class="mb-2 flex flex-wrap gap-1.5">
              <button
                v-for="agent in KUBO_AGENT_PRESET_DEFINITIONS"
                :key="agent.id"
                type="button"
                class="flex h-7 items-center gap-1.5 rounded-full border px-2 text-[10px] font-medium transition"
                :class="selectedAgentId === agent.id ? 'border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900' : 'border-zinc-900/10 bg-white/60 text-zinc-600 dark:border-white/10 dark:bg-white/5 dark:text-zinc-300'"
                @click="selectedAgentId = agent.id"
              >
                <span class="h-2 w-2 rounded-full" :style="{ backgroundColor: agent.color }"></span>
                {{ agent.name }}
              </button>
            </div>
            <div class="flex gap-1.5">
              <input
                v-model="workspaceName"
                :placeholder="selectedAgent.name"
                class="h-8 min-w-0 flex-1 rounded-xl border border-zinc-900/10 bg-white/70 px-2.5 text-xs outline-none placeholder:text-zinc-400 focus:border-[#8B5CF6]/60 dark:border-white/10 dark:bg-white/5 dark:text-white"
              />
              <button type="button" class="flex h-8 items-center gap-1 rounded-xl bg-[#8B5CF6] px-2.5 text-xs font-semibold text-white transition hover:bg-[#7c3aed]" @click="addWorkspace">
                <Plus class="h-3.5 w-3.5" /> 添加
              </button>
            </div>
            <div v-if="workspaces.length" class="mt-2 space-y-1">
              <div
                v-for="workspace in workspaces"
                :key="workspace.id"
                class="flex items-center gap-2 rounded-xl bg-white/55 px-2 py-1.5 dark:bg-white/5"
              >
                <span class="h-2.5 w-2.5 shrink-0 rounded-full" :style="{ backgroundColor: workspace.color }"></span>
                <span class="min-w-0 flex-1 truncate text-xs font-medium">{{ workspace.name }}</span>
                <button type="button" class="flex h-6 w-6 items-center justify-center rounded-full text-zinc-400 hover:bg-red-500/10 hover:text-red-500" @click="removeWorkspace(workspace.id)">
                  <Trash2 class="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </section>

          <section class="border-t border-zinc-900/8 pt-3 dark:border-white/10">
            <h3 class="mb-2 text-xs font-semibold text-zinc-700 dark:text-zinc-200">Card activity</h3>
            <select
              :value="selectedCardId"
              class="h-8 w-full rounded-xl border border-zinc-900/10 bg-white/70 px-2 text-xs outline-none dark:border-white/10 dark:bg-[#23252b] dark:text-zinc-100"
              @change="selectCard(($event.target as HTMLSelectElement).value)"
            >
              <option value="">选择卡片</option>
              <option v-for="card in workspace.cards" :key="card.id" :value="card.id">{{ card.title }}</option>
            </select>
            <div class="mt-2 grid grid-cols-3 gap-1 rounded-xl bg-white/60 p-1 dark:bg-white/5">
              <button
                v-for="state in ([{ id: 'idle', label: '空闲' }, { id: 'working', label: '操作中' }, { id: 'attention', label: '已完成' }] as const)"
                :key="state.id"
                type="button"
                class="h-7 rounded-lg text-[10px] font-semibold transition"
                :class="selectedState === state.id ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900' : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white'"
                @click="selectedState = state.id"
              >{{ state.label }}</button>
            </div>
            <button
              type="button"
              :disabled="!selectedCard || busy"
              class="mt-2 flex h-8 w-full items-center justify-center gap-1.5 rounded-xl bg-[#02A3FE] text-xs font-semibold text-white transition hover:bg-[#0094eb] disabled:opacity-40"
              @click="applyCardState"
            >
              <Check class="h-3.5 w-3.5" /> 应用状态
            </button>
          </section>

          <section class="grid grid-cols-3 gap-1.5 border-t border-zinc-900/8 pt-3 dark:border-white/10">
            <button type="button" class="flex h-9 flex-col items-center justify-center gap-0.5 rounded-xl bg-white/65 text-[10px] font-medium text-zinc-600 hover:bg-white dark:bg-white/5 dark:text-zinc-300 dark:hover:bg-white/10" @click="emit('save-template')">
              <Save class="h-3.5 w-3.5" /> 保存模板
            </button>
            <button type="button" class="flex h-9 flex-col items-center justify-center gap-0.5 rounded-xl bg-white/65 text-[10px] font-medium text-zinc-600 hover:bg-white dark:bg-white/5 dark:text-zinc-300 dark:hover:bg-white/10" @click="emit('load-template')">
              <Download class="h-3.5 w-3.5" /> 载入模板
            </button>
            <button
              type="button"
              :disabled="syncing"
              class="flex h-9 flex-col items-center justify-center gap-0.5 rounded-xl bg-zinc-900 text-[10px] font-medium text-white transition hover:bg-zinc-800 disabled:opacity-40 dark:bg-white dark:text-zinc-900"
              @click="emit('sync-site')"
            >
              <Upload class="h-3.5 w-3.5" /> {{ syncing ? '同步中' : '同步到站点' }}
            </button>
          </section>
        </div>
      </section>
    </Transition>

    <button
      type="button"
      data-testid="local-showcase-toggle"
      :aria-expanded="open"
      aria-label="Open local showcase controls"
      class="kubo-capsule-glass flex h-12 w-12 items-center justify-center rounded-full text-zinc-800 shadow-[0_14px_34px_rgba(24,24,27,0.18)] transition-transform hover:scale-105 active:scale-95 dark:text-zinc-100"
      @click="toggleOpen"
    >
      <Bug class="h-5 w-5" />
    </button>
  </div>
</template>
