// status.js — bilah status satu baris di atas tab hasil (spec §10).
// Diagnostik merah/kuning bisa dibuka; semua teks lewat textContent (G9).

function elemen(tag, kelas, teks) {
  const node = document.createElement(tag)
  if (kelas) node.className = kelas
  if (teks !== undefined) node.textContent = String(teks)
  return node
}

function kunciLokasi(d) {
  const w = d.where ?? {}
  const pemilik = [w.class, w.state ?? w.operation].filter(Boolean).join('.')
  return `${pemilik}|${String(w.line ?? 0).padStart(5, '0')}|${String(w.col ?? 0).padStart(5, '0')}|${d.code ?? ''}`
}

export function teksLokasi(d) {
  const w = d.where ?? {}
  const bagian = []
  if (w.class) bagian.push(w.class)
  if (w.state) bagian.push(`state.${w.state}`)
  if (w.operation) bagian.push(`op.${w.operation}`)
  if (w.path) bagian.push(w.path)
  const nama = bagian.join('.')
  const baris = w.line === undefined ? '' : `${w.line}${w.col === undefined ? '' : `:${w.col}`}`
  return [nama, baris].filter(Boolean).join(' ') || 'lokasi tidak diketahui'
}

function daftarDiagnostik(diagnostics) {
  const daftar = elemen('ul', 'daftar-diagnostik')
  for (const d of diagnostics) {
    const item = elemen('li', `diagnostic severity-${d.severity === 'error' ? 'error' : 'warning'}`)
    const kepala = elemen('div')
    kepala.appendChild(elemen('span', 'kode', `${String(d.severity).toUpperCase()} ${d.code ?? ''}`.trim()))
    kepala.appendChild(elemen('span', 'lokasi', ` · ${teksLokasi(d)}`))
    item.appendChild(kepala)
    item.appendChild(elemen('div', 'pesan', d.message ?? ''))
    daftar.appendChild(item)
  }
  return daftar
}

function bilah(container, kelas, teks, diagnostics) {
  container.className = `status-bar ${kelas}`
  if (!diagnostics || diagnostics.length === 0) {
    container.appendChild(elemen('span', 'status-line', teks))
    return
  }
  const detail = document.createElement('details')
  const ringkas = document.createElement('summary')
  ringkas.textContent = teks
  detail.appendChild(ringkas)
  detail.appendChild(daftarDiagnostik(diagnostics))
  container.appendChild(detail)
}

export function renderStatusBar(container, hasil) {
  if (!container) throw new Error('kontainer bilah status tidak ditemukan')
  container.replaceChildren()
  container.className = 'status-bar'

  if (hasil === null || hasil === undefined) {
    bilah(container, 'netral', 'Belum ada kompilasi. Tempel JSON lalu tekan Compile.')
    return
  }
  if (typeof hasil === 'string') {
    bilah(container, 'error', hasil)
    return
  }

  const diagnostics = Array.isArray(hasil.diagnostics) ? [...hasil.diagnostics] : []
  diagnostics.sort((a, b) => kunciLokasi(a).localeCompare(kunciLokasi(b)))
  const errors = diagnostics.filter((d) => d.severity === 'error').length
  const warnings = diagnostics.filter((d) => d.severity === 'warning').length
  const jumlah = `Berhasil: ${errors} error, ${warnings} peringatan`
  if (errors > 0) {
    bilah(container, 'error', `Gagal: ${errors} error, ${warnings} peringatan`, diagnostics)
  } else if (warnings > 0) {
    bilah(container, 'warning', jumlah, diagnostics)
  } else {
    bilah(container, 'ok', jumlah)
  }
}

export default renderStatusBar
