// riwayat yang dikirim ke AI: hanya role dan content, ditambah status kartu usulan di awal pesan asisten
// supaya AI tahu mana yang sudah disetujui, ditolak, atau diurungkan
const LABEL = { 'tx.add': 'transaksi baru', 'tx.edit': 'ubah transaksi', 'tx.delete': 'hapus transaksi', 'budget.set': 'anggaran', 'goal.set': 'target tabungan', 'profile.set': 'profil' }
export const toHistory = chat => chat.map(({ role, content, proposals }) => {
  const cards = role === 'assistant' && proposals?.length ? `[kartu ${proposals.map(p => `${LABEL[p.type] || p.type}: ${p.status}`).join('; ')}] ` : ''
  return { role, content: cards + content }
})
