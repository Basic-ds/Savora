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
  test(`teks di atas warna utama mencapai kontras 4,5 (${name})`, () => {
    assert.ok(ratio(t.on, t.pri) >= 4.5)
  })
}

for (const [name, t] of [['terang', light], ['gelap', dark]]) {
  test(`tombol sekunder terlihat beda dari kartu dan teksnya terbaca (${name})`, () => {
    assert.ok(t.btn, 'token --btn belum ada')
    assert.ok(ratio(t.btn, t.card) >= 1.3, `--btn ${t.btn} di atas kartu ${t.card}: ${ratio(t.btn, t.card).toFixed(2)}`)
    assert.ok(ratio(t.fg, t.btn) >= 4.5, `teks di atas tombol: ${ratio(t.fg, t.btn).toFixed(2)}`)
  })
}

for (const [name, t] of [['terang', light], ['gelap', dark]]) {
  test(`permukaan cekung (kolom isian, kartu di dalam gelembung chat) beda dari kartu dan teksnya terbaca (${name})`, () => {
    assert.ok(t.inset, 'token --inset belum ada')
    assert.ok(ratio(t.inset, t.card) >= 1.1, `--inset ${t.inset} di atas kartu ${t.card}: ${ratio(t.inset, t.card).toFixed(2)}`)
    for (const k of ['fg', 'mut', 'neg', 'ok', 'warn', 'stop']) assert.ok(ratio(t[k], t.inset) >= 4.5, `--${k} di atas --inset: ${ratio(t[k], t.inset).toFixed(2)}`)
    assert.ok(ratio(t.fg, t.btn) >= 4.5 && ratio(t.btn, t.inset) >= 1.1, 'tombol/chip di atas --inset harus tetap terlihat')
  })
}
test('kolom isian dan kartu di dalam gelembung memakai --inset', () => {
  assert.match(css, /input,\s*select\s*\{[^}]*background:\s*var\(--inset\)/)
  assert.match(css, /\.bubble \.card\s*\{[^}]*background:\s*var\(--inset\)/)
})
