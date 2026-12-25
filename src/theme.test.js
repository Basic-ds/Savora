import test from 'node:test'
import assert from 'node:assert'
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('./index.css', import.meta.url), 'utf8')
const full = h => h.length === 4 ? '#' + [...h.slice(1)].map(c => c + c).join('') : h
const vars = block => Object.fromEntries([...block.matchAll(/--([a-z]+):\s*(#[0-9a-f]{3,6})\b/gi)].map(m => [m[1], full(m[2])]))
const light = vars(css.match(/:root\s*\{([^}]*)\}/)[1])
const dark = { ...light, ...vars(css.match(/:root\[data-theme="dark"\]\s*\{([^}]*)\}/)[1]) }
const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(x => x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2] }
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05) }

for (const [name, t] of [['terang', light], ['gelap', dark]]) {
  test(`teks di atas kartu mencapai kontras 4,5 (${name})`, () => {
    for (const k of ['fg', 'mut', 'neg', 'pri', 'ok', 'warn', 'stop']) {
      assert.ok(t[k], `token --${k} belum ada`)
      assert.ok(ratio(t[k], t.card) >= 4.5, `--${k} ${t[k]} di atas ${t.card}: ${ratio(t[k], t.card).toFixed(2)}`)
    }
  })
  test(`teks pada permukaan terangkat mencapai kontras 4,5 (${name})`, () => {
    assert.ok(t.raise, 'token --raise belum ada')
    assert.ok(ratio(t.raise, t.card) >= 1.1, `--raise ${t.raise} harus terlihat berbeda dari kartu`)
    for (const k of ['fg', 'mut', 'neg', 'ok', 'warn', 'stop']) {
      assert.ok(ratio(t[k], t.raise) >= 4.5, `--${k} di atas --raise: ${ratio(t[k], t.raise).toFixed(2)}`)
    }
  })
  test(`teks di atas warna utama mencapai kontras 4,5 (${name})`, () => {
    assert.ok(ratio(t.on, t.pri) >= 4.5)
  })
}

test('permukaan formulir dan kartu pendukung memakai token baru', () => {
  assert.match(css, /\.mint\s*\{[^}]*background:\s*var\(--raise\)/)
  assert.match(css, /input,\s*select\s*\{[^}]*background:\s*var\(--card\)/)
})
