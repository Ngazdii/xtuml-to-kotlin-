// Tes model data state diagram (T6.2/T6.3, spec §9.2) dan revisi tampilan state chart.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { normalize } from '../../js/compiler/normalize.js'
import { buildStateModels } from '../../js/compiler/diagram/state-model.js'

function modelMini() {
  return {
    type: 'subsystem',
    sub_id: 's1',
    sub_name: 'mini',
    model: [
      {
        type: 'class', class_id: 'C1', class_name: 'Alpha', KL: 'ALP',
        attributes: [],
        operations: [],
        states: [
          {
            state_id: '1', state_name: 'Idle', action: '',
            state_event: [{ event: 'start', to: 'Busy' }, 'reset'],
          },
          {
            state_id: '2', state_name: 'Busy', action: '// bekerja',
            state_event: [{ event: 'tick', to: 'Busy' }, { event: 'finish', to: 'Done' }],
          },
          { state_id: '3', state_name: 'Done', state_event: [], action: '' },
        ],
      },
      {
        type: 'class', class_id: 'C2', class_name: 'Beta', KL: 'BTA',
        attributes: [], operations: [], states: [],
      },
    ],
    events: [
      { event_id: 'E1', class_id: 'C1', event_name: 'start', parameters: [] },
      { event_id: 'E2', class_id: 'C1', event_name: 'reset', parameters: [] },
      { event_id: 'E3', class_id: 'C1', event_name: 'tick', parameters: [] },
      { event_id: 'E4', class_id: 'C1', event_name: 'finish', parameters: [] },
    ],
    relationships: [],
  }
}

function modelDari(mentah) {
  return normalize(mentah).model
}

function muatFixture(nama) {
  const mentah = JSON.parse(readFileSync(new URL(`../../tests/fixtures/${nama}.json`, import.meta.url), 'utf8'))
  return { mentah, model: modelDari(mentah) }
}

function beririsan(a, b) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

function memotongKotak(seg, kotak) {
  if (seg.y1 === seg.y2) {
    return seg.y1 > kotak.y && seg.y1 < kotak.y + kotak.height
      && Math.max(seg.x1, seg.x2) > kotak.x && Math.min(seg.x1, seg.x2) < kotak.x + kotak.width
  }
  return seg.x1 > kotak.x && seg.x1 < kotak.x + kotak.width
    && Math.max(seg.y1, seg.y2) > kotak.y && Math.min(seg.y1, seg.y2) < kotak.y + kotak.height
}

test('state chart: satu diagram per active class, judul state, dan penanda awal', () => {
  const diagrams = buildStateModels(modelDari(modelMini()))
  assert.equal(diagrams.length, 1)
  const d = diagrams[0]
  assert.equal(d.classKey, 'Alpha')
  assert.equal(d.stateInitial, 'Idle')
  assert.deepEqual(d.nodes.map((n) => n.name), ['Idle', 'Busy', 'Done'])
  assert.equal(d.nodes[0].initial, true)
  assert.equal(d.nodes[1].initial, false)
  assert.equal(d.nodes[0].title, '1. Idle')
  assert.equal(d.nodes[1].title, '2. Busy')
  assert.deepEqual(d.nodes[1].entryLines, ['// bekerja'])
  const awal = d.edges.filter((e) => e.kind === 'initial')
  assert.equal(awal.length, 1)
  assert.equal(awal[0].to, 'Idle')
  assert.ok(d.legend.items.length >= 3)
})

test('state chart: panah transisi berlabel ID:nama, self-loop, dan event tanpa tujuan', () => {
  const d = buildStateModels(modelDari(modelMini()))[0]
  const arrows = d.edges.filter((e) => e.kind === 'arrow')
  assert.equal(arrows.length, 2)
  assert.deepEqual(arrows.map((e) => `${e.from}:${e.label}>${e.to}`), [
    'Idle:E1:start>Busy',
    'Busy:E4:finish>Done',
  ])
  assert.ok(arrows.every((e) => e.segments.length > 0))
  const loop = d.edges.find((e) => e.kind === 'loop')
  assert.equal(loop.from, 'Busy')
  assert.equal(loop.to, 'Busy')
  assert.equal(loop.label, 'E3:tick')
  assert.deepEqual(d.eventsTanpaTujuan, [{ state: 'Idle', event: 'reset' }])
  assert.deepEqual(d.nodes[0].withoutTargets, ['reset'])
  assert.ok(d.nodes[0].lines.some((l) => l.text === 'reset' && l.marker === 'event'))
})

test('state chart: tinggi kotak sebanding jumlah baris OAL', () => {
  const mentah = {
    type: 'subsystem', sub_id: 'h', sub_name: 'tinggi',
    model: [{
      type: 'class', class_id: 'C1', class_name: 'Tinggi', KL: 'TGI',
      attributes: [], operations: [],
      states: [
        { state_id: '1', state_name: 'Kosong', action: '', state_event: [{ event: 'next', to: 'Isi' }] },
        { state_id: '2', state_name: 'Isi', action: 'x = 1;\n// dua;\ny = 2;', state_event: [] },
      ],
    }],
    events: [{ event_id: 'T1', class_id: 'C1', event_name: 'next', parameters: [] }],
    relationships: [],
  }
  const d = buildStateModels(modelDari(mentah))[0]
  const kosong = d.nodes.find((n) => n.name === 'Kosong')
  const isi = d.nodes.find((n) => n.name === 'Isi')
  assert.equal(kosong.entryLines.length, 0)
  assert.equal(isi.entryLines.length, 3)
  assert.ok(isi.height > kosong.height)
  assert.ok(Math.abs((isi.height - kosong.height) - 3 * isi.lineHeight) <= 10)
})

test('state chart: kotak state tidak tumpang tindih', () => {
  const d = buildStateModels(modelDari(modelMini()))[0]
  for (let i = 0; i < d.nodes.length; i++) {
    for (let j = i + 1; j < d.nodes.length; j++) {
      const a = d.nodes[i]
      const b = d.nodes[j]
      const terpisah = a.x + a.width <= b.x || b.x + b.width <= a.x
        || a.y + a.height <= b.y || b.y + b.height <= a.y
      assert.equal(terpisah, true, `${a.name} dan ${b.name} tumpang tindih`)
    }
  }
  assert.ok(d.width > 0 && d.height > 0)
})

test('state chart vending: transisi dan label event ID:nama tercermin', () => {
  const { mentah, model } = muatFixture('vending_machine')
  const d = buildStateModels(model)[0]
  const transisi = new Set(d.edges
    .filter((e) => e.kind === 'arrow' || e.kind === 'loop')
    .map((e) => `${e.from}:${e.event}>${e.to}`))
  for (const t of [
    'Idle:ProductSelected>CheckingStock',
    'CheckingStock:StockAvailable>WaitingPayment',
    'CheckingStock:StockEmpty>OutOfStock',
    'WaitingPayment:PaymentSuccess>Dispensing',
    'WaitingPayment:PaymentFailed>PaymentError',
    'Dispensing:ItemDispensed>Idle',
  ]) {
    assert.equal(transisi.has(t), true, `transisi ${t} tidak ada`)
  }
  const kelas = mentah.model.find((k) => k.class_name === d.className)
  const petaId = new Map(mentah.events.filter((e) => e.class_id === kelas.class_id).map((e) => [e.event_name, e.event_id]))
  const product = d.edges.find((e) => e.event === 'ProductSelected')
  assert.equal(product.label, 'VM1:ProductSelected')
  assert.equal(product.label, `${petaId.get('ProductSelected')}:ProductSelected`)
  assert.equal(d.edges.filter((e) => e.kind === 'initial').length, 1)
  assert.equal(d.stateInitial, 'Idle')
  assert.equal(d.nodes[0].title, '1. Idle')
})

test('state chart tiga fixture: segmen siku-siku, tidak menembus kotak, label aman', () => {
  for (const nama of ['vending_machine', 'tema_kelompok', 'pos']) {
    const { mentah, model } = muatFixture(nama)
    const diagrams = buildStateModels(model)
    assert.ok(diagrams.length > 0, `${nama}: tidak ada diagram`)
    for (const d of diagrams) {
      const kelas = mentah.model.find((k) => k.class_name === d.className)
      const petaId = new Map(mentah.events
        .filter((e) => e.class_id === kelas.class_id)
        .map((e) => [e.event_name, e.event_id]))
      for (const edge of d.edges) {
        for (const seg of edge.segments) {
          assert.ok(seg.x1 === seg.x2 || seg.y1 === seg.y2,
            `${nama}/${d.className}: segmen tidak siku-siku pada ${edge.event}`)
          for (const node of d.nodes) {
            if (node.name === edge.from || node.name === edge.to) continue
            assert.equal(memotongKotak(seg, node), false,
              `${nama}/${d.className}: panah ${edge.event} memotong kotak ${node.name}`)
          }
        }
        if (edge.kind === 'arrow' || edge.kind === 'loop') {
          const id = petaId.get(edge.event)
          const diharapkan = id ? `${id}:${edge.event}` : edge.event
          assert.equal(edge.label, diharapkan, `${nama}/${d.className}: label ${edge.label} tidak sesuai`)
        }
      }
      for (let i = 0; i < d.labels.length; i++) {
        const a = d.labels[i]
        assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.width <= d.width && a.y + a.height <= d.height,
          `${nama}/${d.className}: label di luar area gambar`)
        for (let j = i + 1; j < d.labels.length; j++) {
          assert.equal(beririsan(a, d.labels[j]), false,
            `${nama}/${d.className}: dua label beririsan`)
        }
      }
    }
  }
})
