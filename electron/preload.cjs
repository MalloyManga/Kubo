const { contextBridge, ipcRenderer } = require('electron')

const windowControls = {
  minimize: () => ipcRenderer.invoke('window:minimize'),
  toggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize'),
  close: () => ipcRenderer.invoke('window:close'),
  isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  onMaximizedChanged: (callback) => {
    const handler = (_event, maximized) => callback(Boolean(maximized))
    ipcRenderer.on('window:maximized-changed', handler)
    return () => ipcRenderer.removeListener('window:maximized-changed', handler)
  }
}

const bridge = {
  platform: 'electron',
  os: process.platform,
  windowControls,
  showCapture: () => ipcRenderer.invoke('capture:show'),
  hideCapture: () => ipcRenderer.invoke('capture:hide'),
  setInteractive: (interactive) => ipcRenderer.invoke('capture:set-interactive', interactive),
  captureScreen: (rect) => ipcRenderer.invoke('capture:screen', rect),
  showAgent: () => ipcRenderer.invoke('agent:show'),
  hideAgent: () => ipcRenderer.invoke('agent:hide'),
  getAgentContext: () => ipcRenderer.invoke('agent:get-context'),
  setAgentContext: (context) => ipcRenderer.invoke('agent:set-context', context),
  onAgentContext: (callback) => {
    const handler = (_event, context) => callback(context)
    ipcRenderer.on('agent:context', handler)
    return () => ipcRenderer.removeListener('agent:context', handler)
  },
  onCaptureTriggered: (callback) => {
    const handler = () => callback()
    ipcRenderer.on('capture:triggered', handler)
    return () => ipcRenderer.removeListener('capture:triggered', handler)
  }
}

contextBridge.exposeInMainWorld('kubo', bridge)
contextBridge.exposeInMainWorld('studyLens', bridge)
