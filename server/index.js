import { createServer } from 'node:http'
import { CATS } from '../src/lib/data.js'
import { run, context, PROMPT_VERSION } from './agent.js'
import * as cache from './cache.js'
import { authFromEnv } from './supabase.js'
import { createGeminiCallLLM } from './gemini.js'

try { process.loadEnvFile() } catch (error) { if (error.code !== 'ENOENT') throw error }

const port = Number(process.env.PORT) || 8787
const auth = authFromEnv()
const key = process.env.GEMINI_API_KEY
const model = process.env.LLM_MODEL || 'gemini-3.5-flash-lite'
const fallback = process.env.LLM_FALLBACK || 'gemini-3.8-flash'
const baseUrl = process.env.LLM_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta/openai'
const callLLM = key ? createGeminiCallLLM({ apiKey: key, model, fallback, baseUrl }) : null
let hits = []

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
    ['masuk', 'keluar', 'pindah'].includes(transaction.type) && CATS.includes(transaction.cat) &&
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

const server = createServer(async (req, res) => {
  if (req.method === 'DELETE' && req.url === '/api/account') {
    if (!auth) return send(res, 503, { error: 'Login belum dikonfigurasi di server.' })
    try {
      const { status = 200, ...payload } = await auth.deleteAccount(req)
      return send(res, status, payload)
    } catch (error) {
      console.error('Gagal menghapus akun:', error.message)
      return send(res, 502, { error: 'gagal' })
    }
  }
  if (req.method !== 'POST' || req.url !== '/api/chat') return send(res, 404, {})
  return handleChat(req, res)
})

server.listen(port, '127.0.0.1', () => {
  console.log(`API di :${port}, LLM ${key ? model : 'nonaktif (isi GEMINI_API_KEY)'}, login ${auth ? 'aktif' : 'belum dikonfigurasi'}`)
})
