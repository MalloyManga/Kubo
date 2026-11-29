import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { Capacitor } from '@capacitor/core'

export type DeviceKind = 'desktop' | 'tablet' | 'phone'

export function usePlatform() {
  const viewportWidth = ref(typeof window !== 'undefined' ? window.innerWidth : 1280)
  const viewportHeight = ref(typeof window !== 'undefined' ? window.innerHeight : 800)
  const isElectron = computed(() => Boolean(window.kubo || window.studyLens))
  const isAndroid = computed(() => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android')
  const isWindowsElectron = computed(() => (
    isElectron.value && (window.kubo?.os ?? window.studyLens?.os) === 'win32'
  ))
  const isTouchDevice = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
  const deviceKind = computed<DeviceKind>(() => {
    if (isElectron.value) return 'desktop'
    const shortestSide = Math.min(viewportWidth.value, viewportHeight.value)
    if ((isAndroid.value || isTouchDevice) && shortestSide >= 600) return 'tablet'
    return viewportWidth.value >= 1024 ? 'desktop' : 'phone'
  })
  const isDesktop = computed(() => deviceKind.value === 'desktop')
  const isTablet = computed(() => deviceKind.value === 'tablet')

  function handleResize() {
    viewportWidth.value = window.innerWidth
    viewportHeight.value = window.innerHeight
  }

  onMounted(() => {
    window.addEventListener('resize', handleResize)
  })

  onBeforeUnmount(() => {
    window.removeEventListener('resize', handleResize)
  })

  return {
    deviceKind,
    isAndroid,
    isDesktop,
    isElectron,
    isTablet,
    isWindowsElectron,
    viewportHeight,
    viewportWidth
  }
}
