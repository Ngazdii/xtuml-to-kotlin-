// Tes penerjemah OAL → Kotlin (T5, spec §8.8). Setiap tes mengompilasilkan
// model JSON kecil lalu memeriksa bentuk Kotlin yang dihasilkan; tipe tidak
// ditebak oleh generator, melainkan diambil dari checker (R12).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compile } from '../../js/compiler/compile.js'

const N = (name = 'id', type = 'id') => ({ attribute_type: 'naming_attribute', attribute_name: name, data_type: type })
const A = (name, type) => ({ attribute_type: 'descriptive_attribute', attribute_name: name, data_type: type })
const REF = (name, rel, target, targetId) => ({
  attribute_type: 'referential_attribute',
  attribute_name: name,
  data_type: `inst_ref<${target}>`,
  relationship_id: rel,
  related_class_id: targetId,
  related_class_name: target,
})
const C = (id, name, kl, attributes = [N()], operations = [], states = []) => ({
  type: 'class', class_id: id, class_name: name, KL: kl, attributes, operations, states,
})
const S = (name, action = '', state_event = []) => ({ state_id: name, state_name: name, state_event, action })
const REL = (id, from, to, fromMult = '1') => ({
  rel_id: id, type: 'binary', from_class: from, to_class: to,
  from_class_role: 'dari', from_class_multiplicity: fromMult,
  to_class_role: 'ke', to_class_multiplicity: '0_1', is_referential: true,
})
const EV = (id, classId, name, parameters = []) => ({ event_id: id, class_id: classId, event_name: name, parameters })

function source(model, relationships = [], events = [], demo) {
  return JSON.stringify({
    type: 'subsystem', sub_id: 's', sub_name: 'S',
    model, relationships, events, ...(demo ? { demo } : {}),
  })
}

function kompil(model, relationships, events) {
  const hasil = compile(source(model, relationships, events))
  const galat = hasil.diagnostics.filter((d) => d.severity === 'error')
  assert.deepEqual(galat, [], `kompilasi gagal: ${JSON.stringify(galat)}`)
  assert.equal(hasil.ok, true)
  return hasil
}

function enter(hasil, state = 'Idle') {
  const awalan = `private fun enter${state}(rcvdEvt: `
  const mulai = hasil.kotlin.indexOf(awalan)
  assert.notEqual(mulai, -1, `enter${state} tidak ada`)
  return hasil.kotlin.slice(mulai, hasil.kotlin.indexOf('\n    }', mulai))
}

function fixture(nama) {
  return readFileSync(new URL(`../fixtures/${nama}.json`, import.meta.url), 'utf8')
}

// ---------- hoisting, literal, ekspresi ----------

test('OAL §8.8: variabel di-hoist dengan tipe/default dari checker', () => {
  const hasil = kompil([
    C('1', 'Thing', 'THG', [], [], [S('Idle', [
      'select many xs from instances of Other;',
      'select any p from instances of Other;',
      'assign n = 1;',
    ].join('\n'))]),
    C('2', 'Other', 'OTH'),
  ])
  const badan = enter(hasil)
  const urutan = [
    'var xs: List<Other> = emptyList()',
    'var p: Other? = null',
    'var n: Int = 0',
  ]
  let sebelumnya = -1
  for (const potongan of urutan) {
    const posisi = badan.indexOf(potongan)
    assert.ok(posisi > sebelumnya, `${potongan} harus di-hoist berurutan`)
    sebelumnya = posisi
  }
  assert.ok(badan.indexOf('var n: Int = 0') < badan.indexOf('n = 1'))
})

test('OAL §8.8: literal string di-escape ($) dan konkatenasi memakai toString()', () => {
  const hasil = kompil([C('1', 'Thing', 'THG', [N(), A('label', 'string')], [], [
    S('Idle', 'assign self.label = "a$b\\\\c";\nassign self.label = "Total: " + self.label;'),
  ])])
  const badan = enter(hasil)
  assert.ok(badan.includes(String.raw`this.label = "a\$b\\c"`), badan)
  assert.ok(badan.includes('("Total: ".toString() + this.label.toString())'), badan)
})

test('OAL §8.8: integer→real memakai toDouble(), CurrentTime, dan durasi', () => {
  const hasil = kompil([C('1', 'Thing', 'THG', [N(), A('price', 'real'), A('deadline', 'datetime')], [], [
    S('Idle', 'assign self.price = 5;\nassign self.deadline = CurrentTime + 8 hours;'),
  ])])
  const badan = enter(hasil)
  assert.ok(badan.includes('this.price = 5.toDouble()'), badan)
  assert.ok(badan.includes('(Instant.now()).plus(Duration.ofHours(8))'), badan)
})

test('OAL §8.8: if/elif/else, empty/not_empty, not, or, dan == integer/real', () => {
  const hasil = kompil([
    C('1', 'Thing', 'THG', [N(), A('price', 'real')], [], [S('Idle', [
      'select any x from instances of Other;',
      'if (empty x or not_empty x)',
      '  assign self.price = 1;',
      'elif (not (1 == 2.0))',
      '  assign self.price = 2;',
      'else',
      '  assign self.price = 3;',
      'end if;',
    ].join('\n'))]),
    C('2', 'Other', 'OTH'),
  ])
  const badan = enter(hasil)
  assert.ok(badan.includes('if (((x == null) || (x != null))) {'), badan)
  assert.ok(badan.includes('else if (!((1.toDouble() == 2.0))) {'), badan)
  assert.ok(badan.includes('else {'), badan)
})

// ---------- instance, relasi, navigasi ----------

test('OAL §8.8: create/delete dan assign atribut referensi', () => {
  const hasil = kompil([
    C('1', 'Thing', 'THG', [], [], [S('Idle', 'create object instance t of Other;\nassign t.count = 2;\ndelete object instance t;')]),
    C('2', 'Other', 'OTH', [N(), A('count', 'integer')]),
  ])
  const badan = enter(hasil)
  assert.ok(badan.includes('t = Other().also { /* terdaftar di init */ }'), badan)
  assert.ok(badan.includes('t!!.count = 2'), badan)
  assert.ok(badan.includes('t!!.delete()'), badan)
})

test('OAL §8.8: relate/unrelate mengikuti pemegang, bukan urutan operand', () => {
  const hasil = kompil([
    C('1', 'Thing', 'THG', [N(), REF('otherId', 'R1', 'Other', '2')], [], [
      S('Idle', 'select any p from instances of Other;\nrelate p to self across R1;\nunrelate p from self across R1;'),
    ]),
    C('2', 'Other', 'OTH'),
  ], [REL('R1', '1', '2')])
  const badan = enter(hasil)
  assert.ok(badan.includes('this.otherId = p!!.id'), badan)
  assert.ok(badan.includes('this.otherId = null'), badan)
  assert.doesNotMatch(badan, /p!!\.otherId/)
})

test('OAL §8.8: select instances, where, for each, dan cardinality', () => {
  const hasil = kompil([
    C('1', 'Thing', 'THG', [], [], [S('Idle', [
      'select many ps from instances of Other where (selected.count > 0);',
      'assign n = cardinality ps;',
      'for each p in ps',
      '  assign n = n + 1;',
      'end for;',
    ].join('\n'))]),
    C('2', 'Other', 'OTH', [N(), A('count', 'integer')]),
  ])
  const badan = enter(hasil)
  assert.ok(badan.includes('var ps: List<Other> = emptyList()'), badan)
  assert.ok(badan.includes('ps = Other.instances.filter { selected -> (selected.count > 0) }'), badan)
  assert.ok(badan.includes('n = ps.size'), badan)
  assert.ok(badan.includes('for (p_it in ps) {'), badan)
  assert.ok(badan.includes('p = p_it'), badan)
})

test('OAL §8.8: navigasi related memakai properti 8.4 (single dan many)', () => {
  const tunggal = kompil([
    C('1', 'Alpha', 'ALP', [N(), REF('betaId', 'R1', 'Beta', '2')], [], [
      S('Idle', 'select many cs related by self->Beta[R1]->Gamma[R2];'),
    ]),
    C('2', 'Beta', 'BTA', [N(), REF('gammaId', 'R2', 'Gamma', '3')]),
    C('3', 'Gamma', 'GMA'),
  ], [REL('R1', '1', '2'), REL('R2', '2', '3')])
  assert.ok(enter(tunggal).includes('cs = listOfNotNull(this.beta?.gamma)'), enter(tunggal))

  const banyak = kompil([
    C('1', 'Alpha', 'ALP', [N()], [], [S('Idle', 'select many bs related by self->Beta[R1]->Gamma[R2];')]),
    C('2', 'Beta', 'BTA', [N(), REF('alphaId', 'R1', 'Alpha', '1')]),
    C('3', 'Gamma', 'GMA', [N(), REF('betaId', 'R2', 'Beta', '2')]),
  ], [REL('R1', '2', '1', '0_star'), REL('R2', '3', '2')])
  assert.ok(enter(banyak).includes('bs = this.betas.mapNotNull { it.gamma }.distinct()'), enter(banyak))
})

// ---------- event, operasi, bridge ----------

test('OAL §8.8: rcvd_evt.x menjadi val rcvd_x = when (rcvdEvt)', () => {
  const hasil = kompil([
    C('1', 'Thing', 'THG', [N(), A('label', 'string')], [], [
      S('Ready'),
      S('Idle', 'assign self.label = rcvd_evt.msg;', [
        { event: 'Go', to: 'Idle' }, { event: 'Stop', to: 'Idle' },
      ]),
    ]),
  ], [], [EV('E1', '1', 'Go', ['msg: string']), EV('E2', '1', 'Stop', ['msg: string'])])
  const badan = enter(hasil)
  assert.ok(badan.includes('val rcvd_msg: String = when (rcvdEvt) {'), badan)
  assert.ok(badan.includes('is ThingEvent.Go -> rcvdEvt.msg'), badan)
  assert.ok(badan.includes('is ThingEvent.Stop -> rcvdEvt.msg'), badan)
  assert.ok(badan.includes('else -> error("rcvd_evt.msg tidak tersedia")'), badan)
  assert.ok(badan.includes('this.label = rcvd_msg'), badan)
})

test('OAL §8.8: generate ke self (true) dan ke instance lain (false)', () => {
  const hasil = kompil([
    C('1', 'Thing', 'THG', [], [], [S('Idle', [
      'select any o from instances of Other;',
      'generate Go(msg: "hai") to self;',
      'generate Ping(msg: "hai") to o;',
    ].join('\n'))]),
    C('2', 'Other', 'OTH', [], [], [S('Idle')]),
  ], [], [EV('E1', '1', 'Go', ['msg: string']), EV('E2', '2', 'Ping', ['msg: string'])])
  const badan = enter(hasil)
  assert.ok(badan.includes('Engine.post(this, ThingEvent.Go(msg = "hai"), true)'), badan)
  assert.ok(badan.includes('Engine.post(o!!, OtherEvent.Ping(msg = "hai"), false)'), badan)
})

test('OAL §8.8: X::fn(...) dan v.op(...) memanggil fungsi Kotlin', () => {
  const hasil = kompil([
    C('1', 'Thing', 'THG', [], [], [S('Idle', 'LOG::catat(1);\nselect any o from instances of Other;\no.tes(2);')]),
    C('2', 'Other', 'OTH', [], [{ signature: 'tes(x: integer)', action: '' }]),
  ])
  const badan = enter(hasil)
  assert.ok(badan.includes('LOG.catat(1)'), badan)
  assert.ok(badan.includes('o!!.tes(2)'), badan)
})

test('OAL §8.8: param.x, return, fragments, dan operasi anti-clash getter JVM', () => {
  const hasil = kompil([C('1', 'Calc', 'CLC', [], [
    { signature: 'tambah(a: integer, b: integer): integer', action: 'return param.a + param.b;' },
  ])])
  assert.ok(hasil.kotlin.includes('fun tambah(a: Int, b: Int): Int {'), hasil.kotlin)
  assert.ok(hasil.kotlin.includes('return (a + b)'), hasil.kotlin)
  assert.ok(hasil.kotlin.includes('throw IllegalStateException("tidak ada return")'), hasil.kotlin)
  const fragmen = hasil.fragments.find((f) => f.kind === 'operation' && f.name === 'tambah')
  assert.equal(fragmen.class, 'Calc')
  assert.equal(fragmen.oal, 'return param.a + param.b;')
  assert.ok(fragmen.kotlin.includes('return (a + b)'))

  const bentrok = kompil([
    C('1', 'Thing', 'THG', [], [], [S('Idle', 'select any p from instances of Product;\nassign n = p.getStock();')]),
    C('2', 'Product', 'PRD', [N(), A('stock', 'integer')], [
      { signature: 'getStock(): integer', action: 'return self.stock;' },
    ]),
  ])
  assert.ok(bentrok.kotlin.includes('fun getStock_op(): Int'), bentrok.kotlin)
  assert.ok(enter(bentrok).includes('n = p!!.getStock_op()'), enter(bentrok))
})

test('OAL §8.8: statement Unsupported menjadi komentar + W003', () => {
  const hasil = kompil([C('1', 'Thing', 'THG', [], [], [
    S('Idle', 'while (true)\n  assign self.id = self.id;\nend while;'),
  ])])
  assert.ok(enter(hasil).includes('// OAL (belum diterjemahkan): while (true) assign self.id = self.id; end while;'))
  const w003 = hasil.diagnostics.filter((d) => d.code === 'W003')
  assert.equal(w003.length, 1)
  assert.match(w003[0].message, /^OAL belum diterjemahkan/)
  assert.equal(w003[0].where.state, 'Idle')
})

test('OAL §8.9: demo main() menjalankan create/set/relate/note/send/run', () => {
  const hasil = compile(fixture('vending_machine'))
  assert.equal(hasil.ok, true)
  const badan = hasil.kotlin.slice(hasil.kotlin.indexOf('fun main()'))
  for (const potongan of [
    'val p1 = Product()',
    'p1.price = 5000.0',
    'vm.uiScreenId = ui.screenId',
    'println("--- Skenario 1: beli A1, bayar sukses ---")',
    'Engine.post(vm, VendingMachineEvent.ProductSelected(p_productCode = "A1"), false)',
    'Engine.run()',
  ]) assert.ok(badan.includes(potongan), `${potongan} tidak ada di main()`)
})

test('OAL §8.8: fragments menyimpan OAL asli dan Kotlin per state', () => {
  const hasil = compile(fixture('vending_machine'))
  const idle = hasil.fragments.find((f) => f.kind === 'state' && f.class === 'VendingMachine' && f.name === 'Idle')
  assert.ok(idle, 'fragment state Idle tidak ada')
  assert.match(idle.oal, /Ready\. Please select a product/)
  assert.ok(idle.kotlin.includes('ui!!.showMessage(message = "Ready. Please select a product.")'), idle.kotlin)
  assert.ok(hasil.fragments.every((f) => typeof f.oal === 'string' && typeof f.kotlin === 'string'))
})
