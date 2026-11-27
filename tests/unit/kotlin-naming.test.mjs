// Tes naming.js dan runtime.js (T4.1): identifier Kotlin, tipe data, default,
// dan potongan runtime spec §8.2.
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  baseName, ident, upperFirst, lowerFirst, isManyMult,
  kotlinTypeOf, defaultForKotlinType,
} from '../../js/compiler/kotlin/naming.js'
import { RUNTIME, writeRuntime } from '../../js/compiler/kotlin/runtime.js'
import { Writer } from '../../js/compiler/kotlin/writer.js'

const model = { indexes: { byKl: { prd: 'Product' }, byName: { product: 'Product' } } }

test('naming: keyword keras Kotlin diberi backtick (W005)', () => {
  assert.equal(ident('class'), '`class`')
  assert.equal(ident('object'), '`object`')
  assert.equal(ident('Product'), 'Product')
})

test('naming: karakter tidak sah disanitasi (V011)', () => {
  assert.equal(baseName('harga barang'), 'harga_barang')
  assert.equal(baseName('2x'), '_2x')
  assert.equal(ident('harga barang'), 'harga_barang')
})

test('naming: kapitalisasi awal', () => {
  assert.equal(upperFirst('paymentReceived'), 'PaymentReceived')
  assert.equal(lowerFirst('Transaction'), 'transaction')
  assert.equal(upperFirst('class'), 'Class')
})

test('naming: multiplisitas banyak', () => {
  for (const m of ['1_star', '0_star', 'star']) assert.equal(isManyMult(m), true)
  for (const m of ['1', '0_1', null]) assert.equal(isManyMult(m), false)
})

test('naming: tipe data JSON → Kotlin, inst_ref lewat KL/nama', () => {
  assert.equal(kotlinTypeOf(model, 'id'), 'UUID')
  assert.equal(kotlinTypeOf(model, 'string[]'), 'MutableList<String>')
  assert.equal(kotlinTypeOf(model, 'inst_ref<PRD>'), 'Product?')
  assert.equal(kotlinTypeOf(model, 'inst_ref<Product>'), 'Product?')
  assert.equal(kotlinTypeOf(model, 'inst_ref<TidakAda>'), 'TidakAda?')
  assert.equal(kotlinTypeOf(model, null), 'Any?')
})

test('naming: default tipe hasil bridge', () => {
  assert.equal(defaultForKotlinType('UUID'), 'UUID.randomUUID()')
  assert.equal(defaultForKotlinType('String'), '""')
  assert.equal(defaultForKotlinType('Int'), '0')
  assert.equal(defaultForKotlinType('Double'), '0.0')
  assert.equal(defaultForKotlinType('Boolean'), 'false')
  assert.equal(defaultForKotlinType('Instant'), 'Instant.EPOCH')
  assert.equal(defaultForKotlinType('MutableList<String>'), 'mutableListOf()')
  assert.equal(defaultForKotlinType('Product?'), 'null')
  assert.equal(defaultForKotlinType(null), null)
})

test('runtime: berisi interface dan Engine sesuai spec §8.2', () => {
  assert.match(RUNTIME, /interface XtActive \{ fun xtDispatch\(event: Any\) \}/)
  assert.match(RUNTIME, /object Engine \{/)
  assert.match(RUNTIME, /selfQueue\.removeFirstOrNull\(\)/)
  assert.match(RUNTIME, /next\.first\.xtDispatch\(next\.second\)/)
})

test('runtime: writeRuntime menulis tanpa indentasi tambahan', () => {
  const w = new Writer()
  writeRuntime(w)
  const teks = w.toString()
  assert.ok(teks.startsWith('interface XtActive'))
  assert.ok(teks.endsWith('}\n'))
})
