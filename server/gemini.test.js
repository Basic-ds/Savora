import test from 'node:test'
import assert from 'node:assert/strict'
import { createGeminiCallLLM } from './gemini.js'

const response = (data, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => data,
  text: async () => JSON.stringify(data),
})

test('mengirim format kompatibel OpenAI ke Gemini dan mencatat model, token, serta ms', async () => {
  let request, time = 1000
  const logs = []
  const callLLM = createGeminiCallLLM({
    apiKey: 'secret-key',
    model: 'gemini-3.5-flash-lite',
    fallback: 'gemini-3.8-flash',
    fetchImpl: async (url, options) => {
      request = { url, options, body: JSON.parse(options.body) }
      time += 12
      return response({ choices: [{ message: { content: 'Halo.' } }], usage: { total_tokens: 131 } })
    },
    logger: { log: message => logs.push(message), warn: message => logs.push(message) },
    now: () => time,
  })
  const message = await callLLM({ messages: [{ role: 'user', content: 'halo' }] })

  assert.equal(request.url, 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions')
  assert.equal(request.options.headers.authorization, 'Bearer secret-key')
  assert.deepEqual(request.body, {
    model: 'gemini-3.5-flash-lite',
    reasoning_effort: 'low',
    messages: [{ role: 'user', content: 'halo' }],
  })
  assert.equal(message.content, 'Halo.')
  assert.deepEqual(logs, ['gemini-3.5-flash-lite: 131 token, 12 ms'])
})

test('pakai model cadangan pada 429 dan catat model cadangan yang berhasil', async () => {
  const models = [], events = [], logs = []
  const callLLM = createGeminiCallLLM({
    apiKey: 'secret-key',
    model: 'primary',
    fallback: 'backup',
    fetchImpl: async (_url, options) => {
      models.push(JSON.parse(options.body).model)
      return models.length === 1
        ? response({ error: { message: 'rate limited' } }, 429)
        : response({ choices: [{ message: { content: 'Selesai.' } }], usage: { total_tokens: 9 } })
    },
    logger: { log: message => logs.push(message), warn: message => logs.push(message) },
    now: () => 50,
  })
  const result = await callLLM({ messages: [] }, event => events.push(event))

  assert.deepEqual(models, ['primary', 'backup'])
  assert.deepEqual(events, ['model cadangan: backup'])
  assert.equal(result.content, 'Selesai.')
  assert.ok(logs.includes('backup: 9 token, 0 ms'))
  assert.match(logs[0], /primary gagal: LLM 429/)
})

test('tidak mencoba model cadangan untuk error konfigurasi permanen', async () => {
  let calls = 0
  const callLLM = createGeminiCallLLM({
    apiKey: 'secret-key',
    model: 'primary',
    fallback: 'backup',
    fetchImpl: async () => (calls++, response({ error: { message: 'invalid key' } }, 401)),
    logger: { log() {}, warn() {} },
  })

  await assert.rejects(callLLM({ messages: [] }), /LLM 401/)
  assert.equal(calls, 1)
})
