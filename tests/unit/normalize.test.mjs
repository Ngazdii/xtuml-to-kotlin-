// Tes normalize.js — IR spec §5 + W001/W002/W006/W007 (T1.2, T1.3).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { kutipKotlin, normalize } from '../../js/compiler/normalize.js'

// Model mini: Order (aktif) 1 — 0..* Item, plus Printer eksternal.
function modelMini() {
  return {
    type: 'subsystem', sub_id: 's1', sub_name: 'mini',
    model: [
      {
        type: 'class', class_id: 'C1', class_name: 'Order', KL: 'ORD',
        attributes: [
          { attribute_type: 'naming_attribute', attribute_name: 'id', data_type: 'id' },
          { attribute_type: 'descriptive_attribute', attribute_name: 'total', data_type: 'integer', default_value: 0 },
        ],
        operations: [
          'submit()',
          'log()',
          'calculateTotal(): integer',
          { signature: 'show(message: string)', action: 'assign self.total = 0;' },
        ],
        states: [
          { state_id: '1', state_name: 'Draft', state_event: [{ event: 'submit', to: 'Submitted' }, 'cancel'], action: '// draft' },
          { state_id: '2', state_name: 'Submitted', state_event: [], action: '' },
          { state_id: '3', state_name: 'Archived', state_event: [], action: '' },
        ],
      },
      {
        type: 'class', class_id: 'C2', class_name: 'Item', KL: 'ITM',
        attributes: [
          { attribute_type: 'naming_attribute', attribute_name: 'id', data_type: 'id' },
          {
            attribute_type: 'referential_attribute', attribute_name: 'orderId', data_type: 'inst_ref<Order>',
            related_class_id: 'C1', related_class_name: 'Order', relationship_id: 'R1',
          },
        ],
        operations: [], states: [],
      },
      {
        type: 'class', class_id: 'C3', class_name: 'Printer', KL: 'PRN', is_external: true,
        attributes: [], operations: ['print(text: string)'], states: [],
      },
    ],
    relationships: [
      {
        rel_id: 'R1', type: 'binary',
        from_class: 'C1', from_class_role: 'has', from_class_multiplicity: '1',
        to_class: 'C2', to_class_role: 'belongs', to_class_multiplicity: '0_star',
        is_referential: true,
      },
    ],
    events: [
      { event_id: 'E1', class_id: 'C1', event_name: 'submit', parameters: [] },
      { event_id: 'E2', class_id: 'C1', event_name: 'cancel', parameters: [] },
      { event_id: 'E3', class_id: 'C1', event_name: 'archived', parameters: [] },
    ],
  }
}

function kelas(model, nama) {
  return model.classes.find((k) => k.name === nama)
}

function pesan(diagnostics, code) {
  return diagnostics.filter((d) => d.code === code).map((d) => d.message)
}

test('normalize: kind class, state awal, transisi, event', () => {
  const { model } = normalize(modelMini())
  const order = kelas(model, 'Order')
  assert.equal(order.kind, 'active')
  assert.equal(kelas(model, 'Item').kind, 'passive')
  assert.equal(kelas(model, 'Printer').kind, 'external')
  assert.equal(order.stateInitial, 'Draft')
  assert.deepEqual(order.transitions, [{ from: 'Draft', event: 'submit', to: 'Submitted' }])
  assert.deepEqual(order.events.map((e) => e.name), ['submit', 'cancel', 'archived'])
  assert.equal(order.states[0].events[1].to, null) // 'cancel' tanpa tujuan (D4)
})

test('normalize: klasifikasi operasi §8.5 (body/wrapper/stub/todo)', () => {
  const { model } = normalize(modelMini())
  const kategori = Object.fromEntries(kelas(model, 'Order').operations.map((o) => [o.name, o.kategori]))
  assert.deepEqual(kategori, {
    submit: 'wrapper',
    log: 'stub',
    calculateTotal: 'todo',
    show: 'body',
  })
})

test('normalize: relasi R1 — pemegang, target, multiplisitas, role', () => {
  const { model } = normalize(modelMini())
  const rel = model.relationships[0]
  assert.equal(rel.holder, 'Item')
  assert.equal(rel.target, 'Order')
  assert.equal(rel.holderMult, '0_star')
  assert.equal(rel.targetMult, '1')
  assert.equal(rel.roleHolder, 'belongs')
  assert.equal(rel.roleTarget, 'has')
  assert.equal(rel.skipped, false)
})

test('normalize: atribut — tipe Kotlin, default, referential nullable', () => {
  const { model } = normalize(modelMini())
  const order = kelas(model, 'Order')
  assert.equal(order.attributes[0].kotlinType, 'UUID')
  assert.equal(order.attributes[0].kotlinDefault, 'UUID.randomUUID()')
  assert.equal(order.attributes[1].kotlinDefault, '0')
  const item = kelas(model, 'Item')
  assert.equal(item.referentials[0].kotlinType, 'UUID?')
  assert.equal(item.referentials[0].kotlinDefault, 'null')
  assert.equal(item.naming.name, 'id')
})

test('W001: event tanpa tujuan disebut per state', () => {
  const { diagnostics } = normalize(modelMini())
  assert.deepEqual(pesan(diagnostics, 'W001'), [
    'Order: 1 event diterima tanpa tujuan transisi (Draft: cancel)',
  ])
})

test('W002: hitung wrapper/stub/TODO; external class tidak dihitung', () => {
  const { diagnostics } = normalize(modelMini())
  assert.deepEqual(pesan(diagnostics, 'W002'), [
    'Order: 3 operasi tanpa body (1 wrapper, 1 stub, 1 TODO)',
  ])
})

test('W006: state tidak terjangkau (hanya bila ada transisi bertujuan)', () => {
  const { diagnostics } = normalize(modelMini())
  assert.deepEqual(pesan(diagnostics, 'W006'), [
    'Order: state "Archived" tidak terjangkau dari state awal "Draft"',
  ])
})

test('W007: event terdefinisi tetapi tidak dipakai state', () => {
  const { diagnostics } = normalize(modelMini())
  assert.deepEqual(pesan(diagnostics, 'W007'), [
    'Order: event "archived" (E3) terdefinisi tetapi tidak dipakai state mana pun',
  ])
})

test('kutipKotlin: escape $, kutip, dan newline', () => {
  assert.equal(kutipKotlin('a$b"c\nd'), '"a\\$b\\"c\\nd"')
})

test('normalize: deterministik (dua kali → identik)', () => {
  const satu = JSON.stringify(normalize(modelMini()).model)
  const dua = JSON.stringify(normalize(modelMini()).model)
  assert.equal(satu, dua)
})

// ---------- ekspektasi fixture (T1.5) ----------

function fixture(nama) {
  return JSON.parse(readFileSync(new URL(`../fixtures/${nama}`, import.meta.url), 'utf8'))
}

function jumlahOperasiTanpaBody(model) {
  const jumlah = { wrapper: 0, stub: 0, todo: 0 }
  for (const k of model.classes) {
    if (k.kind === 'external') continue
    for (const o of k.operations) if (o.kategori !== 'body') jumlah[o.kategori] += 1
  }
  return jumlah
}

function jumlahEventTanpaTujuan(model) {
  let total = 0
  for (const k of model.classes) {
    for (const s of k.states) for (const e of s.events) if (e.to === null) total += 1
  }
  return total
}

test('pos.json: 9 class (7 aktif, 2 pasif), 7 relasi, 25/6/8/5 (spec §12)', () => {
  const { model } = normalize(fixture('pos.json'))
  assert.equal(model.classes.length, 9)
  assert.equal(model.classes.filter((k) => k.kind === 'active').length, 7)
  assert.equal(model.classes.filter((k) => k.kind === 'passive').length, 2)
  assert.equal(model.relationships.length, 7)
  assert.equal(jumlahEventTanpaTujuan(model), 25)
  assert.deepEqual(jumlahOperasiTanpaBody(model), { wrapper: 6, stub: 8, todo: 5 })
})

test('vending_machine.json: 8 class (3 eksternal), 4 relasi, 6 state, 0 W001', () => {
  const { model, diagnostics } = normalize(fixture('vending_machine.json'))
  assert.equal(model.classes.length, 8)
  assert.equal(model.classes.filter((k) => k.kind === 'external').length, 3)
  assert.equal(model.relationships.length, 4)
  assert.equal(model.classes.find((k) => k.name === 'VendingMachine').states.length, 6)
  assert.equal(pesan(diagnostics, 'W001').length, 0)
})

test('tema_kelompok.json: 0 peringatan (target G2 manusia)', () => {
  const { diagnostics } = normalize(fixture('tema_kelompok.json'))
  assert.deepEqual(diagnostics, [])
})
