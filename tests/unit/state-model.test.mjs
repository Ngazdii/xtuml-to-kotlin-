// Tes model data state diagram (T6.2/T6.3, spec §9.2).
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
    events: [],
    relationships: [],
  }
}

function modelDari(mentah) {
  return normalize(mentah).model
}

test('T6.2 satu diagram per active class dengan penanda awal', () => {
  const diagrams = buildStateModels(modelDari(modelMini()))
  assert.equal(diagrams.length, 1)
  const d = diagrams[0]
  assert.equal(d.classKey, 'Alpha')
  assert.equal(d.stateInitial, 'Idle')
  assert.deepEqual(d.nodes.map((n) => n.name), ['Idle', 'Busy', 'Done'])
  assert.equal(d.nodes[0].initial, true)
  assert.equal(d.nodes[1].initial, false)
  const awal = d.edges.filter((e) => e.kind === 'initial')
  assert.equal(awal.length, 1)
  assert.equal(awal[0].to, 'Idle')
  assert.ok(d.legend.items.length >= 3)
})

test('T6.2 panah transisi, self-loop, dan event tanpa tujuan di dalam state', () => {
  const d = buildStateModels(modelDari(modelMini()))[0]
  const arrows = d.edges.filter((e) => e.kind === 'arrow')
  assert.equal(arrows.length, 2)
  assert.deepEqual(arrows.map((e) => `${e.from}:${e.event}>${e.to}`), [
    'Idle:start>Busy',
    'Busy:finish>Done',
  ])
  assert.ok(arrows.every((e) => e.label === e.event && Number.isFinite(e.x1) && Number.isFinite(e.y2)))
  const loop = d.edges.find((e) => e.kind === 'loop')
  assert.equal(loop.from, 'Busy')
  assert.equal(loop.to, 'Busy')
  assert.equal(loop.event, 'tick')
  assert.deepEqual(d.eventsTanpaTujuan, [{ state: 'Idle', event: 'reset' }])
  assert.ok(d.nodes[0].lines.some((l) => l.text === 'reset' && l.marker === 'event'))
})

test('T6.2 grid state tidak tumpang tindih', () => {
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

test('T6.3 transisi fixture vending tercermin di model state', () => {
  const mentah = JSON.parse(readFileSync(new URL('../../tests/fixtures/vending_machine.json', import.meta.url), 'utf8'))
  const d = buildStateModels(normalize(mentah).model)[0]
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
  assert.equal(d.edges.filter((e) => e.kind === 'initial').length, 1)
  assert.equal(d.stateInitial, 'Idle')
})
