<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { onMounted, ref, watch } from 'vue'

export interface InlineLinkAttachment {
  id: string
  url: string
  name: string
}

const props = withDefaults(defineProps<{
  modelValue: string
  placeholder?: string
  disabled?: boolean
  links?: readonly InlineLinkAttachment[]
}>(), {
  placeholder: '',
  disabled: false,
  links: () => []
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
  'add-link': [attachment: InlineLinkAttachment]
  'remove-link': [id: string]
  submit: []
}>()

const editorRef = ref<HTMLElement | null>(null)
let composing = false

function normalizeUrl(raw: string): string | null {
  const value = raw.trim()
  if (!value || /\s/.test(value)) return null
  const candidate = /^https?:\/\//i.test(value) ? value : `https://${value}`
  try {
    const url = new URL(candidate)
    if (!url.hostname.includes('.') || !['http:', 'https:'].includes(url.protocol)) return null
    return url.toString()
  } catch {
    return null
  }
}

function readText(root: Node): string {
  const clone = root.cloneNode(true) as HTMLElement
  clone.querySelectorAll('[data-link-token]').forEach((token) => token.remove())
  return clone.textContent ?? ''
}

function syncText() {
  if (editorRef.value) emit('update:modelValue', readText(editorRef.value))
}

function selectionRange(): Range | null {
  const selection = window.getSelection()
  if (!selection || selection.rangeCount === 0 || !editorRef.value) return null
  const range = selection.getRangeAt(0)
  return editorRef.value.contains(range.commonAncestorContainer) ? range : null
}

function placeCaretAfter(node: Node) {
  const selection = window.getSelection()
  if (!selection) return
  const range = document.createRange()
  range.setStartAfter(node)
  range.collapse(true)
  selection.removeAllRanges()
  selection.addRange(range)
}

function insertText(text: string) {
  const editor = editorRef.value
  if (!editor || !text) return
  const range = selectionRange()
  if (!range) {
    editor.append(document.createTextNode(text))
    const lastChild = editor.lastChild
    if (lastChild) placeCaretAfter(lastChild)
    syncText()
    return
  }
  range.deleteContents()
  const node = document.createTextNode(text)
  range.insertNode(node)
  range.setStartAfter(node)
  range.collapse(true)
  const selection = window.getSelection()
  selection?.removeAllRanges()
  selection?.addRange(range)
  syncText()
}

function createToken(link: InlineLinkAttachment): HTMLElement {
  const token = document.createElement('span')
  token.dataset.linkToken = link.id
  token.contentEditable = 'false'
  token.className = 'inline-flex max-w-full items-center gap-1.5 rounded-full border border-kubo-accent/25 bg-kubo-accent/10 px-2.5 py-1 align-middle text-sm text-kubo-accent-ink'

  const label = document.createElement('span')
  label.className = 'truncate'
  label.textContent = link.name

  const remove = document.createElement('button')
  remove.type = 'button'
  remove.dataset.removeLink = link.id
  remove.setAttribute('aria-label', t('link.remove'))
  remove.className = 'flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-kubo-accent-ink/70 hover:bg-kubo-accent/15 hover:text-kubo-accent-ink'
  remove.textContent = '×'

  token.append(label, remove)
  return token
}

function insertLink(raw: string, emitAdd = true, existing?: InlineLinkAttachment): boolean {
  const url = normalizeUrl(raw)
  const editor = editorRef.value
  if (!url || !editor) return false
  const link: InlineLinkAttachment = existing ?? {
    id: `link-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
    url,
    name: url.replace(/^https?:\/\//i, '').replace(/\/$/, '')
  }
  const token = createToken(link)
  const range = selectionRange()
  if (!range) {
    const spacer = document.createTextNode(' ')
    editor.append(token, spacer)
    placeCaretAfter(spacer)
  } else {
    range.deleteContents()
    range.insertNode(token)
    const spacer = document.createTextNode(' ')
    token.after(spacer)
    placeCaretAfter(spacer)
  }
  if (emitAdd) emit('add-link', link)
  syncText()
  editor.focus()
  return true
}

function removeLink(id: string) {
  const token = editorRef.value?.querySelector<HTMLElement>(`[data-link-token="${id}"]`)
  token?.remove()
  emit('remove-link', id)
  syncText()
  editorRef.value?.focus()
}

function adjacentToken(direction: 'back' | 'forward'): HTMLElement | null {
  const editor = editorRef.value
  const range = selectionRange()
  if (!editor || !range || !range.collapsed) return null
  const probe = document.createRange()
  probe.selectNodeContents(editor)
  if (direction === 'back') {
    probe.setEnd(range.startContainer, range.startOffset)
    const tokens = probe.cloneContents().querySelectorAll<HTMLElement>('[data-link-token]')
    return tokens.item(tokens.length - 1)
  }
  probe.setStart(range.endContainer, range.endOffset)
  return probe.cloneContents().querySelector<HTMLElement>('[data-link-token]')
}

function reconcileMissingTokens() {
  const ids = new Set(Array.from(editorRef.value?.querySelectorAll<HTMLElement>('[data-link-token]') ?? []).map((token) => token.dataset.linkToken))
  for (const link of props.links) {
    if (!ids.has(link.id)) emit('remove-link', link.id)
  }
}

function handlePaste(event: ClipboardEvent) {
  event.stopPropagation()
  const text = event.clipboardData?.getData('text/plain') ?? ''
  if (normalizeUrl(text)) {
    event.preventDefault()
    insertLink(text)
    return
  }
  event.preventDefault()
  insertText(text)
}

function handleDrop(event: DragEvent) {
  const text = event.dataTransfer?.getData('text/plain') ?? ''
  if (!normalizeUrl(text)) return
  event.preventDefault()
  insertLink(text)
}

function handleInput() {
  // IME commits fire input repeatedly; rebuilding tokens mid-composition loses the candidate window.
  if (composing) return
  syncText()
  reconcileMissingTokens()
}

function handleCompositionStart() {
  composing = true
}

function handleCompositionEnd() {
  composing = false
  syncText()
}

function handleKeydown(event: KeyboardEvent) {
  // Enter confirms the IME candidate on Chinese keyboards; it must not also send the message.
  if (event.isComposing || composing) return
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault()
    emit('submit')
    return
  }
  if (event.key !== 'Backspace' && event.key !== 'Delete') return
  const token = adjacentToken(event.key === 'Backspace' ? 'back' : 'forward')
  if (!token?.dataset.linkToken) return
  event.preventDefault()
  removeLink(token.dataset.linkToken)
}

function handleClick(event: MouseEvent) {
  const target = event.target as HTMLElement | null
  const id = target?.closest<HTMLElement>('[data-remove-link]')?.dataset.removeLink
  if (id) removeLink(id)
}

function clearDom() {
  editorRef.value?.replaceChildren()
}

function clear() {
  clearDom()
  emit('update:modelValue', '')
  editorRef.value?.focus()
}

function focus() {
  const editor = editorRef.value
  if (!editor) return
  editor.focus()
  const selection = window.getSelection()
  if (!selection || selection.rangeCount > 0) return
  const range = document.createRange()
  range.selectNodeContents(editor)
  range.collapse(false)
  selection.addRange(range)
}

watch(() => props.modelValue, (value) => {
  const editor = editorRef.value
  if (!editor || readText(editor) === value) return
  if (!value) {
    clearDom()
    return
  }
  clearDom()
  editor.append(document.createTextNode(value))
})

watch(() => props.links, (links) => {
  const ids = new Set(links.map((link) => link.id))
  for (const token of Array.from(editorRef.value?.querySelectorAll<HTMLElement>('[data-link-token]') ?? [])) {
    if (token.dataset.linkToken && !ids.has(token.dataset.linkToken)) token.remove()
  }
})

onMounted(() => {
  for (const link of props.links) insertLink(link.url, false, link)
})

defineExpose({ clear, focus, insertLink, insertText })
const { t } = useI18n()
</script>

<template>
  <div
    ref="editorRef"
    class="kubo-inline-editor max-h-28 min-h-[40px] w-full resize-none bg-transparent px-1.5 py-1 text-sm text-zinc-900 dark:text-zinc-100"
    :contenteditable="!disabled"
    role="textbox"
    aria-multiline="true"
    :aria-disabled="disabled"
    :data-placeholder="placeholder"
    @input="handleInput"
    @keydown="handleKeydown"
    @paste="handlePaste"
    @drop="handleDrop"
    @compositionstart="handleCompositionStart"
    @compositionend="handleCompositionEnd"
    @click="handleClick"
  />
</template>

<style scoped>
.kubo-inline-editor {
  overflow-y: auto;
  outline: none;
  white-space: pre-wrap;
  word-break: break-word;
}

.kubo-inline-editor:empty::before {
  color: #a1a1aa;
  content: attr(data-placeholder);
  pointer-events: none;
}

.kubo-inline-editor[aria-disabled='true'] {
  opacity: 0.5;
  pointer-events: none;
}
</style>
