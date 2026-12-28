import test from 'node:test'
import assert from 'node:assert'
import { apiUrl } from './api.js'

test('apiUrl mendukung path relatif dan base URL produksi tanpa garis miring ganda', () => {
  assert.equal(apiUrl('/api/chat', ''), '/api/chat')
  assert.equal(apiUrl('api/chat', ''), '/api/chat')
  assert.equal(apiUrl('/api/chat', 'https://api.savora.app/'), 'https://api.savora.app/api/chat')
  assert.equal(apiUrl('/api/account', 'https://api.savora.app///'), 'https://api.savora.app/api/account')
})
