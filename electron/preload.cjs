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
  windowControls
}

contextBridge.exposeInMainWorld('kubo', bridge)
