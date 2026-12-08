import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export function dataDir() {
  if (process.env.ZMT_DATA) return process.env.ZMT_DATA
  return path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'zcode-mt-theme')
}

export function ensureDataDir() {
  const dir = dataDir()
  fs.mkdirSync(path.join(dir, 'backup'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'assets', 'runtime'), { recursive: true })
  return dir
}

export const DEFAULTS = { enabled: true, motion: true, motionOnThread: false }

export function readConfig() {
  try {
    return { ...DEFAULTS, ...JSON.parse(fs.readFileSync(path.join(dataDir(), 'config.json'), 'utf8')) }
  } catch {
    return { ...DEFAULTS }
  }
}

export function writeConfig(next) {
  ensureDataDir()
  const file = path.join(dataDir(), 'config.json')
  let cur = {}
  try {
    cur = JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {}
  fs.writeFileSync(file, JSON.stringify({ ...cur, ...next }, null, 2))
  return readConfig()
}

export function readState() {
  try {
    return JSON.parse(fs.readFileSync(path.join(dataDir(), 'state.json'), 'utf8'))
  } catch {
    return {}
  }
}

export function writeState(state) {
  ensureDataDir()
  fs.writeFileSync(path.join(dataDir(), 'state.json'), JSON.stringify(state, null, 2))
}
