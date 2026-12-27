export function createGeminiCallLLM({
  apiKey,
  model,
  fallback,
  baseUrl = 'https://generativelanguage.googleapis.com/v1beta/openai',
  fetchImpl = globalThis.fetch,
  logger = console,
  now = Date.now,
} = {}) {
  if (!apiKey) throw new Error('GEMINI_API_KEY is required')
  if (typeof fetchImpl !== 'function') throw new Error('Fetch API is unavailable')

  const models = [...new Set([model, fallback].filter(Boolean))]
  const endpoint = `${baseUrl.replace(/\/+$/, '')}/chat/completions`

  return async (body, event = () => {}) => {
    let lastError
    for (const currentModel of models) {
      const started = now()
      try {
        const response = await fetchImpl(endpoint, {
          method: 'POST',
          signal: AbortSignal.timeout(8000),
          headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
          body: JSON.stringify({ model: currentModel, reasoning_effort: 'low', ...body }),
        })
        if (!response.ok) {
          const reason = (await response.text()).replace(/[\r\n]+/g, ' ').slice(0, 120)
          const error = Object.assign(new Error(`LLM ${response.status}: ${reason}`), { status: response.status })
          if (response.status !== 429 && response.status < 500) throw error
          lastError = error
        } else {
          const data = await response.json()
          const message = data.choices?.[0]?.message
          if (!message) throw new Error('LLM response has no message')
          logger.log(`${currentModel}: ${data.usage?.total_tokens ?? '?'} token, ${now() - started} ms`)
          if (currentModel !== models[0]) event(`model cadangan: ${currentModel}`)
          return message
        }
      } catch (error) {
        if (error.status && error.status !== 429 && error.status < 500) throw error
        lastError = error
      }
      logger.warn(`${currentModel} gagal: ${String(lastError?.message || 'request failed').slice(0, 120)}`)
    }
    throw lastError || new Error('LLM tidak tersedia')
  }
}
