<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, type Component } from 'vue'
import {
  ArrowUpRight,
  Calendar,
  Check,
  Clock3,
  FileText,
  ListChecks,
  MapPin,
  Plus
} from 'lucide-vue-next'
import { CARD_SIZE_PRESETS } from '../../core/kubo-card-presets'
import type { CardSizePresetId } from '../../core/kubo-canvas-types'

type MatrixType = 'schedule' | 'time' | 'todo' | 'material'

interface MatrixScenario {
  id: string
  type: MatrixType
  label: string
  description: string
  icon: Component
}

const scenarios = [
  { id: 'schedule-today', type: 'schedule', label: '课表 · 今天有课', description: '今天有未结束课程时，优先呈现今天的连续课程与当前状态。', icon: Calendar },
  { id: 'schedule-tomorrow', type: 'schedule', label: '课表 · 今天无课', description: '今天没有课程时切换到明天，不把整张卡片改成明天专属页面。', icon: Calendar },
  { id: 'time-current', type: 'time', label: '时间 · 当前', description: '只承担时间、日期与设备时区，不重复承担当前课程语义。', icon: Clock3 },
  { id: 'todo-active', type: 'todo', label: '待办 · 有任务', description: '独立任务、各自截止时间与完成状态。', icon: ListChecks },
  { id: 'todo-empty', type: 'todo', label: '待办 · 无任务', description: '大尺寸卡片保持安静、可操作，不伪造任务或堆叠占位内容。', icon: ListChecks },
  { id: 'material-read', type: 'material', label: '材料 · 已读取', description: '真实讲义、关键摘录、来源与页码信息。', icon: FileText },
  { id: 'material-unread', type: 'material', label: '材料 · 未读取', description: '只展示材料本身与来源，不假装已经读取内容。', icon: FileText }
] as const satisfies readonly MatrixScenario[]

interface CourseSample {
  id: string
  dayOffset: number
  dayLabel: string
  start: Date
  end: Date
  startTime: string
  endTime: string
  time: string
  title: string
  location: string
}

interface ScheduleCase {
  viewDayLabel: string
  otherDayLabel: string
  headerLabel: string
  viewCourses: CourseSample[]
  otherCourses: CourseSample[]
  currentCourse: CourseSample | null
  nextCourse: CourseSample | null
  primaryCourse: CourseSample
  primaryStatus: string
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

const weekdayLabels = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
const courseTimes = [
  { start: [9, 0], end: [10, 30], title: '设计心理学', location: '明理楼 302' },
  { start: [11, 0], end: [12, 30], title: '交互设计', location: '创新工坊 2' },
  { start: [14, 0], end: [15, 30], title: '设计研究方法', location: '明理楼 208' },
  { start: [16, 0], end: [17, 30], title: '信息可视化', location: '图书馆 401' },
  { start: [18, 0], end: [19, 30], title: '产品语义学', location: '明理楼 305' }
] as const

function atTime(dayOffset: number, hours: number, minutes: number) {
  const date = new Date(now.value)
  date.setDate(date.getDate() + dayOffset)
  date.setHours(hours, minutes, 0, 0)
  return date
}

function formatTime(date: Date) {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

function formatDate(date: Date) {
  return `${date.getMonth() + 1}/${date.getDate()} ${weekdayLabels[date.getDay()]}`
}

function formatFullDate(date: Date) {
  return `${date.getMonth() + 1} 月 ${date.getDate()} 日 · ${weekdayLabels[date.getDay()]}`
}

function dayLabel(dayOffset: number) {
  return dayOffset === 0 ? '今天' : dayOffset === 1 ? '明天' : '后天'
}

function buildCourses(dayOffset: number): CourseSample[] {
  return courseTimes.map((course, index) => {
    const start = atTime(dayOffset, course.start[0], course.start[1])
    const end = atTime(dayOffset, course.end[0], course.end[1])
    return {
      id: `course-${dayOffset}-${index}`,
      dayOffset,
      dayLabel: dayLabel(dayOffset),
      start,
      end,
      startTime: formatTime(start),
      endTime: formatTime(end),
      time: `${formatTime(start)}–${formatTime(end)}`,
      title: course.title,
      location: course.location
    }
  })
}

const scheduleCases = computed<Record<string, ScheduleCase>>(() => {
  const today = buildCourses(0)
  const tomorrow = buildCourses(1)
  const dayAfterTomorrow = buildCourses(2)
  return {
    'schedule-today': {
      viewDayLabel: '今天',
      otherDayLabel: '明天',
      headerLabel: `今天 · ${formatDate(today[0].start)}`,
      viewCourses: today,
      otherCourses: tomorrow.slice(0, 3),
      currentCourse: today[0],
      nextCourse: today[1],
      primaryCourse: today[0],
      primaryStatus: '正在上课'
    },
    'schedule-tomorrow': {
      viewDayLabel: '明天',
      otherDayLabel: '后天',
      headerLabel: `明天 · ${formatDate(tomorrow[0].start)}`,
      viewCourses: tomorrow,
      otherCourses: dayAfterTomorrow.slice(0, 3),
      currentCourse: null,
      nextCourse: tomorrow[0],
      primaryCourse: tomorrow[0],
      primaryStatus: '明天首节'
    }
  }
})

const clockTimeText = computed(() => formatTime(now.value))
const clockDateText = computed(() => formatFullDate(now.value))

const todoItems = [
  { id: 'todo-1', text: '完成文献综述', due: '今天 18:00', done: false, urgent: true },
  { id: 'todo-2', text: '整理访谈记录', due: '明天 09:00', done: false, urgent: true },
  { id: 'todo-3', text: '准备展示草图', due: '周五 20:00', done: false, urgent: false },
  { id: 'todo-4', text: '阅读课程讲义', due: '昨天 20:00', done: true, urgent: false }
] as const

const materialTitle = '《设计心理学课程讲义 · 第 4 章》'
const materialSummary = '注意分配与认知负荷：工作记忆容量有限，界面应减少无关信息。'
const materialExcerpt = '“工作记忆容量有限，界面应减少无关信息。”'
const materialSource = '课程平台 / 第 4 章'
const materialPages = '第 42–48 页'
const materialTags = ['认知负荷', '注意力']

function isCompact(presetId: CardSizePresetId) {
  return presetId === 'xs' || presetId === 'strip'
}

function isLarge(presetId: CardSizePresetId) {
  return presetId === 'tall' || presetId === 'lg'
}

function isScheduleCurrent(course: CourseSample, scheduleCase: ScheduleCase) {
  return course.id === scheduleCase.currentCourse?.id
}

function isScheduleNext(course: CourseSample, scheduleCase: ScheduleCase) {
  return course.id === scheduleCase.nextCourse?.id
}

function scheduleState(course: CourseSample, scheduleCase: ScheduleCase) {
  if (isScheduleCurrent(course, scheduleCase)) return '正在上课'
  if (isScheduleNext(course, scheduleCase)) return scheduleCase.currentCourse ? '下一节' : '明天首节'
  return scheduleCase.viewDayLabel
}

function scheduleStateClass(course: CourseSample, scheduleCase: ScheduleCase) {
  return isScheduleCurrent(course, scheduleCase) || isScheduleNext(course, scheduleCase)
    ? 'font-semibold text-[#02A3FE]'
    : 'font-medium text-zinc-500 dark:text-zinc-400'
}

function getScheduleEntries(presetId: CardSizePresetId, scheduleCase: ScheduleCase) {
  if (presetId === 'xs') return [scheduleCase.primaryCourse]
  if (presetId === 'tall') return scheduleCase.viewCourses
  const entries: CourseSample[] = []
  if (scheduleCase.currentCourse) entries.push(scheduleCase.currentCourse)
  if (scheduleCase.nextCourse) entries.push(scheduleCase.nextCourse)
  for (const course of scheduleCase.viewCourses) {
    if (!entries.some((item) => item.id === course.id)) entries.push(course)
  }
  const count = presetId === 'sm' || presetId === 'strip' ? 2 : 4
  return entries.slice(0, count)
}

function scheduleLayoutClass(presetId: CardSizePresetId) {
  if (presetId === 'sm') return 'grid h-full grid-rows-2 gap-2'
  if (presetId === 'strip') return 'grid h-full grid-cols-2 gap-2'
  if (presetId === 'md') return 'grid h-full grid-cols-2 grid-rows-2 gap-2'
  return 'grid h-full grid-rows-5 content-stretch gap-1.5'
}

function getTodoItems(presetId: CardSizePresetId) {
  const count = presetId === 'xs' || presetId === 'strip' ? 2 : presetId === 'sm' ? 3 : 4
  return todoItems.slice(0, count)
}

function todoLayoutClass(presetId: CardSizePresetId) {
  if (presetId === 'strip') return 'grid h-full grid-cols-2 gap-2'
  if (presetId === 'md') return 'grid h-full grid-cols-2 grid-rows-2 gap-2'
  if (presetId === 'xs') return 'grid h-full grid-rows-2 gap-2'
  if (presetId === 'sm') return 'grid h-full grid-rows-3 gap-2'
  return 'grid h-full grid-rows-4 gap-2'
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
          7 个真实场景 × 6 个尺寸预设，共 42 张。每个场景都完整展示小卡、方卡、横条、宽卡、竖卡和大卡，避免只挑最好看的尺寸。
        </p>
        <div class="mt-5 flex flex-wrap gap-2 text-xs">
          <span class="rounded-full bg-white px-3 py-1.5 text-zinc-600 ring-1 ring-zinc-900/6 dark:bg-[#1b1c20] dark:text-zinc-300 dark:ring-white/10">42 张场景样例</span>
          <span class="rounded-full bg-[#02A3FE]/10 px-3 py-1.5 font-medium text-[#02A3FE] ring-1 ring-[#02A3FE]/15">蓝色 = 当前 / 紧急 / 已读取</span>
          <span class="rounded-full bg-white px-3 py-1.5 text-zinc-600 ring-1 ring-zinc-900/6 dark:bg-[#1b1c20] dark:text-zinc-300 dark:ring-white/10">中性色 = 支撑信息</span>
        </div>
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
              <code class="rounded-md bg-zinc-200/70 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:bg-white/10 dark:text-zinc-400">{{ scenario.id }}</code>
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

              <article
                data-widget-matrix-card
                :data-matrix-scenario="scenario.id"
                :data-matrix-type="scenario.type"
                :data-matrix-preset="preset.id"
                class="relative flex flex-col overflow-hidden rounded-[20px] bg-white text-zinc-900 shadow-[0_2px_12px_rgba(24,24,27,0.06)] ring-1 ring-zinc-900/5 select-none dark:bg-[#1b1c20] dark:text-zinc-100 dark:shadow-[0_4px_16px_rgba(0,0,0,0.32)] dark:ring-white/8"
                :style="{ width: `${preset.width}px`, height: `${preset.height}px` }"
              >
                <header
                  class="flex shrink-0 items-center justify-between gap-2"
                  :class="isCompact(preset.id) ? 'px-3 pt-2.5 pb-1' : 'px-3.5 pt-3 pb-1.5'"
                >
                  <div class="flex min-w-0 items-center gap-1.5">
                    <component
                      :is="scenario.icon"
                      class="h-3.5 w-3.5 shrink-0"
                      :class="scenario.type === 'material' && scenario.id === 'material-read' ? 'text-[#02A3FE]' : 'text-zinc-400 dark:text-zinc-500'"
                      aria-hidden="true"
                    />
                    <span class="truncate text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                      {{ scenario.type === 'schedule' ? '课表' : scenario.type === 'time' ? '时间' : scenario.type === 'todo' ? '待办' : '材料' }}
                    </span>
                  </div>
                  <span
                    v-if="scenario.type === 'schedule'"
                    class="max-w-[150px] truncate text-[10px] font-medium text-zinc-400 dark:text-zinc-500"
                  >
                    {{ scheduleCases[scenario.id]?.headerLabel }}
                  </span>
                  <span v-else-if="scenario.type === 'todo' && scenario.id === 'todo-active'" class="shrink-0 text-[10px] text-zinc-400 dark:text-zinc-500">3 项待办</span>
                  <span v-else-if="scenario.type === 'material'" class="shrink-0 text-[10px] text-zinc-400 dark:text-zinc-500">PDF · 6 页</span>
                  <span v-else-if="scenario.type === 'time'" class="shrink-0 text-[10px] text-zinc-400 dark:text-zinc-500">本地时间</span>
                </header>

                <div
                  class="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-b-[20px]"
                  :class="isCompact(preset.id) ? 'px-3 pb-2.5 pt-0.5 text-xs' : 'px-3.5 pb-3 pt-1 text-sm'"
                >
                  <template v-if="scenario.type === 'schedule'">
                    <div v-if="preset.id === 'xs'" class="flex h-full flex-col justify-between gap-2">
                      <div class="rounded-2xl bg-[#02A3FE]/10 p-3 ring-1 ring-[#02A3FE]/15 ring-inset">
                        <div class="flex items-center justify-between gap-2 text-[11px]">
                          <span class="font-semibold text-[#02A3FE]">{{ scheduleCases[scenario.id]?.primaryStatus }}</span>
                          <span class="font-mono-tabular text-zinc-500 dark:text-zinc-400">{{ scheduleCases[scenario.id]?.primaryCourse.time }}</span>
                        </div>
                        <p class="mt-2 text-base leading-6 font-semibold text-zinc-950 dark:text-white">{{ scheduleCases[scenario.id]?.primaryCourse.title }}</p>
                        <p class="mt-1 flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                          <MapPin class="h-3 w-3 shrink-0" aria-hidden="true" /> {{ scheduleCases[scenario.id]?.primaryCourse.location }}
                        </p>
                      </div>
                      <div class="flex items-center justify-between text-[11px] text-zinc-400 dark:text-zinc-500">
                        <span>{{ scheduleCases[scenario.id]?.viewDayLabel }} {{ scheduleCases[scenario.id]?.viewCourses.length }} 节课</span>
                        <span class="font-medium text-[#02A3FE]">{{ scheduleCases[scenario.id]?.primaryStatus }} {{ scheduleCases[scenario.id]?.primaryCourse.startTime }}</span>
                      </div>
                    </div>

                    <div v-else-if="preset.id === 'lg' && scheduleCases[scenario.id]" class="grid h-full grid-cols-2 gap-2">
                      <div class="flex min-h-0 flex-col rounded-xl bg-[#f7f7f5] p-2 dark:bg-[#27282e]">
                        <div class="mb-1.5 flex items-center justify-between text-[10px]">
                          <span class="font-semibold text-zinc-700 dark:text-zinc-200">{{ scheduleCases[scenario.id]?.viewDayLabel }}</span>
                          <span class="text-zinc-400 dark:text-zinc-500">连续课程</span>
                        </div>
                        <div class="grid min-h-0 flex-1 grid-rows-5 gap-1">
                          <div
                            v-for="course in scheduleCases[scenario.id]?.viewCourses"
                            :key="course.id"
                            class="flex min-h-0 flex-col justify-center rounded-lg px-2 py-1"
                            :class="isScheduleCurrent(course, scheduleCases[scenario.id]!)
                              ? 'bg-[#02A3FE]/10 ring-1 ring-[#02A3FE]/15 ring-inset'
                              : isScheduleNext(course, scheduleCases[scenario.id]!)
                                ? 'bg-[#02A3FE]/6'
                                : 'bg-white dark:bg-[#1b1c20]'"
                          >
                            <div class="flex items-center justify-between gap-1 text-[9px]">
                              <span :class="scheduleStateClass(course, scheduleCases[scenario.id]!)">{{ scheduleState(course, scheduleCases[scenario.id]!) }}</span>
                              <span class="shrink-0 font-mono-tabular text-zinc-400 dark:text-zinc-500">{{ course.time }}</span>
                            </div>
                            <p class="mt-0.5 truncate text-[11px] leading-4 font-semibold text-zinc-900 dark:text-zinc-100">{{ course.title }}</p>
                          </div>
                        </div>
                      </div>
                      <div class="flex min-h-0 flex-col rounded-xl bg-[#f7f7f5] p-2 dark:bg-[#27282e]">
                        <div class="mb-1.5 flex items-center justify-between text-[10px]">
                          <span class="font-semibold text-zinc-700 dark:text-zinc-200">{{ scheduleCases[scenario.id]?.otherDayLabel }}</span>
                          <span class="text-zinc-400 dark:text-zinc-500">其他课程</span>
                        </div>
                        <div class="grid min-h-0 flex-1 grid-rows-3 gap-1">
                          <div
                            v-for="course in scheduleCases[scenario.id]?.otherCourses"
                            :key="course.id"
                            class="flex min-h-0 flex-col justify-center rounded-lg bg-white px-2 py-1 dark:bg-[#1b1c20]"
                          >
                            <div class="flex items-center justify-between gap-1 text-[9px] text-zinc-400 dark:text-zinc-500">
                              <span>其他</span>
                              <span class="shrink-0 font-mono-tabular">{{ course.time }}</span>
                            </div>
                            <p class="mt-0.5 truncate text-[11px] leading-4 font-semibold text-zinc-900 dark:text-zinc-100">{{ course.title }}</p>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div v-else class="h-full" :class="scheduleLayoutClass(preset.id)">
                      <div
                        v-for="course in getScheduleEntries(preset.id, scheduleCases[scenario.id]!)"
                        :key="course.id"
                        class="flex min-h-0 flex-col justify-center rounded-xl px-2.5 py-2"
                        :class="isScheduleCurrent(course, scheduleCases[scenario.id]!)
                          ? 'bg-[#02A3FE]/10 ring-1 ring-[#02A3FE]/15 ring-inset'
                          : isScheduleNext(course, scheduleCases[scenario.id]!)
                            ? 'bg-[#02A3FE]/6'
                            : 'bg-[#f7f7f5] dark:bg-[#27282e]'"
                      >
                        <div class="flex items-center justify-between gap-1 text-[10px]">
                          <span :class="scheduleStateClass(course, scheduleCases[scenario.id]!)">{{ scheduleState(course, scheduleCases[scenario.id]!) }}</span>
                          <span class="shrink-0 font-mono-tabular text-zinc-400 dark:text-zinc-500">{{ course.time }}</span>
                        </div>
                        <p class="mt-1 truncate text-sm leading-5 font-semibold text-zinc-900 dark:text-zinc-100">{{ course.title }}</p>
                        <p v-if="preset.id !== 'strip'" class="mt-0.5 truncate text-[10px] text-zinc-400 dark:text-zinc-500">{{ course.location }}</p>
                      </div>
                    </div>
                  </template>

                  <template v-else-if="scenario.type === 'time'">
                    <div
                      class="flex h-full flex-col justify-between gap-3"
                      :class="preset.id === 'strip' || preset.id === 'md' ? 'grid grid-cols-[auto_1fr] items-center' : ''"
                    >
                      <div>
                        <p
                          class="font-mono-tabular leading-none font-bold tracking-tight text-zinc-950 tabular-nums dark:text-white"
                          :class="preset.id === 'xs' ? 'text-3xl' : isLarge(preset.id) ? 'text-5xl' : 'text-4xl'"
                        >{{ clockTimeText }}</p>
                        <p class="mt-2 text-[11px] text-zinc-500 dark:text-zinc-400">{{ clockDateText }}</p>
                      </div>
                      <div class="rounded-2xl bg-[#f7f7f5] p-3 dark:bg-[#27282e]">
                        <p class="text-[10px] font-medium text-zinc-400 dark:text-zinc-500">时区</p>
                        <p class="mt-1 text-xs font-semibold text-zinc-800 dark:text-zinc-200">设备本地时间</p>
                      </div>
                    </div>
                  </template>

                  <template v-else-if="scenario.type === 'todo'">
                    <div v-if="scenario.id === 'todo-active'" class="h-full" :class="todoLayoutClass(preset.id)">
                      <div
                        v-for="item in getTodoItems(preset.id)"
                        :key="item.id"
                        class="flex min-h-0 items-center gap-2.5 rounded-xl bg-[#f7f7f5] px-3 py-2 dark:bg-[#27282e]"
                        :class="item.urgent && !item.done ? 'bg-[#02A3FE]/8 ring-1 ring-[#02A3FE]/12 ring-inset' : ''"
                      >
                        <span
                          class="flex h-4 w-4 shrink-0 items-center justify-center rounded border"
                          :class="item.done
                            ? 'border-zinc-300 bg-zinc-200 text-zinc-500 dark:border-zinc-600 dark:bg-zinc-700 dark:text-zinc-300'
                            : 'border-[#02A3FE]/60 bg-white dark:bg-[#1b1c20]'"
                        >
                          <Check v-if="item.done" class="h-3 w-3" aria-hidden="true" />
                        </span>
                        <div class="min-w-0 flex-1">
                          <p class="truncate text-xs leading-5 font-medium" :class="item.done ? 'text-zinc-400 line-through dark:text-zinc-500' : 'text-zinc-900 dark:text-zinc-100'">
                            {{ item.text }}
                          </p>
                          <p class="text-[10px] leading-4" :class="item.urgent && !item.done ? 'font-semibold text-[#02A3FE]' : 'text-zinc-400 dark:text-zinc-500'">
                            {{ item.due }}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div v-else class="flex h-full flex-col items-center justify-center text-center">
                      <div class="flex h-11 w-11 items-center justify-center rounded-full bg-zinc-100 text-zinc-400 dark:bg-zinc-800 dark:text-zinc-500">
                        <Check class="h-5 w-5" aria-hidden="true" />
                      </div>
                      <p class="mt-3 text-sm font-medium text-zinc-700 dark:text-zinc-200">今天没有待办</p>
                      <div
                        v-if="preset.id === 'md' || isLarge(preset.id)"
                        class="mt-4 flex w-full max-w-56 items-center gap-2 rounded-xl border border-dashed border-zinc-200 px-3 py-2 text-left text-xs text-zinc-400 dark:border-white/12 dark:text-zinc-500"
                      >
                        <Plus class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>添加待办</span>
                      </div>
                    </div>
                  </template>

                  <template v-else>
                    <div v-if="scenario.id === 'material-unread'">
                      <div v-if="preset.id === 'xs' || preset.id === 'sm'" class="flex h-full flex-col justify-between gap-3">
                        <div>
                          <p class="text-sm leading-5 font-semibold text-zinc-950 dark:text-white">{{ materialTitle }}</p>
                          <p class="mt-2 text-[11px] leading-5 text-zinc-500 dark:text-zinc-400">{{ materialSource }}</p>
                        </div>
                        <div class="flex items-center justify-between text-[10px] text-zinc-400 dark:text-zinc-500">
                          <span>{{ materialPages }}</span>
                          <ArrowUpRight class="h-3 w-3" aria-hidden="true" />
                        </div>
                      </div>
                      <div v-else class="flex h-full flex-col justify-between gap-3">
                        <div class="rounded-2xl bg-[#f7f7f5] p-4 dark:bg-[#27282e]">
                          <FileText class="h-6 w-6 text-zinc-300 dark:text-zinc-600" aria-hidden="true" />
                          <p class="mt-3 text-base leading-6 font-semibold text-zinc-950 dark:text-white">{{ materialTitle }}</p>
                          <p class="mt-2 text-xs text-zinc-500 dark:text-zinc-400">{{ materialSource }}</p>
                        </div>
                        <div class="flex items-center justify-between text-[11px] text-zinc-400 dark:text-zinc-500">
                          <span>{{ materialPages }}</span>
                          <ArrowUpRight class="h-3.5 w-3.5" aria-hidden="true" />
                        </div>
                      </div>
                    </div>

                    <div v-else-if="preset.id === 'xs'" class="flex h-full flex-col justify-between gap-2">
                      <div>
                        <p class="text-sm leading-5 font-semibold text-zinc-950 dark:text-white">{{ materialTitle }}</p>
                        <p class="mt-1.5 text-xs leading-5 text-zinc-600 dark:text-zinc-300">{{ materialSummary }}</p>
                      </div>
                      <div class="flex items-center justify-between gap-2 text-[10px] text-zinc-400 dark:text-zinc-500">
                        <span class="truncate">{{ materialSource }}</span>
                        <ArrowUpRight class="h-3 w-3 shrink-0 text-[#02A3FE]" aria-hidden="true" />
                      </div>
                    </div>

                    <div v-else-if="preset.id === 'strip'" class="grid h-full grid-cols-[1.05fr_0.95fr] gap-3">
                      <div class="flex min-w-0 flex-col justify-between">
                        <div>
                          <p class="text-sm leading-5 font-semibold text-zinc-950 dark:text-white">{{ materialTitle }}</p>
                          <p class="mt-1.5 text-xs leading-5 text-zinc-600 dark:text-zinc-300">{{ materialSummary }}</p>
                        </div>
                        <div class="flex flex-wrap gap-1.5">
                          <span v-for="tag in materialTags" :key="tag" class="rounded-md bg-zinc-100 px-2 py-1 text-[10px] text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">{{ tag }}</span>
                        </div>
                      </div>
                      <div class="flex min-w-0 flex-col justify-between rounded-xl bg-[#f7f7f5] p-2.5 dark:bg-[#27282e]">
                        <p class="text-[11px] leading-4 text-zinc-600 dark:text-zinc-300">{{ materialExcerpt }}</p>
                        <div class="mt-2 flex items-center justify-between gap-2 text-[10px] text-zinc-400 dark:text-zinc-500">
                          <span class="truncate">{{ materialSource }}</span>
                          <ArrowUpRight class="h-3 w-3 shrink-0 text-[#02A3FE]" aria-hidden="true" />
                        </div>
                      </div>
                    </div>

                    <div v-else-if="preset.id === 'sm'" class="flex h-full flex-col justify-between gap-2">
                      <div>
                        <p class="text-sm leading-5 font-semibold text-zinc-950 dark:text-white">{{ materialTitle }}</p>
                        <p class="mt-1.5 text-xs leading-5 text-zinc-600 dark:text-zinc-300">{{ materialSummary }}</p>
                      </div>
                      <div class="rounded-xl bg-[#f7f7f5] p-3 dark:bg-[#27282e]">
                        <p class="text-[10px] font-medium text-zinc-400 dark:text-zinc-500">关键摘录</p>
                        <p class="mt-1 text-xs leading-5 text-zinc-700 dark:text-zinc-200">{{ materialExcerpt }}</p>
                      </div>
                      <div class="flex items-center justify-between gap-2 text-[10px] text-zinc-400 dark:text-zinc-500">
                        <span class="truncate">{{ materialSource }}</span>
                        <span class="shrink-0">{{ materialPages }}</span>
                      </div>
                    </div>

                    <div v-else-if="preset.id === 'md'" class="grid h-full grid-cols-[1.05fr_0.95fr] gap-3">
                      <div class="flex min-w-0 flex-col justify-between">
                        <div>
                          <p class="text-sm leading-5 font-semibold text-zinc-950 dark:text-white">{{ materialTitle }}</p>
                          <p class="mt-2 text-xs leading-5 text-zinc-600 dark:text-zinc-300">{{ materialSummary }}</p>
                        </div>
                        <div class="flex flex-wrap gap-1.5">
                          <span v-for="tag in materialTags" :key="tag" class="rounded-md bg-zinc-100 px-2 py-1 text-[10px] text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">{{ tag }}</span>
                        </div>
                      </div>
                      <div class="flex min-w-0 flex-col justify-between rounded-xl bg-[#f7f7f5] p-3 dark:bg-[#27282e]">
                        <div>
                          <p class="text-[10px] font-medium text-zinc-400 dark:text-zinc-500">关键摘录</p>
                          <p class="mt-1.5 text-xs leading-5 text-zinc-700 dark:text-zinc-200">{{ materialExcerpt }}</p>
                        </div>
                        <div class="mt-2 flex items-center justify-between gap-2 text-[10px] text-zinc-400 dark:text-zinc-500">
                          <span class="truncate">{{ materialSource }}</span>
                          <ArrowUpRight class="h-3 w-3 shrink-0 text-[#02A3FE]" aria-hidden="true" />
                        </div>
                      </div>
                    </div>

                    <div v-else class="flex h-full flex-col justify-between gap-3">
                      <div>
                        <p class="text-base leading-6 font-semibold text-zinc-950 dark:text-white">{{ materialTitle }}</p>
                        <p class="mt-2 text-xs leading-5 text-zinc-600 dark:text-zinc-300">{{ materialSummary }}</p>
                      </div>
                      <div class="rounded-2xl bg-[#f7f7f5] p-3 dark:bg-[#27282e]">
                        <p class="text-[10px] font-medium text-zinc-400 dark:text-zinc-500">关键摘录</p>
                        <p class="mt-1.5 text-sm leading-6 text-zinc-700 dark:text-zinc-200">{{ materialExcerpt }}</p>
                      </div>
                      <div class="flex flex-wrap gap-1.5">
                        <span v-for="tag in materialTags" :key="tag" class="rounded-md bg-zinc-100 px-2 py-1 text-[10px] text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">{{ tag }}</span>
                        <span class="rounded-md bg-zinc-100 px-2 py-1 text-[10px] text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">{{ materialPages }}</span>
                      </div>
                      <div class="flex items-center justify-between gap-2 text-[11px] text-zinc-400 dark:text-zinc-500">
                        <span class="truncate">{{ materialSource }}</span>
                        <ArrowUpRight class="h-3.5 w-3.5 shrink-0 text-[#02A3FE]" aria-hidden="true" />
                      </div>
                    </div>
                  </template>
                </div>
              </article>
            </figure>
          </div>
        </div>
      </section>
    </div>
  </main>
</template>
