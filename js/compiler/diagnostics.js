// diagnostics.js — pembentuk dan pemformat pesan diagnostik (spec §4 dan §5).
// Semua pesan lewat satu tempat supaya format "TINGKAT KODE [lokasi] pesan"
// konsisten dan bisa dibandingkan persis oleh tes negatif (G4).

// Bentuk standar satu diagnostik sesuai CompileResult §4.
export function makeDiagnostic(severity, code, message, where = {}) {
  return { severity, code, message, where }
}

// Contoh spesifikasi: 'ERROR T003 [Transaction.state.Open 3:8] pesan'.
// Tanpa lokasi → tanpa kurung siku, pesan tetap terbaca.
export function formatDiagnostic(d) {
  const tingkat = d.severity === 'error' ? 'ERROR' : 'WARNING'
  const lokasi = formatWhere(d.where)
  return lokasi
    ? `${tingkat} ${d.code} [${lokasi}] ${d.message}`
    : `${tingkat} ${d.code} ${d.message}`
}

// Lokasi = identitas aksi (class.state / class.op / path) lalu baris:kolom.
// Dipisah spasi agar satu potongan saja di dalam kurung siku.
function formatWhere(where) {
  const w = where ?? {}
  const bagian = []
  if (w.class && w.state) bagian.push(`${w.class}.state.${w.state}`)
  else if (w.class && w.operation) bagian.push(`${w.class}.op.${w.operation}`)
  else if (w.path) bagian.push(w.path)
  else if (w.class) bagian.push(w.class)

  if (w.line != null) bagian.push(w.col != null ? `${w.line}:${w.col}` : String(w.line))
  return bagian.join(' ')
}
