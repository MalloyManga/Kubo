<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, type Component } from 'vue'
import { Calendar, Clock3, FileText, Image as ImageIcon, Link2, ListChecks } from 'lucide-vue-next'
import kuborAvatar from '../../assets/kubor-avatar.png'
import {
  applyCardSizePreset,
  createCanvasCard,
  type CanvasCard,
  type CardSizePresetId,
  type ScheduleEntry
} from '../../core/kubo-canvas'
import { CARD_SIZE_PRESETS } from '../../core/kubo-card-presets'
import KuboCard from './KuboCard.vue'

interface MatrixScenario {
  id: string
  label: string
  description: string
  icon: Component
  card: CanvasCard
  allCards?: CanvasCard[]
}

const now = ref(new Date())
let clockTimer: number | undefined

onMounted(() => {
  clockTimer = window.setInterval(() => {
    now.value = new Date()
  }, 60_000)
})

onBeforeUnmount(() => {
  if (clockTimer !== undefined) window.clearInterval(clockTimer)
})

function isoDay(date: Date) {
  return date.getDay() === 0 ? 7 : date.getDay()
}

function timeAtOffset(offsetMinutes: number) {
  const date = new Date(now.value.getTime() + offsetMinutes * 60_000)
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

function scheduleEntriesForToday(): ScheduleEntry[] {
  const day = isoDay(now.value)
  return [
    { id: 'matrix-current', dayOfWeek: day, startTime: timeAtOffset(-30), endTime: timeAtOffset(30), title: '设计心理学', location: '明理楼 302' },
    { id: 'matrix-next', dayOfWeek: day, startTime: timeAtOffset(60), endTime: timeAtOffset(120), title: '交互设计', location: '创新工坊 2' },
    { id: 'matrix-later', dayOfWeek: day, startTime: timeAtOffset(180), endTime: timeAtOffset(240), title: '设计研究方法', location: '明理楼 208' }
  ]
}

const scenarios = computed<MatrixScenario[]>(() => {
  const day = isoDay(now.value)
  const currentEntry: ScheduleEntry = {
    id: 'matrix-clock-current',
    dayOfWeek: day,
    startTime: timeAtOffset(-30),
    endTime: timeAtOffset(30),
    title: '设计心理学',
    location: '明理楼 302'
  }
  const upcomingEntry: ScheduleEntry = {
    id: 'matrix-clock-upcoming',
    dayOfWeek: day,
    startTime: timeAtOffset(60),
    endTime: timeAtOffset(120),
    title: '交互设计',
    location: '创新工坊 2'
  }
  const finishedEntry: ScheduleEntry = {
    id: 'matrix-clock-finished',
    dayOfWeek: day,
    startTime: timeAtOffset(-120),
    endTime: timeAtOffset(-30),
    title: '设计研究方法',
    location: '明理楼 208'
  }

  const scheduleWithCourses = createCanvasCard('schedule', {
    x: 0,
    y: 0,
    sizePreset: 'lg',
    title: '本周课表',
    scheduleEntries: scheduleEntriesForToday()
  })
  const scheduleEmpty = createCanvasCard('schedule', {
    x: 0,
    y: 0,
    sizePreset: 'lg',
    title: '本周课表',
    scheduleEntries: []
  })
  const scheduleCurrent = createCanvasCard('schedule', { x: 0, y: 0, sizePreset: 'lg', scheduleEntries: [currentEntry] })
  const scheduleUpcoming = createCanvasCard('schedule', { x: 0, y: 0, sizePreset: 'lg', scheduleEntries: [upcomingEntry] })
  const scheduleFinished = createCanvasCard('schedule', { x: 0, y: 0, sizePreset: 'lg', scheduleEntries: [finishedEntry] })

  const clockCurrent = createCanvasCard('clock-course', { x: 0, y: 0, sizePreset: 'lg' })
  const clockUpcoming = createCanvasCard('clock-course', { x: 0, y: 0, sizePreset: 'lg' })
  const clockFinished = createCanvasCard('clock-course', { x: 0, y: 0, sizePreset: 'lg' })
  const clockEmpty = createCanvasCard('clock-course', { x: 0, y: 0, sizePreset: 'lg' })

  const todoItems = [
    { id: 'matrix-todo-1', text: '完成文献综述', done: false, dueAt: new Date(now.value.getTime() + 2 * 60 * 60 * 1000).toISOString() },
    { id: 'matrix-todo-2', text: '整理访谈记录', done: false, dueAt: new Date(now.value.getTime() + 26 * 60 * 60 * 1000).toISOString() },
    { id: 'matrix-todo-3', text: '准备展示草图', done: true }
  ]
  const todoActive = createCanvasCard('todo', { x: 0, y: 0, sizePreset: 'lg', title: '待办', todoItems })
  const todoEmpty = createCanvasCard('todo', { x: 0, y: 0, sizePreset: 'lg', title: '待办', todoItems: [] })
  const todoDone = createCanvasCard('todo', {
    x: 0,
    y: 0,
    sizePreset: 'lg',
    title: '待办',
    todoItems: todoItems.map((item) => ({ ...item, done: true }))
  })

  const noteWithText = createCanvasCard('note', {
    x: 0,
    y: 0,
    sizePreset: 'lg',
    title: '课堂速记',
    noteText: '认知负荷理论：工作记忆容量有限，界面应减少无关信息。\n\n下次复习时，把这一章和注意力分配一起整理。'
  })
  const noteEmpty = createCanvasCard('note', { x: 0, y: 0, sizePreset: 'lg', title: '课堂速记', noteText: '' })

  const linkWithSummary = createCanvasCard('link', {
    x: 0,
    y: 0,
    sizePreset: 'lg',
    title: '课程平台',
    linkUrl: 'https://example.edu/course/design-psychology',
    summary: '第 4 章课程讲义与延伸阅读。'
  })
  const linkOnly = createCanvasCard('link', {
    x: 0,
    y: 0,
    sizePreset: 'lg',
    title: '课程平台',
    linkUrl: 'https://example.edu/course/design-psychology',
    summary: ''
  })
  const linkEmpty = createCanvasCard('link', { x: 0, y: 0, sizePreset: 'lg', title: '链接', linkUrl: '', summary: '' })

  const imageWithSummary = createCanvasCard('image', {
    x: 0,
    y: 0,
    sizePreset: 'lg',
    title: '课堂白板照片',
    imageDataUrl: kuborAvatar,
    summary: '今天课堂白板：注意力分配与认知负荷的关系。'
  })
  const imageOnly = createCanvasCard('image', {
    x: 0,
    y: 0,
    sizePreset: 'lg',
    title: '课堂白板照片',
    imageDataUrl: kuborAvatar,
    summary: ''
  })
  const imageEmpty = createCanvasCard('image', { x: 0, y: 0, sizePreset: 'lg', title: '图片', imageDataUrl: '', summary: '' })

  return [
    { id: 'schedule-with-courses', label: '课表 · 有课程', description: '课程字段完整时的真实呈现。', icon: Calendar, card: scheduleWithCourses },
    { id: 'schedule-empty', label: '课表 · 无课程', description: '课程列表为空时的真实空状态。', icon: Calendar, card: scheduleEmpty },
    { id: 'clock-current', label: '时间与当前课程 · 上课中', description: '课表字段包含当前课程。', icon: Clock3, card: clockCurrent, allCards: [clockCurrent, scheduleCurrent] },
    { id: 'clock-upcoming', label: '时间与当前课程 · 下一节', description: '课表字段包含下一节课程。', icon: Clock3, card: clockUpcoming, allCards: [clockUpcoming, scheduleUpcoming] },
    { id: 'clock-finished', label: '时间与当前课程 · 已下课', description: '今天的课程已经结束。', icon: Clock3, card: clockFinished, allCards: [clockFinished, scheduleFinished] },
    { id: 'clock-empty', label: '时间与当前课程 · 无课表', description: '没有关联课表数据。', icon: Clock3, card: clockEmpty, allCards: [clockEmpty] },
    { id: 'todo-active', label: '待办 · 有任务', description: '待办字段包含未完成与已完成任务。', icon: ListChecks, card: todoActive },
    { id: 'todo-empty', label: '待办 · 无任务', description: '待办列表为空。', icon: ListChecks, card: todoEmpty },
    { id: 'todo-done', label: '待办 · 全部完成', description: '所有待办字段均为已完成。', icon: ListChecks, card: todoDone },
    { id: 'note-with-text', label: '随手笔记 · 有正文', description: 'noteText 字段有内容。', icon: FileText, card: noteWithText },
    { id: 'note-empty', label: '随手笔记 · 空正文', description: 'noteText 字段为空。', icon: FileText, card: noteEmpty },
    { id: 'link-with-summary', label: '链接 · 有说明', description: 'linkUrl 与 summary 字段都有内容。', icon: Link2, card: linkWithSummary },
    { id: 'link-only', label: '链接 · 无说明', description: '只有 linkUrl 字段。', icon: Link2, card: linkOnly },
    { id: 'link-empty', label: '链接 · 空链接', description: 'linkUrl 与 summary 字段都为空。', icon: Link2, card: linkEmpty },
    { id: 'image-with-summary', label: '图片 · 有说明', description: 'imageDataUrl 与 summary 字段都有内容。', icon: ImageIcon, card: imageWithSummary },
    { id: 'image-only', label: '图片 · 无说明', description: '只有 imageDataUrl 字段。', icon: ImageIcon, card: imageOnly },
    { id: 'image-empty', label: '图片 · 空图片', description: 'imageDataUrl 与 summary 字段都为空。', icon: ImageIcon, card: imageEmpty }
  ]
})

function previewCard(scenario: MatrixScenario, presetId: CardSizePresetId): CanvasCard {
  return {
    ...applyCardSizePreset(scenario.card, presetId),
    x: 0,
    y: 0
  }
}
</script>

<template>
  <main
    data-testid="widget-matrix-preview"
    class="min-h-dvh overflow-x-hidden bg-[#f5f5f2] text-zinc-900 dark:bg-[#111214] dark:text-zinc-100"
  >
    <div class="mx-auto w-full max-w-[1800px] px-4 py-8 sm:px-6 lg:px-10 lg:py-12">
      <header class="mb-10 max-w-3xl">
        <p class="mb-3 text-[11px] font-semibold tracking-[0.18em] text-[#02A3FE] uppercase">Widget preview matrix</p>
        <h1 class="text-3xl font-semibold tracking-tight text-zinc-950 sm:text-4xl dark:text-white">Widget 预览矩阵</h1>
        <p class="mt-3 text-sm leading-6 text-zinc-500 dark:text-zinc-400">
          {{ scenarios.length }} 个真实数据场景 × {{ CARD_SIZE_PRESETS.length }} 个尺寸预设，共 {{ scenarios.length * CARD_SIZE_PRESETS.length }} 张。所有卡片直接复用画布上的 KuboCard 组件，矩阵只负责切换场景和尺寸。
        </p>
      </header>

      <section
        v-for="scenario in scenarios"
        :key="scenario.id"
        :aria-labelledby="`matrix-${scenario.id}`"
        class="border-t border-zinc-900/8 py-8 first:border-t-0 first:pt-0 dark:border-white/10"
      >
        <div class="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <div class="flex items-center gap-2">
              <component :is="scenario.icon" class="h-4 w-4 text-zinc-400 dark:text-zinc-500" aria-hidden="true" />
              <h2 :id="`matrix-${scenario.id}`" class="text-lg font-semibold text-zinc-900 dark:text-white">{{ scenario.label }}</h2>
              <code class="rounded-md bg-zinc-200/70 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:bg-white/10 dark:text-zinc-400">{{ scenario.card.type }}</code>
            </div>
            <p class="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{{ scenario.description }}</p>
          </div>
          <p class="font-mono text-[11px] text-zinc-400 dark:text-zinc-500">6 presets</p>
        </div>

        <div class="-mx-4 overflow-x-auto px-4 pb-3 sm:-mx-0 sm:px-0">
          <div class="flex w-max gap-5">
            <figure
              v-for="preset in CARD_SIZE_PRESETS"
              :key="`${scenario.id}-${preset.id}`"
              class="m-0 shrink-0"
              :style="{ width: `${preset.width}px` }"
            >
              <figcaption class="mb-2 flex items-center justify-between gap-3 font-mono text-[10px] text-zinc-400 dark:text-zinc-500">
                <span>{{ preset.label }}</span>
                <span>{{ preset.width }} × {{ preset.height }}</span>
              </figcaption>

              <div
                class="relative"
                :style="{ width: `${preset.width}px`, height: `${preset.height}px` }"
              >
                <KuboCard
                  :card="previewCard(scenario, preset.id)"
                  :all-cards="scenario.allCards ?? [previewCard(scenario, preset.id)]"
                  layout="freeform"
                  :is-editing="false"
                />
              </div>
            </figure>
          </div>
        </div>
      </section>
    </div>
  </main>
</template>
