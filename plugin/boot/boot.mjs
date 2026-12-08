// zcode-mt-theme bootstrap：注入《众生行记》主题（原版 theme.css + renderer.js + 宿主适配层）。
import { app, BrowserWindow } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'

const DATA = process.env.ZMT_DATA || path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'zcode-mt-theme')
const RUNTIME = path.join(DATA, 'assets', 'runtime')
const CONFIG = path.join(DATA, 'config.json')

function log(line) {
  try {
    fs.mkdirSync(DATA, { recursive: true })
    fs.appendFileSync(path.join(DATA, 'boot.log'), `[${new Date().toISOString()}] ${line}\n`)
  } catch {}
}

function readConfig() {
  try {
    return { enabled: true, motion: true, motionOnThread: false, ...JSON.parse(fs.readFileSync(CONFIG, 'utf8')) }
  } catch {
    return { enabled: true, motion: true, motionOnThread: false }
  }
}

function read(name) {
  try {
    return fs.readFileSync(path.join(RUNTIME, name), 'utf8')
  } catch {
    return ''
  }
}

const adapterJs = read('adapter.js')
const bridgeCss = read('bridge.css')
const overridesCss = read('overrides.css')
const rendererJs = read('renderer.js')
const css = read('theme.css') + String.fromCharCode(10) + read('art.css')

async function inject(win) {
  if (!win || win.isDestroyed()) return
  try {
    const url = win.webContents.getURL()
    if (!url.includes('/renderer/index.html')) return
    if (!adapterJs || !rendererJs || !css) return
    const cfg = readConfig()
    const wc = win.webContents
    {
      await wc.executeJavaScript(
        `(() => {
          for (const [id, text] of [['zmt-bridge', ${JSON.stringify(bridgeCss)}], ['zmt-overrides', ${JSON.stringify(overridesCss)}]]) {
            let s = document.getElementById(id); if (!s) { s = document.createElement('style'); s.id = id; document.head.appendChild(s); }
            s.textContent = text;
          }
          window.__ZMT = ${JSON.stringify({ enabled: cfg.enabled, motion: cfg.motion, motionOnThread: cfg.motionOnThread })};
          ${adapterJs}
          return 'adapter';
        })()`,
        true,
      )
    }
    await wc.executeJavaScript(
      `(${rendererJs})(${JSON.stringify({ version: 'mt-port-1', enabled: cfg.enabled, motion: cfg.motion, css })}); 'theme'`,
      true,
    )
  } catch (err) {
    log('inject failed: ' + ((err && err.message) || err))
  }
}

app.on('browser-window-created', (_event, win) => {
  win.webContents.on('dom-ready', () => inject(win))
})

try {
  await import('../main/index.js')
} catch (err) {
  log('import main failed: ' + (err && err.stack))
  throw err
}

app.whenReady().then(() => {
  for (const win of BrowserWindow.getAllWindows()) inject(win)
})

let lastMtime = 0
let lastCfg = readConfig()
try {
  lastMtime = fs.statSync(CONFIG).mtimeMs
} catch {}
setInterval(() => {
  let mtime = 0
  try {
    mtime = fs.statSync(CONFIG).mtimeMs
  } catch {}
  if (!mtime || mtime === lastMtime) return
  lastMtime = mtime
  const cfg = readConfig()
  // enabled 改变无法在已注入的页面上干净回滚（品牌/rail/chrome 已经进 DOM），
  // 直接刷新 renderer：dom-ready 后会按新配置重新注入，disabled 时 adapter 不落任何节点。
  const enabledChanged = cfg.enabled !== lastCfg.enabled
  lastCfg = cfg
  for (const win of BrowserWindow.getAllWindows()) {
    if (win.isDestroyed()) continue
    const url = win.webContents.getURL()
    if (!url.includes('/renderer/index.html')) continue
    if (enabledChanged) {
      log('enabled changed -> reload renderer')
      win.webContents.reload()
    } else {
      inject(win)
    }
  }
}, 1500)

process.on('uncaughtException', (err) => log('uncaught: ' + (err && err.stack)))
process.on('unhandledRejection', (err) => log('unhandled: ' + (err && err.stack)))
