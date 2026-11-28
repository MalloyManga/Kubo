const { app, BrowserWindow } = require('electron')
const path = require('node:path')

const DEV_APP_URL = 'http://127.0.0.1:5173'
const DIST_INDEX = path.join(__dirname, '../dist/index.html')
const APP_ICON = path.join(__dirname, '../build/icon.png')

let mainWindow = null

function isAllowedNavigation(target) {
  try {
    const url = new URL(target)
    if (app.isPackaged) return url.protocol === 'file:' && url.pathname === DIST_INDEX
    return url.origin === new URL(DEV_APP_URL).origin
  } catch {
    return false
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    backgroundColor: '#f5f5f2',
    icon: APP_ICON,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  mainWindow.setMenuBarVisibility(false)
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  mainWindow.webContents.on('will-navigate', (event, target) => {
    if (isAllowedNavigation(target)) return
    event.preventDefault()
  })

  if (app.isPackaged) {
    void mainWindow.loadFile(DIST_INDEX)
  } else {
    void mainWindow.loadURL(DEV_APP_URL)
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

app.whenReady().then(() => {
  if (process.platform === 'darwin' && app.dock?.setIcon) app.dock.setIcon(APP_ICON)
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
