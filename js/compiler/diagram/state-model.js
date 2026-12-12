// Model data state diagram murni (T6.2, spec §9.2). Satu diagram per active class.
// Tata letak berupa data (kotak, segmen siku-siku, label) tanpa API browser (R13).
// Bentuk mengikuti state chart BridgePoint: judul state, entry action, event tanpa tujuan.

const GRID = 10
const CHAR = 6.2
const LINE_H = 15
const PADDING = 8
const TITLE_H = 24
const MIN_WIDTH = 150
const MAX_WIDTH = 340
const MARGIN = 50
const GAP_Y = 90
const LABEL_CHAR = 6.1
const LABEL_H = 16
const LABEL_PAD = 6
const CLEAR = 10
const OUT = 30
const LOOP = 26
const BEND_COST = 6
const LANE_PENALTY = 12
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]]

const bulatGrid = (nilai) => Math.round(nilai / GRID) * GRID
const naikGrid = (nilai) => Math.ceil(nilai / GRID) * GRID
const jepit = (nilai, bawah, atas) => Math.max(bawah, Math.min(atas, nilai))

function lebarTeks(teks) {
  return String(teks ?? '').length * CHAR + PADDING * 2
}

function labelEvent(petaId, nama) {
  const id = petaId.get(nama) ?? ''
  return id ? `${id}:${nama}` : nama
}

// Bungkus baris panjang dengan tetap mempertahankan indentasi aslinya.
function bungkusBaris(teks, maksHuruf) {
  if (teks.length <= maksHuruf) return [teks]
  const indentasi = teks.match(/^\s*/)[0]
  let sisa = teks.slice(indentasi.length)
  const hasil = []
  while (sisa.length > 0) {
    const ruang = maksHuruf - indentasi.length
    if (sisa.length <= ruang) {
      hasil.push(indentasi + sisa)
      break
    }
    let potong = sisa.lastIndexOf(' ', ruang)
    if (potong <= 0) potong = ruang
    hasil.push(indentasi + sisa.slice(0, potong).replace(/\s+$/, ''))
    sisa = sisa.slice(potong).replace(/^\s+/, '')
  }
  return hasil.length > 0 ? hasil : [teks]
}

function siapkanNode(state) {
  const judul = `${state.id ? `${state.id}. ` : ''}${state.name}`
  const penanda = state.firstState === true
  const tanpaTujuan = state.events
    .filter((e) => e.to === null || e.to === undefined)
    .map((e) => e.name)
  const oal = state.action === '' ? [] : String(state.action ?? '').split(/\r?\n/)
  const maksHuruf = Math.max(20, Math.floor((MAX_WIDTH - PADDING * 2) / CHAR))
  const entryLines = oal.flatMap((baris) => bungkusBaris(baris, maksHuruf))

  const judulTampil = `${penanda ? '▶ ' : ''}${judul}`
  const teksTerpanjang = [judulTampil, 'entry/', ...entryLines, 'diterima (tanpa tujuan):', ...tanpaTujuan]
    .reduce((maks, baris) => Math.max(maks, lebarTeks(baris)), MIN_WIDTH)
  const width = naikGrid(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, teksTerpanjang)))

  const titleBaseline = PADDING + 16
  const dividerY = PADDING + TITLE_H
  const entryLabelBaseline = dividerY + 15
  const entryBaselines = entryLines.map((_, i) => entryLabelBaseline + (i + 1) * LINE_H)
  let akhir = entryBaselines.length > 0 ? entryBaselines[entryBaselines.length - 1] : entryLabelBaseline
  const withoutLabelBaseline = tanpaTujuan.length > 0 ? akhir + LINE_H + 3 : null
  const withoutBaselines = tanpaTujuan.map((_, i) => withoutLabelBaseline + (i + 1) * LINE_H)
  if (withoutBaselines.length > 0) akhir = withoutBaselines[withoutBaselines.length - 1]
  const height = naikGrid(akhir + PADDING + 2)

  const lines = [
    { text: judulTampil, marker: 'state' },
    ...entryLines.map((text) => ({ text, marker: 'entry' })),
    ...tanpaTujuan.map((text) => ({ text, marker: 'event' })),
  ]

  return {
    name: state.name,
    id: state.id ?? '',
    title: judul,
    initial: penanda,
    action: state.action ?? '',
    entryLines,
    oalLines: oal,
    eventsTanpaTujuan: tanpaTujuan,
    withoutTargets: tanpaTujuan,
    lines,
    lineHeight: LINE_H,
    layout: {
      titleBaseline,
      dividerY,
      entryLabelBaseline,
      entryBaselines,
      withoutLabelBaseline,
      withoutBaselines,
    },
    width,
    height,
    order: 0,
    x: 0,
    y: 0,
  }
}

// Urutkan state per lapisan BFS dari state awal (urutan penelusuran transisi).
function lapisanState(k) {
  const nama = k.states.map((s) => s.name)
  const keluar = new Map(nama.map((n) => [n, []]))
  for (const t of k.transitions ?? []) {
    if (keluar.has(t.from)) keluar.get(t.from).push(t.to)
  }
  const kedalaman = new Map()
  const urut = []
  const awal = k.stateInitial ?? nama[0]
  if (awal !== undefined && awal !== null) {
    kedalaman.set(awal, 0)
    urut.push(awal)
  }
  for (let i = 0; i < urut.length; i++) {
    const kini = urut[i]
    for (const tujuan of keluar.get(kini) ?? []) {
      if (!kedalaman.has(tujuan)) {
        kedalaman.set(tujuan, kedalaman.get(kini) + 1)
        urut.push(tujuan)
      }
    }
  }
  const maks = kedalaman.size > 0 ? Math.max(...kedalaman.values()) : 0
  for (const n of nama) {
    if (!kedalaman.has(n)) {
      kedalaman.set(n, maks + 1)
      urut.push(n)
    }
  }
  const lapisan = new Map()
  for (const n of urut) {
    const d = kedalaman.get(n)
    if (!lapisan.has(d)) lapisan.set(d, [])
    lapisan.get(d).push(n)
  }
  return { lapisan, urut }
}

function aturPosisi(nodes, k, lebarLabel) {
  const peta = new Map(nodes.map((n) => [n.name, n]))
  const { lapisan } = lapisanState(k)
  const gapX = Math.max(150, Math.ceil(lebarLabel * LABEL_CHAR) + 70)
  const daftar = [...lapisan.keys()].sort((a, b) => a - b).map((d) => lapisan.get(d).map((n) => peta.get(n)))
  const tinggiMaks = Math.max(0, ...daftar.map((grup) =>
    grup.reduce((total, n) => total + n.height, 0) + Math.max(0, grup.length - 1) * GAP_Y))
  let x = MARGIN
  for (const grup of daftar) {
    const lebarKolom = Math.max(...grup.map((n) => n.width))
    const tinggiGrup = grup.reduce((total, n) => total + n.height, 0) + Math.max(0, grup.length - 1) * GAP_Y
    let y = MARGIN + (tinggiMaks - tinggiGrup) / 2
    for (const n of grup) {
      n.x = bulatGrid(x)
      n.y = bulatGrid(y)
      y += n.height + GAP_Y
    }
    x += lebarKolom + gapX
  }
  const kanan = Math.max(0, ...nodes.map((n) => n.x + n.width))
  const bawah = Math.max(0, ...nodes.map((n) => n.y + n.height))
  return { width: Math.max(kanan + MARGIN, MARGIN * 2), height: Math.max(bawah + MARGIN, MARGIN * 2) }
}

function pilihSisi(from, to) {
  const dx = (to.x + to.width / 2) - (from.x + from.width / 2)
  const dy = (to.y + to.height / 2) - (from.y + from.height / 2)
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? ['right', 'left'] : ['left', 'right']
  return dy >= 0 ? ['bottom', 'top'] : ['top', 'bottom']
}

function titikPort(node, sisi, pecahan) {
  const f = jepit(pecahan, 0, 1)
  if (sisi === 'left' || sisi === 'right') {
    const y = bulatGrid(node.y + 10 + (node.height - 20) * f)
    return { x: sisi === 'right' ? node.x + node.width : node.x, y: jepit(y, node.y + 10, node.y + node.height - 10) }
  }
  const x = bulatGrid(node.x + 10 + (node.width - 20) * f)
  return { x: jepit(x, node.x + 10, node.x + node.width - 10), y: sisi === 'bottom' ? node.y + node.height : node.y }
}

function titikLuar(port, sisi) {
  if (sisi === 'right') return { x: port.x + OUT, y: port.y }
  if (sisi === 'left') return { x: port.x - OUT, y: port.y }
  if (sisi === 'bottom') return { x: port.x, y: port.y + OUT }
  return { x: port.x, y: port.y - OUT }
}

function rencanaTransisi(k, petaNode) {
  const petaId = new Map((k.events ?? []).map((e) => [e.name, e.id]))
  const hasil = []
  for (const t of k.transitions ?? []) {
    const from = petaNode.get(t.from)
    const to = petaNode.get(t.to)
    if (!from || !to) continue
    const label = labelEvent(petaId, t.event)
    hasil.push({
      kind: from === to ? 'loop' : 'arrow',
      from: t.from,
      to: t.to,
      event: t.event,
      eventId: petaId.get(t.event) ?? '',
      label,
      fromNode: from,
      toNode: to,
      sides: from === to ? null : pilihSisi(from, to),
    })
  }
  return hasil
}

function pasangPort(edges) {
  const grup = new Map()
  for (const edge of edges) {
    if (!edge.sides) continue
    const [sisiFrom, sisiTo] = edge.sides
    const daftar = [
      { edge, peran: 'from', node: edge.fromNode, sisi: sisiFrom, lawan: edge.toNode },
      { edge, peran: 'to', node: edge.toNode, sisi: sisiTo, lawan: edge.fromNode },
    ]
    for (const ujung of daftar) {
      const kunci = `${ujung.node.name}|${ujung.sisi}`
      if (!grup.has(kunci)) grup.set(kunci, [])
      grup.get(kunci).push(ujung)
    }
  }
  for (const daftar of grup.values()) {
    daftar.sort((a, b) =>
      `${a.lawan.name}|${a.edge.event}|${a.peran}`.localeCompare(`${b.lawan.name}|${b.edge.event}|${b.peran}`))
    daftar.forEach((ujung, i) => {
      const port = titikPort(ujung.node, ujung.sisi, (i + 1) / (daftar.length + 1))
      if (ujung.peran === 'from') {
        ujung.edge.portFrom = port
        ujung.edge.sideFrom = ujung.sisi
      } else {
        ujung.edge.portTo = port
        ujung.edge.sideTo = ujung.sisi
      }
    })
  }
}

function kunciPakai(cols, ax, ay, bx, by) {
  const a = ay * cols + ax
  const b = by * cols + bx
  return a < b ? `${a}-${b}` : `${b}-${a}`
}

function dorong(heap, cost, state) {
  heap.push([cost, state])
  let i = heap.length - 1
  while (i > 0) {
    const induk = Math.floor((i - 1) / 2)
    const [ci, si] = heap[i]
    const [cp, sp] = heap[induk]
    if (ci > cp || (ci === cp && si >= sp)) break
    heap[i] = heap[induk]
    heap[induk] = [ci, si]
    i = induk
  }
}

function ambil(heap) {
  const puncak = heap[0]
  const akhir = heap.pop()
  if (heap.length === 0) return puncak
  heap[0] = akhir
  let i = 0
  while (true) {
    const kiri = i * 2 + 1
    const kanan = kiri + 1
    let kecil = i
    if (kiri < heap.length && (heap[kiri][0] < heap[kecil][0]
      || (heap[kiri][0] === heap[kecil][0] && heap[kiri][1] < heap[kecil][1]))) kecil = kiri
    if (kanan < heap.length && (heap[kanan][0] < heap[kecil][0]
      || (heap[kanan][0] === heap[kecil][0] && heap[kanan][1] < heap[kecil][1]))) kecil = kanan
    if (kecil === i) break
    const tukar = heap[i]
    heap[i] = heap[kecil]
    heap[kecil] = tukar
    i = kecil
  }
  return puncak
}

function cariJalur(mulai, akhir, blocked, lebar, tinggi, pakai) {
  const cols = Math.floor(lebar / GRID) + 1
  const rows = Math.floor(tinggi / GRID) + 1
  const total = cols * rows * 4
  const dist = new Float64Array(total)
  dist.fill(Infinity)
  const prev = new Int32Array(total)
  prev.fill(-1)
  const heap = []
  const sx = Math.round(mulai.x / GRID)
  const sy = Math.round(mulai.y / GRID)
  const ex = Math.round(akhir.x / GRID)
  const ey = Math.round(akhir.y / GRID)
  const indeks = (x, y, d) => ((y * cols + x) * 4) + d
  for (let d = 0; d < 4; d++) {
    const nx = sx + DIRS[d][0]
    const ny = sy + DIRS[d][1]
    if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue
    if (blocked[ny * cols + nx]) continue
    const state = indeks(nx, ny, d)
    const cost = 1 + (pakai.get(kunciPakai(cols, sx, sy, nx, ny)) ?? 0) * LANE_PENALTY
    if (cost < dist[state]) {
      dist[state] = cost
      dorong(heap, cost, state)
    }
  }
  let akhirState = -1
  while (heap.length > 0) {
    const [cost, state] = ambil(heap)
    if (cost !== dist[state]) continue
    const d = state % 4
    const sel = Math.floor(state / 4)
    const x = sel % cols
    const y = Math.floor(sel / cols)
    if (x === ex && y === ey) { akhirState = state; break }
    for (let nd = 0; nd < 4; nd++) {
      const nx = x + DIRS[nd][0]
      const ny = y + DIRS[nd][1]
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue
      if (blocked[ny * cols + nx]) continue
      const nState = indeks(nx, ny, nd)
      const tambah = 1 + (pakai.get(kunciPakai(cols, x, y, nx, ny)) ?? 0) * LANE_PENALTY
        + (nd === d ? 0 : BEND_COST)
      const nCost = cost + tambah
      if (nCost < dist[nState]) {
        dist[nState] = nCost
        prev[nState] = state
        dorong(heap, nCost, nState)
      }
    }
  }
  if (akhirState === -1) return [mulai, { x: akhir.x, y: mulai.y }, akhir]
  const jalur = []
  let state = akhirState
  while (state !== -1) {
    const sel = Math.floor(state / 4)
    jalur.push({ x: (sel % cols) * GRID, y: Math.floor(sel / cols) * GRID })
    state = prev[state]
  }
  jalur.push(mulai)
  jalur.reverse()
  for (let i = 0; i < jalur.length - 1; i++) {
    const a = jalur[i]
    const b = jalur[i + 1]
    const kunci = kunciPakai(cols, Math.round(a.x / GRID), Math.round(a.y / GRID), Math.round(b.x / GRID), Math.round(b.y / GRID))
    pakai.set(kunci, (pakai.get(kunci) ?? 0) + 1)
  }
  return jalur
}

function tandaiTerhalang(nodes, cols, rows) {
  const blocked = new Uint8Array(cols * rows)
  for (const n of nodes) {
    const kiri = Math.max(0, Math.floor((n.x - CLEAR) / GRID))
    const kanan = Math.min(cols - 1, Math.ceil((n.x + n.width + CLEAR) / GRID))
    const atas = Math.max(0, Math.floor((n.y - CLEAR) / GRID))
    const bawah = Math.min(rows - 1, Math.ceil((n.y + n.height + CLEAR) / GRID))
    for (let y = atas; y <= bawah; y++) {
      for (let x = kiri; x <= kanan; x++) blocked[y * cols + x] = 1
    }
  }
  return blocked
}

function sederhanakan(titik) {
  const hasil = []
  for (const p of titik) {
    const akhir = hasil[hasil.length - 1]
    if (!akhir || akhir.x !== p.x || akhir.y !== p.y) hasil.push({ x: p.x, y: p.y })
  }
  let i = 1
  while (i < hasil.length - 1) {
    const a = hasil[i - 1]
    const b = hasil[i]
    const c = hasil[i + 1]
    if ((a.x === b.x && b.x === c.x) || (a.y === b.y && b.y === c.y)) hasil.splice(i, 1)
    else i++
  }
  return hasil
}

function keSegmen(titik) {
  const segmen = []
  for (let i = 0; i < titik.length - 1; i++) {
    const a = titik[i]
    const b = titik[i + 1]
    if (a.x === b.x && a.y === b.y) continue
    segmen.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y })
  }
  return segmen
}

function ruteEdge(edge, blocked, ukuran, pakai) {
  const p1 = edge.portFrom
  const p2 = edge.portTo
  const o1 = titikLuar(p1, edge.sideFrom)
  const o2 = titikLuar(p2, edge.sideTo)
  const jalur = cariJalur(o1, o2, blocked, ukuran.width, ukuran.height, pakai)
  const titik = sederhanakan([p1, ...jalur, p2])
  return { ...edge, points: titik, segments: keSegmen(titik) }
}

function ruteLoop(edge, node) {
  const kanan = node.x + node.width
  const atas = node.y
  const mulai = { x: kanan, y: bulatGrid(node.y + 12) }
  const p1 = { x: kanan + LOOP, y: mulai.y }
  const p2 = { x: kanan + LOOP, y: atas - LOOP }
  const p3 = { x: bulatGrid(kanan - 24), y: atas - LOOP }
  const akhir = { x: p3.x, y: atas }
  const titik = [mulai, p1, p2, p3, akhir]
  return { ...edge, points: titik, segments: keSegmen(titik) }
}

function edgeAwal(node) {
  const y = bulatGrid(node.y + 14)
  const x1 = Math.max(0, bulatGrid(node.x - OUT - 10))
  const titik = [{ x: x1, y }, { x: node.x, y }]
  return {
    kind: 'initial',
    from: null,
    to: node.name,
    event: null,
    eventId: '',
    label: '',
    marker: { x: x1, y },
    points: titik,
    segments: keSegmen(titik),
  }
}

function tengahSegmen(seg) {
  return {
    x: (seg.x1 + seg.x2) / 2,
    y: (seg.y1 + seg.y2) / 2,
    panjang: Math.abs(seg.x2 - seg.x1) + Math.abs(seg.y2 - seg.y1),
    horizontal: seg.y1 === seg.y2,
  }
}

function kotakLabel(teks, cx, cy) {
  const width = Math.ceil(String(teks).length * LABEL_CHAR) + LABEL_PAD * 2
  return { x: cx - width / 2, y: cy - LABEL_H / 2, width, height: LABEL_H }
}

function diDalam(rect, lebar, tinggi) {
  return rect.x >= 2 && rect.y >= 2 && rect.x + rect.width <= lebar - 2 && rect.y + rect.height <= tinggi - 2
}

function beririsan(a, b) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

function kenaKotak(rect, nodes, edge) {
  return nodes.some((n) => {
    if (n.name === edge.from || n.name === edge.to) {
      // Label di dekat ujung masih boleh selama tidak menutupi isi kotak jauh ke dalam.
      const longgar = { x: n.x + 4, y: n.y + 4, width: n.width - 8, height: n.height - 8 }
      return beririsan(rect, longgar)
    }
    return beririsan(rect, { x: n.x, y: n.y, width: n.width, height: n.height })
  })
}

function cariTempatLabel(edge, labels, nodes, lebar, tinggi) {
  if (!edge.label) return null
  const segmen = edge.segments.map((s, i) => ({ ...tengahSegmen(s), i, seg: s }))
    .filter((s) => s.panjang >= 12)
    .sort((a, b) => b.panjang - a.panjang || a.i - b.i)
  const fraksi = [0.5, 0.35, 0.65, 0.2, 0.8]
  const geser = [-10, 10, -22, 22, -34, 34]
  for (const s of segmen) {
    for (const f of fraksi) {
      for (const g of geser) {
        let cx = s.x
        let cy = s.y
        if (s.horizontal) {
          cx = s.seg.x1 + (s.seg.x2 - s.seg.x1) * f
          cy = s.seg.y1 + g
        } else {
          cx = s.seg.x1 + g
          cy = s.seg.y1 + (s.seg.y2 - s.seg.y1) * f
        }
        const rect = kotakLabel(edge.label, cx, cy)
        if (diDalam(rect, lebar, tinggi) && !labels.some((lain) => beririsan(rect, lain)) && !kenaKotak(rect, nodes, edge)) {
          return rect
        }
      }
    }
  }
  const pusat = segmen.length > 0 ? segmen[0] : { x: lebar / 2, y: tinggi / 2 }
  for (let radius = 0; radius <= 240; radius += 10) {
    for (let dy = -radius; dy <= radius; dy += 10) {
      for (let dx = -radius; dx <= radius; dx += 10) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue
        const rect = kotakLabel(edge.label, pusat.x + dx, pusat.y + dy)
        if (diDalam(rect, lebar, tinggi) && !labels.some((lain) => beririsan(rect, lain)) && !kenaKotak(rect, nodes, edge)) {
          return rect
        }
      }
    }
  }
  return kotakLabel(edge.label, jepit(pusat.x, 0, lebar), jepit(pusat.y, 0, tinggi))
}

function bangunDiagram(k) {
  const petaNode = new Map(k.states.map((s) => [s.name, siapkanNode({ ...s, firstState: s.name === k.stateInitial })]))
  const nodes = [...petaNode.values()]
  const petaId = new Map((k.events ?? []).map((e) => [e.name, e.id]))
  const labelMaks = Math.max(0, ...(k.transitions ?? []).map((t) => labelEvent(petaId, t.event).length))
  const ukuranAwal = aturPosisi(nodes, k, labelMaks)
  const cols = Math.floor(ukuranAwal.width / GRID) + 1
  const rows = Math.floor(ukuranAwal.height / GRID) + 1
  const blocked = tandaiTerhalang(nodes, cols, rows)
  const pakai = new Map()
  const edges = []
  const awal = nodes.find((n) => n.initial)
  if (awal) edges.push(edgeAwal(awal))
  const rencana = rencanaTransisi(k, petaNode)
  pasangPort(rencana)
  for (const edge of rencana) {
    edges.push(edge.kind === 'loop' ? ruteLoop(edge, edge.fromNode) : ruteEdge(edge, blocked, ukuranAwal, pakai))
  }

  const labels = []
  for (const edge of edges) {
    const rect = cariTempatLabel(edge, labels, nodes, ukuranAwal.width, ukuranAwal.height)
    if (rect) {
      labels.push(rect)
      edge.labelBox = rect
      edge.lx = rect.x + rect.width / 2
      edge.ly = rect.y + rect.height / 2
    } else {
      edge.labelBox = null
      edge.lx = null
      edge.ly = null
    }
    const pertama = edge.segments[0]
    const terakhir = edge.segments[edge.segments.length - 1]
    if (pertama) {
      edge.x1 = pertama.x1
      edge.y1 = pertama.y1
    }
    if (terakhir) {
      edge.x2 = terakhir.x2
      edge.y2 = terakhir.y2
    }
  }

  const kananNode = Math.max(0, ...nodes.map((n) => n.x + n.width))
  const bawahNode = Math.max(0, ...nodes.map((n) => n.y + n.height))
  const kananLabel = Math.max(0, ...labels.map((r) => r.x + r.width))
  const bawahLabel = Math.max(0, ...labels.map((r) => r.y + r.height))
  const legend = {
    x: MARGIN,
    y: Math.max(ukuranAwal.height, bawahNode) + 10,
    items: [
      { key: 'initial', text: '▶ state awal' },
      { key: 'arrow', text: 'transisi: ID:nama event' },
      { key: 'loop', text: 'self-loop' },
      { key: 'event', text: 'event tanpa tujuan (di dalam state)' },
    ],
  }
  const lebarLegenda = Math.max(...legend.items.map((i) => lebarTeks(i.text)))
  const lebar = Math.max(ukuranAwal.width, kananNode + MARGIN, kananLabel + 2, MARGIN * 2 + lebarLegenda)
  const tinggi = Math.max(ukuranAwal.height, bawahNode + MARGIN, bawahLabel + 2,
    legend.y + legend.items.length * 16 + MARGIN)
  nodes.forEach((n, i) => { n.order = i })

  return {
    classKey: k.name,
    className: k.name,
    stateInitial: k.stateInitial,
    nodes,
    edges,
    labels,
    eventsTanpaTujuan: nodes.flatMap((n) => n.eventsTanpaTujuan.map((event) => ({ state: n.name, event }))),
    legend,
    width: lebar,
    height: tinggi,
  }
}

/**
 * Bangun semua state diagram dari IR normalize(). Murni dan deterministik.
 */
export function buildStateModels(model) {
  return (model?.classes ?? [])
    .filter((k) => (k.states ?? []).length > 0)
    .map(bangunDiagram)
}

export default buildStateModels
