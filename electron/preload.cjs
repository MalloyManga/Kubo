const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('studyLens', {
  platform: 'electron',
  showCapture: () => ipcRenderer.invoke('capture:show'),
  hideCapture: () => ipcRenderer.invoke('capture:hide'),
  setInteractive: (interactive) => ipcRenderer.invoke('capture:set-interactive', interactive),
  captureScreen: (rect) => ipcRenderer.invoke('capture:screen', rect),
  onCaptureTriggered: (callback) => {
    const handler = () => callback()
    ipcRenderer.on('capture:triggered', handler)
    return () => ipcRenderer.removeListener('capture:triggered', handler)
  }
})
