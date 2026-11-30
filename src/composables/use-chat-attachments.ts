import { ref } from 'vue'
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera'
import { Capacitor } from '@capacitor/core'
import type { Composer } from 'vue-i18n'

export interface ChatAttachment {
  id: string
  kind: 'image' | 'file' | 'link'
  name: string
  dataUrl?: string
  textPreview?: string
  url?: string
}

export function useChatAttachments(t: Composer['t']) {
  const pendingAttachments = ref<ChatAttachment[]>([])
  const attachmentError = ref('')
  let imageInput: HTMLInputElement | null = null
  let fileInput: HTMLInputElement | null = null

  function bindInputs(image: HTMLInputElement | null, file: HTMLInputElement | null) {
    imageInput = image
    fileInput = file
  }

  function buildOutgoingMessage(rawText: string): string {
    const parts: string[] = []
    if (rawText.trim()) parts.push(rawText.trim())
    for (const attachment of pendingAttachments.value) {
      if (attachment.kind === 'link' && attachment.url) parts.push(`[Attachment link] ${attachment.url}`)
      else if (attachment.kind === 'image') parts.push(`[Attachment image] ${attachment.name}`)
      else if (attachment.kind === 'file') {
        const snippet = attachment.textPreview ? `: ${attachment.textPreview.slice(0, 180)}` : ''
        parts.push(`[Attachment file] ${attachment.name}${snippet}`)
      }
    }
    return parts.join('\n')
  }

  function clearAttachments() {
    pendingAttachments.value = []
  }

  function removeAttachment(id: string) {
    pendingAttachments.value = pendingAttachments.value.filter((attachment) => attachment.id !== id)
  }

  function normalizeLinkUrl(raw: string): string | null {
    const value = raw.trim()
    if (!value || /\s/.test(value)) return null
    const candidate = /^https?:\/\//i.test(value) ? value : `https://${value}`
    try {
      const url = new URL(candidate)
      if (!url.hostname.includes('.') || !['http:', 'https:'].includes(url.protocol)) return null
    } catch {
      return null
    }
    return candidate
  }

  function addLink(raw: string): string | null {
    const url = normalizeLinkUrl(raw)
    if (!url) return null
    pendingAttachments.value = [...pendingAttachments.value, {
      id: `link-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      kind: 'link',
      name: url.replace(/^https?:\/\//i, '').replace(/\/$/, ''),
      url
    }]
    return url
  }

  async function takePhoto() {
    attachmentError.value = ''
    if (!Capacitor.isNativePlatform()) {
      imageInput?.click()
      return
    }
    try {
      const photo = await Camera.getPhoto({
        source: CameraSource.Camera,
        resultType: CameraResultType.DataUrl,
        quality: 85,
        allowEditing: false,
        saveToGallery: false
      })
      if (!photo.dataUrl) return
      pendingAttachments.value = [...pendingAttachments.value, {
        id: `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
        kind: 'image',
        name: `camera-${Date.now()}.jpg`,
        dataUrl: photo.dataUrl
      }]
    } catch (error) {
      if (error instanceof Error && /cancel/i.test(error.message)) return
      attachmentError.value = t('chat.cameraError')
    }
  }

  function handleImageSelected(files: FileList | null) {
    const file = files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      pendingAttachments.value = [...pendingAttachments.value, {
        id: `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
        kind: 'image',
        name: file.name,
        dataUrl: typeof reader.result === 'string' ? reader.result : undefined
      }]
    }
    reader.readAsDataURL(file)
    if (imageInput) imageInput.value = ''
  }

  function handleFileSelected(files: FileList | null) {
    const file = files?.[0]
    if (!file) return
    const id = `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`
    const isTextLike = file.type.startsWith('text/') || /\.(md|txt|csv|json)$/i.test(file.name)
    if (isTextLike) {
      const reader = new FileReader()
      reader.onload = () => {
        pendingAttachments.value = [...pendingAttachments.value, {
          id, kind: 'file', name: file.name,
          textPreview: typeof reader.result === 'string' ? reader.result : ''
        }]
      }
      reader.readAsText(file)
    } else {
      pendingAttachments.value = [...pendingAttachments.value, { id, kind: 'file', name: file.name }]
    }
    if (fileInput) fileInput.value = ''
  }

  return {
    addLink, attachmentError, bindInputs, buildOutgoingMessage, clearAttachments,
    handleFileSelected, handleImageSelected, pendingAttachments, removeAttachment, takePhoto
  }
}
