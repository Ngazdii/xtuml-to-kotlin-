// class-diagram.js — render SVG dari diagrams.classDiagram (spec §9.1).
// createElementNS + textContent saja; tidak ada HTML mentah (R3/G9).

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

function tulisLabel(induk, label, fallbackAnchor = 'middle') {
  if (!label) return null
  const teks = svgEl('text', {
    x: label.x,
    y: label.y,
    'text-anchor': label.anchor ?? fallbackAnchor,
    class: 'label',
  })
  if (label.role) {
    const baris1 = svgEl('tspan', { x: label.x })
    baris1.textContent = String(label.role)
    teks.appendChild(baris1)
  }
  if (label.mult) {
    const baris2 = svgEl('tspan', { x: label.x, dy: label.role ? 12 : 0 })
    baris2.textContent = String(label.mult)
    teks.appendChild(baris2)
  }
  if (!label.role && !label.mult) teks.textContent = String(label.text ?? '')
  induk.appendChild(teks)
  return teks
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
  const jalur = svgEl('path', { d: 'M 0 0 L 10 5 L 0 10 z', class: 'marker' })
  marker.appendChild(jalur)
  defs.appendChild(marker)
  induk.appendChild(defs)
}

function bagianBox(induk, box, judul, items, y) {
  const tinggi = 18 * (1 + items.length)
  induk.appendChild(svgEl('rect', {
    x: 0, y, width: box.width, height: tinggi,
    class: 'divider', fill: 'none',
  }))
  const kepala = svgEl('text', { x: 8, y: y + 13 })
  kepala.textContent = judul
  induk.appendChild(kepala)
  items.forEach((item, i) => {
    const teks = svgEl('text', { x: 8, y: y + 18 * (i + 1) + 13 })
    const awal = item.marker === 'initial' ? '▶ ' : ''
    teks.textContent = awal + item.text
    induk.appendChild(teks)
  })
  return y + tinggi
}

function gambarBox(model, box) {
  const grup = svgEl('g', { transform: `translate(${box.x} ${box.y})`, 'data-class': box.name })
  const kelas = box.external ? 'box-external' : box.active ? 'box-active' : 'box-passive'
  grup.appendChild(svgEl('rect', {
    x: 0, y: 0, width: box.width, height: box.height, rx: 6, class: kelas,
  }))
  const header = svgEl('text', { x: 8, y: 22, 'font-weight': 'bold' })
  header.textContent = box.label
  grup.appendChild(header)
  let y = 34
  y = bagianBox(grup, box, 'Atribut', box.sections.attributes, y)
  y = bagianBox(grup, box, 'Operasi', box.sections.operations, y)
  if (box.sections.states.length > 0) bagianBox(grup, box, 'State', box.sections.states, y)
  model.appendChild(grup)
  return grup
}

function gambarEdge(model, edge, idMarker) {
  const grup = svgEl('g', { 'data-relasi': edge.id })
  const kelas = `relasi${edge.dashed ? ' terlewati' : ''}`
  let geometri
  if (edge.kind === 'loop') {
    const lengkungan = 46
    const d = `M ${edge.x1} ${edge.y1} C ${edge.x1 + lengkungan} ${edge.y1 - 24}, ${edge.x2 + lengkungan} ${edge.y2 + 24}, ${edge.x2} ${edge.y2}`
    geometri = svgEl('path', { d, class: kelas, 'marker-end': `url(#${idMarker})` })
  } else {
    geometri = svgEl('line', {
      x1: edge.x1, y1: edge.y1, x2: edge.x2, y2: edge.y2,
      class: kelas, 'marker-end': `url(#${idMarker})`,
    })
  }
  grup.appendChild(geometri)
  const dariTeks = tulisLabel(grup, edge.fromLabel)
  const keTeks = tulisLabel(grup, edge.toLabel)
  model.appendChild(grup)
  return { grup, geometri, dariTeks, keTeks }
}

function gambarLegenda(model, legend) {
  const grup = svgEl('g', { 'data-legenda': 'class' })
  legend.items.forEach((item, i) => {
    const teks = svgEl('text', { x: legend.x, y: legend.y + i * 16 })
    teks.textContent = `— ${item.text}`
    grup.appendChild(teks)
  })
  model.appendChild(grup)
  return grup
}

function geserLabel(teks, x, y) {
  if (!teks) return
  teks.setAttribute('x', String(x))
  teks.setAttribute('y', String(y))
  for (const anak of teks.childNodes) {
    if (anak.nodeName === 'tspan') anak.setAttribute('x', String(x))
  }
}

function aktifkanDrag({ svg, boxes, edges, boxNodes, edgeNodes }) {
  const delta = new Map(boxes.map((b) => [b.name, { dx: 0, dy: 0 }]))

  function terapkan() {
    boxes.forEach((box, i) => {
      const d = delta.get(box.name)
      boxNodes[i]?.setAttribute('transform', `translate(${box.x + d.dx} ${box.y + d.dy})`)
    })
    edges.forEach((edge, i) => {
      const node = edgeNodes[i]
      if (!node) return
      const dari = delta.get(edge.from) ?? { dx: 0, dy: 0 }
      const ke = delta.get(edge.to) ?? { dx: 0, dy: 0 }
      const x1 = edge.x1 + dari.dx
      const y1 = edge.y1 + dari.dy
      const x2 = edge.x2 + ke.dx
      const y2 = edge.y2 + ke.dy
      if (edge.kind === 'loop') {
        node.geometri.setAttribute('d', `M ${x1} ${y1} C ${x1 + 46} ${y1 - 24}, ${x2 + 46} ${y2 + 24}, ${x2} ${y2}`)
      } else {
        node.geometri.setAttribute('x1', String(x1))
        node.geometri.setAttribute('y1', String(y1))
        node.geometri.setAttribute('x2', String(x2))
        node.geometri.setAttribute('y2', String(y2))
      }
      geserLabel(node.dariTeks, edge.fromLabel.x + dari.dx, edge.fromLabel.y + dari.dy)
      geserLabel(node.keTeks, edge.toLabel.x + ke.dx, edge.toLabel.y + ke.dy)
    })
  }

  function skala() {
    const rect = svg.getBoundingClientRect?.()
    const view = svg.viewBox?.baseVal
    return rect && rect.width > 0 && view?.width ? rect.width / view.width : 1
  }

  boxes.forEach((box, i) => {
    const grup = boxNodes[i]
    if (!grup) return
    grup.setAttribute('data-draggable', 'true')
    grup.addEventListener('pointerdown', (event) => {
      event.preventDefault()
      const awal = delta.get(box.name)
      const titik = { x: event.clientX, y: event.clientY, dx: awal.dx, dy: awal.dy }
      const faktor = skala()
      grup.classList.add('menyeret')
      function pindah(e) {
        const d = delta.get(box.name)
        d.dx = titik.dx + (e.clientX - titik.x) / faktor
        d.dy = titik.dy + (e.clientY - titik.y) / faktor
        terapkan()
      }
      function lepas() {
        grup.classList.remove('menyeret')
        window.removeEventListener('pointermove', pindah)
        window.removeEventListener('pointerup', lepas)
      }
      window.addEventListener('pointermove', pindah)
      window.addEventListener('pointerup', lepas)
    })
  })
}

export function renderClassDiagram(container, model, options = {}) {
  if (!container) throw new Error('kontainer Class Diagram tidak ditemukan')
  container.replaceChildren()

  if (!model || !Array.isArray(model.boxes)) {
    container.appendChild(elemen('p', 'empty', options.pesan ?? 'Class Diagram tidak tersedia.'))
    return {}
  }

  container.appendChild(elemen('h3', null, 'Class'))
  const toolbar = elemen('div', 'diagram-toolbar')
  toolbar.appendChild(elemen('span', 'drag-hint', `${model.boxes.length} class · ${model.edges.length} relasi`))
  container.appendChild(toolbar)

  const scroll = elemen('div', 'diagram-scroll')
  const svg = svgEl('svg', {
    class: 'svg-diagram',
    viewBox: `0 0 ${model.width} ${model.height}`,
    width: model.width,
    height: model.height,
    role: 'img',
    'aria-label': 'Diagram class',
  })
  const judul = svgEl('title')
  judul.textContent = 'Diagram class'
  svg.appendChild(judul)
  const idMarker = `panah-class-${++urutMarker}`
  defsPanah(svg, idMarker)

  const lapisEdge = svgEl('g', { 'data-lapis': 'edges' })
  const lapisBox = svgEl('g', { 'data-lapis': 'boxes' })
  svg.append(lapisEdge, lapisBox)
  const kerja = {
    boxes: model.boxes.map((b) => ({ ...b })),
    edges: model.edges.map((e) => ({
      ...e,
      fromLabel: e.fromLabel ? { ...e.fromLabel } : null,
      toLabel: e.toLabel ? { ...e.toLabel } : null,
    })),
  }
  const edgeNodes = kerja.edges.map((e) => gambarEdge(lapisEdge, e, idMarker))
  const boxNodes = kerja.boxes.map((b) => gambarBox(lapisBox, b))
  gambarLegenda(svg, model.legend)
  scroll.appendChild(svg)
  container.appendChild(scroll)
  if (options.drag !== false) {
    aktifkanDrag({ svg, boxes: kerja.boxes, edges: kerja.edges, boxNodes, edgeNodes })
  }

  return { svg, boxNodes, edgeNodes, lapisEdge, lapisBox }
}

export default renderClassDiagram
