import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.studylens.app',
  appName: 'Kubo',
  webDir: 'dist',
  android: {
    allowMixedContent: false
  }
}

export default config
