<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { Check, ImagePlus, Plus, Trash2, X } from 'lucide-vue-next'
import {
  applyWidgetPreset,
  createId,
  resolveWidgetPreset,
  WIDGET_SIZE_PRESETS,
  type ExamEntry,
  type GoalItem,
  type ScheduleEntry,
  type TodoItem,
  type Widget,
  type WidgetSizePreset
} from '../../core/kubo-canvas'
import { t } from '../../core/i18n'

const props = defineProps<{ widget: Widget | null }>()
const emit = defineEmits<{ close: []; save: [widget: Widget] }>()

const presetDraft = ref<WidgetSizePreset['id']>('sm')
const titleDraft = ref('')
const scheduleDraft = ref<ScheduleEntry[]>([])
const goalTargetDraft = ref('')
const goalDraft = ref<GoalItem[]>([])
const todoDraft = ref<TodoItem[]>([])
const examDraft = ref<ExamEntry[]>([])
const noteDraft = ref('')
const linkDraft = ref('')
const linkSummaryDraft = ref('')
const imageDraft = ref('')
const imageSummaryDraft = ref('')
const documentNameDraft = ref('')
const documentTextDraft = ref('')
const documentSummaryDraft = ref('')
const decorativeDraft = ref('ocean-wave')
const timeModeDraft = ref<'clock' | 'countdown'>('clock')
const timeTargetDraft = ref('')
const imageInputRef = ref<HTMLInputElement | null>(null)

function sync(widget: Widget | null) {
  if (!widget) return
  presetDraft.value = resolveWidgetPreset(widget).id
  titleDraft.value = widget.title
  scheduleDraft.value = widget.type === 'timetable' ? widget.content.entries.map((entry) => ({ ...entry })) : []
  goalTargetDraft.value = widget.type === 'learning_goals' ? widget.content.target ?? '' : ''
  goalDraft.value = widget.type === 'learning_goals' ? widget.content.items.map((item) => ({ ...item })) : []
  todoDraft.value = widget.type === 'todo' ? widget.content.items.map((item) => ({ ...item })) : []
  examDraft.value = widget.type === 'exams' ? widget.content.entries.map((entry) => ({ ...entry })) : []
  noteDraft.value = widget.type === 'note' ? widget.content.text : ''
  linkDraft.value = widget.type === 'link_material' ? widget.content.url : ''
  linkSummaryDraft.value = widget.type === 'link_material' ? widget.content.summary ?? '' : ''
  imageDraft.value = widget.type === 'image_material' ? widget.content.imageDataUrl : ''
  imageSummaryDraft.value = widget.type === 'image_material' ? widget.content.summary ?? '' : ''
  documentNameDraft.value = widget.type === 'document_material' ? widget.content.fileName : ''
  documentTextDraft.value = widget.type === 'document_material' ? widget.content.text ?? '' : ''
  documentSummaryDraft.value = widget.type === 'document_material' ? widget.content.summary ?? '' : ''
  decorativeDraft.value = widget.type === 'decorative' ? widget.content.preset : 'ocean-wave'
  timeModeDraft.value = widget.type === 'time' ? widget.content.mode ?? 'clock' : 'clock'
  timeTargetDraft.value = widget.type === 'time' ? widget.content.countdownTarget ?? '' : ''
}
watch(() => props.widget, sync, { immediate: true })

function addScheduleRow() {
  scheduleDraft.value.push({ id: createId('class'), dayOfWeek: 1, startTime: '09:00', endTime: '10:30', title: '', location: '' })
}
function addGoalRow() { goalDraft.value.push({ id: createId('goal'), text: '', done: false }) }
function addTodoRow() { todoDraft.value.push({ id: createId('todo'), text: '', done: false, dueAt: null }) }
function addExamRow() { examDraft.value.push({ id: createId('exam'), title: '', date: new Date().toISOString(), location: '', notes: '' }) }
function handleImagePick(files: FileList | null) {
  const file = files?.[0]
  if (!file || !file.type.startsWith('image/')) return
  const reader = new FileReader()
  reader.onload = () => { if (typeof reader.result === 'string') imageDraft.value = reader.result }
  reader.readAsDataURL(file)
}
function save() {
  if (!props.widget) return
  const now = new Date()
  const base = applyWidgetPreset({ ...props.widget, title: titleDraft.value.trim() || props.widget.title }, presetDraft.value, now)
  let widget: Widget = base
  if (base.type === 'timetable') widget = { ...base, content: { entries: scheduleDraft.value.filter((entry) => entry.title.trim()).map((entry) => ({ ...entry, title: entry.title.trim() })) } }
  else if (base.type === 'learning_goals') widget = { ...base, content: { target: goalTargetDraft.value.trim() || undefined, items: goalDraft.value.filter((item) => item.text.trim()).map((item) => ({ ...item, text: item.text.trim() })) } }
  else if (base.type === 'todo') widget = { ...base, content: { items: todoDraft.value.filter((item) => item.text.trim()).map((item) => ({ ...item, text: item.text.trim() })) } }
  else if (base.type === 'exams') widget = { ...base, content: { entries: examDraft.value.filter((entry) => entry.title.trim()).map((entry) => ({ ...entry, title: entry.title.trim() })) } }
  else if (base.type === 'note') widget = { ...base, content: { text: noteDraft.value } }
  else if (base.type === 'link_material') widget = { ...base, content: { url: linkDraft.value.trim(), summary: linkSummaryDraft.value } }
  else if (base.type === 'image_material') widget = { ...base, content: { imageDataUrl: imageDraft.value, summary: imageSummaryDraft.value } }
  else if (base.type === 'document_material') widget = { ...base, content: { fileName: documentNameDraft.value.trim() || 'Document', text: documentTextDraft.value, summary: documentSummaryDraft.value } }
  else if (base.type === 'decorative') widget = { ...base, content: { preset: decorativeDraft.value } }
  else if (base.type === 'time') widget = { ...base, content: { mode: timeModeDraft.value, ...(timeTargetDraft.value ? { countdownTarget: new Date(timeTargetDraft.value).toISOString() } : {}) } }
  emit('save', { ...widget, updatedAt: now.toISOString() })
}
function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && props.widget) emit('close')
}
if (typeof window !== 'undefined') window.addEventListener('keydown', handleKeydown)
onBeforeUnmount(() => { if (typeof window !== 'undefined') window.removeEventListener('keydown', handleKeydown) })
</script>

<template>
  <Teleport to="body">
    <Transition enter-active-class="transition duration-200" enter-from-class="opacity-0 scale-95" leave-active-class="transition duration-150" leave-to-class="opacity-0 scale-95">
      <div v-if="widget" class="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/25 p-0 backdrop-blur-xs sm:items-center sm:p-6 dark:bg-black/55" @click.self="emit('close')">
        <section role="dialog" aria-modal="true" :aria-label="t('common.edit')" data-testid="widget-detail-editor" class="flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-[28px] bg-[#f8f8f6] text-zinc-900 shadow-2xl sm:max-w-lg sm:rounded-[28px] dark:bg-[#1b1c20] dark:text-zinc-100">
          <header class="flex items-center justify-between border-b border-zinc-900/8 px-5 py-4 dark:border-white/10">
            <div><p class="text-[11px] font-semibold tracking-wider text-[#02A3FE]">WIDGET DETAILS</p><h2 class="text-base font-bold">{{ t('common.edit') }}</h2></div>
            <button type="button" :aria-label="t('common.close')" class="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-900/5 dark:bg-white/10" @click="emit('close')"><X class="h-4 w-4" /></button>
          </header>
          <div class="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            <div class="space-y-1.5 text-xs">
              <span class="font-medium text-zinc-500">{{ t('settings.canvas') }}</span>
              <div class="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                <button v-for="preset in WIDGET_SIZE_PRESETS" :key="preset.id" type="button" :data-testid="`editor-size-${preset.id}`" class="rounded-xl px-2 py-1.5 text-[11px] font-medium" :class="presetDraft === preset.id ? 'bg-[#02A3FE] text-white' : 'bg-white text-zinc-600 dark:bg-[#27282e] dark:text-zinc-300'" @click="presetDraft = preset.id">{{ preset.label }}</button>
              </div>
            </div>
            <label class="block space-y-1 text-xs"><span class="font-medium text-zinc-500">{{ widget.title }}</span><input v-model="titleDraft" type="text" data-testid="widget-editor-title" class="w-full rounded-2xl bg-white px-3.5 py-2.5 text-sm font-semibold dark:bg-[#27282e]" /></label>

            <section v-if="widget.type === 'timetable'" class="space-y-2">
              <div v-for="entry in scheduleDraft" :key="entry.id" class="space-y-2 rounded-2xl bg-white p-3 dark:bg-[#27282e]">
                <div class="grid grid-cols-3 gap-2">
                  <select v-model.number="entry.dayOfWeek" class="rounded-lg bg-zinc-50 px-2 py-1 text-xs dark:bg-[#1b1c20]"><option v-for="day in 7" :key="day" :value="day">{{ weekdayLabel(day) }}</option></select>
                  <input v-model="entry.startTime" type="time" class="rounded-lg bg-zinc-50 px-2 py-1 text-xs dark:bg-[#1b1c20]" />
                  <input v-model="entry.endTime" type="time" class="rounded-lg bg-zinc-50 px-2 py-1 text-xs dark:bg-[#1b1c20]" />
                </div>
                <input v-model="entry.title" type="text" :placeholder="t('widget.classTitle')" class="w-full rounded-lg bg-zinc-50 px-2.5 py-1.5 text-xs dark:bg-[#1b1c20]" />
                <div class="flex gap-2"><input v-model="entry.location" type="text" :placeholder="t('widget.location')" class="min-w-0 flex-1 rounded-lg bg-zinc-50 px-2.5 py-1.5 text-xs dark:bg-[#1b1c20]" /><button type="button" :aria-label="t('common.delete')" @click="scheduleDraft = scheduleDraft.filter((item) => item.id !== entry.id)"><Trash2 class="h-4 w-4 text-zinc-400" /></button></div>
              </div>
              <button type="button" class="inline-flex items-center gap-1 text-xs font-medium text-[#02A3FE]" @click="addScheduleRow"><Plus class="h-3.5 w-3.5" />{{ t('widget.addClass') }}</button>
            </section>

            <section v-else-if="widget.type === 'learning_goals'" class="space-y-2">
              <input v-model="goalTargetDraft" type="text" :placeholder="t('widget.learning_goals')" class="w-full rounded-xl bg-white px-3 py-2 text-xs dark:bg-[#27282e]" />
              <div v-for="item in goalDraft" :key="item.id" class="flex items-center gap-2 rounded-xl bg-white p-2 dark:bg-[#27282e]"><input v-model="item.text" type="text" class="min-w-0 flex-1 bg-transparent text-xs" /><input v-model="item.done" type="checkbox" /><button type="button" @click="goalDraft = goalDraft.filter((entry) => entry.id !== item.id)"><Trash2 class="h-4 w-4 text-zinc-400" /></button></div>
              <button type="button" class="inline-flex items-center gap-1 text-xs font-medium text-[#02A3FE]" @click="addGoalRow"><Plus class="h-3.5 w-3.5" />{{ t('widget.addStep') }}</button>
            </section>

            <section v-else-if="widget.type === 'todo'" class="space-y-2">
              <div v-for="item in todoDraft" :key="item.id" class="flex items-center gap-2 rounded-xl bg-white p-2 dark:bg-[#27282e]"><input v-model="item.text" type="text" class="min-w-0 flex-1 bg-transparent text-xs" /><input v-model="item.done" type="checkbox" /><input v-model="item.dueAt" type="date" class="w-32 bg-transparent text-xs" /><button type="button" @click="todoDraft = todoDraft.filter((entry) => entry.id !== item.id)"><Trash2 class="h-4 w-4 text-zinc-400" /></button></div>
              <button type="button" class="inline-flex items-center gap-1 text-xs font-medium text-[#02A3FE]" @click="addTodoRow"><Plus class="h-3.5 w-3.5" />{{ t('widget.addItem') }}</button>
            </section>

            <section v-else-if="widget.type === 'exams'" class="space-y-2">
              <div v-for="entry in examDraft" :key="entry.id" class="space-y-2 rounded-xl bg-white p-3 dark:bg-[#27282e]"><input v-model="entry.title" type="text" :placeholder="t('widget.exams')" class="w-full bg-transparent text-xs" /><div class="grid grid-cols-2 gap-2"><input v-model="entry.date" type="datetime-local" class="rounded-lg bg-zinc-50 px-2 py-1 text-xs dark:bg-[#1b1c20]" /><input v-model="entry.location" type="text" :placeholder="t('widget.location')" class="rounded-lg bg-zinc-50 px-2 py-1 text-xs dark:bg-[#1b1c20]" /></div><textarea v-model="entry.notes" rows="2" class="w-full rounded-lg bg-zinc-50 p-2 text-xs dark:bg-[#1b1c20]"></textarea><button type="button" @click="examDraft = examDraft.filter((item) => item.id !== entry.id)"><Trash2 class="h-4 w-4 text-zinc-400" /></button></div>
              <button type="button" class="inline-flex items-center gap-1 text-xs font-medium text-[#02A3FE]" @click="addExamRow"><Plus class="h-3.5 w-3.5" />{{ t('common.add') }}</button>
            </section>

            <textarea v-else-if="widget.type === 'note'" v-model="noteDraft" rows="10" class="w-full rounded-2xl bg-white p-3 text-sm leading-relaxed dark:bg-[#27282e]"></textarea>
            <div v-else-if="widget.type === 'link_material'" class="space-y-2"><input v-model="linkDraft" type="url" :placeholder="t('canvas.linkPlaceholder')" class="w-full rounded-xl bg-white px-3 py-2 text-xs dark:bg-[#27282e]" /><textarea v-model="linkSummaryDraft" rows="6" class="w-full rounded-2xl bg-white p-3 text-sm dark:bg-[#27282e]"></textarea></div>
            <div v-else-if="widget.type === 'image_material'" class="space-y-2"><img v-if="imageDraft" :src="imageDraft" alt="" class="max-h-64 w-full rounded-2xl object-cover" /><input ref="imageInputRef" type="file" accept="image/*" class="hidden" @change="handleImagePick(($event.target as HTMLInputElement).files)" /><button type="button" class="inline-flex items-center gap-1 text-xs font-medium text-[#02A3FE]" @click="imageInputRef?.click()"><ImagePlus class="h-4 w-4" />{{ t('chat.addImage') }}</button><textarea v-model="imageSummaryDraft" rows="5" class="w-full rounded-2xl bg-white p-3 text-sm dark:bg-[#27282e]"></textarea></div>
            <div v-else-if="widget.type === 'document_material'" class="space-y-2"><input v-model="documentNameDraft" type="text" class="w-full rounded-xl bg-white px-3 py-2 text-xs dark:bg-[#27282e]" /><textarea v-model="documentTextDraft" rows="10" class="w-full rounded-2xl bg-white p-3 text-sm dark:bg-[#27282e]"></textarea><textarea v-model="documentSummaryDraft" rows="4" class="w-full rounded-2xl bg-white p-3 text-sm dark:bg-[#27282e]"></textarea></div>
            <section v-else-if="widget.type === 'time'" class="space-y-2">
              <label class="block space-y-1 text-xs"><span class="font-medium text-zinc-500">Mode</span><select v-model="timeModeDraft" class="w-full rounded-xl bg-white px-3 py-2 text-xs dark:bg-[#27282e]"><option value="clock">Clock</option><option value="countdown">Countdown</option></select></label>
              <label v-if="timeModeDraft === 'countdown'" class="block space-y-1 text-xs"><span class="font-medium text-zinc-500">Target</span><input v-model="timeTargetDraft" type="datetime-local" class="w-full rounded-xl bg-white px-3 py-2 text-xs dark:bg-[#27282e]" /></label>
            </section>
            <select v-else-if="widget.type === 'decorative'" v-model="decorativeDraft" class="w-full rounded-xl bg-white px-3 py-2 text-xs dark:bg-[#27282e]"><option value="ocean-wave">Ocean wave</option><option value="dots">Dots</option><option value="gradient">Gradient</option><option value="rolling-cubes">Rolling Cubes</option></select>
            <div v-else class="rounded-2xl bg-white p-4 text-xs text-zinc-500 dark:bg-[#27282e]">{{ t('widget.empty') }}</div>
          </div>
          <footer class="flex items-center justify-end gap-2 border-t border-zinc-900/8 px-5 py-4 dark:border-white/10"><button type="button" class="rounded-xl px-4 py-2 text-xs font-medium text-zinc-500" @click="emit('close')">{{ t('common.cancel') }}</button><button type="button" data-testid="widget-editor-save" class="inline-flex items-center gap-1 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white dark:bg-[#02A3FE]" @click="save"><Check class="h-3.5 w-3.5" />{{ t('common.save') }}</button></footer>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<script lang="ts">
import { weekdayLabel } from '../../core/kubo-canvas'
export default { methods: { weekdayLabel } }
</script>
