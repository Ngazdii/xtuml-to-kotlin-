// ast-view.js — tab AST: <details> bertingkat per action (spec §9.4).
// Pohon dibuat dari objek AST; semua label lewat textContent.

function elemen(tag, kelas, teks) {
  const node = document.createElement(tag)
  if (kelas) node.className = kelas
  if (teks !== undefined) node.textContent = String(teks)
  return node
}

function daun(teks) {
  return elemen('li', 'leaf', teks)
}

function tambahNode(node, daftar, terbuka = false) {
  const item = elemen('li')
  if (!node || typeof node !== 'object' || !node.type) {
    item.className = 'leaf'
    item.textContent = typeof node === 'string' ? node : JSON.stringify(node ?? null)
    daftar.appendChild(item)
    return
  }

  const details = elemen('details')
  details.open = terbuka
  const ringkasan = elemen('summary')
  ringkasan.appendChild(elemen('span', 'node-type', node.type))
  if (node.pos) {
    ringkasan.appendChild(elemen('span', 'leaf', ` ${node.pos.line}:${node.pos.col}`))
  }
  details.appendChild(ringkasan)

  const anak = elemen('ul', 'ast-tree')
  for (const [kunci, nilai] of Object.entries(node)) {
    if (['type', 'pos', 'ty'].includes(kunci)) continue
    if (Array.isArray(nilai)) {
      nilai.forEach((v, i) => {
        if (v && typeof v === 'object' && v.type) tambahNode(v, anak)
        else anak.appendChild(daun(`${kunci}[${i}]: ${JSON.stringify(v ?? null)}`))
      })
    } else if (nilai && typeof nilai === 'object' && nilai.type) {
      tambahNode(nilai, anak)
    } else {
      anak.appendChild(daun(`${kunci}: ${JSON.stringify(nilai ?? null)}`))
    }
  }
  details.appendChild(anak)
  item.appendChild(details)
  daftar.appendChild(item)
}

export function renderAst(container, asts, options = {}) {
  if (!container) throw new Error('kontainer AST tidak ditemukan')
  container.replaceChildren()
  const entri = asts && typeof asts === 'object' ? Object.entries(asts) : []
  if (entri.length === 0) {
    container.appendChild(elemen('p', 'empty', options.pesan ?? 'Tidak ada AST untuk ditampilkan.'))
    return 0
  }
  const daftarUtama = elemen('div', 'action-grid')
  for (const [kunci, statements] of entri) {
    const kartu = elemen('details', 'action-card')
    kartu.appendChild(elemen('summary', null, kunci))
    const pohon = elemen('ul', 'ast-tree')
    for (const s of statements ?? []) tambahNode(s, pohon, true)
    kartu.appendChild(pohon)
    daftarUtama.appendChild(kartu)
  }
  container.appendChild(daftarUtama)
  return entri.length
}

export default renderAst
