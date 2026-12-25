import { createServer } from 'node:http'
import { run, context, PROMPT_VERSION } from './agent.js'
import * as cache from './cache.js'
import { authFromEnv } from './supabase.js'
try { process.loadEnvFile() } catch { /* tanpa .env */ }
const auth = authFromEnv()
const { GEMINI_API_KEY: key, LLM_MODEL: model = 'gemini-3.5-flash-lite', LLM_BASE_URL: base = 'https://generativelanguage.googleapis.com/v1beta/openai' } = process.env
let hits = [] // shortcut: batas global 20 per menit; pakai batas per pengguna kalau sudah ada login
const models = [...new Set([model, process.env.LLM_FALLBACK || 'gemini-3.8-flash'])]
async function callLLM(body, event) {
  let error
  // model penuh, kuota habis, atau timeout: coba model cadangan sekali
  for (const m of models) {
    const started = Date.now()
    try {
      const r = await fetch(`${base}/chat/completions`, { method: 'POST', signal: AbortSignal.timeout(8000),
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ model: m, reasoning_effort: 'low', ...body }) })
      if (r.ok) {
        const data = await r.json()
        console.log(`${m}: ${data.usage?.total_tokens ?? '?'} token, ${Date.now() - started} ms`)
        if (m !== models[0]) event?.(`model cadangan: ${m}`)
        return data.choices[0].message
      }
      error = new Error(`LLM ${r.status}: ${await r.text()}`)
      if (r.status !== 429 && r.status < 500) throw error
    } catch (e) {
      if (e.name !== 'TimeoutError' && e !== error) throw e
      error = e
      if (e.message.startsWith('LLM 4') && !e.message.startsWith('LLM 429')) throw e
    }
    console.warn(`${m} gagal: ${error.message.slice(0, 120)}`)
  }
  throw error
}
createServer(async (req, res) => {
  const send = (code, data) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(data)) }
  const ip = req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket.remoteAddress
  let body = {}
  if (req.method === 'POST') {
    let raw = ''
    for await (const chunk of req) { raw += chunk; if (raw.length > 2e5) return send(413, {}) }
    try { body = JSON.parse(raw || '{}') } catch { return send(400, { error: 'permintaan tidak valid' }) }
  }
  const routes = { 'DELETE /api/account': () => auth.deleteAccount(req) }
  const route = routes[`${req.method} ${req.url}`]
  if (route) {
    if (!auth) return send(503, { error: 'Login belum dikonfigurasi di server.' })
    try { const { status = 200, ...payload } = await route(); return send(status, payload) } catch (e) { console.error(e.message); return send(502, { error: 'gagal' }) }
  }
  if (req.method !== 'POST' || req.url !== '/api/chat') return send(404, {})
  hits = hits.filter(t => t > Date.now() - 60000)
  try {
    const { messages, state } = body
    const { history, earlier } = context(messages)
    const id = cache.cacheKey(history, state, `${PROMPT_VERSION}:tamu`), saved = id && cache.get(id)
    if (saved) { console.log('cache: 0 token'); return send(200, { ...saved, cached: true }) }
    if (!key || hits.length >= 20) return send(503, { error: key ? 'terlalu sering' : 'tanpa API key' })
    hits.push(Date.now())
    const out = await run(history, state, callLLM, earlier)
    if (out.trace) console.log('jejak:', out.trace.join(', '))
    // jawaban berisi usulan tidak di-cache: id usulan sekali pakai dan harus selalu divalidasi ulang terhadap data terbaru
    if (!out.proposals?.length) cache.set(id, out)
    send(200, out)
  } catch (e) { console.error(e.message); send(502, { error: 'gagal' }) }
}).listen(8787, '127.0.0.1', () => console.log(`API di :8787, LLM ${key ? model : 'nonaktif (isi GEMINI_API_KEY)'}, login ${auth ? 'aktif' : 'belum dikonfigurasi'}`))
