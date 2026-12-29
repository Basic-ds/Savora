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
const host = process.env.HOST || (isProd || process.platform !== 'win32' ? '0.0.0.0' : '127.0.0.1')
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

const CORS_ALLOWED = new Set([
  'capacitor://localhost',
  'https://localhost',
  'http://localhost',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  ...(process.env.CORS_ORIGINS || '').split(',').map(o => o.trim().replace(/\/+$/, '')).filter(Boolean),
])

function corsHeaders(req) {
  const origin = (req?.headers?.origin || '').trim().replace(/\/+$/, '')
  if (!origin || !CORS_ALLOWED.has(origin)) return {}
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
    'access-control-allow-headers': 'Content-Type, Authorization, Accept',
    'access-control-max-age': '86400',
    'vary': 'Origin',
  }
}

const send = (res, status, data, extra = {}) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...extra })
  res.end(JSON.stringify(data))
}

async function readJson(req) {
  if (req.body !== undefined) {
    const isObj = req.body !== null && typeof req.body === 'object' && !Buffer.isBuffer(req.body)
    const raw = Buffer.isBuffer(req.body) ? req.body
      : typeof req.body === 'string' ? Buffer.from(req.body)
      : isObj ? Buffer.from(JSON.stringify(req.body))
      : null
    if (raw) {
      if (raw.length > 200_000) throw Object.assign(new Error('permintaan terlalu besar'), { status: 413 })
      if (isObj) return req.body
      try { return JSON.parse(raw.toString('utf8')) } catch {
        throw Object.assign(new Error('JSON tidak valid'), { status: 400 })
      }
    }
  }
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
  const cors = corsHeaders(req)
  hits = hits.filter(time => time > Date.now() - 60_000)
  let body
  try { body = await readJson(req) } catch (error) {
    return send(res, error.status || 400, { error: error.message }, cors)
  }
  const { messages, state } = body || {}
  if (!Array.isArray(messages) || !messages.length || messages.length > 30 ||
    messages.some(message => !message || !['user', 'assistant'].includes(message.role) ||
      typeof message.content !== 'string' || !message.content.trim() || message.content.length > 1000) ||
    messages.at(-1)?.role !== 'user' || !validState(state)) {
    return send(res, 400, { error: 'permintaan tidak valid' }, cors)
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
      ...corsHeaders(req),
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
    return send(res, 200, { ...saved, cached: true }, cors)
  }
  if (!callLLM || hits.length >= 20) {
    return send(res, 503, { error: callLLM ? 'terlalu sering' : 'tanpa API key' }, cors)
  }
  hits.push(Date.now())
  try {
    const out = await run(history, state, callLLM, earlier)
    if (out.trace) console.log('jejak:', out.trace.join(', '))
    if (!out.proposals?.length) cache.set(id, out)
    return send(res, 200, out, cors)
  } catch (error) {
    console.error('Gagal memproses chat:', error.message)
    return send(res, 502, { error: 'chat tidak tersedia' }, cors)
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

export async function handleApi(req, res, forcedPathname = null) {
  const pathname = forcedPathname || new URL(req.url || '/', 'http://localhost').pathname
  const cors = corsHeaders(req)
  if (req.method === 'OPTIONS') {
    res.writeHead(204, cors)
    res.end()
    return
  }
  if (pathname === '/api/health') {
    return send(res, 200, { ok: true }, cors)
  }
  if (pathname === '/api/account') {
    if (req.method !== 'DELETE') return send(res, 405, { error: 'Metode tidak diizinkan.' }, cors)
    if (!auth) return send(res, 503, { error: 'Login belum dikonfigurasi di server.' }, cors)
    let body
    try { body = await readJson(req) } catch (error) {
      return send(res, error.status || 400, { error: error.message }, cors)
    }
    try {
      const { status = 200, ...payload } = await auth.deleteAccount(req, body)
      return send(res, status, payload, cors)
    } catch (error) {
      console.error('Gagal menghapus akun:', error.message)
      return send(res, 502, { error: 'gagal' }, cors)
    }
  }
  if (pathname === '/api/chat') {
    if (req.method !== 'POST') return send(res, 405, { error: 'Metode tidak diizinkan.' }, cors)
    return handleChat(req, res)
  }
  return send(res, 404, {}, cors)
}

async function start() {
  const vite = isProd ? null : await (await import('vite')).createServer({
    root: rootDir,
    server: { middlewareMode: true, allowedHosts: true, hmr: false },
    appType: 'spa',
  })
  createServer(async (req, res) => {
    const pathname = new URL(req.url || '/', 'http://localhost').pathname
    if (pathname.startsWith('/api/')) return handleApi(req, res, pathname)
    if (vite) return vite.middlewares(req, res, () => { res.writeHead(404); res.end('Not found') })
    return serveStatic(res, pathname)
  }).listen(port, host, () => {
    console.log(`Savora di http://${host === '0.0.0.0' ? 'localhost' : host}:${port} (${isProd ? 'prod' : 'dev'}, LLM ${key ? model : 'nonaktif (isi GEMINI_API_KEY)'}, login ${auth ? 'aktif' : 'belum dikonfigurasi'})`)
  })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) start()
