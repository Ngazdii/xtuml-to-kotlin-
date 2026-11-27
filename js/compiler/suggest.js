// suggest.js — saran nama mirip untuk pesan diagnostik (spec §5: Levenshtein ≤ 2).
// Dipakai validator/checker supaya pesan seperti "atribut stok tidak ada pada
// Product (maksud Anda stock?)" bisa dihasilkan tanpa menebak-nebak.

// Kembalikan kandidat terdekat (jarak ≤ 2) atau null bila tidak ada.
// Seri jarak dimenangkan kandidat yang lebih dulu muncul → deterministik (D12).
export function suggestName(nama, kandidat) {
  let terbaik = null
  let jarakTerbaik = Infinity

  for (const kandidatNama of kandidat) {
    const jarak = levenshtein(nama.toLowerCase(), kandidatNama.toLowerCase())
    if (jarak <= 2 && jarak < jarakTerbaik) {
      terbaik = kandidatNama
      jarakTerbaik = jarak
    }
  }
  return terbaik
}

// Jarak edit klasik (sisip/hapus/ganti), dua baris memori.
export function levenshtein(a, b) {
  if (a === b) return 0
  let sebelumnya = Array.from({ length: b.length + 1 }, (_, i) => i)

  for (let i = 1; i <= a.length; i += 1) {
    const sekarang = [i]
    for (let j = 1; j <= b.length; j += 1) {
      const ganti = sebelumnya[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      sekarang[j] = Math.min(sekarang[j - 1] + 1, sebelumnya[j] + 1, ganti)
    }
    sebelumnya = sekarang
  }
  return sebelumnya[b.length]
}

// Potongan pesan siap tempel: ' (maksud Anda "stock"?)' atau string kosong.
export function withSuggestion(nama, kandidat) {
  const saran = suggestName(nama, kandidat)
  return saran === null ? '' : ` (maksud Anda "${saran}"?)`
}
