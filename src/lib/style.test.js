import test from 'node:test'
import assert from 'node:assert'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

// aturan gaya dari audit unslop: dua bobot huruf (400 dan 500), satu kurva gerak, radius sesuai ukuran
const root = fileURLToPath(new URL('..', import.meta.url))
const files = dir => readdirSync(dir).flatMap(f => statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)])
const sources = files(root).filter(f => /\.(jsx|css)$/.test(f)).map(f => [f.slice(root.length), readFileSync(f, 'utf8')])

test('tidak ada bobot huruf tebal (600 ke atas)', () => {
  for (const [name, text] of sources) assert.doesNotMatch(text, /font-(semibold|bold|extrabold|black)|font-weight:\s*[6-9]00/, name)
})
test('satu kurva gerak untuk semua transisi', () => {
  const css = readFileSync(join(root, 'index.css'), 'utf8')
  assert.match(css, /--ease:\s*cubic-bezier\(\.23, ?1, ?\.32, ?1\)/)
  assert.doesNotMatch(css, /\b(ease-out|ease-in-out|ease-in)\b/)
  assert.doesNotMatch(css, /cubic-bezier\((?!\.23, ?1, ?\.32, ?1\))/)
})
test('radius: kontrol 10px, kartu 16px, panel 20px; tidak ada sudut 24px', () => {
  for (const [name, text] of sources) assert.doesNotMatch(text, /rounded-3xl/, name)
  const css = readFileSync(join(root, 'index.css'), 'utf8')
  assert.match(css, /\.btn \{[^}]*rounded-\[10px\]/)
  assert.match(css, /\.chip \{[^}]*rounded-\[10px\]/)
  assert.match(css, /input, select \{[^}]*rounded-\[10px\]/)
})
