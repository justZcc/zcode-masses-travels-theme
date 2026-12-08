#!/usr/bin/env node
import readline from 'node:readline'
import { status } from './install.mjs'
import { readConfig, writeConfig } from './paths.mjs'

const VERSION = '0.2.0'
const TOOLS = [
  { name: 'zmt_status', description: '查看众生行记主题补丁状态（是否已写入 app.asar）。', inputSchema: { type: 'object', properties: {} } },
  { name: 'zmt_config_get', description: '读取主题配置（enabled / motion）。', inputSchema: { type: 'object', properties: {} } },
  {
    name: 'zmt_config_set',
    description: '开关主题（enabled，界面会自动刷新）或星盘动画（motion，立即生效）。',
    inputSchema: { type: 'object', properties: { key: { type: 'string', enum: ['enabled', 'motion'] }, value: { type: 'boolean' } }, required: ['key', 'value'] },
  },
]

const text = (v) => ({ content: [{ type: 'text', text: typeof v === 'string' ? v : JSON.stringify(v, null, 2) }] })

function callTool(name, args) {
  try {
    if (name === 'zmt_status') {
      const s = status()
      return text({
        patched: s.patched,
        bootMatches: s.bootMatches,
        main: s.main,
        zcodeVersion: s.version,
        backupExists: s.backupExists,
        backupVersion: s.backupVersion,
        backupHashOk: s.backupHashOk,
        versionMatches: s.versionMatches,
        config: readConfig(),
      })
    }
    if (name === 'zmt_config_get') return text(readConfig())
    if (name === 'zmt_config_set') {
      if (!['enabled', 'motion'].includes(args.key)) throw new Error('key 只能是 enabled / motion')
      return text({ ok: true, config: writeConfig({ [args.key]: args.value === true }), reloading: args.key === 'enabled' })
    }
    throw new Error('未知工具：' + name)
  } catch (err) {
    return { content: [{ type: 'text', text: String((err && err.message) || err) }], isError: true }
  }
}

const send = (m) => process.stdout.write(JSON.stringify(m) + '\n')
const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity })
rl.on('line', (line) => {
  const raw = line.trim()
  if (!raw) return
  let msg
  try {
    msg = JSON.parse(raw)
  } catch {
    return
  }
  const { id, method } = msg
  if (method === 'initialize') {
    send({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: (msg.params && msg.params.protocolVersion) || '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'zcode-mt-theme', version: VERSION },
      },
    })
    return
  }
  if (method === 'notifications/initialized' || method === 'initialized') return
  if (method === 'ping') return send({ jsonrpc: '2.0', id, result: {} })
  if (method === 'tools/list') return send({ jsonrpc: '2.0', id, result: { tools: TOOLS } })
  if (method === 'tools/call') {
    const p = msg.params || {}
    send({ jsonrpc: '2.0', id, result: callTool(p.name, p.arguments || {}) })
    return
  }
  if (id !== undefined) send({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found: ' + method } })
})
