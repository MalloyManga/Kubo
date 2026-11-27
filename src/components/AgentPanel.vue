<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import type { AnalysisResult, JapaneseLevel } from '../core/types'
import type {
  AgentPanelMemory,
  AgentPanelNotification,
  AgentPanelState
} from './agent-panel-types'

type PanelView = 'chat' | 'sources' | 'settings'

const MAX_SOURCES = 5
const dateFormatter = new Intl.DateTimeFormat('zh-CN', {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit'
})
const suggestions = [
  '帮我总结这段内容的重点',
  '结合我的目标，下一步该做什么？',
  '把这些要点整理成学习任务'
]

const props = withDefaults(defineProps<{
  level: JapaneseLevel
  context?: AnalysisResult | null
  state: AgentPanelState
  sending: boolean
  scanning: boolean
  error: string
}>(), {
  context: null,
  sending: false,
  scanning: false,
  error: ''
})

const emit = defineEmits<{
  close: []
  send: [message: string]
  'add-source': [payload: { url: string; keywords: string[] }]
  'remove-source': [id: string]
  scan: []
  'toggle-task': [payload: { id: string; done: boolean }]
  'update-memory': [payload: { id: string; content: string }]
  'delete-memory': [id: string]
  'mark-notification-read': [id: string]
  'unread-count': [number]
}>()

const activeView = ref<PanelView>('chat')
const panelRef = ref<HTMLElement | null>(null)
const conversationRef = ref<HTMLElement | null>(null)
const messageInputRef = ref<HTMLTextAreaElement | null>(null)
const messageDraft = ref('')
const sourceUrl = ref('')
const sourceKeywords = ref('')
const sourceFormError = ref('')
const editingMemoryId = ref<string | null>(null)
const memoryDraft = ref('')

const unreadCount = computed(
  () => props.state.notifications.filter((notification) => !notification.read).length
)

const latestNotification = computed<AgentPanelNotification | null>(() => {
  if (props.state.notifications.length === 0) return null
  return [...props.state.notifications].sort((left, right) => (
    Date.parse(right.createdAt) - Date.parse(left.createdAt)
  ))[0] ?? null
})

const latestNotificationUrl = computed(() => safeHttpUrl(latestNotification.value?.sourceUrl))
const contextPreview = computed(() => {
  const context = props.context
  if (!context) return ''
  return (context.summary || context.originalText || context.translation).trim()
})
const levelLabel = computed(() => `N${props.level.slice(1)} · 学习助手`)
const enabledSourceCount = computed(
  () => props.state.sources.filter((source) => source.enabled).length
)
const sourceLimitReached = computed(() => props.state.sources.length >= MAX_SOURCES)

watch(unreadCount, (count) => emit('unread-count', count), { immediate: true })

watch(
  () => [props.state.messages.length, props.sending] as const,
  () => void scrollConversation()
)

watch(activeView, async (view) => {
  if (view !== 'chat') return
  await nextTick()
  messageInputRef.value?.focus()
  await scrollConversation()
})

onMounted(() => {
  messageInputRef.value?.focus()
  void scrollConversation()
})

function parseHttpUrl(value: string | undefined): URL | null {
  if (!value) return null
  try {
    const url = new URL(value)
    if ((url.protocol !== 'http:' && url.protocol !== 'https:') || !url.hostname) return null
    if (url.username || url.password) return null
    return url
  } catch {
    return null
  }
}

function safeHttpUrl(value: string | undefined): string | null {
  return parseHttpUrl(value)?.toString() ?? null
}

function formatTimestamp(value: string | null): string {
  if (!value) return ''
  const timestamp = Date.parse(value)
  return Number.isNaN(timestamp) ? '' : dateFormatter.format(timestamp)
}

function toggleView(view: Exclude<PanelView, 'chat'>) {
  activeView.value = activeView.value === view ? 'chat' : view
}

function returnToChat() {
  activeView.value = 'chat'
}

function handlePanelKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && !event.isComposing) {
    event.preventDefault()
    emit('close')
    return
  }

  if (event.key !== 'Tab' || !panelRef.value) return
  const focusable = Array.from(panelRef.value.querySelectorAll<HTMLElement>(
    'button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
  )).filter((element) => element.getClientRects().length > 0)
  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  if (!first || !last) return

  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}

function sendMessage(message: string) {
  const content = message.trim()
  if (!content || props.sending) return
  emit('send', content)
  messageDraft.value = ''
}

function handleComposerKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault()
    sendMessage(messageDraft.value)
  }
}

async function scrollConversation() {
  await nextTick()
  if (conversationRef.value) {
    conversationRef.value.scrollTop = conversationRef.value.scrollHeight
  }
}

function handleAddSource() {
  sourceFormError.value = ''
  const url = sourceUrl.value.trim()
  if (!parseHttpUrl(url)) {
    sourceFormError.value = '请输入以 http:// 或 https:// 开头的有效网址。'
    return
  }
  if (sourceLimitReached.value) {
    sourceFormError.value = '第一版最多关注 5 个来源，请先移除一个来源。'
    return
  }

  const keywords = [...new Set(
    sourceKeywords.value
      .split(/[,，\n]/)
      .map((keyword) => keyword.trim())
      .filter(Boolean)
  )]
  emit('add-source', { url, keywords })
  sourceUrl.value = ''
  sourceKeywords.value = ''
}

function startMemoryEdit(memory: AgentPanelMemory) {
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
</script>

<template>
  <div class="agent-panel-layer">
      <button
        class="agent-panel-backdrop"
        type="button"
        tabindex="-1"
        aria-label="关闭学习助手"
        @click="emit('close')"
      ></button>

      <aside
        ref="panelRef"
        class="agent-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="agent-panel-title"
        @keydown="handlePanelKeydown"
      >
        <header class="agent-panel-header">
          <div class="agent-panel-brand">
            <span class="agent-panel-brand-mark" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M12 3 14.2 9.8 21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2L12 3Z" />
              </svg>
            </span>
            <div>
              <p class="agent-panel-kicker">STUDYLENS AGENT</p>
              <h2 id="agent-panel-title">{{ levelLabel }}</h2>
            </div>
          </div>
          <button class="agent-panel-icon-button" type="button" aria-label="关闭学习助手" @click="emit('close')">
            ×
          </button>
        </header>

        <p v-if="error" class="agent-panel-error" role="alert">{{ error }}</p>

        <div class="agent-panel-body">
          <section v-if="activeView === 'chat'" class="agent-chat-view" aria-label="学习助手对话">
            <section
              class="agent-notification-card"
              :class="{ 'is-unread': latestNotification && !latestNotification.read }"
              aria-label="主动动态"
              aria-live="polite"
            >
              <template v-if="latestNotification">
                <div class="agent-notification-heading">
                  <span class="agent-notification-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24">
                      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
                    </svg>
                  </span>
                  <div>
                    <p class="agent-panel-kicker">主动动态</p>
                    <h3>{{ latestNotification.title }}</h3>
                  </div>
                  <span v-if="!latestNotification.read" class="agent-unread-badge">新</span>
                </div>
                <p class="agent-notification-body">{{ latestNotification.body }}</p>
                <div class="agent-notification-meta">
                  <span>{{ formatTimestamp(latestNotification.createdAt) }}</span>
                  <a
                    v-if="latestNotificationUrl"
                    :href="latestNotificationUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                  >查看来源</a>
                  <button
                    v-if="!latestNotification.read"
                    type="button"
                    @click="emit('mark-notification-read', latestNotification.id)"
                  >标为已读</button>
                  <span v-else class="agent-read-state">已读</span>
                </div>
              </template>
              <div v-else class="agent-notification-empty">
                <strong>暂无主动动态</strong>
                <p>Agent 检查到重要更新时，会在这里提醒你。</p>
              </div>
            </section>

            <article v-if="contextPreview" class="agent-context-card">
              <p class="agent-panel-kicker">当前分析</p>
              <p>{{ contextPreview }}</p>
            </article>

            <div
              ref="conversationRef"
              class="agent-conversation"
              role="log"
              aria-label="对话记录"
              aria-live="polite"
              aria-relevant="additions"
              :aria-busy="sending"
            >
              <div v-if="state.messages.length === 0" class="agent-chat-empty">
                <span class="agent-chat-empty-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24">
                    <path d="M21 11.5a8.4 8.4 0 0 1-9 8.5 9.5 9.5 0 0 1-4-.9L3 21l1.8-4.7A8.4 8.4 0 1 1 21 11.5Z" />
                  </svg>
                </span>
                <h3>从眼前的内容开始</h3>
                <p>你可以继续追问、整理重点，或把下一步变成任务。</p>
                <div class="agent-suggestions">
                  <button
                    v-for="suggestion in suggestions"
                    :key="suggestion"
                    type="button"
                    :disabled="sending"
                    @click="sendMessage(suggestion)"
                  >{{ suggestion }}</button>
                </div>
              </div>

              <article
                v-for="message in state.messages"
                :key="message.id"
                class="agent-message"
                :class="`is-${message.role}`"
              >
                <div class="agent-message-meta">
                  <span>{{ message.role === 'user' ? '你' : '学习助手' }}</span>
                  <time :datetime="message.createdAt">{{ formatTimestamp(message.createdAt) }}</time>
                </div>
                <p>{{ message.content }}</p>
              </article>

              <div v-if="sending" class="agent-message is-agent is-pending" role="status">
                <div class="agent-message-meta"><span>学习助手</span></div>
                <p><span class="agent-typing-dot"></span>正在整理思路…</p>
              </div>
            </div>
          </section>

          <section v-else-if="activeView === 'sources'" class="agent-manage-view" aria-label="关注来源管理">
            <div class="agent-view-heading">
              <button class="agent-back-button" type="button" @click="returnToChat">← 返回对话</button>
              <p class="agent-panel-kicker">AGENT SETTINGS</p>
              <h3>关注来源</h3>
              <p>添加你想持续跟踪的页面，Agent 会在重要变化时主动提醒。</p>
            </div>

            <form class="agent-source-form" @submit.prevent="handleAddSource">
              <label class="agent-field">
                <span>网页地址</span>
                <input
                  v-model="sourceUrl"
                  type="url"
                  inputmode="url"
                  autocomplete="url"
                  placeholder="https://example.com/updates"
                  :disabled="sourceLimitReached || scanning"
                  required
                />
              </label>
              <label class="agent-field">
                <span>关键词 <small>用逗号分隔，可选</small></span>
                <input
                  v-model="sourceKeywords"
                  type="text"
                  placeholder="比赛, TypeScript"
                  :disabled="sourceLimitReached || scanning"
                />
              </label>
              <p v-if="sourceFormError" class="agent-form-error" role="alert">{{ sourceFormError }}</p>
              <div class="agent-source-form-footer">
                <span>{{ state.sources.length }} / {{ MAX_SOURCES }} 个来源</span>
                <button class="agent-primary-button" type="submit" :disabled="sourceLimitReached || scanning">
                  添加来源
                </button>
              </div>
            </form>

            <div class="agent-section-toolbar">
              <h4>已关注</h4>
              <button
                class="agent-secondary-button"
                type="button"
                :disabled="scanning || enabledSourceCount === 0"
                @click="emit('scan')"
              >
                <span v-if="scanning" class="agent-spinner" aria-hidden="true"></span>
                {{ scanning ? '正在检查…' : '立即检查' }}
              </button>
            </div>

            <ul v-if="state.sources.length > 0" class="agent-source-list">
              <li v-for="source in state.sources" :key="source.id">
                <div class="agent-source-title">
                  <strong>{{ source.title || source.url }}</strong>
                  <span :class="{ 'is-paused': !source.enabled }">{{ source.enabled ? '已启用' : '已暂停' }}</span>
                </div>
                <p class="agent-source-url">{{ source.url }}</p>
                <div v-if="source.keywords.length > 0" class="agent-keyword-list" aria-label="来源关键词">
                  <span v-for="keyword in source.keywords" :key="keyword">{{ keyword }}</span>
                </div>
                <div class="agent-source-footer">
                  <span>{{ source.lastCheckedAt ? `上次检查 ${formatTimestamp(source.lastCheckedAt)}` : '尚未检查' }}</span>
                  <button
                    class="agent-danger-button"
                    type="button"
                    :disabled="scanning"
                    :aria-label="`移除来源 ${source.title || source.url}`"
                    @click="emit('remove-source', source.id)"
                  >移除</button>
                </div>
              </li>
            </ul>
            <p v-else class="agent-manage-empty">还没有关注来源。先添加一个你想持续跟踪的页面。</p>
          </section>

          <section v-else class="agent-manage-view" aria-label="记忆与目标设置">
            <div class="agent-view-heading">
              <button class="agent-back-button" type="button" @click="returnToChat">← 返回对话</button>
              <p class="agent-panel-kicker">AGENT SETTINGS</p>
              <h3>记忆与目标</h3>
              <p>在这里查看 Agent 记住了什么，并跟进当前学习目标。</p>
            </div>

            <section class="agent-settings-section" aria-labelledby="agent-memories-title">
              <div class="agent-section-toolbar">
                <h4 id="agent-memories-title">长期记忆</h4>
                <span class="agent-count-label">{{ state.memories.length }} 条</span>
              </div>
              <p class="agent-section-note">记忆编辑只在这里进行，对话中只展示回答与任务。</p>

              <ul v-if="state.memories.length > 0" class="agent-memory-list">
                <li v-for="memory in state.memories" :key="memory.id">
                  <template v-if="editingMemoryId === memory.id">
                    <label class="agent-field">
                      <span>记忆内容</span>
                      <textarea v-model="memoryDraft" rows="3"></textarea>
                    </label>
                    <div class="agent-inline-actions">
                      <button
                        class="agent-primary-button"
                        type="button"
                        :disabled="!memoryDraft.trim()"
                        @click="saveMemory(memory.id)"
                      >保存</button>
                      <button class="agent-secondary-button" type="button" @click="cancelMemoryEdit">取消</button>
                    </div>
                  </template>
                  <template v-else>
                    <div class="agent-memory-meta">
                      <span>{{ memory.source === 'user' ? '你补充的' : 'Agent 推测' }}</span>
                      <span>{{ memory.confirmed ? '已确认' : '待确认' }}</span>
                    </div>
                    <p class="agent-memory-content">{{ memory.content }}</p>
                    <div class="agent-inline-actions">
                      <button class="agent-secondary-button" type="button" @click="startMemoryEdit(memory)">编辑</button>
                      <button
                        class="agent-danger-button"
                        type="button"
                        :aria-label="`删除记忆 ${memory.content}`"
                        @click="deleteMemory(memory.id)"
                      >删除</button>
                    </div>
                  </template>
                </li>
              </ul>
              <p v-else class="agent-manage-empty">还没有长期记忆。你可以直接告诉 Agent 你的目标、偏好或薄弱点。</p>
            </section>

            <section class="agent-settings-section" aria-labelledby="agent-goals-title">
              <div class="agent-section-toolbar">
                <h4 id="agent-goals-title">学习目标</h4>
                <span class="agent-count-label">{{ state.goals.length }} 个</span>
              </div>
              <ul v-if="state.goals.length > 0" class="agent-goal-list">
                <li v-for="goal in state.goals" :key="goal.id">
                  <strong>{{ goal.title }}</strong>
                  <span>{{ goal.status === 'active' ? '进行中' : goal.status === 'paused' ? '已暂停' : '已完成' }}</span>
                </li>
              </ul>
              <p v-else class="agent-manage-empty">还没有学习目标。告诉 Agent 你正在准备什么，它会帮你整理。</p>
            </section>

            <section class="agent-settings-section" aria-labelledby="agent-tasks-title">
              <div class="agent-section-toolbar">
                <h4 id="agent-tasks-title">任务清单</h4>
                <span class="agent-count-label">{{ state.tasks.length }} 项</span>
              </div>
              <ul v-if="state.tasks.length > 0" class="agent-task-list">
                <li v-for="task in state.tasks" :key="task.id">
                  <label :class="{ 'is-done': task.status === 'done' }">
                    <input
                      type="checkbox"
                      :checked="task.status === 'done'"
                      @change="emit('toggle-task', { id: task.id, done: (($event.target as HTMLInputElement).checked) })"
                    />
                    <span>
                      <strong>{{ task.title }}</strong>
                      <small v-if="task.dueAt">截止 {{ formatTimestamp(task.dueAt) }}</small>
                    </span>
                  </label>
                </li>
              </ul>
              <p v-else class="agent-manage-empty">暂无任务。对话中确认的下一步会出现在这里。</p>
            </section>
          </section>
        </div>

        <footer class="agent-panel-footer">
          <div class="agent-panel-actions">
            <button
              type="button"
              :class="{ 'is-active': activeView === 'sources' }"
              :aria-pressed="activeView === 'sources'"
              @click="toggleView('sources')"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1.1 1M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1.1-1" />
              </svg>
              关注来源
              <span v-if="state.sources.length > 0">{{ state.sources.length }}</span>
            </button>
            <button
              type="button"
              :class="{ 'is-active': activeView === 'settings' }"
              :aria-pressed="activeView === 'settings'"
              @click="toggleView('settings')"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2 3.4-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4v-.2a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1-2-3.4.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 4.6 14H4.4v-4h.2a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1 2-3.4.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.6v-.2h4v.2a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1 2 3.4-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4h-.2a1.7 1.7 0 0 0-1.6 1Z" />
              </svg>
              记忆与目标
            </button>
          </div>

          <form v-if="activeView === 'chat'" class="agent-composer" @submit.prevent="sendMessage(messageDraft)">
            <label class="agent-sr-only" for="agent-message-input">给学习助手发消息</label>
            <textarea
              id="agent-message-input"
              ref="messageInputRef"
              v-model="messageDraft"
              rows="1"
              placeholder="继续问 Agent…"
              :disabled="sending"
              @keydown="handleComposerKeydown"
            ></textarea>
            <button
              class="agent-send-button"
              type="submit"
              :disabled="sending || !messageDraft.trim()"
              aria-label="发送消息"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m4 4 17 8-17 8 3-8-3-8Zm3 8h14" />
              </svg>
            </button>
          </form>
          <p v-else class="agent-manage-hint">完成后返回对话，继续推进你的学习。</p>
        </footer>
      </aside>
    </div>
</template>

<style scoped src="./agent-panel.css"></style>
