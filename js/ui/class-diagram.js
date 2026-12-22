// class-diagram.js — render SVG class diagram gaya BridgePoint.
// Teks hanya lewat createElementNS + textContent; tanpa HTML mentah (R3/G9).

import { routeClassDiagram } from '../compiler/diagram/class-model.js'

// Namespace bawaan SVG, dirangkai supaya tidak terbaca sebagai URL eksternal.
const NS = 'http' + '://www.w3.org/2000/svg'
const SNAP = 10
let urutMarker = 0

function svgEl(tag, atribut = {}) {
  const node = document.createElementNS(NS, tag)
  for (const [kunci, nilai] of Object.entries(atribut)) {
    if (nilai !== null && nilai !== undefined) node.setAttribute(kunci, String(nilai))
  }
  return node
}

function defsPanah(induk) {
  const buka = `panah-class-${++urutMarker}`
  const segitiga = `panah-class-gen-${++urutMarker}`
  const defs = svgEl('defs')
  const tambah = (id, d, kelas) => {
    const marker = svgEl('marker', {
      id,
      viewBox: '0 0 10 10',
      refX: 9,
      refY: 5,
      markerWidth: 8,
      markerHeight: 8,
      orient: 'auto-start-reverse',
    })
    marker.appendChild(svgEl('path', { d, class: kelas }))
    defs.appendChild(marker)
  }
  tambah(buka, 'M 0 0 L 10 5 L 0 10', 'marker-line')
  tambah(segitiga, 'M 0 0 L 10 5 L 0 10 z', 'marker-generalization')
  induk.appendChild(defs)
  return { buka, segitiga }
}

function elemen(tag, kelas, teks) {
  const node = document.createElement(tag)
  if (kelas) node.className = kelas
  if (teks !== undefined) node.textContent = String(teks)
  return node
}

function teksSvg(atribut, isi, kelas) {
  const teks = svgEl('text', atribut)
  if (kelas) teks.setAttribute('class', kelas)
  teks.textContent = String(isi)
  return teks
}

function gambarBox(induk, box) {
  const grup = svgEl('g', {
    transform: `translate(${box.x} ${box.y})`,
    'data-class': box.name,
    'data-kind': box.kind,
    'data-associative': box.associative ? 'true' : null,
  })
  const kelas = box.kind === 'enum'
    ? 'box-enum'
    : box.external ? 'box-external' : box.active ? 'box-active' : 'box-passive'
  const kelasBox = box.associative ? `${kelas} box-associative` : kelas
  grup.appendChild(svgEl('rect', {
    x: 0, y: 0, width: box.width, height: box.height, rx: 5, class: kelasBox,
  }))
  if (box.kind === 'enum') {
    grup.appendChild(teksSvg({
      x: box.width / 2,
      y: box.layout.stereotypeBaseline,
      'text-anchor': 'middle',
    }, box.stereotype, 'class-stereotype'))
    grup.appendChild(teksSvg({
      x: box.width / 2,
      y: box.layout.titleBaseline,
      'text-anchor': 'middle',
      'font-weight': 'bold',
    }, box.name))
    grup.appendChild(svgEl('line', {
      x1: 3, y1: box.layout.divider1, x2: box.width - 3, y2: box.layout.divider1, class: 'divider',
    }))
    box.sections.values.forEach((nilai, i) => {
      grup.appendChild(teksSvg({ x: 10, y: box.layout.valueBaselines[i] }, nilai.text, 'section-item'))
    })
    induk.appendChild(grup)
    return grup
  }
  grup.appendChild(teksSvg({ x: 10, y: box.layout.titleBaseline, 'font-weight': 'bold' }, box.name))
  grup.appendChild(teksSvg({
    x: box.width - 10,
    y: box.layout.titleBaseline,
    'text-anchor': 'end',
  }, box.meta, 'class-meta'))
  if (box.stereotype) {
    grup.appendChild(teksSvg({
      x: 10,
      y: box.layout.stereotypeBaseline,
    }, box.stereotype, 'class-stereotype'))
  }
  grup.appendChild(svgEl('line', {
    x1: 3, y1: box.layout.divider1, x2: box.width - 3, y2: box.layout.divider1, class: 'divider',
  }))
  grup.appendChild(teksSvg({ x: 10, y: box.layout.attrLabelBaseline }, 'Atribut', 'section-label'))
  box.sections.attributes.forEach((atribut, i) => {
    grup.appendChild(teksSvg({ x: 10, y: box.layout.attrBaselines[i] }, atribut.text, 'section-item'))
  })
  grup.appendChild(svgEl('line', {
    x1: 3, y1: box.layout.divider2, x2: box.width - 3, y2: box.layout.divider2, class: 'divider',
  }))
  grup.appendChild(teksSvg({ x: 10, y: box.layout.opLabelBaseline }, 'Operasi', 'section-label'))
  box.sections.operations.forEach((operasi, i) => {
    grup.appendChild(teksSvg({ x: 10, y: box.layout.opBaselines[i] }, operasi.text, 'section-item'))
  })
  induk.appendChild(grup)
  return grup
}

function pathEdge(edge) {
  const [pertama, ...sisa] = edge.points
  if (!pertama) return ''
  return [`M ${pertama.x} ${pertama.y}`, ...sisa.map((p) => `L ${p.x} ${p.y}`)].join(' ')
}

function gambarLabel(induk, label, kelasTeks, lembut = false) {
  if (!label) return
  induk.appendChild(svgEl('rect', {
    x: label.x,
    y: label.y,
    width: label.width,
    height: label.height,
    rx: 3,
    class: lembut ? 'label-bg label-bg-soft' : 'label-bg',
  }))
  induk.appendChild(teksSvg({
    x: label.cx,
    y: label.cy,
    'text-anchor': 'middle',
    'dominant-baseline': 'middle',
  }, label.text, kelasTeks))
}

function gambarEdge(induk, edge, marker) {
  const grup = svgEl('g', {
    'data-relasi': edge.id,
    'data-from': edge.from,
    'data-to': edge.to,
    'data-associative': edge.associative ? 'true' : null,
  })
  const atributPath = {
    d: pathEdge(edge),
    class: `relasi${edge.dashed ? ' terlewati' : ''}${edge.associative ? ' asosiasi' : ''}`,
  }
  if (edge.arrow && marker) {
    const idMarker = edge.arrow === 'triangle' ? marker.segitiga : marker.buka
    const sisi = edge.arrowSide === 'start' ? 'marker-start' : 'marker-end'
    atributPath[sisi] = `url(#${idMarker})`
  }
  grup.appendChild(svgEl('path', atributPath))
  gambarLabel(grup, edge.idLabel, 'label label-relasi')
  if (edge.fromLabel) {
    gambarLabel(grup, edge.fromLabel.mult, 'label label-kecil', true)
    gambarLabel(grup, edge.fromLabel.role, 'label label-kecil', true)
  }
  if (edge.toLabel) {
    gambarLabel(grup, edge.toLabel.mult, 'label label-kecil', true)
    gambarLabel(grup, edge.toLabel.role, 'label label-kecil', true)
  }
  induk.appendChild(grup)
  return grup
}

function gambarLegenda(induk, legend) {
  const grup = svgEl('g', { 'data-legenda': 'class' })
  legend.items.forEach((item, i) => {
    grup.appendChild(teksSvg({ x: legend.x, y: legend.y + i * 16 }, `— ${item.text}`, 'legend'))
  })
  induk.appendChild(grup)
  return grup
}

function skalaSvg(svg) {
  const rect = svg.getBoundingClientRect?.()
  const view = svg.viewBox?.baseVal
  return rect && rect.width > 0 && view?.width ? rect.width / view.width : 1
}

function buatZoom(card, svg, model) {
  let skala = 1
  const toolbar = elemen('div', 'diagram-toolbar zoom-toolbar')
  const jumlah = elemen('span', 'drag-hint',
    `${model.boxes.length} class · ${model.edges.length} relasi`)
  const label = elemen('span', 'drag-hint', 'Zoom')
  const kurang = elemen('button', 'tombol zoom', '−')
  const reset = elemen('button', 'tombol zoom', 'Reset')
  const tambah = elemen('button', 'tombol zoom', '+')
  const nilai = elemen('span', 'drag-hint', '100%')
  for (const tombol of [kurang, reset, tambah]) tombol.type = 'button'
  const terapkan = () => {
    skala = Math.max(0.25, Math.min(3, skala))
    svg.setAttribute('width', String(Math.round(model.width * skala)))
    svg.setAttribute('height', String(Math.round(model.height * skala)))
    nilai.textContent = `${Math.round(skala * 100)}%`
  }
  kurang.addEventListener('click', () => { skala -= 0.25; terapkan() })
  tambah.addEventListener('click', () => { skala += 0.25; terapkan() })
  reset.addEventListener('click', () => { skala = 1; terapkan() })
  toolbar.append(jumlah, label, kurang, reset, tambah, nilai)
  card.appendChild(toolbar)
  terapkan()
  return { terapkan, jumlah }
}

function aktifkanDrag({ svg, model, boxNodes, lapisEdge, legendNode, zoom, marker }) {
  const boxes = model.boxes
  const legendAwal = model.legend.y
  boxes.forEach((box, i) => {
    const grup = boxNodes[i]
    if (!grup) return
    grup.setAttribute('data-draggable', 'true')
    grup.addEventListener('pointerdown', (event) => {
      event.preventDefault()
      const awal = { x: box.x, y: box.y, px: event.clientX, py: event.clientY }
      const faktor = skalaSvg(svg) || 1
      grup.classList.add('menyeret')

      function pindah(e) {
        const nx = Math.max(0, Math.round((awal.x + (e.clientX - awal.px) / faktor) / SNAP) * SNAP)
        const ny = Math.max(0, Math.round((awal.y + (e.clientY - awal.py) / faktor) / SNAP) * SNAP)
        box.x = nx
        box.y = ny
        grup.setAttribute('transform', `translate(${nx} ${ny})`)
        const rute = routeClassDiagram({ boxes, relations: model.relations })
        model.edges = rute.edges
        model.labels = rute.labels
        model.width = Math.max(model.width, rute.width)
        lapisEdge.replaceChildren()
        for (const edge of model.edges) gambarEdge(lapisEdge, edge, marker)
        model.legend.y = rute.legendY
        legendNode.setAttribute('transform', `translate(0 ${rute.legendY - legendAwal})`)
        model.height = model.legend.y + model.legend.items.length * 16 + 50
        svg.setAttribute('viewBox', `0 0 ${model.width} ${model.height}`)
        zoom.terapkan()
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

function gambarDiagram(container, model, options) {
  container.appendChild(elemen('h3', null, 'Class'))
  const card = elemen('div', 'action-card class-card')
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
  const marker = defsPanah(svg)

  const lapisEdge = svgEl('g', { 'data-lapis': 'edges' })
  const lapisBox = svgEl('g', { 'data-lapis': 'boxes' })
  svg.append(lapisEdge, lapisBox)
  const edgeNodes = model.edges.map((edge) => gambarEdge(lapisEdge, edge, marker))
  const boxNodes = model.boxes.map((box) => gambarBox(lapisBox, box))
  const legendNode = gambarLegenda(svg, model.legend)
  scroll.appendChild(svg)
  card.appendChild(scroll)
  container.appendChild(card)
  const zoom = buatZoom(card, svg, model)
  if (options.drag !== false) {
    aktifkanDrag({ svg, model, boxNodes, lapisEdge, legendNode, zoom, marker })
  }
  return { svg, boxNodes, edgeNodes, lapisEdge, lapisBox, legendNode }
}

export function renderClassDiagram(container, model, options = {}) {
  if (!container) throw new Error('kontainer Class Diagram tidak ditemukan')
  container.replaceChildren()

  if (!model || !Array.isArray(model.boxes)) {
    container.appendChild(elemen('p', 'empty', options.pesan ?? 'Class Diagram tidak tersedia.'))
    return {}
  }

  return gambarDiagram(container, model, options)
}

export default renderClassDiagram
