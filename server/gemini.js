import { GoogleGenAI } from '@google/genai'
import { ACTIVITY_CATS } from '../src/lib/data.js'

const DEFAULT_MODEL = 'gemini-helium'
const REQUEST_TIMEOUT_MS = 8000

const PATCH_SCHEMA = {
  type: 'object',
  properties: {
    amt: { type: 'integer', minimum: 1 },
    type: { type: 'string', enum: ['masuk', 'keluar', 'pindah'] },
    cat: { type: 'string', enum: ACTIVITY_CATS },
    note: { type: 'string' },
    d: { type: 'string' },
  },
}

let cachedClient = null
let cachedKey = null

export function getGeminiClient(apiKey = process.env.GEMINI_API_KEY) {
  if (!apiKey) return null
  if (cachedClient && cachedKey === apiKey) return cachedClient
  cachedKey = apiKey
  cachedClient = new GoogleGenAI({
    apiKey,
    httpOptions: { timeout: REQUEST_TIMEOUT_MS, headers: { 'User-Agent': 'savora' } },
  })
  return cachedClient
}

function retryableModelError(error) {
  const statuses = [408, 429, 500, 502, 503, 504]
  const status = Number(error?.status ?? error?.code)
  return statuses.includes(status) ||
    ['AbortError', 'TimeoutError'].includes(error?.name) ||
    ['ETIMEDOUT', 'ECONNABORTED', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT'].includes(error?.code)
}

function modelErrorLabel(error) {
  if (error?.name === 'AbortError' || error?.name === 'TimeoutError' ||
    ['ETIMEDOUT', 'ECONNABORTED', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT'].includes(error?.code)) {
    return 'TIMEOUT'
  }
  return `LLM ${Number(error?.status ?? error?.code)}`
}

function toGeminiTools(tools = []) {
  return tools.map(t => {
    const fn = t.function || t
    const rawProps = fn.parameters?.properties || {}
    const properties = {}
    for (const [k, v] of Object.entries(rawProps)) {
      properties[k] = v?.type === 'object' && (!v.properties || !Object.keys(v.properties).length)
        ? PATCH_SCHEMA
        : v
    }
    const decl = {
      type: 'function',
      name: fn.name,
      description: fn.description || '',
    }
    if (Object.keys(properties).length) {
      const required = (fn.parameters?.required || []).filter(r => r in properties)
      decl.parameters = {
        type: 'object',
        properties,
        ...(required.length ? { required } : {}),
      }
    }
    return decl
  })
}

export function createGeminiCaller({
  apiKey = process.env.GEMINI_API_KEY,
  model = process.env.LLM_MODEL || DEFAULT_MODEL,
  fallback = process.env.LLM_FALLBACK,
  client,
  logger = console.log,
  now = Date.now,
} = {}) {
  const ai = client || getGeminiClient(apiKey)
  if (!ai) return null

  const msgSteps = new WeakMap()
  const msgCallNames = new WeakMap()

  return async function callLLM({ tools = [], messages = [] }, event = () => {}) {
    const systemParts = []
    const input = []
    const priorCallNames = new Map()

    for (const m of messages) {
      if (m.role === 'system') {
        if (m.content) systemParts.push(String(m.content))
        continue
      }
      if (m.role === 'user') {
        input.push({ type: 'user_input', content: [{ type: 'text', text: String(m.content || '') }] })
        continue
      }
      if (m.role === 'assistant') {
        for (const [id, name] of msgCallNames.get(m) || []) priorCallNames.set(id, name)
        const raw = msgSteps.get(m)
        if (raw?.length) {
          input.push(...raw)
        } else if (m.content) {
          input.push({ type: 'model_output', content: [{ type: 'text', text: String(m.content) }] })
        }
        continue
      }
      if (m.role === 'tool') {
        input.push({
          type: 'function_result',
          call_id: m.tool_call_id,
          name: priorCallNames.get(m.tool_call_id) || 'tool',
          result: typeof m.content === 'string' ? m.content : JSON.stringify(m.content ?? {}),
        })
      }
    }

    const req = {
      input,
      store: false,
      generation_config: { thinking_level: 'low' },
    }
    if (systemParts.length) req.system_instruction = systemParts.join('\n\n')
    const geminiTools = toGeminiTools(tools)
    if (geminiTools.length) req.tools = geminiTools

    const callModel = async targetModel => {
      const started = now()
      const interaction = await ai.interactions.create({ ...req, model: targetModel })
      const usage = interaction.usage || interaction.usage_metadata || {}
      const tokens = usage.total_tokens ?? usage.totalTokens ??
        (Number.isFinite(usage.input_tokens) && Number.isFinite(usage.output_tokens)
          ? usage.input_tokens + usage.output_tokens
          : '?')
      const elapsed = Math.max(0, Math.round(now() - started))
      if (typeof logger === 'function') logger(`${targetModel}: ${tokens} token, ${elapsed} ms`)
      else logger.log?.(`${targetModel}: ${tokens} token, ${elapsed} ms`)
      return interaction
    }
    let interaction
    try {
      interaction = await callModel(model)
    } catch (error) {
      if (retryableModelError(error) && fallback && fallback !== model) {
        const message = `${model} gagal: ${modelErrorLabel(error)}`
        if (typeof logger === 'object') logger.warn?.(message)
        interaction = await callModel(fallback)
        event(`model cadangan: ${fallback}`)
      } else {
        throw error
      }
    }
    const steps = interaction.steps ?? []
    const toolCalls = []
    const callNames = new Map()
    for (const step of steps) {
      if (step.type === 'function_call') {
        const id = step.id || `call_${toolCalls.length + 1}`
        callNames.set(id, step.name)
        toolCalls.push({
          id,
          type: 'function',
          function: {
            name: step.name,
            arguments: typeof step.arguments === 'string' ? step.arguments : JSON.stringify(step.arguments ?? {}),
          },
        })
      }
    }

    const msg = {
      role: 'assistant',
      content: interaction.output_text || '',
      ...(toolCalls.length ? { tool_calls: toolCalls } : {}),
    }
    msgSteps.set(msg, steps)
    msgCallNames.set(msg, callNames)
    return msg
  }
}
