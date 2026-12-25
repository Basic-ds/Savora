import test from 'node:test'
import assert from 'node:assert'
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8')
const rule = sel => css.match(new RegExp(`^\\s*${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`, 'm'))?.[1] || ''

test('tombol sekunder punya latar sendiri yang mengikuti warna kartu', () => {
  const btn = rule('.btn')
  assert.match(btn, /background:\s*color-mix\(in srgb, var\(--k, var\(--pri\)\) \d+%, var\(--card\)\)/)
  assert.match(btn, /border-color:\s*color-mix\(in srgb, var\(--k, var\(--pri\)\)/)
})
test('tombol utama tetap solid dan didefinisikan setelah .btn', () => {
  assert.ok(css.indexOf('.primary,') > css.indexOf('  .btn {'))
  assert.match(rule('.primary, .seg [aria-pressed="true"]'), /background:\s*var\(--pri\)/)
})
test('latar tombol lebih pekat daripada tinta kartu', () => {
  const pct = re => Number(css.match(re)[1])
  assert.ok(pct(/\.btn \{[^}]*background: color-mix\(in srgb, var\(--k, var\(--pri\)\) (\d+)%/) > pct(/\.tint \{[^}]*background: color-mix\(in srgb, var\(--k\) (\d+)%/))
})
