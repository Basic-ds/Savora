import { createHash } from 'node:crypto'
import { ago } from '../src/lib/data.js'
const store = new Map() // shortcut: di memori, hilang saat server restart
export const normalize = t => t.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim()
// pertanyaan lanjutan bergantung pada obrolan sebelumnya, jadi tidak di-cache
export function cacheKey(history, state) {
  const q = normalize(history.at(-1)?.content || '')
  if (q.split(' ').length < 3 || /\b(itu|tadi|tersebut|lagi|kalau|begitu|sebelumnya|yang mana)\b/.test(q)) return null
  return createHash('sha256').update(JSON.stringify([q, ago(0), state])).digest('hex')
}
export const get = k => store.get(k)
export function set(k, v) {
  if (!k) return
  if (store.size >= 100) store.delete(store.keys().next().value)
  store.set(k, v)
}
