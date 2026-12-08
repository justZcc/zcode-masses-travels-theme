// 追加式 app.asar 补丁 / 还原。
import fs from 'node:fs'
import crypto from 'node:crypto'

const align4 = (n) => (n + 3) & ~3

export function readAsar(file) {
  const fd = fs.openSync(file, 'r')
  try {
    const size = fs.fstatSync(fd).size
    const prefix = Buffer.alloc(16)
    if (size >= 16) fs.readSync(fd, prefix, 0, 16, 0)
    const pickle = prefix.readUInt32LE(4)
    const jsonLength = prefix.readUInt32LE(12)
    const dataOffset = 8 + pickle
    if (size < 16 || jsonLength < 2 || 16 + jsonLength > size || dataOffset > size) {
      throw new Error(`${file} 不是可读的 asar`)
    }
    const json = Buffer.alloc(jsonLength)
    fs.readSync(fd, json, 0, jsonLength, 16)
    return { path: file, header: JSON.parse(json.toString('utf8')), dataOffset, dataSize: size - dataOffset }
  } finally {
    fs.closeSync(fd)
  }
}

export function readEntry(archive, entry) {
  const fd = fs.openSync(archive.path, 'r')
  try {
    const buf = Buffer.alloc(Number(entry.size))
    fs.readSync(fd, buf, 0, Number(entry.size), archive.dataOffset + Number(entry.offset))
    return buf
  } finally {
    fs.closeSync(fd)
  }
}

function findEntry(header, file) {
  let node = { files: header.files }
  for (const part of file.split('/')) node = node?.files?.[part]
  return node
}

function ensureDir(header, dir) {
  let node = { files: header.files }
  for (const part of dir.split('/').filter(Boolean)) {
    if (!node.files[part]) node.files[part] = { files: {} }
    node = node.files[part]
    if (!node.files) node.files = {}
  }
  return node
}

export function sha256File(file) {
  const h = crypto.createHash('sha256')
  const fd = fs.openSync(file, 'r')
  try {
    const buf = Buffer.alloc(8 * 1024 * 1024)
    let pos = 0
    for (;;) {
      const n = fs.readSync(fd, buf, 0, buf.length, pos)
      if (!n) break
      h.update(buf.subarray(0, n))
      pos += n
    }
  } finally {
    fs.closeSync(fd)
  }
  return h.digest('hex')
}

export function patchAsar(file, { files, packageJson }) {
  const archive = readAsar(file)
  const header = structuredClone(archive.header)
  let cursor = archive.dataSize
  const blobs = []

  for (const item of files) {
    const data = Buffer.isBuffer(item.data) ? item.data : Buffer.from(item.data)
    const parts = item.path.split('/')
    const name = parts.pop()
    ensureDir(header, parts.join('/')).files[name] = { size: data.length, offset: String(cursor) }
    blobs.push(data)
    cursor += data.length
  }
  const pkgBuf = Buffer.from(JSON.stringify(packageJson, null, 2))
  header.files['package.json'] = { size: pkgBuf.length, offset: String(cursor) }
  blobs.push(pkgBuf)
  cursor += pkgBuf.length

  const json = Buffer.from(JSON.stringify(header))
  const pickle = align4(json.length + 8)
  const dataOffset = 8 + pickle
  const prefix = Buffer.alloc(16)
  prefix.writeUInt32LE(4, 0)
  prefix.writeUInt32LE(pickle, 4)
  prefix.writeUInt32LE(pickle - 4, 8)
  prefix.writeUInt32LE(json.length, 12)

  const tmp = `${file}.tmp`
  const out = fs.openSync(tmp, 'w')
  try {
    fs.writeSync(out, prefix, 0, 16, 0)
    fs.writeSync(out, json, 0, json.length, 16)
    const pad = Buffer.alloc(dataOffset - 16 - json.length)
    if (pad.length) fs.writeSync(out, pad, 0, pad.length, 16 + json.length)
    const chunk = Buffer.alloc(8 * 1024 * 1024)
    const fd = fs.openSync(file, 'r')
    try {
      for (let copied = 0; copied < archive.dataSize; ) {
        const n = fs.readSync(fd, chunk, 0, Math.min(chunk.length, archive.dataSize - copied), archive.dataOffset + copied)
        if (!n) throw new Error('复制 data 区时提前结束')
        fs.writeSync(out, chunk, 0, n, dataOffset + copied)
        copied += n
      }
    } finally {
      fs.closeSync(fd)
    }
    let pos = dataOffset + archive.dataSize
    for (const blob of blobs) {
      fs.writeSync(out, blob, 0, blob.length, pos)
      pos += blob.length
    }
  } finally {
    fs.closeSync(out)
  }
  // 先确认 tmp 是可解析的 asar，再替换；并保留 .prev 供中断后恢复。
  readAsar(tmp)
  const prev = `${file}.prev`
  try {
    fs.copyFileSync(file, prev)
  } catch {}
  fs.rmSync(file)
  try {
    fs.renameSync(tmp, file)
  } catch (err) {
    if (!fs.existsSync(file) && fs.existsSync(prev)) fs.copyFileSync(prev, file)
    throw err
  }
  try {
    fs.rmSync(prev)
  } catch {}
}

export function verifyPatched(file, main, paths) {
  const a = readAsar(file)
  const pkg = JSON.parse(readEntry(a, findEntry(a.header, 'package.json')).toString('utf8'))
  if (pkg.main !== main) throw new Error(`main 不是 ${main}`)
  for (const p of paths) {
    const e = findEntry(a.header, p)
    if (!e || e.size == null) throw new Error(`补丁文件缺失：${p}`)
  }
}
