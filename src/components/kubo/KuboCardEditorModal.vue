<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Check, ImagePlus, Plus, Trash2, X } from 'lucide-vue-next'
import {
  applyCardSizePreset,
  CARD_SIZE_PRESETS,
  createCardId,
  resolveCardSizePresetId,
  type CanvasCard,
  type CardSizePresetId,
  type GoalChecklistItem,
  type ScheduleEntry
} from '../../core/kubo-canvas'

const props = defineProps<{
  card: CanvasCard | null
}>()

const emit = defineEmits<{
  close: []
  save: [card: CanvasCard]
}>()

const sizePresetDraft = ref<CardSizePresetId>('sm')
const titleDraft = ref('')
const scheduleDraft = ref<ScheduleEntry[]>([])
const goalTargetDraft = ref('')
const goalItemsDraft = ref<GoalChecklistItem[]>([])
const materialKindDraft = ref<'link' | 'image' | 'note'>('note')
const materialUrlDraft = ref('')
const materialImageDraft = ref<string | undefined>(undefined)
const materialSummaryDraft = ref('')
const agentBodyDraft = ref('')
const sourceUrlDraft = ref('')
const imageInputRef = ref<HTMLInputElement | null>(null)

function syncFromCard(card: CanvasCard | null) {
  if (!card) return
  sizePresetDraft.value = resolveCardSizePresetId(card)
  titleDraft.value = card.title
  scheduleDraft.value = (card.scheduleEntries ?? []).map((e) => ({ ...e }))
  goalTargetDraft.value = card.goalTarget ?? ''
  goalItemsDraft.value = (card.goalItems ?? []).map((i) => ({ ...i }))
  materialKindDraft.value = card.material?.kind ?? 'note'
  materialUrlDraft.value = card.material?.url ?? ''
  materialImageDraft.value = card.material?.imageDataUrl
  materialSummaryDraft.value = card.material?.summary ?? ''
  agentBodyDraft.value = card.agentBody ?? ''
  sourceUrlDraft.value = card.sourceUrl ?? ''
}

watch(() => props.card, (next) => {
  syncFromCard(next)
}, { immediate: true })

function addScheduleRow() {
  scheduleDraft.value.push({
    id: createCardId('cls'),
    dayOfWeek: 1,
    startTime: '09:00',
    endTime: '10:30',
    title: '新课程',
    location: ''
  })
}

function removeScheduleRow(id: string) {
  scheduleDraft.value = scheduleDraft.value.filter((e) => e.id !== id)
}

function addGoalRow() {
  goalItemsDraft.value.push({
    id: createCardId('item'),
    text: '新的学习步骤',
    done: false
  })
}

function removeGoalRow(id: string) {
  goalItemsDraft.value = goalItemsDraft.value.filter((i) => i.id !== id)
}

function handleImagePick(files: FileList | null) {
  if (!files || files.length === 0) return
  const file = files[0]
  if (!file || !file.type.startsWith('image/')) return
  const reader = new FileReader()
  reader.onload = () => {
    const res = typeof reader.result === 'string' ? reader.result : undefined
    if (res) {
      materialImageDraft.value = res
      materialKindDraft.value = 'image'
    }
  }
  reader.readAsDataURL(file)
}

function handleSave() {
  if (!props.card) return
  const now = new Date()
  const sized = applyCardSizePreset(props.card, sizePresetDraft.value, now)
  const updated: CanvasCard = {
    ...sized,
    title: titleDraft.value.trim() || props.card.title,
    updatedAt: now.toISOString()
  }

  if (props.card.type === 'schedule') {
    updated.scheduleEntries = scheduleDraft.value
      .map((entry) => ({
        ...entry,
        title: entry.title.trim() || '未命名课程',
        location: entry.location?.trim() || undefined
      }))
  } else if (props.card.type === 'goal') {
    updated.goalTarget = goalTargetDraft.value.trim() || undefined
    updated.goalItems = goalItemsDraft.value
      .filter((item) => item.text.trim().length > 0)
      .map((item) => ({ ...item, text: item.text.trim() }))
  } else if (props.card.type === 'material') {
    const cleanUrl = materialUrlDraft.value.trim()
    updated.material = {
      ...(props.card.material ?? { kind: materialKindDraft.value }),
      kind: materialImageDraft.value ? 'image' : cleanUrl ? 'link' : 'note',
      url: cleanUrl || undefined,
      imageDataUrl: materialImageDraft.value,
      summary: materialSummaryDraft.value
    }
  } else if (props.card.type === 'agent-update') {
    updated.agentBody = agentBodyDraft.value
    updated.sourceUrl = sourceUrlDraft.value.trim() || undefined
  }

  emit('save', updated)
}

function handleEscape(event: KeyboardEvent) {
  if (props.card && event.key === 'Escape' && !event.isComposing) {
    emit('close')
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleEscape)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleEscape)
})
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition duration-240 ease-[cubic-bezier(0.22,1,0.36,1)]"
      enter-from-class="opacity-0 scale-[0.97]"
      enter-to-class="opacity-100 scale-100"
      leave-active-class="transition duration-160 ease-in"
      leave-from-class="opacity-100 scale-100"
      leave-to-class="opacity-0 scale-[0.97]"
    >
      <div
        v-if="card"
        class="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/25 p-0 backdrop-blur-xs sm:items-center sm:p-6 dark:bg-black/55"
        @click.self="emit('close')"
      >
        <section
          role="dialog"
          aria-modal="true"
          aria-label="编辑卡片详情"
          data-testid="card-detail-editor"
          class="flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-[28px] bg-[#f8f8f6] text-zinc-900 shadow-[0_24px_64px_rgba(24,24,27,0.22)] sm:max-w-lg sm:rounded-[28px] dark:bg-[#1b1c20] dark:text-zinc-100 dark:shadow-[0_28px_72px_rgba(0,0,0,0.6)]"
        >
          <header class="flex items-center justify-between border-b border-zinc-900/8 px-5 py-4 dark:border-white/10">
            <div>
              <p class="text-[11px] font-semibold tracking-wider text-[#02A3FE]">CARD DETAILS</p>
              <h2 class="text-base font-bold text-zinc-950 dark:text-white">编辑卡片内容</h2>
            </div>
            <button
              type="button"
              data-testid="card-editor-close"
              aria-label="关闭编辑"
              class="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-900/5 text-zinc-600 hover:bg-zinc-900/10 hover:text-zinc-950 dark:bg-white/10 dark:text-zinc-300 dark:hover:bg-white/15 dark:hover:text-white"
              @click="emit('close')"
            >
              <X class="h-4 w-4" />
            </button>
          </header>

          <div class="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            <div class="space-y-1.5 text-xs">
              <span class="font-medium text-zinc-500 dark:text-zinc-400">卡片尺寸</span>
              <div class="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                <button
                  v-for="preset in CARD_SIZE_PRESETS"
                  :key="preset.id"
                  type="button"
                  :data-testid="`editor-size-${preset.id}`"
                  class="rounded-xl px-2 py-1.5 text-[11px] font-medium transition"
                  :class="sizePresetDraft === preset.id
                    ? 'bg-[#02A3FE] text-white shadow-2xs'
                    : 'bg-white text-zinc-600 hover:text-zinc-950 dark:bg-[#27282e] dark:text-zinc-300 dark:hover:text-white'"
                  @click="sizePresetDraft = preset.id"
                >
                  {{ preset.label.split(' ')[0] }}
                </button>
              </div>
            </div>

            <label class="block space-y-1 text-xs">
              <span class="font-medium text-zinc-500 dark:text-zinc-400">卡片标题</span>
              <input
                v-model="titleDraft"
                type="text"
                data-testid="card-editor-title-input"
                class="w-full rounded-2xl bg-white px-3.5 py-2.5 text-sm font-semibold text-zinc-900 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#02A3FE]/30 dark:bg-[#27282e] dark:text-zinc-100"
              />
            </label>

            <!-- Schedule Entries Editor -->
            <div v-if="card.type === 'schedule'" class="space-y-3">
              <div class="flex items-center justify-between">
                <span class="text-xs font-semibold text-zinc-500 dark:text-zinc-400">课程列表（{{ scheduleDraft.length }}）</span>
                <button
                  type="button"
                  data-testid="card-editor-add-schedule"
                  class="inline-flex items-center gap-1 rounded-full bg-[#02A3FE]/12 px-3 py-1 text-xs font-semibold text-[#02A3FE] hover:bg-[#02A3FE]/20"
                  @click="addScheduleRow"
                >
                  <Plus class="h-3.5 w-3.5" /> 添加课程
                </button>
              </div>

              <div v-if="scheduleDraft.length === 0" class="rounded-2xl bg-white p-4 text-center text-xs text-zinc-400 dark:bg-[#27282e]">
                暂无课程，点击右上角添加。
              </div>

              <div
                v-for="entry in scheduleDraft"
                :key="entry.id"
                class="space-y-2 rounded-2xl bg-white p-3 shadow-2xs dark:bg-[#27282e]"
              >
                <div class="flex items-center gap-2">
                  <input
                    v-model="entry.title"
                    type="text"
                    placeholder="课程名称"
                    class="min-w-0 flex-1 rounded-xl bg-[#f5f5f2] px-3 py-1.5 text-xs font-semibold text-zinc-900 focus:outline-none dark:bg-[#1b1c20] dark:text-zinc-100"
                  />
                  <button
                    type="button"
                    aria-label="删除该课程"
                    class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-red-500/10 hover:text-red-500"
                    @click="removeScheduleRow(entry.id)"
                  >
                    <Trash2 class="h-3.5 w-3.5" />
                  </button>
                </div>
                <div class="grid grid-cols-3 gap-2">
                  <select
                    v-model.number="entry.dayOfWeek"
                    class="rounded-xl bg-[#f5f5f2] px-2.5 py-1.5 text-xs text-zinc-800 focus:outline-none dark:bg-[#1b1c20] dark:text-zinc-200"
                  >
                    <option :value="1">周一</option>
                    <option :value="2">周二</option>
                    <option :value="3">周三</option>
                    <option :value="4">周四</option>
                    <option :value="5">周五</option>
                    <option :value="6">周六</option>
                    <option :value="7">周日</option>
                  </select>
                  <input
                    v-model="entry.startTime"
                    type="time"
                    class="rounded-xl bg-[#f5f5f2] px-2 py-1.5 font-mono-tabular text-xs text-zinc-800 focus:outline-none dark:bg-[#1b1c20] dark:text-zinc-200"
                  />
                  <input
                    v-model="entry.endTime"
                    type="time"
                    class="rounded-xl bg-[#f5f5f2] px-2 py-1.5 font-mono-tabular text-xs text-zinc-800 focus:outline-none dark:bg-[#1b1c20] dark:text-zinc-200"
                  />
                </div>
                <input
                  v-model="entry.location"
                  type="text"
                  placeholder="地点 / 教室（可选）"
                  class="w-full rounded-xl bg-[#f5f5f2] px-3 py-1.5 text-xs text-zinc-700 placeholder:text-zinc-400 focus:outline-none dark:bg-[#1b1c20] dark:text-zinc-200"
                />
              </div>
            </div>

            <!-- Goal Items Editor -->
            <div v-else-if="card.type === 'goal'" class="space-y-3">
              <label class="block space-y-1 text-xs">
                <span class="font-medium text-zinc-500 dark:text-zinc-400">目标备注 / 截止说明</span>
                <input
                  v-model="goalTargetDraft"
                  type="text"
                  placeholder="例如：本周五前完成 3 章精读"
                  class="w-full rounded-2xl bg-white px-3.5 py-2 text-xs text-zinc-800 shadow-2xs focus:outline-none dark:bg-[#27282e] dark:text-zinc-200"
                />
              </label>

              <div class="flex items-center justify-between">
                <span class="text-xs font-semibold text-zinc-500 dark:text-zinc-400">拆分步骤（{{ goalItemsDraft.length }}）</span>
                <button
                  type="button"
                  class="inline-flex items-center gap-1 rounded-full bg-[#02A3FE]/12 px-3 py-1 text-xs font-semibold text-[#02A3FE]"
                  @click="addGoalRow"
                >
                  <Plus class="h-3.5 w-3.5" /> 添加步骤
                </button>
              </div>

              <div
                v-for="item in goalItemsDraft"
                :key="item.id"
                class="flex items-center gap-2 rounded-2xl bg-white p-2.5 shadow-2xs dark:bg-[#27282e]"
              >
                <input
                  v-model="item.done"
                  type="checkbox"
                  class="h-4 w-4 accent-[#02A3FE]"
                />
                <input
                  v-model="item.text"
                  type="text"
                  class="min-w-0 flex-1 bg-transparent text-xs text-zinc-900 focus:outline-none dark:text-zinc-100"
                />
                <button
                  type="button"
                  aria-label="删除步骤"
                  class="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 hover:text-red-500"
                  @click="removeGoalRow(item.id)"
                >
                  <Trash2 class="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <!-- Material Editor -->
            <div v-else-if="card.type === 'material'" class="space-y-3">
              <label class="block space-y-1 text-xs">
                <span class="font-medium text-zinc-500 dark:text-zinc-400">关联链接（可选）</span>
                <input
                  v-model="materialUrlDraft"
                  type="url"
                  placeholder="https://..."
                  class="w-full rounded-2xl bg-white px-3.5 py-2 text-xs text-zinc-900 shadow-2xs focus:outline-none dark:bg-[#27282e] dark:text-zinc-100"
                />
              </label>

              <div class="space-y-2">
                <div class="flex items-center justify-between text-xs">
                  <span class="font-medium text-zinc-500 dark:text-zinc-400">图片附件</span>
                  <div class="flex gap-2">
                    <button
                      type="button"
                      class="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-medium text-zinc-700 shadow-2xs dark:bg-[#27282e] dark:text-zinc-200"
                      @click="imageInputRef?.click()"
                    >
                      <ImagePlus class="h-3.5 w-3.5" /> {{ materialImageDraft ? '更换图片' : '上传图片' }}
                    </button>
                    <button
                      v-if="materialImageDraft"
                      type="button"
                      class="rounded-full px-2.5 py-1 text-xs text-red-500 hover:bg-red-500/10"
                      @click="materialImageDraft = undefined"
                    >
                      移除
                    </button>
                  </div>
                </div>
                <img
                  v-if="materialImageDraft"
                  :src="materialImageDraft"
                  :alt="titleDraft"
                  class="max-h-44 w-full rounded-2xl object-cover"
                />
                <input
                  ref="imageInputRef"
                  type="file"
                  accept="image/*"
                  class="hidden"
                  @change="handleImagePick(($event.target as HTMLInputElement).files)"
                />
              </div>

              <label class="block space-y-1 text-xs">
                <span class="font-medium text-zinc-500 dark:text-zinc-400">摘要 / 笔记正文</span>
                <textarea
                  v-model="materialSummaryDraft"
                  rows="5"
                  placeholder="写下重点、笔记或待办…"
                  class="w-full resize-none rounded-2xl bg-white p-3.5 text-xs leading-relaxed text-zinc-800 shadow-2xs focus:outline-none dark:bg-[#27282e] dark:text-zinc-200"
                ></textarea>
              </label>
            </div>

            <!-- Agent Update Editor -->
            <div v-else-if="card.type === 'agent-update'" class="space-y-3">
              <label class="block space-y-1 text-xs">
                <span class="font-medium text-zinc-500 dark:text-zinc-400">内容正文</span>
                <textarea
                  v-model="agentBodyDraft"
                  rows="5"
                  class="w-full resize-none rounded-2xl bg-white p-3.5 text-xs leading-relaxed text-zinc-800 shadow-2xs focus:outline-none dark:bg-[#27282e] dark:text-zinc-200"
                ></textarea>
              </label>
              <label class="block space-y-1 text-xs">
                <span class="font-medium text-zinc-500 dark:text-zinc-400">来源链接（可选）</span>
                <input
                  v-model="sourceUrlDraft"
                  type="url"
                  placeholder="https://..."
                  class="w-full rounded-2xl bg-white px-3.5 py-2 text-xs text-zinc-900 shadow-2xs focus:outline-none dark:bg-[#27282e] dark:text-zinc-100"
                />
              </label>
            </div>

            <!-- Clock-Course Editor Hint -->
            <div v-else class="rounded-2xl bg-white p-4 text-xs leading-relaxed text-zinc-500 dark:bg-[#27282e] dark:text-zinc-400">
              当前课程时钟会自动读取画布上所有「课表卡片」的数据并实时显示进行中/下一节课；如需调整课程安排，请点击编辑你的课表卡片。
            </div>
          </div>

          <footer class="flex items-center justify-end gap-2 border-t border-zinc-900/8 px-5 py-3.5 dark:border-white/10">
            <button
              type="button"
              class="rounded-full px-4 py-2 text-xs font-medium text-zinc-500 hover:bg-zinc-900/5 dark:text-zinc-400 dark:hover:bg-white/10"
              @click="emit('close')"
            >
              取消
            </button>
            <button
              type="button"
              data-testid="card-editor-save"
              class="inline-flex items-center gap-1.5 rounded-full bg-[#02A3FE] px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#0091e4]"
              @click="handleSave"
            >
              <Check class="h-3.5 w-3.5" /> 保存内容
            </button>
          </footer>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>
