// Model data class diagram murni (T6.1, spec §9.1). Tidak ada API browser di sini.
// Fungsi ekspor satu-satunya mengubah IR menjadi boxes + edges + legenda.

const CHAR = 7
const PADDING = 12
const GAP_X = 90
const GAP_Y = 80
const LABEL = 18

function lebarTeks(teks) {
  return String(teks ?? '').length * CHAR + PADDING * 2
}

function item(teks, penanda = null) {
  return penanda === null ? { text: String(teks) } : { text: String(teks), marker: penanda }
}

function isiBox(k) {
  const atribut = k.attributes.map((a) => item(
    a.naming ? `${a.name}: ${a.kotlinType} «naming»` : `${a.name}: ${a.kotlinType}`,
    a.naming ? 'naming' : a.attributeType === 'referential_attribute' ? 'referential' : null,
  ))
  const operasi = k.operations.map((o) => {
    const params = (o.params ?? []).map((p) => `${p.name}: ${p.type}`).join(', ')
    const tanda = `${o.name}(${params})${o.returnType && o.returnType !== 'Unit' ? `: ${o.returnType}` : ''}`
    return item(tanda, o.kategori ?? null)
  })
  const state = k.states.map((s) => item(s.name, s.name === k.stateInitial ? 'initial' : null))
  return { attributes: atribut, operations: operasi, states: state }
}

function ukuranBox(k, sections) {
  const semua = [k.name, k.kind === 'external' ? '«external»' : '', ...Object.values(sections).flat().map((x) => x.text)]
  const lebar = Math.max(120, ...semua.map(lebarTeks))
  const tinggi = 34 + 18 * (1 + sections.attributes.length) + 18 * (1 + sections.operations.length)
    + (sections.states.length > 0 ? 18 * (1 + sections.states.length) : 0)
  return { width: lebar, height: tinggi }
}

function buatBoxes(classes) {
  return classes.map((k, index) => {
    const sections = isiBox(k)
    const { width, height } = ukuranBox(k, sections)
    return {
      id: k.name,
      name: k.name,
      kind: k.kind,
      active: k.kind === 'active',
      external: k.kind === 'external',
      label: k.kind === 'external' ? `«external» ${k.name}` : k.name,
      sections,
      width,
      height,
      order: index,
      x: 0,
      y: 0,
    }
  })
}

function tataGrid(boxes) {
  if (boxes.length === 0) return { lebar: 0, tinggi: 0 }
  const cols = Math.max(1, Math.ceil(Math.sqrt(boxes.length)))
  const cellW = Math.max(...boxes.map((b) => b.width)) + GAP_X + LABEL
  const cellH = Math.max(...boxes.map((b) => b.height)) + GAP_Y + LABEL
  boxes.forEach((b, i) => {
    b.x = LABEL + (i % cols) * cellW
    b.y = LABEL + Math.floor(i / cols) * cellH
  })
  return { lebar: LABEL * 2 + cols * cellW, tinggi: LABEL * 2 + Math.ceil(boxes.length / cols) * cellH }
}

function teksLabel(mult, role) {
  return [role, mult].filter((x) => x !== null && x !== undefined && x !== '').join(' ')
}

function labelSisi(box, vertikal, keAtas, mult, role) {
  const teks = teksLabel(mult, role)
  if (vertikal) {
    return {
      x: box.x + box.width / 2,
      y: keAtas ? box.y - LABEL / 2 : box.y + box.height + LABEL / 2,
      text: teks,
      mult,
      role,
      anchor: 'middle',
    }
  }
  return {
    x: keAtas ? box.x - LABEL / 2 : box.x + box.width + LABEL / 2,
    y: box.y + box.height / 2,
    text: teks,
    mult,
    role,
    anchor: keAtas ? 'end' : 'start',
  }
}

function edgesLurus(relasi, from, to) {
  const vertikal = Math.abs((from.x + from.width / 2) - (to.x + to.width / 2))
    < Math.abs((from.y + from.height / 2) - (to.y + to.height / 2))
  const dariKiri = !vertikal && (to.x + to.width / 2) < (from.x + from.width / 2)
  const dariAtas = vertikal && (to.y + to.height / 2) < (from.y + from.height / 2)
  const x1 = vertikal ? from.x + from.width / 2 : dariKiri ? from.x : from.x + from.width
  const y1 = vertikal ? dariAtas ? from.y : from.y + from.height : from.y + from.height / 2
  const x2 = vertikal ? to.x + to.width / 2 : dariKiri ? to.x + to.width : to.x
  const y2 = vertikal ? dariAtas ? to.y + to.height : to.y : to.y + to.height / 2
  return {
    id: relasi.id,
    kind: 'line',
    from: from.id,
    to: to.id,
    dashed: relasi.skipped === true,
    style: relasi.skipped === true ? 'dashed' : 'solid',
    x1,
    y1,
    x2,
    y2,
    fromLabel: labelSisi(from, vertikal, dariKiri || dariAtas, relasi.fromMultLabel, relasi.roleFrom),
    toLabel: labelSisi(to, vertikal, !dariKiri && !dariAtas, relasi.toMultLabel, relasi.roleTo),
  }
}

function edgeReflexive(relasi, box) {
  const x = box.x + box.width
  const y1 = box.y + box.height * 0.35
  const y2 = box.y + box.height * 0.65
  return {
    id: relasi.id,
    kind: 'loop',
    from: box.id,
    to: box.id,
    dashed: relasi.skipped === true,
    style: relasi.skipped === true ? 'dashed' : 'solid',
    x1: x,
    y1,
    x2: x,
    y2,
    loopHeight: Math.max(30, (y2 - y1) * 2),
    fromLabel: {
      x: x + LABEL,
      y: y1,
      text: teksLabel(relasi.fromMultLabel, relasi.roleFrom),
      mult: relasi.fromMultLabel,
      role: relasi.roleFrom,
      anchor: 'start',
    },
    toLabel: {
      x: x + LABEL,
      y: y2,
      text: teksLabel(relasi.toMultLabel, relasi.roleTo),
      mult: relasi.toMultLabel,
      role: relasi.roleTo,
      anchor: 'start',
    },
  }
}

function buatEdges(relasi, peta) {
  return relasi.map((r) => {
    const from = peta.get(r.from)
    const to = peta.get(r.to)
    if (!from || !to) return null
    if (from === to) return edgeReflexive(r, from)
    return edgesLurus(r, from, to)
  }).filter((e) => e !== null)
}

function legenda() {
  return [
    { key: 'active', text: 'Active class' },
    { key: 'passive', text: 'Passive class' },
    { key: 'external', text: '«external»' },
    { key: 'initial', text: '▶ state awal' },
    { key: 'skipped', text: 'relasi dilewati (putus-putus)' },
    { key: 'naming', text: '«naming» atribut penamaan' },
  ]
}

/**
 * Bangun model data class diagram dari IR normalize(). Murni: tanpa API browser,
 * tidak mengubah input, dan selalu menghasilkan struktur yang sama untuk input sama.
 */
export function buildClassModel(model) {
  const boxes = buatBoxes(model?.classes ?? [])
  const grid = tataGrid(boxes)
  const peta = new Map(boxes.map((b) => [b.id, b]))
  const edges = buatEdges(model?.relationships ?? [], peta)
  const items = legenda()
  const legend = {
    x: LABEL,
    y: grid.tinggi + LABEL,
    items,
  }
  return {
    boxes,
    edges,
    legend,
    width: Math.max(grid.lebar, LABEL * 2 + Math.max(...items.map((i) => lebarTeks(i.text)))),
    height: grid.tinggi + LABEL * 2 + items.length * 16,
  }
}

export default buildClassModel
