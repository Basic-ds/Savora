import { createServer } from 'node:http'
import { CATS } from '../src/lib/data.js'
import { run } from './agent.js'

try { process.loadEnvFile() } catch { /* .env bersifat opsional */ }

const { GEMINI_API_KEY: key, LLM_MODEL: model = 'gemini-3.8-flash', LLM_BASE_URL: base = 'https://generativelanguage.googleapis.com/v1beta/openai' } = process.env
let hits = []

const validState = state => {
  if (!state || typeof state !== 'object' || !Number.isFinite(state.saldo) ||
      typeof state.next !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(state.next)) return false
  if (!state.goal || typeof state.goal.name !== 'string' || !Number.isFinite(state.goal.have) ||
      !Number.isFinite(state.goal.target)) return false
  if (!state.budget || !CATS.every(category => Number.isFinite(state.budget[category]))) return false
  if (!Array.isArray(state.tx) || state.tx.length > 2000) return false
  return state.tx.every(transaction => transaction &&
    typeof transaction.d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(transaction.d) &&
    ['masuk', 'keluar', 'pindah'].includes(transaction.type) && CATS.includes(transaction.cat) &&
    Number.isFinite(transaction.amt) && typeof transaction.note === 'string' && transaction.note.length <= 500)
}

async function callLLM(body) {
  const models = [...new Set([model, process.env.LLM_FALLBACK || 'gemini-3.5-flash-lite'])]
  let error
  for (const selectedModel of models) {
    try {
      const r = await fetch(`${base.replace(/\/+$/, '')}/chat/completions`, {
        method: 'POST',
        signal: AbortSignal.timeout(30000),
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify({ model: selectedModel, reasoning_effort: 'low', ...body })
      })
      if (r.ok) {
        const data = await r.json()
        return data.choices[0].message
      }
      error = new Error(`LLM returned ${r.status}: ${await r.text()}`)
      if (r.status !== 429 && r.status < 500) throw error
    } catch (e) {
      error = e
      if (e.name !== 'TimeoutError' && !e.message?.startsWith('LLM returned 4')) throw e
    }
  }
  throw error
}

const server = createServer(async (req, res) => {
  const send = (code, data) => {
    res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify(data))
  }
  if (req.method !== 'POST' || req.url !== '/api/chat') return send(404, {})

  hits = hits.filter(time => time > Date.now() - 60000)
  if (!key || hits.length >= 20) return send(503, { error: key ? 'terlalu sering' : 'tanpa API key' })
  hits.push(Date.now())

  let raw = ''
  try {
    for await (const chunk of req) {
      raw += chunk
      if (raw.length > 2e5) return send(413, { error: 'permintaan terlalu besar' })
    }
  } catch (error) {
    console.error('Gagal membaca permintaan chat:', error.message)
    return send(400, { error: 'permintaan tidak valid' })
  }

  let body
  try { body = JSON.parse(raw) } catch { return send(400, { error: 'JSON tidak valid' }) }

  const { messages, state, consent } = body || {}
  if (consent !== true || !Array.isArray(messages) || messages.length > 30 || !validState(state) ||
      messages.some(message => !message || !['user', 'assistant'].includes(message.role) ||
        typeof message.content !== 'string' || !message.content.trim() || message.content.length > 500) ||
      messages[messages.length - 1]?.role !== 'user') {
    return send(400, { error: 'permintaan tidak valid atau persetujuan belum diberikan' })
  }

  const history = messages.slice(-9).map(message => ({ role: message.role, content: message.content }))
  while (history[0]?.role === 'assistant') history.shift()
  try {
    return send(200, await run(history, state, callLLM))
  } catch (error) {
    console.error('Gagal memproses chat:', error.message)
    return send(502, { error: 'chat tidak tersedia' })
  }
})

server.listen(8787, '127.0.0.1', () => console.log(`API di :8787, LLM ${key ? model : 'nonaktif (isi GEMINI_API_KEY)'}`))
