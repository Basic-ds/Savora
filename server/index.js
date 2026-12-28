import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ACTIVITY_CATS, CATS } from '../src/lib/data.js'
import { run, context, PROMPT_VERSION } from './agent.js'
import * as cache from './cache.js'
import { authFromEnv } from './supabase.js'
import { createGeminiCaller } from './gemini.js'

try { process.loadEnvFile() } catch (error) { if (error.code !== 'ENOENT') throw error }

const isProd = process.env.NODE_ENV === 'production'
const port = Number(process.env.PORT) || 3000
const host = '0.0.0.0'
const rootDir = resolve(fileURLToPath(new URL('..', import.meta.url)))
const distDir = join(rootDir, 'dist')
const auth = authFromEnv()
const key = process.env.GEMINI_API_KEY
const model = process.env.LLM_MODEL || 'gemini-helium'
const fallback = process.env.LLM_FALLBACK || 'gemini-3.8-flash'
const callLLM = key ? createGeminiCaller({ apiKey: key, model, fallback, logger: { log: console.log, warn: console.warn } }) : null
let hits = []

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.csv': 'text/csv; charset=utf-8',
  '.zip': 'application/zip',
}

const send = (res, status, data) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(data))
}

async function readJson(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 200_000) throw Object.assign(new Error('permintaan terlalu besar'), { status: 413 })
    chunks.push(chunk)
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch {
    throw Object.assign(new Error('JSON tidak valid'), { status: 400 })
  }
}

function validState(state) {
  if (!state || typeof state !== 'object' || Array.isArray(state) ||
      !Number.isFinite(state.monthly) || !state.saldoBase || !Number.isFinite(state.saldoBase.amount) ||
      !state.goal || typeof state.goal.name !== 'string' || !Number.isFinite(state.goal.have) ||
      !Number.isFinite(state.goal.target) || !state.budget ||
      !CATS.every(category => Number.isFinite(state.budget[category])) ||
      !Array.isArray(state.tx) || state.tx.length > 2000) return false
  return state.tx.every(transaction => transaction &&
    typeof transaction.d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(transaction.d) &&
    ['masuk', 'keluar', 'pindah'].includes(transaction.type) && [...CATS, ...ACTIVITY_CATS].includes(transaction.cat) &&
    Number.isFinite(transaction.amt) && typeof transaction.note === 'string' && transaction.note.length <= 500)
}

async function handleChat(req, res) {
  hits = hits.filter(time => time > Date.now() - 60_000)
  let body
  try { body = await readJson(req) } catch (error) {
    return send(res, error.status || 400, { error: error.message })
  }
  const { messages, state } = body || {}
  if (!Array.isArray(messages) || !messages.length || messages.length > 30 ||
      messages.some(message => !message || !['user', 'assistant'].includes(message.role) ||
        typeof message.content !== 'string' || !message.content.trim() || message.content.length > 1000) ||
      messages.at(-1)?.role !== 'user' || !validState(state)) {
    return send(res, 400, { error: 'permintaan tidak valid' })
  }
  const { history, earlier } = context(messages)
  const id = cache.cacheKey(history, state, `${PROMPT_VERSION}:tamu`)
  const saved = id && cache.get(id)
  const wantsStream = /application\/x-ndjson/i.test(req.headers.accept || '') || body?.stream === true
  if (wantsStream) {
    let closed = false
    req.on('close', () => { closed = true })
    res.writeHead(200, {
      'content-type': 'application/x-ndjson; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      'x-accel-buffering': 'no',
    })
    const writeEvt = obj => { if (!closed && !res.writableEnded) res.write(JSON.stringify(obj) + '\n') }
    if (saved) {
      console.log('cache: 0 token')
      writeEvt({ type: 'progress', kind: 'step', label: 'Mengambil jawaban tersimpan…' })
      writeEvt({ type: 'result', data: { ...saved, cached: true } })
      if (!res.writableEnded) res.end()
      return
    }
    if (!callLLM || hits.length >= 20) {
      writeEvt({ type: 'error', status: 503, error: callLLM ? 'terlalu sering' : 'tanpa API key' })
      if (!res.writableEnded) res.end()
      return
    }
    hits.push(Date.now())
    try {
      const out = await run(history, state, callLLM, earlier, evt => writeEvt({ type: 'progress', ...evt }))
      if (out.trace) console.log('jejak:', out.trace.join(', '))
      if (!out.proposals?.length) cache.set(id, out)
      writeEvt({ type: 'result', data: out })
    } catch (error) {
      console.error('Gagal memproses chat:', error.message)
      writeEvt({ type: 'error', status: 502, error: 'chat tidak tersedia' })
    } finally {
      if (!res.writableEnded) res.end()
    }
    return
  }
  if (saved) {
    console.log('cache: 0 token')
    return send(res, 200, { ...saved, cached: true })
  }
  if (!callLLM || hits.length >= 20) {
    return send(res, 503, { error: callLLM ? 'terlalu sering' : 'tanpa API key' })
  }
  hits.push(Date.now())
  try {
    const out = await run(history, state, callLLM, earlier)
    if (out.trace) console.log('jejak:', out.trace.join(', '))
    if (!out.proposals?.length) cache.set(id, out)
    return send(res, 200, out)
  } catch (error) {
    console.error('Gagal memproses chat:', error.message)
    return send(res, 502, { error: 'chat tidak tersedia' })
  }
}

async function serveStatic(res, pathname) {
  let filePath = resolve(distDir, '.' + decodeURIComponent(pathname))
  if (filePath !== distDir && !filePath.startsWith(distDir + '/')) {
    res.writeHead(403); res.end('Forbidden'); return
  }
  try {
    const info = await stat(filePath)
    if (info.isDirectory()) filePath = join(filePath, 'index.html')
  } catch {
    if (extname(pathname)) { res.writeHead(404); res.end('Not found'); return }
    filePath = join(distDir, 'index.html')
  }
  try {
    const content = await readFile(filePath)
    res.writeHead(200, { 'content-type': MIME[extname(filePath)] || 'application/octet-stream' })
    res.end(content)
  } catch {
    res.writeHead(404); res.end('Not found')
  }
}

async function start() {
  const vite = isProd ? null : await (await import('vite')).createServer({
    root: rootDir,
    server: { middlewareMode: true, allowedHosts: true, hmr: false },
    appType: 'spa',
  })
  createServer(async (req, res) => {
    const pathname = new URL(req.url || '/', 'http://localhost').pathname
    if (pathname === '/api/account') {
      if (req.method !== 'DELETE') return send(res, 405, { error: 'Metode tidak diizinkan.' })
      if (!auth) return send(res, 503, { error: 'Login belum dikonfigurasi di server.' })
      try {
        const { status = 200, ...payload } = await auth.deleteAccount(req)
        return send(res, status, payload)
      } catch (error) {
        console.error('Gagal menghapus akun:', error.message)
        return send(res, 502, { error: 'gagal' })
      }
    }
    if (pathname === '/api/chat') {
      if (req.method !== 'POST') return send(res, 405, { error: 'Metode tidak diizinkan.' })
      return handleChat(req, res)
    }
    if (pathname.startsWith('/api/')) return send(res, 404, {})
    if (vite) return vite.middlewares(req, res, () => { res.writeHead(404); res.end('Not found') })
    return serveStatic(res, pathname)
  }).listen(port, host, () => {
    console.log(`Savora di http://${host}:${port} (${isProd ? 'prod' : 'dev'}, LLM ${key ? model : 'nonaktif (isi GEMINI_API_KEY)'}, login ${auth ? 'aktif' : 'belum dikonfigurasi'})`)
  })
}

start()
