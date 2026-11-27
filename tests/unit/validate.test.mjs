// Tes validate.js — minimal satu kasus per kode diagnostik (spec §5).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { validate } from '../../js/compiler/validate.js'

// Model kecil yang valid: Product 1 — 0..* Item (pemegang: Item.productId).
function modelSehat() {
  return {
    type: 'subsystem',
    sub_id: 's1',
    sub_name: 'contoh',
    model: [
      {
        type: 'class', class_id: 'C1', class_name: 'Product', KL: 'PRD',
        attributes: [{ attribute_type: 'naming_attribute', attribute_name: 'id', data_type: 'id' }],
        operations: [], states: [],
      },
      {
        type: 'class', class_id: 'C2', class_name: 'Item', KL: 'ITM',
        attributes: [
          { attribute_type: 'naming_attribute', attribute_name: 'id', data_type: 'id' },
          {
            attribute_type: 'referential_attribute', attribute_name: 'productId', data_type: 'inst_ref<Product>',
            related_class_id: 'C1', related_class_name: 'Product', relationship_id: 'R1',
          },
        ],
        operations: [], states: [],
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
    events: [],
  }
}

function kode(hasil) {
  return hasil.diagnostics.map((d) => d.code)
}

function dengan(ubah) {
  const m = modelSehat()
  ubah(m)
  return m
}

test('validate: model sehat tanpa diagnostik', () => {
  const hasil = validate(modelSehat())
  assert.deepEqual(hasil.diagnostics, [])
  assert.equal(hasil.structureOk, true)
})

test('V002: field wajib hilang → structureOk false', () => {
  const hasil = validate({ type: 'subsystem', sub_id: 's', sub_name: 'S' })
  assert.equal(hasil.structureOk, false)
  assert.ok(kode(hasil).includes('V002'))
  assert.equal(hasil.diagnostics[0].where.path, 'model')
})

test('V003: class_name duplikat (tidak peka huruf besar/kecil)', () => {
  const m = dengan((x) => { x.model[1].class_name = 'product' })
  assert.ok(kode(validate(m)).includes('V003'))
})

test('V003: nama yang dicadangkan runtime', () => {
  const m = dengan((x) => { x.model[0].class_name = 'Engine' })
  assert.ok(kode(validate(m)).includes('V003'))
})

test('V004: data_type tidak dikenal + saran', () => {
  const m = dengan((x) => { x.model[0].attributes[0].data_type = 'intger' })
  const hasil = validate(m)
  const d = hasil.diagnostics.find((x) => x.code === 'V004')
  assert.ok(d)
  assert.match(d.message, /maksud Anda "integer"/)
})

test('V004: inst_ref<X> menunjuk class yang tidak ada', () => {
  const m = dengan((x) => { x.model[1].attributes[1].data_type = 'inst_ref<Productt>' })
  assert.ok(kode(validate(m)).includes('V004'))
})

test('V005: class target tanpa naming_attribute', () => {
  const m = dengan((x) => { x.model[0].attributes[0].attribute_type = 'descriptive_attribute' })
  assert.ok(kode(validate(m)).includes('V005'))
})

test('V006: relasi tanpa pemegang', () => {
  const m = dengan((x) => { x.model[1].attributes.pop() })
  assert.ok(kode(validate(m)).includes('V006'))
})

test('V006: multiplisitas tidak dikenal', () => {
  const m = dengan((x) => { x.relationships[0].to_class_multiplicity = 'banyak' })
  assert.ok(kode(validate(m)).includes('V006'))
})

test('V007: event pada passive class', () => {
  const m = dengan((x) => {
    x.events.push({ event_id: 'E1', class_id: 'C1', event_name: 'Ping', parameters: [] })
  })
  assert.ok(kode(validate(m)).includes('V007'))
})

test('V007: parameter event bukan "nama: tipe"', () => {
  const m = dengan((x) => {
    x.model[0].states.push({ state_id: '1', state_name: 'S', state_event: [], action: '' })
    x.events.push({ event_id: 'E1', class_id: 'C1', event_name: 'Ping', parameters: ['tanpa-titik-dua'] })
  })
  assert.ok(kode(validate(m)).includes('V007'))
})

test('V008: tujuan transisi bukan state', () => {
  const m = dengan((x) => {
    x.model[0].states.push({
      state_id: '1', state_name: 'S', action: '',
      state_event: [{ event: 'Ping', to: 'TidakAda' }],
    })
    x.events.push({ event_id: 'E1', class_id: 'C1', event_name: 'Ping', parameters: [] })
  })
  const hasil = validate(m)
  const d = hasil.diagnostics.find((x) => x.code === 'V008')
  assert.ok(d)
  assert.match(d.message, /bukan state/)
})

test('V008: event state_event tidak terdefinisi', () => {
  const m = dengan((x) => {
    x.model[0].states.push({ state_id: '1', state_name: 'S', state_event: ['Halo'], action: '' })
  })
  assert.ok(kode(validate(m)).includes('V008'))
})

test('V009: event sama di satu state dengan tujuan berbeda', () => {
  const m = dengan((x) => {
    x.model[0].states.push(
      { state_id: '1', state_name: 'A', state_event: [{ event: 'Ping', to: 'B' }, { event: 'Ping', to: 'C' }], action: '' },
      { state_id: '2', state_name: 'B', state_event: [], action: '' },
      { state_id: '3', state_name: 'C', state_event: [], action: '' },
    )
    x.events.push({ event_id: 'E1', class_id: 'C1', event_name: 'Ping', parameters: [] })
  })
  assert.ok(kode(validate(m)).includes('V009'))
})

test('V010: demo membuat class yang tidak ada', () => {
  const m = dengan((x) => { x.demo = [{ op: 'create', class: 'Hantu', var: 'h' }] })
  assert.ok(kode(validate(m)).includes('V010'))
})

test('V010: argumen send salah nama', () => {
  const m = dengan((x) => {
    x.model[0].states.push({ state_id: '1', state_name: 'S', state_event: [], action: '' })
    x.events.push({ event_id: 'E1', class_id: 'C1', event_name: 'Ping', parameters: ['nilai: integer'] })
    x.demo = [
      { op: 'create', class: 'Product', var: 'p' },
      { op: 'send', target: 'p', event: 'Ping', args: { salah: 1 } },
    ]
  })
  assert.ok(kode(validate(m)).includes('V010'))
})

test('V011: nama kosong tidak bisa jadi identifier Kotlin', () => {
  const m = dengan((x) => { x.model[0].class_name = '' })
  assert.ok(kode(validate(m)).includes('V011'))
})

test('W004: relasi non-binary dilewati', () => {
  const m = dengan((x) => { x.relationships[0].type = 'association' })
  assert.ok(kode(validate(m)).includes('W004'))
})

test('W005: identifier keyword keras Kotlin', () => {
  const m = dengan((x) => { x.model[0].attributes.push({ attribute_type: 'descriptive_attribute', attribute_name: 'object', data_type: 'string' }) })
  assert.ok(kode(validate(m)).includes('W005'))
})

test('fixture pos.json: valid tanpa diagnostik', () => {
  const raw = JSON.parse(readFileSync(new URL('../fixtures/pos.json', import.meta.url), 'utf8'))
  const hasil = validate(raw)
  assert.deepEqual(hasil.diagnostics, [])
  assert.equal(hasil.structureOk, true)
})

test('fixture vending_machine.json: valid tanpa diagnostik', () => {
  const raw = JSON.parse(readFileSync(new URL('../fixtures/vending_machine.json', import.meta.url), 'utf8'))
  assert.deepEqual(validate(raw).diagnostics, [])
})

test('fixture tema_kelompok.json: valid tanpa diagnostik', () => {
  const raw = JSON.parse(readFileSync(new URL('../fixtures/tema_kelompok.json', import.meta.url), 'utf8'))
  assert.deepEqual(validate(raw).diagnostics, [])
})
