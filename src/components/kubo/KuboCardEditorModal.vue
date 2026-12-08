<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, ImagePlus, Plus, Trash2, X } from 'lucide-vue-next'
import { getGitHubWidgetVariant } from '../../core/kubo-card-presets'
import { optimizeImageFile } from '../../core/image-upload'
import type { GitHubWidgetVariant } from '../../core/kubo-canvas-types'
import {
  createCardId,
  type CanvasCard,
  type TodoItem,
  type ScheduleEntry
} from '../../core/kubo-canvas'

const props = defineProps<{
  card: CanvasCard | null
}>()

const emit = defineEmits<{
  close: []
  save: [card: CanvasCard]
}>()

const { t } = useI18n()

const titleDraft = ref('')
const scheduleDraft = ref<ScheduleEntry[]>([])
const todoNoteDraft = ref('')
const todoItemsDraft = ref<TodoItem[]>([])
const noteTextDraft = ref('')
const linkUrlDraft = ref('')
const imageDataDraft = ref<string | undefined>(undefined)
const summaryDraft = ref('')
const githubVariantDraft = ref<GitHubWidgetVariant>('contributions-small')
const imageInputRef = ref<HTMLInputElement | null>(null)

function syncFromCard(card: CanvasCard | null) {
  if (!card) return
  titleDraft.value = card.title
  scheduleDraft.value = (card.scheduleEntries ?? []).map((e) => ({ ...e }))
  todoNoteDraft.value = card.todoNote ?? ''
  todoItemsDraft.value = (card.todoItems ?? []).map((i) => ({ ...i }))
  noteTextDraft.value = card.noteText ?? ''
  linkUrlDraft.value = card.linkUrl ?? ''
  imageDataDraft.value = card.imageDataUrl
  summaryDraft.value = card.summary ?? ''
  githubVariantDraft.value = card.githubVariant ?? 'contributions-small'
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
    title: t('editor.newCourse'),
    location: ''
  })
}

function removeScheduleRow(id: string) {
  scheduleDraft.value = scheduleDraft.value.filter((e) => e.id !== id)
}

function addGoalRow() {
  todoItemsDraft.value.push({
    id: createCardId('item'),
    text: t('editor.newTodo'),
    done: false
  })
}

function removeGoalRow(id: string) {
  todoItemsDraft.value = todoItemsDraft.value.filter((i) => i.id !== id)
}

async function handleImagePick(files: FileList | null) {
  if (!files || files.length === 0) return
  const file = files[0]
  if (!file || !file.type.startsWith('image/')) return
  imageDataDraft.value = await optimizeImageFile(file)
}

function formatDueAtInput(value?: string | null) {
  if (!value) return ''
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ''
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 16)
}

function updateGoalItemDueAt(item: TodoItem, value: string) {
  item.dueAt = value ? new Date(value).toISOString() : undefined
}

function handleSave() {
  if (!props.card) return
  const now = new Date()
  const updated: CanvasCard = {
    ...props.card,
    title: titleDraft.value.trim() || props.card.title,
    updatedAt: now.toISOString()
  }

  if (props.card.type === 'github') {
    const size = getGitHubWidgetVariant(githubVariantDraft.value)
    updated.githubVariant = githubVariantDraft.value
    updated.width = size.width
    updated.height = size.height
    updated.title = 'GitHub'
  } else if (props.card.type === 'schedule') {
    updated.scheduleEntries = scheduleDraft.value
      .map((entry) => ({
        ...entry,
        title: entry.title.trim() || t('editor.untitledCourse'),
        location: entry.location?.trim() || undefined
      }))
  } else if (props.card.type === 'todo') {
    updated.todoNote = todoNoteDraft.value.trim() || undefined
    updated.todoItems = todoItemsDraft.value
      .filter((item) => item.text.trim().length > 0)
      .map((item) => ({ ...item, text: item.text.trim() }))
  } else if (props.card.type === 'note') {
    updated.noteText = noteTextDraft.value
    updated.summary = summaryDraft.value
  } else if (props.card.type === 'link') {
    updated.linkUrl = linkUrlDraft.value.trim()
    if (updated.linkUrl !== props.card.linkUrl) updated.bookmarkPreview = undefined
    updated.summary = summaryDraft.value
  } else if (props.card.type === 'image') {
    updated.imageDataUrl = imageDataDraft.value
    updated.summary = summaryDraft.value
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
        class="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/25 p-0 backdrop-blur-sm sm:items-center sm:p-6 dark:bg-black/55"
        @click.self="emit('close')"
      >
        <section
          role="dialog"
          aria-modal="true"
          :aria-label="t('editor.dialogLabel')"
          data-testid="card-detail-editor"
          class="flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-[28px] bg-kubo-surface-raised text-zinc-900 shadow-[0_24px_64px_rgba(24,24,27,0.22)] sm:max-w-lg sm:rounded-[28px] dark:bg-kubo-surface dark:text-zinc-100 dark:shadow-[0_28px_72px_rgba(0,0,0,0.6)]"
        >
          <header class="flex items-center justify-between border-b border-zinc-900/8 px-5 py-4 dark:border-white/10">
            <div>
              <p class="text-[11px] font-semibold tracking-wider text-kubo-accent-ink">{{ t('editor.heading') }}</p>
              <h2 class="text-base font-bold text-zinc-950 dark:text-white">{{ card.type === 'github' ? 'GitHub' : card.title }}</h2>
            </div>
            <button
              type="button"
              data-testid="card-editor-close"
              :aria-label="t('editor.close')"
              class="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-900/5 text-zinc-600 hover:bg-zinc-900/10 hover:text-zinc-950 dark:bg-white/10 dark:text-zinc-300 dark:hover:bg-white/15 dark:hover:text-white"
              @click="emit('close')"
            >
              <X class="h-4 w-4" />
            </button>
          </header>

          <div class="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            <label v-if="card.type !== 'github'" class="block space-y-1 text-xs">
              <span class="font-medium text-zinc-500 dark:text-zinc-400">{{ t('editor.title') }}</span>
              <input
                v-model="titleDraft"
                type="text"
                data-testid="card-editor-title-input"
                class="w-full rounded-2xl bg-white px-3.5 py-2.5 text-sm font-semibold text-zinc-900 shadow-2xs focus:outline-none focus:ring-2 focus:ring-kubo-accent/30 dark:bg-kubo-inset dark:text-zinc-100"
              />
            </label>

            <div v-if="card.type === 'github'" class="space-y-2">
              <span class="text-xs font-semibold text-zinc-500 dark:text-zinc-400">{{ t('editor.displayVariant') }}</span>
              <select
                v-model="githubVariantDraft"
                data-testid="github-variant-select"
                class="w-full rounded-2xl bg-white px-3.5 py-2.5 text-sm text-zinc-900 focus:outline-none focus:ring-2 focus:ring-kubo-accent/30 dark:bg-kubo-inset dark:text-zinc-100"
              >
                <option value="contributions-small">{{ t('editor.contributionsSmall') }}</option>
                <option value="contributions-large">{{ t('editor.contributionsLarge') }}</option>
                <option value="pr-count">{{ t('editor.prCount') }}</option>
                <option value="pr-list-medium">{{ t('editor.prListMedium') }}</option>
                <option value="pr-list-large">{{ t('editor.prListLarge') }}</option>
              </select>
            </div>

            <!-- Schedule Entries Editor -->
            <div v-if="card.type === 'schedule'" class="space-y-3">
              <div class="flex items-center justify-between">
                <span class="text-xs font-semibold text-zinc-500 dark:text-zinc-400">{{ t('editor.courseList', { count: scheduleDraft.length }) }}</span>
                <button
                  type="button"
                  data-testid="card-editor-add-schedule"
                  class="inline-flex items-center gap-1 rounded-full bg-kubo-accent/12 px-3 py-1 text-xs font-semibold text-kubo-accent-ink hover:bg-kubo-accent/20"
                  @click="addScheduleRow"
                >
                  <Plus class="h-3.5 w-3.5" /> {{ t('editor.addCourse') }}
                </button>
              </div>

              <div v-if="scheduleDraft.length === 0" class="rounded-2xl bg-white p-4 text-center text-xs text-zinc-400 dark:bg-kubo-inset">
                {{ t('editor.noCourses') }}
              </div>

              <div
                v-for="entry in scheduleDraft"
                :key="entry.id"
                class="space-y-2 rounded-2xl bg-white p-3 shadow-2xs dark:bg-kubo-inset"
              >
                <div class="flex items-center gap-2">
                  <input
                    v-model="entry.title"
                    type="text"
                    :placeholder="t('editor.courseNamePlaceholder')"
                    class="min-w-0 flex-1 rounded-xl bg-kubo-bg px-3 py-1.5 text-xs font-semibold text-zinc-900 focus:outline-none dark:bg-kubo-surface dark:text-zinc-100"
                  />
                  <button
                    type="button"
                    :aria-label="t('editor.removeCourse')"
                    class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-red-500/10 hover:text-red-500"
                    @click="removeScheduleRow(entry.id)"
                  >
                    <Trash2 class="h-3.5 w-3.5" />
                  </button>
                </div>
                <div class="grid grid-cols-3 gap-2">
                  <select
                    v-model.number="entry.dayOfWeek"
                    class="rounded-xl bg-kubo-bg px-2.5 py-1.5 text-xs text-zinc-800 focus:outline-none dark:bg-kubo-surface dark:text-zinc-200"
                  >
                    <option :value="1">{{ t('weekday.1') }}</option>
                    <option :value="2">{{ t('weekday.2') }}</option>
                    <option :value="3">{{ t('weekday.3') }}</option>
                    <option :value="4">{{ t('weekday.4') }}</option>
                    <option :value="5">{{ t('weekday.5') }}</option>
                    <option :value="6">{{ t('weekday.6') }}</option>
                    <option :value="7">{{ t('weekday.7') }}</option>
                  </select>
                  <input
                    v-model="entry.startTime"
                    type="time"
                    class="rounded-xl bg-kubo-bg px-2 py-1.5 font-mono-tabular text-xs text-zinc-800 focus:outline-none dark:bg-kubo-surface dark:text-zinc-200"
                  />
                  <input
                    v-model="entry.endTime"
                    type="time"
                    class="rounded-xl bg-kubo-bg px-2 py-1.5 font-mono-tabular text-xs text-zinc-800 focus:outline-none dark:bg-kubo-surface dark:text-zinc-200"
                  />
                </div>
                <input
                  v-model="entry.location"
                  type="text"
                  :placeholder="t('editor.locationPlaceholder')"
                  class="w-full rounded-xl bg-kubo-bg px-3 py-1.5 text-xs text-zinc-700 placeholder:text-zinc-400 focus:outline-none dark:bg-kubo-surface dark:text-zinc-200"
                />
              </div>
            </div>

            <!-- Goal Items Editor -->
            <div v-else-if="card.type === 'todo'" class="space-y-3">
              <label class="block space-y-1 text-xs">
                <span class="font-medium text-zinc-500 dark:text-zinc-400">{{ t('editor.todoNote') }}</span>
                <input
                  v-model="todoNoteDraft"
                  type="text"
                  :placeholder="t('editor.todoNotePlaceholder')"
                  class="w-full rounded-2xl bg-white px-3.5 py-2 text-xs text-zinc-800 shadow-2xs focus:outline-none dark:bg-kubo-inset dark:text-zinc-200"
                />
              </label>

              <div class="flex items-center justify-between">
                <span class="text-xs font-semibold text-zinc-500 dark:text-zinc-400">{{ t('editor.todoList', { count: todoItemsDraft.length }) }}</span>
                <button
                  type="button"
                  class="inline-flex items-center gap-1 rounded-full bg-kubo-accent/12 px-3 py-1 text-xs font-semibold text-kubo-accent-ink"
                  @click="addGoalRow"
                >
                  <Plus class="h-3.5 w-3.5" /> {{ t('editor.addTodo') }}
                </button>
              </div>

              <div
                v-for="item in todoItemsDraft"
                :key="item.id"
                class="space-y-2 rounded-2xl bg-white p-2.5 shadow-2xs dark:bg-kubo-inset"
              >
                <div class="flex items-center gap-2">
                  <input
                    v-model="item.done"
                    type="checkbox"
                    class="h-4 w-4 accent-kubo-accent"
                  />
                  <input
                    v-model="item.text"
                    type="text"
                    class="min-w-0 flex-1 bg-transparent text-xs text-zinc-900 focus:outline-none dark:text-zinc-100"
                  />
                  <button
                    type="button"
                    :aria-label="t('editor.removeTodo')"
                    class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:text-red-500"
                    @click="removeGoalRow(item.id)"
                  >
                    <Trash2 class="h-3.5 w-3.5" />
                  </button>
                </div>
                <label class="block space-y-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                  <span>{{ t('card.dueAtOptional') }}</span>
                  <input
                    :value="formatDueAtInput(item.dueAt)"
                    type="datetime-local"
                    class="w-full rounded-xl bg-kubo-bg px-2.5 py-1.5 font-mono-tabular text-xs text-zinc-800 focus:outline-none dark:bg-kubo-surface dark:text-zinc-200"
                    @input="updateGoalItemDueAt(item, ($event.target as HTMLInputElement).value)"
                  />
                </label>
              </div>
            </div>

            <div v-else-if="card.type === 'note'" class="space-y-3">
              <label class="block space-y-1 text-xs">
                <span class="font-medium text-zinc-500 dark:text-zinc-400">{{ t('editor.noteBody') }}</span>
                <textarea
                  v-model="noteTextDraft"
                  rows="8"
                  :placeholder="t('editor.notePlaceholder')"
                  class="w-full resize-none rounded-2xl bg-white p-3.5 text-xs leading-relaxed text-zinc-800 shadow-2xs focus:outline-none dark:bg-kubo-inset dark:text-zinc-200"
                ></textarea>
              </label>
            </div>

            <div v-else-if="card.type === 'link'" class="space-y-3">
              <label class="block space-y-1 text-xs">
                <span class="font-medium text-zinc-500 dark:text-zinc-400">{{ t('editor.linkUrl') }}</span>
                <input
                  v-model="linkUrlDraft"
                  type="url"
                  placeholder="https://..."
                  class="w-full rounded-2xl bg-white px-3.5 py-2 text-xs text-zinc-900 shadow-2xs focus:outline-none dark:bg-kubo-inset dark:text-zinc-100"
                />
              </label>
              <label class="block space-y-1 text-xs">
                <span class="font-medium text-zinc-500 dark:text-zinc-400">{{ t('editor.linkDescription') }}</span>
                <textarea
                  v-model="summaryDraft"
                  rows="5"
                  :placeholder="t('editor.linkDescriptionPlaceholder')"
                  class="w-full resize-none rounded-2xl bg-white p-3.5 text-xs leading-relaxed text-zinc-800 shadow-2xs focus:outline-none dark:bg-kubo-inset dark:text-zinc-200"
                ></textarea>
              </label>
            </div>

            <div v-else-if="card.type === 'image'" class="space-y-3">
              <div class="space-y-2">
                <div class="flex items-center justify-between text-xs">
                  <span class="font-medium text-zinc-500 dark:text-zinc-400">{{ t('editor.image') }}</span>
                  <div class="flex gap-2">
                    <button
                      type="button"
                      class="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-medium text-zinc-700 shadow-2xs dark:bg-kubo-inset dark:text-zinc-200"
                      @click="imageInputRef?.click()"
                    >
                      <ImagePlus class="h-3.5 w-3.5" /> {{ imageDataDraft ? t('editor.replaceImage') : t('editor.uploadImage') }}
                    </button>
                    <button
                      v-if="imageDataDraft"
                      type="button"
                      class="rounded-full px-2.5 py-1 text-xs text-red-500 hover:bg-red-500/10"
                      @click="imageDataDraft = undefined"
                    >
                      {{ t('editor.remove') }}
                    </button>
                  </div>
                </div>
                <img
                  v-if="imageDataDraft"
                  :src="imageDataDraft"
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
                <span class="font-medium text-zinc-500 dark:text-zinc-400">{{ t('editor.imageDescription') }}</span>
                <textarea
                  v-model="summaryDraft"
                  rows="5"
                  :placeholder="t('editor.imageDescriptionPlaceholder')"
                  class="w-full resize-none rounded-2xl bg-white p-3.5 text-xs leading-relaxed text-zinc-800 shadow-2xs focus:outline-none dark:bg-kubo-inset dark:text-zinc-200"
                ></textarea>
              </label>
            </div>
          </div>

          <footer class="flex items-center justify-end gap-2 border-t border-zinc-900/8 px-5 py-3.5 dark:border-white/10">
            <button
              type="button"
              class="rounded-full px-4 py-2 text-xs font-medium text-zinc-500 hover:bg-zinc-900/5 dark:text-zinc-400 dark:hover:bg-white/10"
              @click="emit('close')"
            >
              {{ t('editor.cancel') }}
            </button>
            <button
              type="button"
              data-testid="card-editor-save"
              class="inline-flex items-center gap-1.5 rounded-full bg-kubo-accent-solid px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-kubo-accent-hover"
              @click="handleSave"
            >
              <Check class="h-3.5 w-3.5" /> {{ t('editor.save') }}
            </button>
          </footer>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>
