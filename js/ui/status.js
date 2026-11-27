// status.js — tab Status: diagnostik merah/kuning, ringkasan, urut lokasi.
// Semua teks dipakai lewat textContent; tidak ada HTML mentah (spec §10, G9).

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

function chip(kelas, teks) {
  return elemen('span', `status-chip ${kelas}`, teks)
}

export function renderStatus(container, hasil) {
  if (!container) throw new Error('kontainer Status tidak ditemukan')
  container.replaceChildren()

  if (hasil === null || hasil === undefined) {
    container.appendChild(elemen('p', 'empty', 'Belum ada kompilasi. Tempel JSON lalu tekan Compile.'))
    return
  }
  if (typeof hasil === 'string') {
    container.appendChild(elemen('div', 'error-box', hasil))
    return
  }

  const diagnostics = Array.isArray(hasil.diagnostics) ? [...hasil.diagnostics] : []
  const errors = diagnostics.filter((d) => d.severity === 'error').length
  const warnings = diagnostics.filter((d) => d.severity === 'warning').length
  const ringkasan = elemen('div', 'status-summary')
  ringkasan.appendChild(chip(hasil.ok ? 'ok' : 'error', hasil.ok ? 'Kompilasi berhasil' : 'Kompilasi gagal'))
  ringkasan.appendChild(chip('error', `${errors} error`))
  ringkasan.appendChild(chip('warning', `${warnings} peringatan`))
  if (hasil.model) {
    ringkasan.appendChild(chip('', `${hasil.model.classes.length} class`))
  }
  container.appendChild(ringkasan)

  if (diagnostics.length === 0) {
    container.appendChild(elemen('p', 'empty', 'Tidak ada diagnostik.'))
    return
  }

  diagnostics.sort((a, b) => kunciLokasi(a).localeCompare(kunciLokasi(b)))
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
  container.appendChild(daftar)
}

export default renderStatus
