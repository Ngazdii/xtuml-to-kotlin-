// action-view.js — tab Action: OAL asli (kiri) vs potongan Kotlin (kanan).
// Isi fragments berasal dari compiler; tetap lewat textContent (G9).

function elemen(tag, kelas, teks) {
  const node = document.createElement(tag)
  if (kelas) node.className = kelas
  if (teks !== undefined) node.textContent = String(teks)
  return node
}

function kartu(f) {
  const kartu = elemen('div', 'action-card')
  const jenis = f.kind === 'state' ? 'state' : 'op'
  const judul = elemen('h3', null, `${f.class ?? '(class?)'}.${jenis}.${f.name ?? '(nama?)'}`)
  if (String(f.kotlin ?? '').includes('belum diterjemahkan')) {
    judul.appendChild(elemen('span', 'belum', ' · ada baris belum diterjemahkan (W003)'))
  }
  kartu.appendChild(judul)

  const dua = elemen('div', 'dua-kolom')
  const kiri = elemen('div')
  kiri.appendChild(elemen('h4', null, 'OAL asli'))
  kiri.appendChild(elemen('pre', null, f.oal ?? ''))
  const kanan = elemen('div')
  kanan.appendChild(elemen('h4', null, 'Kotlin'))
  kanan.appendChild(elemen('pre', null, f.kotlin ?? ''))
  dua.append(kiri, kanan)
  kartu.appendChild(dua)
  return kartu
}

export function renderAction(container, fragments, options = {}) {
  if (!container) throw new Error('kontainer Action tidak ditemukan')
  container.replaceChildren()
  if (!Array.isArray(fragments) || fragments.length === 0) {
    container.appendChild(elemen('p', 'empty', options.pesan ?? 'Tidak ada action dengan OAL untuk ditampilkan.'))
    return 0
  }
  const grid = elemen('div', 'action-grid')
  for (const f of fragments) grid.appendChild(kartu(f))
  container.appendChild(grid)
  return fragments.length
}

export default renderAction
