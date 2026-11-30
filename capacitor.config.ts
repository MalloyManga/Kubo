import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.kubo.app',
  appName: 'Kubo',
  webDir: 'dist',
  android: {
    allowMixedContent: false
  }
}

export default config
