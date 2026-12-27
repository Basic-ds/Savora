import test from 'node:test'
import assert from 'node:assert/strict'
import { createGeminiCaller } from './gemini.js'

const fakeClient = create => ({ interactions: { create } })

test('mengirim interactions dengan tool schema dan mencatat model, token, serta ms', async () => {
  let request, time = 1000
  const logs = []
  const callLLM = createGeminiCaller({
    apiKey: 'secret-key',
    model: 'gemini-test',
    client: fakeClient(async body => {
      request = body
      time += 12
      return { output_text: 'Halo.', steps: [], usage: { total_tokens: 131 } }
    }),
    logger: message => logs.push(message),
    now: () => time,
  })

  const message = await callLLM({
    tools: [{ function: { name: 'usul_transaksi', description: 'Catat transaksi', parameters: {
      type: 'object',
      properties: { patch: { type: 'object' } },
      required: ['patch'],
    } } }],
    messages: [{ role: 'system', content: 'Aturan.' }, { role: 'user', content: 'halo' }],
  })

  assert.equal(request.model, 'gemini-test')
  assert.equal(request.store, false)
  assert.deepEqual(request.input, [{ type: 'user_input', content: [{ type: 'text', text: 'halo' }] }])
  assert.equal(request.system_instruction, 'Aturan.')
  assert.deepEqual(request.tools[0].parameters.properties.patch.properties.cat.enum, [
    'Makan & Minum', 'Transport', 'Belanja', 'Tagihan', 'Hiburan', 'Lainnya',
  ])
  assert.equal(message.content, 'Halo.')
  assert.deepEqual(logs, ['gemini-test: 131 token, 12 ms'])
})

test('mengirim kembali langkah interaksi dan mengaitkan hasil ke nama alat', async () => {
  const requests = []
  const responses = [
    {
      output_text: '',
      steps: [{ type: 'function_call', id: 'call-1', name: 'usul_transaksi', arguments: { amt: 25 } }],
    },
    { output_text: 'Selesai.', steps: [] },
  ]
  const firstSteps = responses[0].steps
  const callLLM = createGeminiCaller({
    apiKey: 'secret-key',
    client: fakeClient(async body => {
      requests.push(body)
      return responses.shift()
    }),
    logger: () => {},
  })
  const first = await callLLM({ messages: [{ role: 'user', content: 'catat' }] })
  await callLLM({ messages: [
    { role: 'user', content: 'catat' },
    first,
    { role: 'tool', tool_call_id: 'call-1', content: '{"ok":true}' },
  ] })

  assert.deepEqual(requests[1].input[1], firstSteps[0])
  assert.equal(requests[1].input[2].type, 'function_result')
  assert.equal(requests[1].input[2].name, 'usul_transaksi')
  assert.equal(requests[1].input[2].call_id, 'call-1')
  assert.equal(requests[1].input[2].result, '{"ok":true}')
})

test('menggunakan model cadangan saat Gemini membatasi permintaan', async () => {
  const models = [], logs = [], warnings = [], events = []
  const callLLM = createGeminiCaller({
    apiKey: 'secret-key',
    model: 'primary',
    fallback: 'backup',
    client: fakeClient(async ({ model }) => {
      models.push(model)
      if (models.length === 1) throw Object.assign(new Error('rate limited'), { status: 429 })
      return { output_text: 'Selesai.', steps: [], usage: { input_tokens: 3, output_tokens: 6 } }
    }),
    logger: { log: message => logs.push(message), warn: message => warnings.push(message) },
  })

  const result = await callLLM({ messages: [] }, message => events.push(message))
  assert.deepEqual(models, ['primary', 'backup'])
  assert.equal(result.content, 'Selesai.')
  assert.deepEqual(logs, ['backup: 9 token, 0 ms'])
  assert.deepEqual(warnings, ['primary gagal: LLM 429'])
  assert.deepEqual(events, ['model cadangan: backup'])
})

test('menggunakan model cadangan untuk error server dan timeout', async () => {
  for (const error of [
    { status: 500 },
    { status: 502 },
    { status: 503 },
    { status: 504 },
    { name: 'TimeoutError' },
  ]) {
    const models = []
    const callLLM = createGeminiCaller({
      apiKey: 'secret-key',
      model: 'primary',
      fallback: 'backup',
      client: fakeClient(async ({ model }) => {
        models.push(model)
        if (models.length === 1) throw Object.assign(new Error('temporary failure'), error)
        return { output_text: 'Selesai.', steps: [] }
      }),
      logger: () => {},
    })

    assert.equal((await callLLM({ messages: [] })).content, 'Selesai.')
    assert.deepEqual(models, ['primary', 'backup'])
  }
})

test('nama alat tetap terkait pada pesan asal saat permintaan paralel memakai id cadangan sama', async () => {
  const toolResultNames = []
  const callLLM = createGeminiCaller({
    apiKey: 'secret-key',
    client: fakeClient(async body => {
      const userText = body.input.find(part => part.type === 'user_input')?.content[0].text
      if (userText) {
        return { output_text: '', steps: [{ type: 'function_call', name: userText, arguments: {} }] }
      }
      const result = body.input.find(part => part.type === 'function_result')
      toolResultNames.push(result.name)
      return { output_text: 'Selesai.', steps: [] }
    }),
    logger: () => {},
  })

  const [alpha, beta] = await Promise.all(['alpha', 'beta'].map(content =>
    callLLM({ messages: [{ role: 'user', content }] }),
  ))
  await Promise.all([alpha, beta].map(message =>
    callLLM({ messages: [message, { role: 'tool', tool_call_id: 'call_1', content: 'ok' }] }),
  ))

  assert.deepEqual(toolResultNames, ['alpha', 'beta'])
})

test('tidak mencoba model cadangan untuk error konfigurasi permanen', async () => {
  let calls = 0
  const callLLM = createGeminiCaller({
    apiKey: 'secret-key',
    model: 'primary',
    fallback: 'backup',
    client: fakeClient(async () => {
      calls++
      throw Object.assign(new Error('invalid key'), { status: 401 })
    }),
    logger: () => {},
  })

  await assert.rejects(callLLM({ messages: [] }), /invalid key/)
  assert.equal(calls, 1)
})

test('tidak membuat caller tanpa kunci API atau injected client', () => {
  assert.equal(createGeminiCaller({ apiKey: '' }), null)
})
