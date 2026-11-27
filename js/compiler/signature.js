// signature.js — pembaca tanda tangan operasi format kelompok:
//   "nama(p1: t1, p2: t2): ret"
// Dipakai validate.js (memeriksa nama/parameter) dan normalize.js
// (klasifikasi wrapper/stub/TODO). Ditulis tangan, tanpa library (D14).

// null = tanda tangan tidak sah (mis. tanpa kurung atau nama aneh).
export function parseSignature(teks) {
  if (typeof teks !== 'string') return null
  const cocok = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)\s*(?::\s*([A-Za-z0-9_<>[\]]+))?\s*$/.exec(teks)
  if (cocok === null) return null
  return { name: cocok[1], params: parseParams(cocok[2]), returnType: cocok[3] ?? null }
}

// "a: integer, b: string[]" → [{name:'a',type:'integer'}, ...]
export function parseParams(teks) {
  const isi = teks.trim()
  if (isi === '') return []
  return isi.split(',').map((bagian) => parseParam(bagian.trim()))
}

// "nama: tipe" → {name, type}; null bila tidak berbentuk itu.
export function parseParam(teks) {
  const i = teks.indexOf(':')
  if (i < 0) return null
  const name = teks.slice(0, i).trim()
  const type = teks.slice(i + 1).trim()
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) || type === '') return null
  return { name, type }
}

// "Daftar parameter sama" untuk aturan wrapper §8.5: nama dan tipe, urut.
export function sameParams(a, b) {
  if (a.length !== b.length) return false
  return a.every((p, i) => p.name === b[i].name && p.type === b[i].type)
}
