// satu warna per bagian aplikasi: ikon, latar kartu, dan usulan memakai warna yang sama supaya mudah dikenali
export const ACCENT = {
  arus: '#3B78B8', anggaran: '#7C5CB8', target: '#27866B', insight: '#A87415', riwayat: '#3F8F9B',
  impor: '#5B67C9', survival: '#D0743C', pola: '#B5527F', savi: '#27866B',
  akun: '#27866B', ewallet: '#3B78B8', privasi: '#7C5CB8',
}
// kartu dalam satu layar tidak boleh berwarna sama
export const SCREENS = {
  home: ['arus', 'anggaran', 'target', 'insight', 'riwayat'],
  asisten: ['savi', 'survival', 'pola'],
  aktivitas: ['impor'],
  profil: ['akun', 'ewallet', 'privasi'],
}
export const PROPOSAL_ACCENT = { 'tx.add': '#3F8F9B', 'tx.edit': '#3B78B8', 'tx.delete': '#C4544D', 'budget.set': '#7C5CB8', 'goal.set': '#27866B', 'profile.set': '#A87415' }
