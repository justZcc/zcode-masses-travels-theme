#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { apply, restore, status } from '../lib/install.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { readConfig, writeConfig, ensureDataDir, dataDir } from '../lib/paths.mjs'

function note(line) {
  try {
    ensureDataDir()
    fs.appendFileSync(path.join(dataDir(), 'install.log'), `[${new Date().toISOString()}] ${line}
`)
  } catch {}
}

function zcodeRunning() {
  if (process.platform !== 'win32') return false
  try {
    const out = execFileSync('tasklist', ['/FI', 'IMAGENAME eq ZCode.exe', '/NH'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      windowsHide: true,
    })
    return /ZCode\.exe/i.test(out)
  } catch {
    return false
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const argv = process.argv.slice(2)
const cmd = argv[0] || 'status'
const arg = (n) => {
  const i = argv.indexOf(n)
  return i >= 0 ? argv[i + 1] : undefined
}
const print = (o) => console.log(JSON.stringify(o, null, 2))

async function main() {
  if (cmd === 'status') return print(status(arg('--zcode')))
  if (cmd === 'apply') return print(apply(arg('--zcode')))
  if (cmd === 'restore') return print(restore(arg('--zcode')))
  if (cmd === 'wait') {
    // 双击安装时 ZCode 通常还在托盘里：等它完全退出再写 app.asar
    const limit = Number(process.env.ZMT_WAIT_MS) || 15 * 60 * 1000
    const finish = () => (argv.includes('--restore') ? restore(arg('--zcode')) : apply(arg('--zcode')))
    note('wait started, running=' + zcodeRunning())
    if (!zcodeRunning()) return print(finish())
    console.log('')
    console.log('  ZCode 还在运行。')
    console.log('  请双击右下角托盘里的 ZCode 图标 → 右键 → 「退出」，或任务管理器结束 ZCode.exe。')
    console.log('  脚本会自动等你退出，然后继续安装（最多等 15 分钟）…')
    const deadline = Date.now() + limit
    while (zcodeRunning() && Date.now() < deadline) await sleep(1000)
    if (zcodeRunning()) throw new Error('等待超时：ZCode 仍在运行')
    await sleep(1500)
    note('zcode exited, applying')
    try {
      const out = finish()
      note('done: ' + JSON.stringify(out))
      return print(out)
    } catch (err) {
      note('failed: ' + ((err && err.message) || err))
      throw err
    }
  }
  if (cmd === 'config') {
    if (argv[1] === 'set') {
      const kv = argv[2] || ''
      const [k, v] = kv.split('=')
      if (!['enabled', 'motion'].includes(k)) throw new Error('只能设置 enabled / motion')
      const next = writeConfig({ [k]: v === 'true' })
      if (k === 'enabled') console.error('enabled 改变后界面会自动刷新一次。')
      return print(next)
    }
    return print(readConfig())
  }
  console.log('用法: zcode-mt <status|apply|wait|restore|config [set enabled|motion>true|false]> [--zcode <目录>]')
  process.exit(1)
}

try {
  await main()
} catch (err) {
  console.error('\n[失败] ' + ((err && err.message) || err))
  console.error('没有写入任何东西。按提示处理后可以重试。')
  process.exit(1)
}
