import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { ensureDataDir, readState, writeState } from './paths.mjs'
import { patchAsar, readAsar, readEntry, sha256File, verifyPatched } from './asar.mjs'

export const BOOT_PATH = 'out/zcode-mt-theme/boot.mjs'
export const RESTORE_PATH = 'out/zcode-mt-theme/restore.json'
const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const RUNTIME = ['theme.css', 'art.css', 'renderer.js', 'adapter.js', 'bridge.css', 'overrides.css']

function exeName() {
  return process.platform === 'win32' ? 'ZCode.exe' : process.platform === 'darwin' ? 'ZCode' : 'zcode'
}

function fromRegistry() {
  if (process.platform !== 'win32') return []
  const out = []
  for (const hive of ['HKCU', 'HKLM']) {
    let text = ''
    try {
      text = execFileSync('reg', ['query', `${hive}\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall`, '/s', '/f', 'ZCode'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        windowsHide: true,
      })
    } catch {
      continue
    }
    for (const m of text.matchAll(/InstallLocation\s+REG_SZ\s+([^\r\n]+)/g)) out.push(m[1].trim())
    for (const m of text.matchAll(/UninstallString\s+REG_SZ\s+"?([^"\r\n]+)"?/g)) out.push(path.dirname(m[1].trim()))
  }
  return out
}

function candidates() {
  const list = [process.env.ZCODE_DIR, ...fromRegistry()]
  if (process.platform === 'win32') {
    list.push('D:/zcode', 'C:/Program Files/ZCode', 'C:/Program Files (x86)/ZCode', path.join(process.env.LOCALAPPDATA || '', 'Programs', 'ZCode'))
  } else if (process.platform === 'darwin') list.push('/Applications/ZCode.app')
  else list.push('/opt/ZCode', '/usr/lib/zcode')
  return list.filter(Boolean)
}

export function findInstall(input) {
  for (const dir of input ? [input] : candidates()) {
    if (!dir) continue
    const asar = process.platform === 'darwin' ? path.join(dir, 'Contents', 'Resources', 'app.asar') : path.join(dir, 'resources', 'app.asar')
    const exe = process.platform === 'darwin' ? path.join(dir, 'Contents', 'MacOS', exeName()) : path.join(dir, exeName())
    if (fs.existsSync(asar) && fs.existsSync(exe)) return { dir, asar, exe }
  }
  throw new Error('找不到 ZCode 安装目录，请用 --zcode 指定')
}

function findEntry(header, file) {
  let node = { files: header.files }
  for (const part of file.split('/')) node = node?.files?.[part]
  return node
}

function pkgOf(asar) {
  const a = readAsar(asar)
  return JSON.parse(readEntry(a, findEntry(a.header, 'package.json')).toString('utf8'))
}

function bootEntry(asar) {
  const a = readAsar(asar)
  const node = findEntry(a.header, BOOT_PATH)
  return node?.size != null ? readEntry(a, node) : null
}

function backupUsable(state, version, originalAsar) {
  if (!state.backup || !fs.existsSync(state.backup)) return false
  if (state.version !== version) return false
  if (state.originalHash && sha256File(state.backup) !== state.originalHash) return false
  if (originalAsar && sha256File(originalAsar) !== sha256File(state.backup)) return false
  return true
}

function recoverAsar(asar) {
  const prev = `${asar}.prev`
  if (!fs.existsSync(asar) && fs.existsSync(prev)) fs.copyFileSync(prev, asar)
  for (const leftover of [`${asar}.tmp`, prev]) {
    if (fs.existsSync(leftover) && fs.existsSync(asar)) {
      try {
        fs.rmSync(leftover)
      } catch {}
    }
  }
}

function tryRecoverAsar(input) {
  try {
    recoverAsar(findInstall(input).asar)
  } catch {}
}

export function status(input) {
  tryRecoverAsar(input)
  const install = findInstall(input)
  const pkg = pkgOf(install.asar)
  const currentBoot = bootEntry(install.asar)
  const packedBoot = fs.readFileSync(path.join(PACKAGE_ROOT, 'boot', 'boot.mjs'))
  const state = readState()
  let backupVersion = null
  let backupHashOk = false
  if (state.backup && fs.existsSync(state.backup)) {
    try {
      backupVersion = pkgOf(state.backup).version
    } catch {}
    backupHashOk = Boolean(state.originalHash) && sha256File(state.backup) === state.originalHash
  }
  return {
    install,
    patched: Boolean(currentBoot),
    bootMatches: Boolean(currentBoot) && currentBoot.equals(packedBoot),
    main: pkg.main,
    version: pkg.version,
    backup: state.backup || null,
    backupExists: Boolean(state.backup && fs.existsSync(state.backup)),
    backupVersion,
    backupHashOk,
    stateVersion: state.version || null,
    versionMatches: !state.version || state.version === pkg.version,
  }
}

function syncRuntime() {
  const dir = ensureDataDir()
  for (const name of RUNTIME) {
    fs.copyFileSync(path.join(PACKAGE_ROOT, 'assets', 'runtime', name), path.join(dir, 'assets', 'runtime', name))
  }
  return dir
}

function assertNotRunning() {
  if (process.env.ZMT_SKIP_RUNNING_CHECK === '1') return
  if (process.platform !== 'win32') return
  let out = ''
  try {
    out = execFileSync('tasklist', ['/FI', 'IMAGENAME eq ZCode.exe', '/NH'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true })
  } catch {
    return
  }
  if (/ZCode\.exe/i.test(out)) throw new Error('ZCode 正在运行。请从托盘彻底退出后再安装。')
}

export function apply(input) {
  const install = findInstall(input)
  assertNotRunning()
  recoverAsar(install.asar)
  const dir = syncRuntime()
  const state = readState()
  let pkg = pkgOf(install.asar)
  const bootBytes = fs.readFileSync(path.join(PACKAGE_ROOT, 'boot', 'boot.mjs'))

  if (pkg.main === BOOT_PATH) {
    const current = bootEntry(install.asar)
    if (current && current.equals(bootBytes)) {
      // 已经是当前版本的补丁：只同步资源，不碰 asar。
      if (state.version !== pkg.version) writeState({ ...state, version: pkg.version })
      return { ok: true, already: true, install, version: pkg.version }
    }
    // 补丁版本不同：只有「备份与当前版本/哈希完全匹配」时才允许先还原再重打，
    // 否则绝不能把旧备份覆盖到新版 app.asar 上。
    if (!backupUsable(state, pkg.version)) {
      throw new Error(
        `补丁版本与当前 ZCode 不一致，且没有与 ${pkg.version} 匹配的原始备份。` +
          `为避免把旧版本覆盖到新版 ZCode 上，已停止操作。请先还原/重装 ZCode，再重新安装主题。`,
      )
    }
    fs.copyFileSync(state.backup, install.asar)
    pkg = pkgOf(install.asar)
    if (pkg.main === BOOT_PATH) throw new Error('还原备份后 app.asar 仍是补丁状态，备份可能来自其他版本。')
  }

  // 到这里 app.asar 应是未打补丁的原版。备份必须与「当前这份原版」同版本且同哈希；
  // ZCode 升级后旧备份会被丢弃，改为给新版本新建备份。
  const originalHash = sha256File(install.asar)
  let backup = state.backup
  let reuse = backupUsable(state, pkg.version, install.asar) && state.originalHash === originalHash
  if (!reuse) {
    backup = path.join(dir, 'backup', `app.asar.${pkg.version}.${Date.now()}.${originalHash.slice(0, 12)}.bak`)
    fs.copyFileSync(install.asar, backup)
    if (sha256File(backup) !== originalHash) throw new Error('新备份校验失败，未写入 app.asar。')
  }

  patchAsar(install.asar, {
    files: [
      { path: BOOT_PATH, data: bootBytes },
      {
        path: RESTORE_PATH,
        data: Buffer.from(
          JSON.stringify({ tool: 'zcode-mt-theme', version: pkg.version, originalMain: pkg.main, originalHash, backup }, null, 2),
        ),
      },
    ],
    packageJson: { ...pkg, main: BOOT_PATH },
  })
  verifyPatched(install.asar, BOOT_PATH, [BOOT_PATH, RESTORE_PATH])
  const written = bootEntry(install.asar)
  if (!written || !written.equals(bootBytes)) throw new Error('写入后的 boot 内容校验失败。')
  writeState({ ...state, installDir: install.dir, version: pkg.version, backup, originalHash, appliedAt: new Date().toISOString() })
  return { ok: true, install, version: pkg.version, backup, newBackup: !reuse }
}

export function restore(input) {
  const install = findInstall(input)
  assertNotRunning()
  recoverAsar(install.asar)
  const state = readState()
  if (!state.backup || !fs.existsSync(state.backup)) throw new Error('找不到备份')
  const pkg = pkgOf(install.asar)
  if (state.version && state.version !== pkg.version) {
    throw new Error(
      `备份来自 ZCode ${state.version}，当前是 ${pkg.version}。拒绝还原，避免把 ZCode 降级；` +
        `请确认版本后重装 ZCode，或删除旧备份后重新安装主题。`,
    )
  }
  if (state.originalHash && sha256File(state.backup) !== state.originalHash) throw new Error('备份文件哈希校验失败，拒绝还原。')
  if (pkg.main !== BOOT_PATH) {
    if (state.originalHash && sha256File(install.asar) === state.originalHash) return { ok: true, already: true, install }
    throw new Error('当前 app.asar 不是主题补丁状态，且与备份不一致，拒绝覆盖。')
  }
  fs.copyFileSync(state.backup, install.asar)
  if (state.originalHash && sha256File(install.asar) !== state.originalHash) throw new Error('还原后哈希校验失败。')
  writeState({ ...state, restoredAt: new Date().toISOString() })
  return { ok: true, install, backup: state.backup }
}
