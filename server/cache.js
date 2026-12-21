import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { ago } from '../src/lib/data.js'
const FILE = new URL('../.cache.json', import.meta.url)
let saved = []
try { saved = JSON.parse(readFileSync(FILE, 'utf8')) } catch { /* belum ada cache */ }
const store = new Map(saved)
export const normalize = t => t.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim()
// pertanyaan lanjutan bergantung pada obrolan sebelumnya, jadi tidak di-cache
// Jangan cache jawaban yang berisi proposals atau diawali kata perintah usul
// scope: versi prompt dan pengguna, supaya jawaban lama atau milik orang lain tidak terpakai
export function cacheKey(history, state, scope = '') {
  const q = normalize(history.at(-1)?.content || '')
  // Jika pesan dimulai dengan kata perintah usul, return null (tidak di-cache)
  const commandKeywords = ['usul', 'catat', 'ubah', 'hapus', 'ganti', 'setujui', 'tolak', 'update', 'terapkan', 'rekomendasi']
  if (commandKeywords.some(k => q.startsWith(k))) return null
  if (q.split(' ').length < 3 || /\b(itu|tadi|tersebut|lagi|kalau|begitu|sebelumnya|yang mana)\b/.test(q)) return null
  return createHash('sha256').update(JSON.stringify([scope, q, ago(0), state])).digest('hex')
}
export const get = k => store.get(k)
export function set(k, v) {
  if (!k) return
  if (store.size >= 100) store.delete(store.keys().next().value)
  store.set(k, v)
  try { writeFileSync(FILE, JSON.stringify([...store])) } catch { /* cache tetap di memori */ }
}
