<script setup lang="ts">
import { ref } from 'vue'
import type { AgentMemory, AgentState } from '../../core/agent-types'
import AppButton from '../ui/AppButton.vue'
import Icon from '../icons/Icon.vue'
import { formatTimestamp } from './agent-utils'

const props = defineProps<{ state: AgentState }>()
const emit = defineEmits<{
  'toggle-task': [payload: { id: string; done: boolean }]
  'update-memory': [payload: { id: string; content: string }]
  'delete-memory': [id: string]
  back: []
}>()

const editingMemoryId = ref<string | null>(null)
const memoryDraft = ref('')

function startMemoryEdit(memory: AgentMemory) {
  editingMemoryId.value = memory.id
  memoryDraft.value = memory.content
}

function cancelMemoryEdit() {
  editingMemoryId.value = null
  memoryDraft.value = ''
}

function saveMemory(id: string) {
  const content = memoryDraft.value.trim()
  if (!content) return
  emit('update-memory', { id, content })
  cancelMemoryEdit()
}

function deleteMemory(id: string) {
  if (editingMemoryId.value === id) cancelMemoryEdit()
  emit('delete-memory', id)
}

function goalStatus(status: AgentState['goals'][number]['status']) {
  return status === 'active' ? '进行中' : status === 'paused' ? '已暂停' : '已完成'
}
</script>

<template>
  <section class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3.5 pb-6 pt-4" aria-label="记忆与目标设置">
    <div class="mb-4">
      <AppButton variant="ghost" size="sm" class="-ml-1.5" @click="emit('back')"><Icon name="arrow-left" class="size-4" />返回对话</AppButton>
      <p class="mb-1.5 mt-3 text-[9px] font-bold tracking-[0.13em] text-accent">AGENT SETTINGS</p>
      <h3 class="m-0 text-xl font-semibold tracking-[-0.025em]">记忆与目标</h3>
      <p class="mb-0 mt-2 text-xs leading-relaxed text-muted">在这里查看 Agent 记住了什么，并跟进当前学习目标。</p>
    </div>

    <section class="rounded-xl border border-line bg-canvas p-3.5" aria-labelledby="agent-memories-title">
      <div class="mb-2 flex items-center justify-between gap-2.5">
        <h4 id="agent-memories-title" class="m-0 text-[13px] font-semibold">长期记忆</h4>
        <span class="text-[10px] text-subtle">{{ state.memories.length }} 条</span>
      </div>
      <p class="mb-3 text-[10px] leading-relaxed text-subtle">记忆编辑只在这里进行，对话中只展示回答与任务。</p>
      <ul v-if="state.memories.length > 0" class="m-0 grid list-none gap-2 p-0">
        <li v-for="memory in state.memories" :key="memory.id" class="rounded-[10px] border border-line bg-raised p-3">
          <template v-if="editingMemoryId === memory.id">
            <label class="flex flex-col gap-1.5">
              <span class="text-[11px] font-semibold text-muted">记忆内容</span>
              <textarea v-model="memoryDraft" rows="3" class="min-h-[82px] w-full resize-y rounded-lg border border-line-strong bg-surface p-3 text-base leading-relaxed text-content" />
            </label>
            <div class="mt-2 flex justify-end gap-1.5">
              <AppButton size="sm" variant="primary" :disabled="!memoryDraft.trim()" @click="saveMemory(memory.id)">保存</AppButton>
              <AppButton size="sm" @click="cancelMemoryEdit">取消</AppButton>
            </div>
          </template>
          <template v-else>
            <div class="flex items-center gap-2 text-[9px] text-subtle">
              <span class="text-accent">{{ memory.source === 'user' ? '你补充的' : 'Agent 推测' }}</span>
              <span>{{ memory.confirmed ? '已确认' : '待确认' }}</span>
            </div>
            <p class="mb-2.5 mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-[#d4dce6]">{{ memory.content }}</p>
            <div class="flex justify-end gap-1.5">
              <AppButton size="sm" @click="startMemoryEdit(memory)">编辑</AppButton>
              <AppButton size="sm" variant="danger" :aria-label="`删除记忆 ${memory.content}`" @click="deleteMemory(memory.id)">删除</AppButton>
            </div>
          </template>
        </li>
      </ul>
      <p v-else class="m-0 rounded-[10px] border border-dashed border-line-strong px-3.5 py-5 text-center text-xs leading-relaxed text-muted">还没有长期记忆。你可以直接告诉 Agent 你的目标、偏好或薄弱点。</p>
    </section>

    <section class="mt-3.5 rounded-xl border border-line bg-canvas p-3.5" aria-labelledby="agent-goals-title">
      <div class="mb-2 flex items-center justify-between gap-2.5">
        <h4 id="agent-goals-title" class="m-0 text-[13px] font-semibold">学习目标</h4>
        <span class="text-[10px] text-subtle">{{ state.goals.length }} 个</span>
      </div>
      <ul v-if="state.goals.length > 0" class="m-0 grid list-none gap-2 p-0">
        <li v-for="goal in state.goals" :key="goal.id" class="flex items-start justify-between gap-2.5 rounded-[10px] border border-line bg-raised p-3">
          <strong class="min-w-0 break-words text-xs leading-relaxed">{{ goal.title }}</strong>
          <span class="shrink-0 text-[10px] text-muted">{{ goalStatus(goal.status) }}</span>
        </li>
      </ul>
      <p v-else class="m-0 rounded-[10px] border border-dashed border-line-strong px-3.5 py-5 text-center text-xs leading-relaxed text-muted">还没有学习目标。告诉 Agent 你正在准备什么，它会帮你整理。</p>
    </section>

    <section class="mt-3.5 rounded-xl border border-line bg-canvas p-3.5" aria-labelledby="agent-tasks-title">
      <div class="mb-2 flex items-center justify-between gap-2.5">
        <h4 id="agent-tasks-title" class="m-0 text-[13px] font-semibold">任务清单</h4>
        <span class="text-[10px] text-subtle">{{ state.tasks.length }} 项</span>
      </div>
      <ul v-if="state.tasks.length > 0" class="m-0 grid list-none gap-2 p-0">
        <li v-for="task in state.tasks" :key="task.id" class="rounded-[10px] border border-line bg-raised p-3">
          <label class="flex cursor-pointer items-start gap-2.5" :class="task.status === 'done' && '[&_strong]:text-subtle [&_strong]:line-through'">
            <input type="checkbox" :checked="task.status === 'done'" class="mt-1 size-[19px] shrink-0 accent-[var(--accent)]" @change="emit('toggle-task', { id: task.id, done: ($event.target as HTMLInputElement).checked })" />
            <span class="flex min-w-0 flex-col gap-1">
              <strong class="break-words text-xs leading-relaxed">{{ task.title }}</strong>
              <small v-if="task.dueAt" class="text-[10px] text-subtle">截止 {{ formatTimestamp(task.dueAt) }}</small>
            </span>
          </label>
        </li>
      </ul>
      <p v-else class="m-0 rounded-[10px] border border-dashed border-line-strong px-3.5 py-5 text-center text-xs leading-relaxed text-muted">暂无任务。对话中确认的下一步会出现在这里。</p>
    </section>
  </section>
</template>
