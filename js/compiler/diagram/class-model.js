// Model data class diagram murni (T6.1/T6.3, spec §9.1), gaya BridgePoint.
// Kotak, segmen siku-siku, label, dan lane dihitung tanpa API browser (R13).

const GRID = 10
const CHAR = 7
const PADDING = 12
const ROW_H = 17
const HEADER_H = 30
const EXTERNAL_HEADER_H = 44
const ENUM_HEADER_H = 40
const SECTION_HEADER_H = 20
const MIN_WIDTH = 150
const MARGIN = 50
const COL_GAP = 150
const ROW_GAP = 130
const LABEL_CHAR = 6.2
const LABEL_H = 14
const LABEL_PAD = 5
const CLEAR = 12
const OUT = 30
const LOOP = 28
const BEND_COST = 6
const LANE_PENALTY = 40
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]]

const bulatGrid = (nilai) => Math.round(nilai / GRID) * GRID
const naikGrid = (nilai) => Math.ceil(nilai / GRID) * GRID
const jepit = (nilai, bawah, atas) => Math.max(bawah, Math.min(atas, nilai))
const banding = (a, b) => (a < b ? -1 : a > b ? 1 : 0)

function lebarTeks(teks) {
  return String(teks ?? '').length * CHAR
}

function item(teks, penanda = null) {
  return penanda === null ? { text: String(teks) } : { text: String(teks), marker: penanda }
}

function daftarRelId(nilai) {
  if (Array.isArray(nilai)) return nilai.flatMap(daftarRelId)
  if (nilai === null || nilai === undefined || nilai === '') return []
  return String(nilai).split(/[,;]/).map((s) => s.trim()).filter(Boolean)
}

function akhiranRel(nilai) {
  const ids = daftarRelId(nilai)
  return ids.length > 0 ? ` {${ids.join(',')}}` : ''
}

function isiBox(k) {
  const attributes = (k.attributes ?? []).map((a) => {
    const akhiran = a.naming === true
      ? ' {I}'
      : (a.attributeType === 'referential_attribute' || a.relId ? akhiranRel(a.relId) : '')
    return item(`${a.name}: ${a.kotlinType}${akhiran}`,
      a.naming === true ? 'naming' : a.relId ? 'referential' : null)
  })
  const operations = (k.operations ?? []).map((o) => {
    const params = (o.params ?? []).map((p) => `${p.name}: ${p.type}`).join(', ')
    const tanda = `${o.name}(${params})${o.returnType && o.returnType !== 'Unit' ? `: ${o.returnType}` : ''}`
    return item(tanda, o.kategori ?? null)
  })
  return { attributes, operations }
}

function metaKelas(k) {
  const id = k.id ?? ''
  const kl = k.kl ?? ''
  return `{${id},${kl}}`
}

function isiBoxEnum(e) {
  return {
    values: (e.values ?? []).map((v) => item(v)),
  }
}

function ukuranBoxEnum(e, sections) {
  const judulW = Math.max(lebarTeks(e.name), lebarTeks('«enumeration»')) + PADDING * 2
  const nilaiW = Math.max(0, ...sections.values.map((v) => lebarTeks(v.text) + PADDING * 2))
  const width = naikGrid(Math.max(MIN_WIDTH, judulW, nilaiW))
  const divider1 = ENUM_HEADER_H
  const valueBaselines = sections.values.map((_, i) => divider1 + 17 + i * ROW_H)
  const height = naikGrid(divider1 + 14 + Math.max(1, sections.values.length) * ROW_H + 8)
  return {
    width,
    height,
    layout: {
      stereotypeBaseline: 15,
      titleBaseline: 31,
      divider1,
      valueBaselines,
    },
  }
}

function ukuranBox(k, sections, meta) {
  const headerW = lebarTeks(k.name) + lebarTeks(meta) + 28
  const attrW = Math.max(0, ...sections.attributes.map((a) => lebarTeks(a.text) + PADDING * 2))
  const opW = Math.max(0, ...sections.operations.map((o) => lebarTeks(o.text) + PADDING * 2))
  const width = naikGrid(Math.max(MIN_WIDTH, headerW, attrW, opW, lebarTeks('Atribut') + PADDING * 2))
  const headerH = k.kind === 'external' ? EXTERNAL_HEADER_H : HEADER_H
  const attrBlockH = 15 + Math.max(1, sections.attributes.length) * ROW_H + 5
  const opBlockH = 15 + Math.max(1, sections.operations.length) * ROW_H + 5
  const divider1 = headerH
  const divider2 = divider1 + attrBlockH
  const attrLabelBaseline = divider1 + 15
  const opLabelBaseline = divider2 + 15
  const attrBaselines = sections.attributes.map((_, i) => attrLabelBaseline + (i + 1) * ROW_H)
  const opBaselines = sections.operations.map((_, i) => opLabelBaseline + (i + 1) * ROW_H)
  const height = naikGrid(divider2 + opBlockH + 5)
  return {
    width,
    height,
    layout: {
      titleBaseline: 20,
      stereotypeBaseline: k.kind === 'external' ? 36 : null,
      divider1,
      divider2,
      attrLabelBaseline,
      attrBaselines,
      opLabelBaseline,
      opBaselines,
    },
  }
}

// ---------- urutan dan tata letak ----------

function grafRelasi(relationships, namaInternal) {
  const adj = new Map(namaInternal.map((n) => [n, new Set()]))
  for (const r of relationships ?? []) {
    if (!adj.has(r.from) || !adj.has(r.to) || r.from === r.to) continue
    adj.get(r.from).add(r.to)
    adj.get(r.to).add(r.from)
  }
  return adj
}

function urutanBFS(classes, relationships) {
  const internal = classes.filter((k) => k.kind !== 'external')
  const external = classes.filter((k) => k.kind === 'external')
  const namaInternal = internal.map((k) => k.name)
  const adj = grafRelasi(relationships, namaInternal)
  const indeks = new Map(classes.map((k, i) => [k.name, i]))
  const derajat = (nama) => adj.get(nama)?.size ?? 0
  const urutKandidat = (daftar) => [...daftar].sort((a, b) =>
    derajat(b) - derajat(a) || (indeks.get(a) ?? 0) - (indeks.get(b) ?? 0))

  const visited = new Set()
  const urut = []
  const bfs = (mulai) => {
    const antrean = [mulai]
    while (antrean.length > 0) {
      const kini = antrean.shift()
      if (visited.has(kini)) continue
      visited.add(kini)
      urut.push(kini)
      const tetangga = [...(adj.get(kini) ?? [])]
        .filter((n) => !visited.has(n))
        .sort((a, b) => derajat(b) - derajat(a) || (indeks.get(a) ?? 0) - (indeks.get(b) ?? 0))
      antrean.push(...tetangga)
    }
  }
  let sisa = [...namaInternal]
  while (sisa.length > 0) {
    const mulai = urutKandidat(sisa)[0]
    bfs(mulai)
    sisa = sisa.filter((n) => !visited.has(n))
  }
  return [...urut, ...external.map((k) => k.name)]
}

function kunciSel(x, y) {
  return `${x},${y}`
}

function cariSelBebas(terpakai, radiusAwal = 0) {
  for (let radius = radiusAwal; radius < 100; radius++) {
    for (let y = -radius; y <= radius; y++) {
      for (let x = -radius; x <= radius; x++) {
        if (Math.max(Math.abs(x), Math.abs(y)) !== radius) continue
        if (!terpakai.has(kunciSel(x, y))) return { x, y }
      }
    }
  }
  return { x: 0, y: 0 }
}

function aturPosisi(boxes, relationships) {
  const peta = new Map(boxes.map((b) => [b.name, b]))
  const internal = boxes.filter((b) => !b.external)
  const external = boxes.filter((b) => b.external)
  const namaInternal = internal.map((b) => b.name)
  const adj = grafRelasi(relationships ?? [], namaInternal)
  const sel = new Map()
  const posisi = new Map()

  for (const b of internal) {
    const tetangga = [...(adj.get(b.name) ?? [])].filter((n) => posisi.has(n))
    const kandidat = new Map()
    for (const n of tetangga) {
      const p = posisi.get(n)
      for (const [dx, dy] of DIRS) {
        const x = p.x + dx
        const y = p.y + dy
        if (!sel.has(kunciSel(x, y))) kandidat.set(kunciSel(x, y), { x, y })
      }
    }
    let pilih = null
    if (kandidat.size > 0) {
      const cx = [...posisi.values()].reduce((s, p) => s + p.x, 0) / Math.max(1, posisi.size)
      const cy = [...posisi.values()].reduce((s, p) => s + p.y, 0) / Math.max(1, posisi.size)
      const skor = (p) => {
        let dekat = 0
        for (const [dx, dy] of DIRS) {
          const nama = sel.get(kunciSel(p.x + dx, p.y + dy))
          if (nama && (adj.get(b.name)?.has(nama) ?? false)) dekat++
        }
        return [-dekat, Math.abs(p.x - cx) + Math.abs(p.y - cy), p.y, p.x]
      }
      pilih = [...kandidat.values()].sort((a, b) => {
        const sa = skor(a)
        const sb = skor(b)
        for (let i = 0; i < sa.length; i++) {
          if (sa[i] !== sb[i]) return sa[i] - sb[i]
        }
        return 0
      })[0]
    }
    if (!pilih) pilih = cariSelBebas(sel)
    sel.set(kunciSel(pilih.x, pilih.y), b.name)
    posisi.set(b.name, pilih)
  }

  const xs = [...posisi.values()].map((p) => p.x)
  const ys = [...posisi.values()].map((p) => p.y)
  const minX = xs.length > 0 ? Math.min(...xs) : 0
  const maxX = xs.length > 0 ? Math.max(...xs) : 0
  const minY = ys.length > 0 ? Math.min(...ys) : 0
  const maxY = ys.length > 0 ? Math.max(...ys) : 0
  const lebarKolom = new Map()
  const tinggiBaris = new Map()
  for (const b of internal) {
    const p = posisi.get(b.name)
    lebarKolom.set(p.x, Math.max(lebarKolom.get(p.x) ?? 0, b.width))
    tinggiBaris.set(p.y, Math.max(tinggiBaris.get(p.y) ?? 0, b.height))
  }

  const kolomX = new Map()
  let x = MARGIN
  for (let cx = minX; cx <= maxX; cx++) {
    kolomX.set(cx, x)
    x += (lebarKolom.get(cx) ?? MIN_WIDTH) + COL_GAP
  }
  const barisY = new Map()
  let y = MARGIN
  for (let cy = minY; cy <= maxY; cy++) {
    barisY.set(cy, y)
    y += (tinggiBaris.get(cy) ?? 40) + ROW_GAP
  }

  let kananInternal = MARGIN
  let bawahInternal = MARGIN
  for (const b of internal) {
    const p = posisi.get(b.name)
    b.x = bulatGrid(kolomX.get(p.x) ?? MARGIN)
    b.y = bulatGrid(barisY.get(p.y) ?? MARGIN)
    kananInternal = Math.max(kananInternal, b.x + b.width)
    bawahInternal = Math.max(bawahInternal, b.y + b.height)
  }

  if (external.length > 0) {
    const batasKanan = Math.max(kananInternal, MARGIN + 320)
    let ex = MARGIN
    let ey = bawahInternal + ROW_GAP
    let tinggiBarisEksternal = 0
    for (const b of external) {
      if (ex > MARGIN && ex + b.width > batasKanan) {
        ex = MARGIN
        ey += tinggiBarisEksternal + ROW_GAP
        tinggiBarisEksternal = 0
      }
      b.x = bulatGrid(ex)
      b.y = bulatGrid(ey)
      ex += b.width + COL_GAP
      tinggiBarisEksternal = Math.max(tinggiBarisEksternal, b.height)
    }
  }

  const kanan = Math.max(MARGIN, ...boxes.map((b) => b.x + b.width))
  const bawah = Math.max(MARGIN, ...boxes.map((b) => b.y + b.height))
  return { lebar: kanan + MARGIN, tinggi: bawah + MARGIN, kanan, bawah }
}

// ---------- rute ortogonal ----------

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
    return {
      x: sisi === 'right' ? node.x + node.width : node.x,
      y: jepit(y, node.y + 10, node.y + node.height - 10),
    }
  }
  const x = bulatGrid(node.x + 10 + (node.width - 20) * f)
  return {
    x: jepit(x, node.x + 10, node.x + node.width - 10),
    y: sisi === 'bottom' ? node.y + node.height : node.y,
  }
}

function titikLuar(port, sisi) {
  if (sisi === 'right') return { x: port.x + OUT, y: port.y }
  if (sisi === 'left') return { x: port.x - OUT, y: port.y }
  if (sisi === 'bottom') return { x: port.x, y: port.y + OUT }
  return { x: port.x, y: port.y - OUT }
}

function rencanaTransisi(relations, petaNode) {
  const rencana = []
  for (const r of relations) {
    const from = petaNode.get(r.from)
    const to = petaNode.get(r.to)
    if (!from || !to) continue
    if (from.external || to.external) continue
    rencana.push({
      id: r.id,
      from: r.from,
      to: r.to,
      type: r.type ?? 'binary',
      arrow: r.arrow ?? (r.type === 'generalization' ? 'triangle' : 'open'),
      arrowSide: r.arrowSide ?? (r.type === 'generalization' ? 'start' : 'end'),
      dashed: r.dashed === true,
      fromMult: r.fromMult ?? null,
      toMult: r.toMult ?? null,
      fromRole: r.fromRole ?? null,
      toRole: r.toRole ?? null,
      fromNode: from,
      toNode: to,
      kind: from === to ? 'loop' : 'line',
      sides: from === to ? null : pilihSisi(from, to),
    })
  }
  return rencana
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
      banding(`${a.lawan.name}|${a.edge.id}|${a.peran}`, `${b.lawan.name}|${b.edge.id}|${b.peran}`))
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
  if (sx === ex && sy === ey) {
    return [{ x: mulai.x, y: mulai.y }, { x: akhir.x, y: akhir.y }]
  }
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
    const kunci = kunciPakai(cols, Math.round(a.x / GRID), Math.round(a.y / GRID),
      Math.round(b.x / GRID), Math.round(b.y / GRID))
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
  const mulai = { x: kanan, y: bulatGrid(node.y + node.height * 0.35) }
  const p1 = { x: kanan + LOOP, y: mulai.y }
  const p2 = { x: kanan + LOOP, y: node.y - LOOP }
  const p3 = { x: bulatGrid(node.x + node.width * 0.55), y: node.y - LOOP }
  const akhir = { x: p3.x, y: node.y }
  const titik = [mulai, p1, p2, p3, akhir]
  return {
    ...edge,
    portFrom: mulai,
    sideFrom: 'right',
    portTo: akhir,
    sideTo: 'top',
    points: titik,
    segments: keSegmen(titik),
  }
}

// ---------- garis putus-putus class asosiatif ----------

function titikGridDiSegmen(seg) {
  const hasil = []
  if (seg.x1 === seg.x2 && seg.y1 !== seg.y2 && Math.abs(seg.x1 % GRID) < 1e-9) {
    const lo = Math.min(seg.y1, seg.y2)
    const hi = Math.max(seg.y1, seg.y2)
    for (let y = Math.ceil((lo + 1) / GRID) * GRID; y <= hi - 1; y += GRID) {
      hasil.push({ x: seg.x1, y })
    }
  } else if (seg.y1 === seg.y2 && seg.x1 !== seg.x2 && Math.abs(seg.y1 % GRID) < 1e-9) {
    const lo = Math.min(seg.x1, seg.x2)
    const hi = Math.max(seg.x1, seg.x2)
    for (let x = Math.ceil((lo + 1) / GRID) * GRID; x <= hi - 1; x += GRID) {
      hasil.push({ x, y: seg.y1 })
    }
  }
  return hasil
}

function titikLayakAsosiasi(p, blocked, cols, rows, labels, boxes) {
  const gx = Math.round(p.x / GRID)
  const gy = Math.round(p.y / GRID)
  if (Math.abs(gx * GRID - p.x) > 1e-6 || Math.abs(gy * GRID - p.y) > 1e-6) return false
  if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) return false
  if (blocked[gy * cols + gx]) return false
  const kotak = { x: p.x - 5, y: p.y - 5, width: 10, height: 10 }
  if (labels.some((l) => beririsan(kotak, l))) return false
  if (kenaKotak(kotak, boxes)) return false
  return true
}

function pilihAnchorAsosiasi(relEdge, blocked, cols, rows, labels, boxes) {
  const segs = [...relEdge.segments].sort((a, b) =>
    (Math.abs(b.x2 - b.x1) + Math.abs(b.y2 - b.y1))
    - (Math.abs(a.x2 - a.x1) + Math.abs(a.y2 - a.y1)))
  for (const seg of segs) {
    const kandidat = titikGridDiSegmen(seg)
      .filter((p) => titikLayakAsosiasi(p, blocked, cols, rows, labels, boxes))
    if (kandidat.length === 0) continue
    const tengah = { x: (seg.x1 + seg.x2) / 2, y: (seg.y1 + seg.y2) / 2 }
    const jarak = (p) => Math.abs(p.x - tengah.x) + Math.abs(p.y - tengah.y)
    kandidat.sort((a, b) => jarak(a) - jarak(b) || a.y - b.y || a.x - b.x)
    return kandidat[0]
  }
  const seg = segs[0]
  if (!seg) return null
  return {
    x: Math.round(((seg.x1 + seg.x2) / 2) / GRID) * GRID,
    y: Math.round(((seg.y1 + seg.y2) / 2) / GRID) * GRID,
  }
}

function ruteAsosiasi(asosBox, rel, relEdge, ctx) {
  const anchor = pilihAnchorAsosiasi(relEdge, ctx.blocked, ctx.cols, ctx.rows, ctx.labels, ctx.boxes)
  if (!anchor) return null
  const sisi = pilihSisi(asosBox, { x: anchor.x, y: anchor.y, width: 0, height: 0 })[0]
  const portFrom = titikPort(asosBox, sisi, 0.5)
  const o1 = titikLuar(portFrom, sisi)
  const jalur = cariJalur(o1, anchor, ctx.blocked, ctx.ukuran.width, ctx.ukuran.height, ctx.pakai)
  const titik = sederhanakan([portFrom, ...jalur, anchor])
  return {
    id: `${rel.id}-asosiasi`,
    relationId: rel.id,
    associative: true,
    from: asosBox.name,
    to: rel.id,
    dashed: true,
    portFrom,
    sideFrom: sisi,
    portTo: anchor,
    sideTo: null,
    points: titik,
    segments: keSegmen(titik),
  }
}

// ---------- label ----------

function labelRect(teks, cx, cy) {
  const width = Math.ceil(String(teks).length * LABEL_CHAR) + LABEL_PAD * 2
  return {
    text: String(teks),
    x: cx - width / 2,
    y: cy - LABEL_H / 2,
    width,
    height: LABEL_H,
    cx,
    cy,
  }
}

function beririsan(a, b) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

function kenaKotak(rect, nodes) {
  return nodes.some((n) => beririsan(rect, {
    x: n.x, y: n.y, width: n.width, height: n.height,
  }))
}

function amanLabel(rect, labels, nodes) {
  return !labels.some((lain) => beririsan(rect, lain)) && !kenaKotak(rect, nodes)
}

function tengahSegmen(seg) {
  return {
    x: (seg.x1 + seg.x2) / 2,
    y: (seg.y1 + seg.y2) / 2,
    panjang: Math.abs(seg.x2 - seg.x1) + Math.abs(seg.y2 - seg.y1),
    horizontal: seg.y1 === seg.y2,
  }
}

function tempatLabelId(edge, labels, nodes) {
  if (!edge.id) return null
  const segmen = edge.segments.map((s, i) => ({ ...tengahSegmen(s), i, seg: s }))
    .filter((s) => s.panjang >= 20)
    .sort((a, b) => b.panjang - a.panjang || a.i - b.i)
  const fraksi = [0.5, 0.35, 0.65, 0.2, 0.8]
  const geser = [0, -10, 10, -18, 18, -28, 28]
  for (const s of segmen) {
    for (const f of fraksi) {
      for (const g of geser) {
        const cx = s.horizontal ? s.seg.x1 + (s.seg.x2 - s.seg.x1) * f : s.seg.x1 + g
        const cy = s.horizontal ? s.seg.y1 + g : s.seg.y1 + (s.seg.y2 - s.seg.y1) * f
        const rect = labelRect(edge.id, cx, cy)
        if (amanLabel(rect, labels, nodes)) return rect
      }
    }
  }
  const pusat = segmen.length > 0 ? segmen[0] : { x: MARGIN, y: MARGIN }
  for (let radius = 0; radius <= 300; radius += 10) {
    for (let dy = -radius; dy <= radius; dy += 10) {
      for (let dx = -radius; dx <= radius; dx += 10) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue
        const rect = labelRect(edge.id, pusat.x + dx, pusat.y + dy)
        if (amanLabel(rect, labels, nodes)) return rect
      }
    }
  }
  return labelRect(edge.id, pusat.x, pusat.y)
}

function arahKeluar(sisi) {
  if (sisi === 'right') return { x: 1, y: 0 }
  if (sisi === 'left') return { x: -1, y: 0 }
  if (sisi === 'bottom') return { x: 0, y: 1 }
  return { x: 0, y: -1 }
}

function tempatLabelUjung(teks, port, sisi, normal, labels, nodes) {
  if (!teks) return null
  const arah = arahKeluar(sisi)
  const horizontal = arah.x !== 0
  const width = Math.ceil(String(teks).length * LABEL_CHAR) + LABEL_PAD * 2
  const jarak = [8, 20, 34, 50, 70, 92]
  const geser = [10, 16, 24, 34, 46]
  for (const j of jarak) {
    for (const g of geser) {
      let cx
      let cy
      if (horizontal) {
        cx = port.x + arah.x * (j + width / 2)
        cy = port.y + normal.y * (LABEL_H / 2 + g)
      } else {
        cx = port.x + normal.x * (width / 2 + g)
        cy = port.y + arah.y * (j + LABEL_H / 2)
      }
      const rect = labelRect(teks, cx, cy)
      if (amanLabel(rect, labels, nodes)) return rect
    }
  }
  const dasar = horizontal
    ? { x: port.x + arah.x * 30, y: port.y + normal.y * 18 }
    : { x: port.x + normal.x * 30, y: port.y + arah.y * 18 }
  for (let radius = 0; radius <= 240; radius += 10) {
    for (let dy = -radius; dy <= radius; dy += 10) {
      for (let dx = -radius; dx <= radius; dx += 10) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue
        const rect = labelRect(teks, dasar.x + dx, dasar.y + dy)
        if (amanLabel(rect, labels, nodes)) return rect
      }
    }
  }
  return labelRect(teks, dasar.x, dasar.y)
}

function pasangLabelUjung(port, sisi, mult, role, labels, nodes) {
  if (!port || !sisi) return {}
  const normalMult = sisi === 'left' || sisi === 'right'
    ? { x: 0, y: -1 }
    : { x: -1, y: 0 }
  const normalRole = { x: -normalMult.x, y: -normalMult.y }
  const labelMult = tempatLabelUjung(mult, port, sisi, normalMult, labels, nodes)
  if (labelMult) labels.push(labelMult)
  const labelRole = tempatLabelUjung(role, port, sisi, normalRole, labels, nodes)
  if (labelRole) labels.push(labelRole)
  return { mult: labelMult, role: labelRole }
}

// ---------- API ----------

export function hitungPersilangan(edges) {
  let jumlah = 0
  const data = (edges ?? []).filter((e) => Array.isArray(e.segments))
  for (let i = 0; i < data.length; i++) {
    for (let j = i + 1; j < data.length; j++) {
      for (const a of data[i].segments) {
        for (const b of data[j].segments) {
          if (berpotongan(a, b)) jumlah++
        }
      }
    }
  }
  return jumlah
}

function berpotongan(a, b) {
  const ah = a.y1 === a.y2
  const bh = b.y1 === b.y2
  if (ah && bh) {
    if (a.y1 !== b.y1) return false
    const kiri = Math.max(Math.min(a.x1, a.x2), Math.min(b.x1, b.x2))
    const kanan = Math.min(Math.max(a.x1, a.x2), Math.max(b.x1, b.x2))
    return kanan - kiri > 1
  }
  if (!ah && !bh) {
    if (a.x1 !== b.x1) return false
    const atas = Math.max(Math.min(a.y1, a.y2), Math.min(b.y1, b.y2))
    const bawah = Math.min(Math.max(a.y1, a.y2), Math.max(b.y1, b.y2))
    return bawah - atas > 1
  }
  const h = ah ? a : b
  const v = ah ? b : a
  const x = v.x1
  const y = h.y1
  return x > Math.min(h.x1, h.x2) && x < Math.max(h.x1, h.x2)
    && y > Math.min(v.y1, v.y2) && y < Math.max(v.y1, v.y2)
}

export function routeClassDiagram(model) {
  const boxes = (model?.boxes ?? []).map((b) => ({ ...b }))
  const petaNode = new Map(boxes.map((b) => [b.name, b]))
  const relations = model?.relations ?? []
  const ukuran = {
    width: Math.max(MARGIN, ...boxes.map((b) => b.x + b.width)) + MARGIN,
    height: Math.max(MARGIN, ...boxes.map((b) => b.y + b.height)) + MARGIN,
  }
  const cols = Math.floor(ukuran.width / GRID) + 1
  const rows = Math.floor(ukuran.height / GRID) + 1
  const blocked = tandaiTerhalang(boxes, cols, rows)
  const pakai = new Map()
  const rencana = rencanaTransisi(relations, petaNode)
  pasangPort(rencana)
  const edges = []
  for (const edge of rencana) {
    edges.push(edge.kind === 'loop' ? ruteLoop(edge, edge.fromNode) : ruteEdge(edge, blocked, ukuran, pakai))
  }

  const labels = []
  for (const edge of edges) {
    edge.idLabel = tempatLabelId(edge, labels, boxes)
    if (edge.idLabel) labels.push(edge.idLabel)
  }
  for (const edge of edges) {
    edge.fromLabel = pasangLabelUjung(edge.portFrom, edge.sideFrom,
      edge.fromMult, edge.fromRole, labels, boxes)
    edge.toLabel = pasangLabelUjung(edge.portTo, edge.sideTo,
      edge.toMult, edge.toRole, labels, boxes)
  }

  const ctx = { blocked, cols, rows, labels, boxes, ukuran, pakai }
  for (const rel of relations) {
    if (!rel.associativeClass) continue
    const asosBox = petaNode.get(rel.associativeClass)
    const relEdge = edges.find((e) => e.id === rel.id && !e.associative)
    if (!asosBox || !relEdge) continue
    const konektor = ruteAsosiasi(asosBox, rel, relEdge, ctx)
    if (konektor) edges.push(konektor)
  }

  const kananKotak = Math.max(MARGIN, ...boxes.map((b) => b.x + b.width))
  const bawahKotak = Math.max(MARGIN, ...boxes.map((b) => b.y + b.height))
  const kananLabel = Math.max(0, ...labels.map((l) => l.x + l.width))
  const bawahLabel = Math.max(0, ...labels.map((l) => l.y + l.height))
  const width = Math.max(ukuran.width, kananKotak + MARGIN, kananLabel + MARGIN)
  const height = Math.max(ukuran.height, bawahKotak + MARGIN, bawahLabel + MARGIN)
  return {
    boxes,
    edges,
    labels,
    width,
    height,
    legendY: Math.max(bawahKotak, bawahLabel) + 20,
    crossings: hitungPersilangan(edges),
  }
}

// External entity tanpa relasi tidak digambar di diagram class.
// Class internal tanpa relasi tetap digambar (spec §9.1).
function kelasUntukDiagram(classes, relationships) {
  const berelasi = new Set()
  const catat = (nama) => {
    if (typeof nama === 'string' && nama !== '') berelasi.add(nama)
  }
  for (const r of relationships) {
    catat(r.from)
    catat(r.to)
    catat(r.superclass)
    catat(r.associativeClass)
    if (Array.isArray(r.subclasses)) r.subclasses.forEach(catat)
  }
  return classes.filter((k) => k.kind !== 'external' || berelasi.has(k.name))
}

export function buildClassModel(model) {
  const relationships = model?.relationships ?? []
  const classes = kelasUntukDiagram(model?.classes ?? [], relationships)
  const enums = Array.isArray(model?.enums) ? model.enums : []
  const kelasAsosiatif = new Set(
    relationships.map((r) => r.associativeClass).filter((n) => typeof n === 'string' && n !== ''),
  )
  const mentahKelas = classes.map((k, index) => {
    const sections = isiBox(k)
    const meta = metaKelas(k)
    const ukuran = ukuranBox(k, sections, meta)
    return {
      id: k.name,
      name: k.name,
      classId: k.id,
      kl: k.kl,
      kind: k.kind,
      active: k.kind === 'active',
      external: k.kind === 'external',
      associative: kelasAsosiatif.has(k.name),
      meta,
      stereotype: k.kind === 'external' ? '«external»' : null,
      sections,
      ...ukuran,
      order: index,
      x: 0,
      y: 0,
    }
  })
  const mentahEnum = enums.map((e, index) => {
    const sections = isiBoxEnum(e)
    const ukuran = ukuranBoxEnum(e, sections)
    return {
      id: e.name,
      name: e.name,
      classId: e.id ?? null,
      kl: null,
      kind: 'enum',
      active: false,
      external: false,
      associative: false,
      meta: null,
      stereotype: '«enumeration»',
      sections,
      ...ukuran,
      order: classes.length + index,
      x: 0,
      y: 0,
    }
  })
  const mentah = [...mentahKelas, ...mentahEnum]
  const petaMentah = new Map(mentah.map((b) => [b.name, b]))
  const urutan = urutanBFS(mentah.map((b) => ({ name: b.name, kind: b.kind })), relationships)
  const boxes = urutan.map((nama, index) => ({ ...petaMentah.get(nama), order: index })).filter(Boolean)
  aturPosisi(boxes, relationships)
  const relations = relationships
    .filter((r) => r.from && r.to)
    .map((r) => ({
      id: r.id,
      type: r.type ?? 'binary',
      from: r.from,
      to: r.to,
      arrow: r.type === 'generalization' ? 'triangle' : 'open',
      arrowSide: r.type === 'generalization' ? 'start' : 'end',
      dashed: r.skipped === true,
      fromMult: r.fromMultLabel,
      toMult: r.toMultLabel,
      fromRole: r.roleFrom,
      toRole: r.roleTo,
      associativeClass: r.associativeClass ?? null,
    }))
  const rute = routeClassDiagram({ boxes, relations })
  const items = legenda()
  const legend = { x: MARGIN, y: rute.legendY, items }
  const lebarLegenda = Math.max(0, ...items.map((i) => lebarTeks(i.text) + 24))
  const width = Math.max(rute.width, MARGIN * 2 + lebarLegenda)
  const height = legend.y + items.length * 16 + MARGIN
  return {
    boxes,
    edges: rute.edges,
    labels: rute.labels,
    relations,
    legend,
    width,
    height,
    crossings: rute.crossings,
  }
}

function legenda() {
  return [
    { key: 'active', text: 'Active class' },
    { key: 'passive', text: 'Passive class' },
    { key: 'external', text: '«external»' },
    { key: 'enum', text: '«enumeration»' },
    { key: 'arrow', text: 'panah: arah relasi' },
    { key: 'generalization', text: 'segitiga: generalisasi ke superclass' },
    { key: 'skipped', text: 'relasi dilewati (putus-putus)' },
    { key: 'naming', text: '{I} atribut penamaan' },
    { key: 'referential', text: '{R1} atribut referential' },
  ]
}

export default buildClassModel
