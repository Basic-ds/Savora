import { stateRows } from './sync.js'

// RLS di Supabase membatasi semua baca/tulis ke baris milik pengguna yang login
export async function pull(client) {
  const [tx, st] = await Promise.all([
    client.from('transactions').select('id,data,deleted,updated_at'),
    client.from('user_state').select('data,updated_at').maybeSingle(),
  ])
  if (tx.error || st.error) throw new Error((tx.error || st.error).message)
  return { tx: tx.data || [], state: st.data || null }
}

export async function push(client, userId, { state, pushTx, pushState }) {
  if (pushTx.length) {
    const { error } = await client.from('transactions').upsert(pushTx.map(r => ({ ...r, user_id: userId })))
    if (error) throw new Error(error.message)
  }
  if (pushState) {
    const { error } = await client.from('user_state').upsert({ user_id: userId, data: stateRows(state), updated_at: new Date().toISOString() })
    if (error) throw new Error(error.message)
  }
}
