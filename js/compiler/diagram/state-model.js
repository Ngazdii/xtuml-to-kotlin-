// Model data state diagram murni (T6.2, spec §9.2). Satu diagram per active class.
// Tidak ada API browser, tidak ada elemen vektor, tidak ada nama class dari contoh.

const CHAR = 7
const PADDING = 12
const GAP_X = 100
const GAP_Y = 70
const MARGIN = 40

function lebarTeks(teks) {
  return String(teks ?? '').length * CHAR + PADDING * 2
}

function nodeLines(state) {
  const internal = state.events
    .filter((e) => e.to === null || e.to === undefined)
    .map((e) => ({ text: e.name, marker: 'event' }))
  return [{ text: state.name, marker: 'state' }, ...internal]
}

function ukuranNode(state) {
  const lines = nodeLines(state)
  return {
    width: Math.max(110, ...lines.map((l) => lebarTeks(l.text))),
    height: 28 + lines.length * 18,
  }
}

function buatNodes(k) {
  return k.states.map((s, index) => {
    const { width, height } = ukuranNode(s)
    return {
      name: s.name,
      initial: s.name === k.stateInitial,
      action: s.action ?? '',
      eventsTanpaTujuan: s.events
        .filter((e) => e.to === null || e.to === undefined)
        .map((e) => e.name),
      lines: nodeLines(s),
      width,
      height,
      order: index,
      x: 0,
      y: 0,
    }
  })
}

function tataGrid(nodes) {
  if (nodes.length === 0) return { lebar: 0, tinggi: 0 }
  const cols = Math.max(1, Math.ceil(Math.sqrt(nodes.length)))
  const cellW = Math.max(...nodes.map((n) => n.width)) + GAP_X
  const cellH = Math.max(...nodes.map((n) => n.height)) + GAP_Y
  nodes.forEach((n, i) => {
    n.x = MARGIN + (i % cols) * cellW
    n.y = MARGIN + Math.floor(i / cols) * cellH
  })
  return {
    lebar: MARGIN * 2 + cols * cellW,
    tinggi: MARGIN * 2 + Math.ceil(nodes.length / cols) * cellH,
  }
}

function ujungKe(from, to) {
  const fcx = from.x + from.width / 2
  const fcy = from.y + from.height / 2
  const tcx = to.x + to.width / 2
  const tcy = to.y + to.height / 2
  const vertikal = Math.abs(fcx - tcx) < Math.abs(fcy - tcy)
  if (vertikal) {
    const keBawah = tcy > fcy
    return {
      x1: fcx,
      y1: keBawah ? from.y + from.height : from.y,
      x2: tcx,
      y2: keBawah ? to.y : to.y + to.height,
      lx: (fcx + tcx) / 2,
      ly: (y1, y2) => (y1 + y2) / 2,
    }
  }
  const keKanan = tcx > fcx
  const y = (fcy + tcy) / 2
  return {
    x1: keKanan ? from.x + from.width : from.x,
    y1: y,
    x2: keKanan ? to.x : to.x + to.width,
    y2: y,
    lx: (x1, x2) => (x1 + x2) / 2,
    ly: y + 6,
  }
}

function edgeTransisi(t, from, to) {
  if (from === to) {
    const x = from.x + from.width * 0.7
    const y = from.y
    return {
      kind: 'loop',
      from: t.from,
      to: t.to,
      event: t.event,
      label: t.event,
      x1: x - 12,
      y1: y,
      x2: x + 12,
      y2: y,
      loopHeight: 34,
      lx: x,
      ly: y - 34,
    }
  }
  const u = ujungKe(from, to)
  const lx = typeof u.lx === 'function' ? u.lx(u.x1, u.x2) : u.lx
  const ly = typeof u.ly === 'function' ? u.ly(u.y1, u.y2) : u.ly
  return {
    kind: 'arrow',
    from: t.from,
    to: t.to,
    event: t.event,
    label: t.event,
    x1: u.x1,
    y1: u.y1,
    x2: u.x2,
    y2: u.y2,
    lx,
    ly,
  }
}

function edgeAwal(node) {
  const x1 = node.x - 28
  const y = node.y + node.height / 2
  return {
    kind: 'initial',
    from: null,
    to: node.name,
    label: 'awal',
    x1,
    y1: y,
    x2: node.x,
    y2: y,
    marker: { x: x1, y },
  }
}

function bangunDiagram(k) {
  const nodes = buatNodes(k)
  const grid = tataGrid(nodes)
  const peta = new Map(nodes.map((n) => [n.name, n]))
  const edges = []
  const initial = nodes.find((n) => n.initial)
  if (initial) edges.push(edgeAwal(initial))
  for (const t of k.transitions ?? []) {
    const from = peta.get(t.from)
    const to = peta.get(t.to)
    if (!from || !to) continue
    edges.push(edgeTransisi(t, from, to))
  }
  const eventsTanpaTujuan = nodes.flatMap((n) => n.eventsTanpaTujuan.map((event) => ({ state: n.name, event })))
  const legend = {
    x: MARGIN,
    y: grid.tinggi + 8,
    items: [
      { key: 'initial', text: '▶ state awal' },
      { key: 'arrow', text: 'transisi: nama event' },
      { key: 'loop', text: 'self-loop' },
      { key: 'event', text: 'event tanpa tujuan (di dalam state)' },
    ],
  }
  return {
    classKey: k.name,
    className: k.name,
    stateInitial: k.stateInitial,
    nodes,
    edges,
    eventsTanpaTujuan,
    legend,
    width: Math.max(grid.lebar, MARGIN * 2 + Math.max(...legend.items.map((i) => lebarTeks(i.text)))),
    height: grid.tinggi + MARGIN + legend.items.length * 16,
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
