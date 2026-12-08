import { createApp, h, type Component } from 'vue'
import i18n from '../../i18n'

interface Mounted {
  el: HTMLElement
  unmount: () => void
}

const mounted: Mounted[] = []

export function mountComponent(component: Component, props: Record<string, unknown> = {}): Mounted {
  const el = document.createElement('div')
  document.body.append(el)
  const app = createApp({ render: () => h(component, props) })
  app.use(i18n)
  app.mount(el)
  const entry = { el, unmount: () => app.unmount() }
  mounted.push(entry)
  return entry
}

export function setLocale(locale: 'en' | 'zh-CN') {
  i18n.global.locale.value = locale
}

export function cleanupMounted() {
  while (mounted.length) mounted.pop()?.unmount()
  document.body.innerHTML = ''
}
