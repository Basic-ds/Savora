import test from 'node:test'
import assert from 'node:assert'
import { extractAuthTokens } from './native.js'

test('extractAuthTokens membaca token hash, code query, dan mengabaikan URL tidak valid', () => {
  assert.deepEqual(
    extractAuthTokens('savora://auth-callback#access_token=a1&refresh_token=r1&type=signup'),
    { access_token: 'a1', refresh_token: 'r1', type: 'signup' },
  )
  assert.deepEqual(
    extractAuthTokens('savora://auth-callback?code=pkce123&type=signup'),
    { code: 'pkce123', type: 'signup' },
  )
  assert.equal(extractAuthTokens('savora://auth-callback'), null)
  assert.equal(extractAuthTokens('not-a-url'), null)
})
