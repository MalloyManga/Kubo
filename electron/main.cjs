const { app, BrowserWindow, desktopCapturer, globalShortcut, ipcMain, Menu, screen, Tray } = require('electron')
const path = require('node:path')

const SITE_URL = 'https://studylens-i68p2x8jx2u.qoder.zone'
const CAPTURE_SHORTCUT = 'CommandOrControl+Shift+L'

let captureWindow = null
let tray = null
let quitting = false

function createTray() {
  try {
    tray = new Tray(path.join(__dirname, '../build/icon.png'))
    tray.setToolTip('StudyLens')
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'StudyLens', enabled: false },
      { type: 'separator' },
      { label: `Start capture (${CAPTURE_SHORTCUT})`, click: showCapture },
      { type: 'separator' },
      { label: 'Quit', click: () => app.quit() }
    ]))
  } catch (error) {
    console.warn('StudyLens 托盘创建失败，全局快捷键仍可使用。', error)
  }
}

function isAllowedNavigation(target) {
  try {
    return new URL(target).origin === new URL(app.isPackaged ? SITE_URL : 'http://127.0.0.1:5173').origin
  } catch {
    return false
  }
}

function isTrustedCaptureSender(event) {
  return Boolean(captureWindow && event.senderFrame === captureWindow.webContents.mainFrame)
}

function createCaptureWindow() {
  const display = screen.getPrimaryDisplay()
  const { x, y, width, height } = display.bounds

  captureWindow = new BrowserWindow({
    x,
    y,
    width,
    height,
    show: false,
    transparent: true,
    backgroundColor: '#00000000',
    frame: false,
    hasShadow: false,
    roundedCorners: false,
    resizable: false,
    movable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    focusable: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  captureWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  captureWindow.webContents.on('will-navigate', (event, target) => {
    if (isAllowedNavigation(target)) return
    event.preventDefault()
    console.warn('StudyLens 已阻止外部页面导航。')
  })

  if (!app.isPackaged) {
    void captureWindow.loadURL('http://127.0.0.1:5173')
  } else {
    void captureWindow.loadURL(SITE_URL)
  }

  captureWindow.on('close', (event) => {
    if (quitting) return
    event.preventDefault()
    captureWindow?.hide()
  })
}

function showCapture() {
  if (!captureWindow) createCaptureWindow()
  captureWindow?.setAlwaysOnTop(true)
  captureWindow?.setIgnoreMouseEvents(false)
  captureWindow?.show()
  captureWindow?.webContents.send('capture:triggered')
}

function hideCapture() {
  captureWindow?.hide()
  captureWindow?.setIgnoreMouseEvents(true)
}

function normalizeRect(rect) {
  const display = screen.getPrimaryDisplay()
  const x = Math.max(0, Math.min(display.bounds.width, Math.round(Number(rect.x) || 0)))
  const y = Math.max(0, Math.min(display.bounds.height, Math.round(Number(rect.y) || 0)))
  const width = Math.max(1, Math.min(display.bounds.width - x, Math.round(Number(rect.width) || 0)))
  const height = Math.max(1, Math.min(display.bounds.height - y, Math.round(Number(rect.height) || 0)))
  return { x, y, width, height }
}

async function captureScreen(_event, rect) {
  const normalized = normalizeRect(rect)
  const display = screen.getPrimaryDisplay()
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: display.size,
    fetchWindowIcons: false
  })
  const source = sources.find((item) => item.display_id === display.id.toString()) ?? sources[0]

  if (!source || source.thumbnail.isEmpty()) {
    throw new Error('无法读取屏幕，请检查系统屏幕捕获权限。')
  }

  const cropped = source.thumbnail.crop(normalized)
  if (cropped.isEmpty()) {
    throw new Error('截图区域为空，请重新框选。')
  }

  return {
    dataUrl: cropped.toDataURL(),
    mimeType: 'image/png',
    width: normalized.width,
    height: normalized.height
  }
}

app.whenReady().then(() => {
  createCaptureWindow()
  createTray()

  const registered = globalShortcut.register(CAPTURE_SHORTCUT, showCapture)
  if (!registered) {
    console.warn(`StudyLens 全局快捷键注册失败：${CAPTURE_SHORTCUT} 不可用，可能已被其他应用占用；请使用托盘菜单 Start capture。`)
  } else {
    console.info(`StudyLens 全局快捷键已注册：${CAPTURE_SHORTCUT}`)
  }

  ipcMain.handle('capture:show', (event) => {
    if (!isTrustedCaptureSender(event)) throw new Error('Untrusted capture request')
    showCapture()
  })
  ipcMain.handle('capture:hide', (event) => {
    if (!isTrustedCaptureSender(event)) throw new Error('Untrusted capture request')
    hideCapture()
  })
  ipcMain.handle('capture:set-interactive', (event, interactive) => {
    if (!isTrustedCaptureSender(event)) throw new Error('Untrusted capture request')
    captureWindow?.setIgnoreMouseEvents(!Boolean(interactive))
  })
  ipcMain.handle('capture:screen', (event, rect) => {
    if (!isTrustedCaptureSender(event)) throw new Error('Untrusted capture request')
    return captureScreen(event, rect)
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createCaptureWindow()
})

app.on('will-quit', () => {
  quitting = true
  globalShortcut.unregisterAll()
  if (tray && !tray.isDestroyed()) tray.destroy()
  tray = null
})
