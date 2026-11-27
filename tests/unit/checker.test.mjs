// Tes checker.js — satu tes (minimal) per kode T001–T013, plus anotasi tipe,
// tabel variabel, pemetaan hop, rcvd_evt, dan konsistensi bridge.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compile } from '../../js/compiler/compile.js'
import { normalize } from '../../js/compiler/normalize.js'
import { parseOAL } from '../../js/compiler/oal/parser.js'
import { checkProgram, checkAction } from '../../js/compiler/sema/checker.js'

// ---------- pembangun model kecil ----------

const A = (name, type) => ({ attribute_type: 'descriptive_attribute', attribute_name: name, data_type: type })
const N = (name = 'id', type = 'id') => ({ attribute_type: 'naming_attribute', attribute_name: name, data_type: type })
const REF = (name, targetId, targetName, relId, type = `inst_ref<${targetName}>`) => ({
  attribute_type: 'referential_attribute',
  attribute_name: name,
  data_type: type,
  relationship_id: relId,
  related_class_id: targetId,
  related_class_name: targetName,
})

function kelas({ id, name, kl = name.toUpperCase(), attrs = [N()], ops = [], states = [], external = false }) {
  return {
    type: 'class',
    class_id: id,
    class_name: name,
    KL: kl,
    ...(external ? { is_external: true } : {}),
    attributes: attrs,
    operations: ops,
    states,
  }
}

function state(name, action, events = [], next = null) {
  return {
    state_id: name,
    state_name: name,
    action,
    state_event: events,
    ...(next === null ? {} : { next_state: next }),
  }
}

function event(id, classId, name, parameters = []) {
  return { event_id: id, class_id: classId, event_name: name, parameters }
}

function rel(id, fromId, toId, { from = '1', to = '0_star' } = {}) {
  return {
    rel_id: id,
    type: 'binary',
    from_class: fromId,
    to_class: toId,
    from_class_role: 'satu',
    to_class_role: 'banyak',
    from_class_multiplicity: from,
    to_class_multiplicity: to,
    is_referential: true,
  }
}

function raw(classes, relationships = [], events = []) {
  return { type: 'subsystem', sub_id: 's', sub_name: 'S', model: classes, relationships, events }
}

function jalankan(classes, relationships = [], events = []) {
  return compile(JSON.stringify(raw(classes, relationships, events)))
}

function kodeT(hasil) {
  return hasil.diagnostics.filter((d) => /^T\d{3}$/.test(d.code)).map((d) => d.code)
}

function pesanT(hasil) {
  return hasil.diagnostics.filter((d) => /^T\d{3}$/.test(d.code)).map((d) => d.message)
}

// Model dasar: satu active class dengan satu state.
function thing(action, { attrs = [N(), A('count', 'integer')], ops = [], states } = {}) {
  return kelas({
    id: 'C1',
    name: 'Thing',
    attrs,
    ops,
    states: states ?? [state('Idle', action)],
  })
}

// ---------- T001 ----------

test('T001: variabel dipakai sebelum didefinisikan', () => {
  const hasil = jalankan([thing('assign x = y + 1;')])
  assert.deepEqual(kodeT(hasil), ['T001'])
  assert.match(pesanT(hasil)[0], /variabel "y" dipakai sebelum didefinisikan/)
})

test('T001: variabel hasil select baru boleh dipakai setelah select', () => {
  const hasil = jalankan([thing('assign x = p; select one p from instances of Thing;')])
  assert.deepEqual(kodeT(hasil), ['T001'])
  assert.match(pesanT(hasil)[0], /variabel "p"/)
})

// ---------- T002 ----------

test('T002: class pada create tidak ditemukan', () => {
  const hasil = jalankan([thing('create object instance x of Nope;')])
  assert.deepEqual(kodeT(hasil), ['T002'])
  assert.match(pesanT(hasil)[0], /class "Nope" tidak ditemukan/)
})

test('T002: referensi class ambigu (KL sama) dilaporkan', () => {
  const classes = [
    kelas({ id: 'A', name: 'Alpha', kl: 'DUP', states: [state('S', '')] }),
    kelas({ id: 'B', name: 'Beta', kl: 'DUP' }),
  ]
  const { model } = normalize(raw(classes))
  const ast = parseOAL('create object instance x of DUP;').ast
  const hasil = checkAction(model, model.classes[0], { state: model.classes[0].states[0] }, ast.statements)
  assert.deepEqual(hasil.diagnostics.map((d) => d.code), ['T002'])
  assert.match(hasil.diagnostics[0].message, /ambigu/)
})

// ---------- T003 ----------

test('T003: atribut tidak ada + saran ejaan', () => {
  const hasil = jalankan([thing('assign self.stok = 1;', { attrs: [N(), A('stock', 'integer')] })])
  assert.deepEqual(kodeT(hasil), ['T003'])
  assert.equal(pesanT(hasil)[0], 'atribut "stok" tidak ada pada Thing (maksud Anda "stock"?)')
})

test('T003: atribut yang ada tidak dilaporkan', () => {
  const hasil = jalankan([thing('assign self.count = 1;')])
  assert.deepEqual(kodeT(hasil), [])
})

test('T003: atribut pada class hasil select diperiksa', () => {
  const kelasB = kelas({ id: 'B', name: 'Product', attrs: [N(), A('stock', 'integer')] })
  const classes = [thing('select one p from instances of Product; assign p.stok = 1;'), kelasB]
  const hasil = jalankan(classes)
  assert.deepEqual(kodeT(hasil), ['T003'])
  assert.match(pesanT(hasil)[0], /pada Product \(maksud Anda "stock"\?\)/)
})

// ---------- T004 ----------

test('T004: relasi tidak punya pemegang (external) tidak bisa dinavigasi', () => {
  const ext = kelas({ id: 'E', name: 'Ext', kl: 'EXT', attrs: [], external: true })
  const classes = [
    thing('select one e related by self->EXT[R1];'),
    ext,
  ]
  const relationships = [rel('R1', 'C1', 'E')]
  const hasil = jalankan(classes, relationships)
  assert.ok(kodeT(hasil).includes('T004'), 'harus ada T004')
  assert.match(pesanT(hasil).find((m) => m.includes('R1')), /tidak punya pemegang/)
})

test('T004: relasi tidak menghubungkan class yang dinavigasi', () => {
  const b = kelas({ id: 'B', name: 'Other', attrs: [N(), REF('thingId', 'C1', 'Thing', 'R1')] })
  const c = kelas({ id: 'C', name: 'Third', attrs: [N()], states: [state('S', '')] })
  const classes = [thing('assign x = 1;'), b, c]
  const relationships = [rel('R1', 'C1', 'B')]
  // Navigasi dimulai dari Third, bukan Thing/Other.
  classes[2].states[0].action = 'select one o related by self->Other[R1];'
  const hasil = jalankan(classes, relationships)
  assert.deepEqual(kodeT(hasil), ['T004'])
  assert.match(pesanT(hasil)[0], /tidak menghubungkan class "Third"/)
})

test('T004: relasi tidak ditemukan pada hop', () => {
  const b = kelas({ id: 'B', name: 'Other', attrs: [N(), REF('thingId', 'C1', 'Thing', 'R1')] })
  const classes = [thing('select one o related by self->Other[R9];'), b]
  const relationships = [rel('R1', 'C1', 'B')]
  const hasil = jalankan(classes, relationships)
  assert.deepEqual(kodeT(hasil), ['T004'])
  assert.match(pesanT(hasil)[0], /relasi "R9" tidak ditemukan/)
})

// ---------- T005 ----------

test('T005: event tidak terdefinisi untuk class target', () => {
  const classes = [thing('generate X1:Nope() to self;')]
  const events = [event('E1', 'C1', 'Go')]
  const hasil = jalankan(classes, [], events)
  assert.deepEqual(kodeT(hasil), ['T005'])
  assert.match(pesanT(hasil)[0], /event "X1:Nope" tidak terdefinisi pada Thing/)
})

test('T005: target generate bukan active class', () => {
  const pasif = kelas({ id: 'P', name: 'Pasif', attrs: [N()] })
  const classes = [
    thing('create object instance p of Pasif; generate E1:Go() to p;'),
    pasif,
  ]
  const events = [event('E1', 'C1', 'Go')]
  const hasil = jalankan(classes, [], events)
  assert.deepEqual(kodeT(hasil), ['T005'])
  assert.match(pesanT(hasil)[0], /bukan active class/)
})

test('T005: label harus sama dengan event_id', () => {
  const classes = [thing('generate E9:Go() to self;')]
  const events = [event('E1', 'C1', 'Go')]
  const hasil = jalankan(classes, [], events)
  assert.deepEqual(kodeT(hasil), ['T005'])
  assert.match(pesanT(hasil)[0], /event "E9:Go" tidak terdefinisi/)
})

// ---------- T006 ----------

test('T006: jumlah argumen generate tidak cocok', () => {
  const classes = [thing('generate E1:Go() to self;')]
  const events = [event('E1', 'C1', 'Go', ['x: integer'])]
  const hasil = jalankan(classes, [], events)
  assert.deepEqual(kodeT(hasil), ['T006'])
  assert.match(pesanT(hasil)[0], /jumlah argumen tidak cocok: diharapkan 1, ditemukan 0/)
})

test('T006: nama parameter generate salah', () => {
  const classes = [thing('generate E1:Go(y: 1) to self;')]
  const events = [event('E1', 'C1', 'Go', ['x: integer'])]
  const hasil = jalankan(classes, [], events)
  assert.ok(kodeT(hasil).every((k) => k === 'T006'))
  assert.ok(pesanT(hasil).some((m) => m.includes('parameter "y" tidak ada')))
  assert.ok(pesanT(hasil).some((m) => m.includes('parameter "x" belum diberikan')))
})

test('T006: tipe argumen operasi instance tidak cocok', () => {
  const classes = [thing('self.doIt("teks");', {
    ops: [{ signature: 'doIt(x: integer)', action: 'return;' }],
  })]
  const hasil = jalankan(classes)
  assert.deepEqual(kodeT(hasil), ['T006'])
  assert.match(pesanT(hasil)[0], /tipe argumen ke-1 tidak cocok: diharapkan integer, ditemukan string/)
})

test('T006: posisional dicampur named', () => {
  const classes = [thing('generate E1:Go(1, x: 2) to self;')]
  const events = [event('E1', 'C1', 'Go', ['x: integer'])]
  const hasil = jalankan(classes, [], events)
  assert.deepEqual(kodeT(hasil), ['T006'])
  assert.match(pesanT(hasil)[0], /posisional dan named tidak boleh dicampur/)
})

// ---------- T007 ----------

test('T007: operasi tidak ada pada class', () => {
  const hasil = jalankan([thing('self.nope();')])
  assert.deepEqual(kodeT(hasil), ['T007'])
  assert.match(pesanT(hasil)[0], /operasi "nope" tidak ada pada class Thing/)
})

test('T007: bridge terdeklarasi tetapi fungsi tidak ada', () => {
  const ext = kelas({ id: 'E', name: 'Ext', kl: 'EXT', attrs: [], ops: ['known()'], external: true })
  const classes = [thing('EXT::unknown();'), ext]
  const hasil = jalankan(classes)
  assert.deepEqual(kodeT(hasil), ['T007'])
  assert.match(pesanT(hasil)[0], /bridge "EXT" tidak punya fungsi "unknown"/)
})

test('T007: bridge tak terdeklarasi harus konsisten antar-action', () => {
  const classes = [kelas({
    id: 'C1',
    name: 'Thing',
    states: [state('Satu', 'LOG::catat(1);'), state('Dua', 'LOG::catat(1, 2);')],
  })]
  const hasil = jalankan(classes)
  assert.deepEqual(kodeT(hasil), ['T007'])
  assert.match(pesanT(hasil)[0], /bentuk argumen berbeda dari pemakaian pertama/)
})

// ---------- T008 ----------

test('T008: assignment tipe tidak cocok', () => {
  const hasil = jalankan([thing('assign self.count = "teks";')])
  assert.deepEqual(kodeT(hasil), ['T008'])
  assert.match(pesanT(hasil)[0], /tidak bisa menetapkan string ke atribut "count" bertipe integer/)
})

test('T008: kondisi if bukan boolean', () => {
  const hasil = jalankan([thing('if (1) x = 2; end if;')])
  assert.deepEqual(kodeT(hasil), ['T008'])
  assert.match(pesanT(hasil)[0], /kondisi if harus boolean, ditemukan integer/)
})

test('T008: operator tidak cocok', () => {
  const hasil = jalankan([thing('assign x = self.id + 1;')])
  assert.deepEqual(kodeT(hasil), ['T008'])
  assert.match(pesanT(hasil)[0], /operator "\+": id dan integer/)
})

// ---------- T009 ----------

test('T009: variabel berubah tipe', () => {
  const hasil = jalankan([thing('assign x = 1; assign x = "teks";')])
  assert.deepEqual(kodeT(hasil), ['T009'])
  assert.match(pesanT(hasil)[0], /variabel "x" sudah bertipe integer, tidak bisa diubah menjadi string/)
})

test('T009: real → integer tidak dianggap berubah tipe', () => {
  const hasil = jalankan([thing('assign x = 2.5; assign x = 1;')])
  assert.deepEqual(kodeT(hasil), [])
})

// ---------- T010 ----------

test('T010: rcvd_evt di state awal', () => {
  const hasil = jalankan([thing('assign x = rcvd_evt.amount;')])
  assert.deepEqual(kodeT(hasil), ['T010'])
  assert.match(pesanT(hasil)[0], /tidak tersedia di state awal "Idle"/)
})

test('T010: rcvd_evt di body operasi', () => {
  const classes = [kelas({
    id: 'C1', name: 'Thing', attrs: [N()],
    ops: [{ signature: 'calc()', action: 'assign x = rcvd_evt.amount;' }],
  })]
  const hasil = jalankan(classes)
  assert.deepEqual(kodeT(hasil), ['T010'])
  assert.match(pesanT(hasil)[0], /hanya tersedia di entry action state/)
})

test('T010: parameter rcvd_evt tidak dibawa event masuk', () => {
  const classes = [kelas({
    id: 'C1', name: 'Thing',
    states: [
      state('Idle', '', [{ event: 'Go', to: 'Busy' }]),
      state('Busy', 'assign x = rcvd_evt.amount;'),
    ],
  })]
  const events = [event('E1', 'C1', 'Go')]
  const hasil = jalankan(classes, [], events)
  assert.deepEqual(kodeT(hasil), ['T010'])
  assert.match(pesanT(hasil)[0], /parameter "amount" tidak dibawa oleh event yang masuk ke state "Busy"/)
})

test('T010: parameter rcvd_evt bertipe berbeda pada dua transisi masuk', () => {
  const classes = [kelas({
    id: 'C1', name: 'Thing',
    states: [
      state('Idle', '', [{ event: 'Go', to: 'Busy' }]),
      state('Lain', '', [{ event: 'Back', to: 'Busy' }]),
      state('Busy', 'assign x = rcvd_evt.amount;'),
    ],
  })]
  const events = [
    event('E1', 'C1', 'Go', ['amount: integer']),
    event('E2', 'C1', 'Back', ['amount: string']),
  ]
  const hasil = jalankan(classes, [], events)
  assert.deepEqual(kodeT(hasil), ['T010'])
  assert.match(pesanT(hasil)[0], /memiliki tipe berbeda/)
})

test('T010: selected di luar where', () => {
  const hasil = jalankan([thing('assign x = selected.count;')])
  assert.deepEqual(kodeT(hasil), ['T010'])
  assert.match(pesanT(hasil)[0], /"selected" hanya tersedia di dalam klausa where/)
})

test('T010: param di state', () => {
  const hasil = jalankan([thing('assign x = param.y;')])
  assert.deepEqual(kodeT(hasil), ['T010'])
  assert.match(pesanT(hasil)[0], /"param" hanya tersedia di body operasi/)
})

test('T010: return di state', () => {
  const hasil = jalankan([thing('return;')])
  assert.deepEqual(kodeT(hasil), ['T010'])
  assert.match(pesanT(hasil)[0], /return hanya tersedia di body operasi/)
})

// ---------- T011 ----------

test('T011: operand relate tidak cocok dengan ujung relasi', () => {
  const b = kelas({ id: 'B', name: 'Other', attrs: [N(), REF('thingId', 'C1', 'Thing', 'R1')] })
  const c = kelas({ id: 'C', name: 'Third', attrs: [N()] })
  const classes = [
    thing('create object instance o of Other; create object instance t of Third; relate o to t across R1;'),
    b,
    c,
  ]
  const relationships = [rel('R1', 'C1', 'B')]
  const hasil = jalankan(classes, relationships)
  assert.deepEqual(kodeT(hasil), ['T011'])
  assert.match(pesanT(hasil)[0], /operand relate tidak cocok dengan relasi "R1"/)
})

// ---------- T012 ----------

test('T012: for each pada non-himpunan', () => {
  const hasil = jalankan([thing('for each x in self end for;')])
  assert.deepEqual(kodeT(hasil), ['T012'])
  assert.match(pesanT(hasil)[0], /for each membutuhkan himpunan/)
})

test('T012: cardinality pada referensi tunggal', () => {
  const hasil = jalankan([thing('assign x = cardinality self;')])
  assert.deepEqual(kodeT(hasil), ['T012'])
  assert.match(pesanT(hasil)[0], /"cardinality" membutuhkan himpunan/)
})

// ---------- T013 ----------

test('T013: return tidak cocok dengan tipe kembalian', () => {
  const classes = [kelas({
    id: 'C1', name: 'Thing', attrs: [N()],
    ops: [{ signature: 'calc(): integer', action: 'return "teks";' }],
  })]
  const hasil = jalankan(classes)
  assert.deepEqual(kodeT(hasil), ['T013'])
  assert.match(pesanT(hasil)[0], /tipe return tidak cocok: diharapkan integer, ditemukan string/)
})

test('T013: operasi non-void tanpa nilai return', () => {
  const classes = [kelas({
    id: 'C1', name: 'Thing', attrs: [N()],
    ops: [{ signature: 'calc(): integer', action: 'return;' }],
  })]
  const hasil = jalankan(classes)
  assert.deepEqual(kodeT(hasil), ['T013'])
  assert.match(pesanT(hasil)[0], /harus mengembalikan integer/)
})

// ---------- anotasi, tabel variabel, hop, rcvd_evt ----------

test('checker: anotasi ty pada setiap ekspresi', () => {
  const hasil = jalankan([thing('assign x = 1 + 2 * 3;')])
  const assign = hasil.asts['Thing.state.Idle'][0]
  assert.equal(assign.value.ty, 'integer')
  assert.equal(assign.value.left.ty, 'integer')
  assert.equal(assign.value.right.ty, 'integer')
  assert.equal(assign.value.right.left.ty, 'integer')
})

test('checker: tabel variabel function-scope dan urut', () => {
  const classes = [thing('assign a = 1; assign b = self.count; assign a = a + 1;')]
  const hasil = jalankan(classes)
  const ast = parseOAL(classes[0].states[0].action).ast
  const periksa = checkAction(hasil.model, hasil.model.classes[0], { state: hasil.model.classes[0].states[0] }, ast.statements)
  assert.deepEqual(periksa.meta.vars.map((v) => [v.name, v.type]), [['a', 'integer'], ['b', 'integer']])
})

test('checker: hop dua urutan dan arah maju/mundur', () => {
  const b = kelas({
    id: 'B', name: 'Other',
    attrs: [N(), REF('thingId', 'C1', 'Thing', 'R1')],
    states: [state('S', 'select one t related by self->Thing[R1];')],
  })
  const classes = [
    thing('select one o related by self->Other[R1];'),
    b,
  ]
  const relationships = [rel('R1', 'C1', 'B')]
  const hasil = jalankan(classes, relationships)
  assert.deepEqual(kodeT(hasil), [])

  const astA = parseOAL(classes[0].states[0].action).ast
  const a = checkAction(hasil.model, hasil.model.classes[0], { state: hasil.model.classes[0].states[0] }, astA.statements)
  const { pos: posA, ...hopA } = a.meta.hops[0]
  assert.deepEqual(hopA, { relation: 'R1', direction: 'maju', from: 'Thing', to: 'Other' })
  assert.deepEqual(posA, { line: 1, col: 29 })

  // Urutan terbalik: ->R1[Thing] dari Other = arah mundur.
  const astB = parseOAL(classes[1].states[0].action).ast
  const bb = checkAction(hasil.model, hasil.model.classes[1], { state: hasil.model.classes[1].states[0] }, astB.statements)
  assert.deepEqual(bb.meta.hops.map((h) => [h.relation, h.direction, h.from, h.to]), [['R1', 'mundur', 'Other', 'Thing']])
})

test('checker: rcvd_evt valid tercatat di meta dan bertipe', () => {
  const classes = [kelas({
    id: 'C1', name: 'Thing',
    states: [
      state('Idle', '', [{ event: 'Go', to: 'Busy' }]),
      state('Busy', 'assign x = rcvd_evt.amount;'),
    ],
  })]
  const events = [event('E1', 'C1', 'Go', ['amount: integer'])]
  const hasil = jalankan(classes, [], events)
  assert.deepEqual(kodeT(hasil), [])
  const ast = parseOAL(classes[0].states[1].action).ast
  const periksa = checkAction(hasil.model, hasil.model.classes[0], { state: hasil.model.classes[0].states[1] }, ast.statements)
  assert.deepEqual(periksa.meta.rcvdEvt, [{ name: 'amount', type: 'integer' }])
})

test('checker: aturan .id memakai atribut naming tunggal', () => {
  const classes = [thing('assign x = self.id;', { attrs: [N('code', 'string')] })]
  const hasil = jalankan(classes)
  const ast = parseOAL(classes[0].states[0].action).ast
  const periksa = checkAction(hasil.model, hasil.model.classes[0], { state: hasil.model.classes[0].states[0] }, ast.statements)
  assert.deepEqual(periksa.meta.vars.map((v) => [v.name, v.type]), [['x', 'string']])
})

test('checker: fixture tetap 0 error T dan tabel variabel terisi', () => {
  const sumber = readFileSync(new URL('../fixtures/pos.json', import.meta.url), 'utf8')
  const hasil = compile(sumber)
  assert.deepEqual(kodeT(hasil), [])
  const periksa = checkProgram(hasil.model, hasil.asts)
  assert.deepEqual(periksa.diagnostics, [])
  assert.ok(periksa.actions['Transaction.state.AwaitingPayment'].vars.length >= 1)
})
