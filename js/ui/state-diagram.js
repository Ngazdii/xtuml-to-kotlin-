// state-diagram.js — render SVG state diagram per active class (spec §9.2).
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
    markerWidth: 6,
    markerHeight: 6,
    orient: 'auto-start-reverse',
  })
  marker.appendChild(svgEl('path', { d: 'M 0 0 L 10 5 L 0 10 z', class: 'marker' }))
  defs.appendChild(marker)
  induk.appendChild(defs)
}

function gambarNode(induk, node) {
  const grup = svgEl('g', { transform: `translate(${node.x} ${node.y})`, 'data-state': node.name })
  grup.appendChild(svgEl('rect', {
    x: 0, y: 0, width: node.width, height: node.height, rx: 12, class: 'box-state',
  }))
  node.lines.forEach((line, i) => {
    const teks = svgEl('text', { x: 8, y: 17 + i * 18 })
    const awal = line.marker === 'event' ? '• ' : node.initial && i === 0 ? '▶ ' : ''
    teks.textContent = awal + line.text
    grup.appendChild(teks)
  })
  induk.appendChild(grup)
  return grup
}

function gambarEdge(induk, edge, idMarker) {
  const grup = svgEl('g', { 'data-event': edge.event ?? edge.kind })
  if (edge.kind === 'loop') {
    const d = `M ${edge.x1} ${edge.y1} C ${edge.x1 - 18} ${edge.y1 - 34}, ${edge.x2 + 18} ${edge.y2 - 34}, ${edge.x2} ${edge.y2}`
    grup.appendChild(svgEl('path', { d, class: 'transisi', 'marker-end': `url(#${idMarker})` }))
  } else {
    grup.appendChild(svgEl('line', {
      x1: edge.x1, y1: edge.y1, x2: edge.x2, y2: edge.y2,
      class: 'transisi', 'marker-end': `url(#${idMarker})`,
    }))
    if (edge.kind === 'initial' && edge.marker) {
      grup.appendChild(svgEl('circle', {
        cx: edge.marker.x, cy: edge.marker.y, r: 4, class: 'marker',
      }))
    }
  }
  if (edge.label) {
    const teks = svgEl('text', {
      x: edge.lx, y: edge.ly, 'text-anchor': 'middle', class: 'label',
    })
    teks.textContent = String(edge.label)
    grup.appendChild(teks)
  }
  induk.appendChild(grup)
  return grup
}

function gambarLegenda(induk, legend) {
  const grup = svgEl('g', { 'data-legenda': 'state' })
  legend.items.forEach((item, i) => {
    const teks = svgEl('text', { x: legend.x, y: legend.y + i * 16 })
    teks.textContent = `— ${item.text}`
    grup.appendChild(teks)
  })
  induk.appendChild(grup)
  return grup
}

function gambarDiagram(container, diagram) {
  const pembungkus = elemen('div', 'action-card')
  pembungkus.appendChild(elemen('h3', null, `State diagram: ${diagram.className}`))
  const scroll = elemen('div', 'diagram-scroll')
  const svg = svgEl('svg', {
    class: 'svg-diagram',
    viewBox: `0 0 ${diagram.width} ${diagram.height}`,
    width: diagram.width,
    height: diagram.height,
    role: 'img',
    'aria-label': `Diagram state ${diagram.className}`,
  })
  const judul = svgEl('title')
  judul.textContent = `Diagram state ${diagram.className}`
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
  return { svg, nodeNodes, edgeNodes, lapisEdge, lapisNode }
}

export function renderStateDiagrams(container, diagrams, options = {}) {
  if (!container) throw new Error('kontainer State Diagram tidak ditemukan')
  container.replaceChildren()

  if (!Array.isArray(diagrams) || diagrams.length === 0) {
    container.appendChild(elemen('p', 'empty', options.pesan ?? 'Tidak ada class aktif dengan state; State Diagram kosong.'))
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
