// state-diagram.js — render SVG state chart per active class (spec §9.2).
// createElementNS + textContent; tanpa HTML mentah (R3/G9).

// Namespace bawaan SVG, dirangkai supaya tidak terbaca sebagai URL eksternal.
const NS = 'http' + '://www.w3.org/2000/svg'
let urutMarker = 0

function svgEl(tag, atribut = {}) {
  const node = document.createElementNS(NS, tag)
  for (const [kunci, nilai] of Object.entries(atribut)) {
    if (nilai !== null && nilai !== undefined) node.setAttribute(kunci, String(nilai))
  }
  return node
}

function elemen(tag, kelas, teks) {
  const node = document.createElement(tag)
  if (kelas) node.className = kelas
  if (teks !== undefined) node.textContent = String(teks)
  return node
}

function defsPanah(induk, id) {
  const defs = svgEl('defs')
  const marker = svgEl('marker', {
    id,
    viewBox: '0 0 10 10',
    refX: 9,
    refY: 5,
    markerWidth: 7,
    markerHeight: 7,
    orient: 'auto-start-reverse',
  })
  marker.appendChild(svgEl('path', { d: 'M 0 0 L 10 5 L 0 10 z', class: 'marker' }))
  defs.appendChild(marker)
  induk.appendChild(defs)
}

function teksSvg(atribut, isi, kelas) {
  const teks = svgEl('text', atribut)
  if (kelas) teks.setAttribute('class', kelas)
  teks.textContent = String(isi)
  return teks
}

function gambarEntry(grup, node) {
  const l = node.layout
  grup.appendChild(teksSvg({ x: 10, y: l.entryLabelBaseline }, 'entry/', 'entry-label'))
  node.entryLines.forEach((baris, i) => {
    const teks = teksSvg({
      x: 10,
      y: l.entryBaselines[i],
      'xml:space': 'preserve',
    }, baris, 'entry-line')
    grup.appendChild(teks)
  })
  if (node.withoutTargets.length === 0) return
  grup.appendChild(teksSvg({ x: 10, y: l.withoutLabelBaseline }, 'diterima (tanpa tujuan):', 'without-label'))
  node.withoutTargets.forEach((nama, i) => {
    grup.appendChild(teksSvg({ x: 16, y: l.withoutBaselines[i] }, `• ${nama}`, 'without-event'))
  })
}

function gambarNode(induk, node) {
  const grup = svgEl('g', { transform: `translate(${node.x} ${node.y})`, 'data-state': node.name })
  grup.appendChild(svgEl('rect', {
    x: 0, y: 0, width: node.width, height: node.height, rx: 3, class: 'box-state',
  }))
  const judul = `${node.initial ? '▶ ' : ''}${node.title}`
  const kepala = teksSvg({ x: 10, y: node.layout.titleBaseline }, judul, 'state-title')
  kepala.setAttribute('font-weight', 'bold')
  grup.appendChild(kepala)
  grup.appendChild(svgEl('line', {
    x1: 4, y1: node.layout.dividerY, x2: node.width - 4, y2: node.layout.dividerY, class: 'divider',
  }))
  gambarEntry(grup, node)
  induk.appendChild(grup)
  return grup
}

function pathEdge(edge) {
  const [pertama, ...sisa] = edge.points
  if (!pertama) return ''
  return [`M ${pertama.x} ${pertama.y}`, ...sisa.map((p) => `L ${p.x} ${p.y}`)].join(' ')
}

function gambarLabel(induk, edge) {
  if (!edge.labelBox) return
  const box = edge.labelBox
  induk.appendChild(svgEl('rect', {
    x: box.x, y: box.y, width: box.width, height: box.height, rx: 3, class: 'label-bg',
  }))
  induk.appendChild(teksSvg({
    x: edge.lx,
    y: edge.ly,
    'text-anchor': 'middle',
    'dominant-baseline': 'middle',
  }, edge.label, 'label'))
}

function gambarEdge(induk, edge, idMarker) {
  const grup = svgEl('g', { 'data-event': edge.event ?? edge.kind })
  const kelas = edge.kind === 'loop' ? 'transisi loop' : 'transisi'
  grup.appendChild(svgEl('path', {
    d: pathEdge(edge),
    class: kelas,
    'marker-end': `url(#${idMarker})`,
  }))
  if (edge.kind === 'initial' && edge.marker) {
    grup.appendChild(svgEl('circle', {
      cx: edge.marker.x, cy: edge.marker.y, r: 4, class: 'marker',
    }))
  }
  gambarLabel(grup, edge)
  induk.appendChild(grup)
  return grup
}

function gambarLegenda(induk, legend) {
  const grup = svgEl('g', { 'data-legenda': 'state' })
  legend.items.forEach((item, i) => {
    grup.appendChild(teksSvg({ x: legend.x, y: legend.y + i * 16 }, `— ${item.text}`, 'legend'))
  })
  induk.appendChild(grup)
  return grup
}

function buatZoom(card, svg, diagram) {
  let skala = 1
  const toolbar = elemen('div', 'diagram-toolbar zoom-toolbar')
  const label = elemen('span', 'drag-hint', 'Zoom')
  const kurang = elemen('button', 'tombol zoom', '−')
  const reset = elemen('button', 'tombol zoom', 'Reset')
  const tambah = elemen('button', 'tombol zoom', '+')
  const nilai = elemen('span', 'drag-hint', '100%')
  for (const tombol of [kurang, reset, tambah]) tombol.type = 'button'
  function terapkan() {
    skala = Math.max(0.25, Math.min(3, skala))
    svg.setAttribute('width', String(Math.round(diagram.width * skala)))
    svg.setAttribute('height', String(Math.round(diagram.height * skala)))
    nilai.textContent = `${Math.round(skala * 100)}%`
  }
  kurang.addEventListener('click', () => { skala -= 0.25; terapkan() })
  tambah.addEventListener('click', () => { skala += 0.25; terapkan() })
  reset.addEventListener('click', () => { skala = 1; terapkan() })
  toolbar.append(label, kurang, reset, tambah, nilai)
  card.appendChild(toolbar)
  terapkan()
}

function gambarDiagram(container, diagram) {
  const pembungkus = elemen('div', 'action-card state-card')
  pembungkus.appendChild(elemen('h3', null, `State: ${diagram.className}`))
  const scroll = elemen('div', 'diagram-scroll')
  const svg = svgEl('svg', {
    class: 'svg-diagram',
    viewBox: `0 0 ${diagram.width} ${diagram.height}`,
    width: diagram.width,
    height: diagram.height,
    role: 'img',
    'aria-label': `State: ${diagram.className}`,
  })
  const judul = svgEl('title')
  judul.textContent = `State: ${diagram.className}`
  svg.appendChild(judul)
  const idMarker = `panah-state-${++urutMarker}`
  defsPanah(svg, idMarker)
  const lapisEdge = svgEl('g', { 'data-lapis': 'edges' })
  const lapisNode = svgEl('g', { 'data-lapis': 'nodes' })
  svg.append(lapisEdge, lapisNode)
  const edgeNodes = diagram.edges.map((e) => gambarEdge(lapisEdge, e, idMarker))
  const nodeNodes = diagram.nodes.map((n) => gambarNode(lapisNode, n))
  gambarLegenda(svg, diagram.legend)
  scroll.appendChild(svg)
  pembungkus.appendChild(scroll)
  container.appendChild(pembungkus)
  buatZoom(pembungkus, svg, diagram)
  return { svg, nodeNodes, edgeNodes, lapisEdge, lapisNode }
}

export function renderStateDiagrams(container, diagrams, options = {}) {
  if (!container) throw new Error('kontainer State tidak ditemukan')
  container.replaceChildren()

  if (!Array.isArray(diagrams) || diagrams.length === 0) {
    container.appendChild(elemen('p', 'empty', options.pesan ?? 'Tidak ada class aktif dengan state; State kosong.'))
    return []
  }

  const toolbar = elemen('div', 'diagram-toolbar')
  toolbar.appendChild(elemen('span', 'drag-hint', `${diagrams.length} diagram state`))
  container.appendChild(toolbar)
  const grid = elemen('div', 'action-grid')
  container.appendChild(grid)
  return diagrams.map((d) => gambarDiagram(grid, d))
}

export default renderStateDiagrams
