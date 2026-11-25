import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.studylens.app',
  appName: 'StudyLens',
  webDir: 'dist',
  android: {
    allowMixedContent: false
  },
  server: {
    url: 'https://studylens-i68p2x8jx2u.qoder.zone'
  }
}

export default config
