// Tes types.js — representasi tipe, pemetaan data_type, kompatibilitas,
// hasil operator, dan tipe Kotlin (spec §7).
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  UNKNOWN, VOID, ref, set, isRef, isSet, refClass, setClass,
  fromDataType, compatible, binaryResult, unaryResult, kotlinType,
} from '../../js/compiler/sema/types.js'

test('types: ref/set dan pembacaannya', () => {
  assert.equal(ref('Product'), 'ref<Product>')
  assert.equal(set('Product'), 'set<Product>')
  assert.equal(isRef('ref<Product>'), true)
  assert.equal(isRef('set<Product>'), false)
  assert.equal(isSet('set<Product>'), true)
  assert.equal(refClass('ref<Product>'), 'Product')
  assert.equal(setClass('set<Product>'), 'Product')
  assert.equal(refClass('integer'), null)
})

test('types: fromDataType memetakan tipe JSON yang dikenal', () => {
  assert.equal(fromDataType('id'), 'id')
  assert.equal(fromDataType('string'), 'string')
  assert.equal(fromDataType('integer'), 'integer')
  assert.equal(fromDataType('real'), 'real')
  assert.equal(fromDataType('boolean'), 'boolean')
  assert.equal(fromDataType('datetime'), 'datetime')
  assert.equal(fromDataType('string[]'), 'string[]')
  assert.equal(fromDataType('inst_ref<Product>'), 'ref<Product>')
  assert.equal(fromDataType('inst_ref_set<Product>'), 'set<Product>')
})

test('types: fromDataType tidak menebak tipe di luar spec', () => {
  assert.equal(fromDataType('integer[]'), UNKNOWN)
  assert.equal(fromDataType('entah'), UNKNOWN)
  assert.equal(fromDataType(null), UNKNOWN)
})

test('types: integer → real boleh, id/string tidak saling', () => {
  assert.equal(compatible('integer', 'integer'), true)
  assert.equal(compatible('real', 'integer'), true)
  assert.equal(compatible('integer', 'real'), false)
  assert.equal(compatible('string', 'string'), true)
  assert.equal(compatible('string', 'id'), false)
  assert.equal(compatible('id', 'string'), false)
  assert.equal(compatible('ref<Product>', 'ref<Product>'), true)
  assert.equal(compatible('ref<Product>', 'ref<Transaction>'), false)
  assert.equal(compatible('set<Product>', 'set<Product>'), true)
})

test('types: unknown kompatibel dua arah (hindari error beruntun)', () => {
  assert.equal(compatible(UNKNOWN, 'string'), true)
  assert.equal(compatible('string', UNKNOWN), true)
  assert.equal(compatible(UNKNOWN, UNKNOWN), true)
})

test('types: operator aritmetika dan promosi numerik', () => {
  assert.equal(binaryResult('+', 'integer', 'integer'), 'integer')
  assert.equal(binaryResult('+', 'integer', 'real'), 'real')
  assert.equal(binaryResult('+', 'string', 'integer'), 'string')
  assert.equal(binaryResult('+', 'id', 'string'), 'string')
  assert.equal(binaryResult('+', 'datetime', 'duration'), 'datetime')
  assert.equal(binaryResult('+', 'duration', 'datetime'), 'datetime')
  assert.equal(binaryResult('-', 'datetime', 'duration'), 'datetime')
  assert.equal(binaryResult('*', 'integer', 'real'), 'real')
  assert.equal(binaryResult('/', 'integer', 'integer'), 'integer')
  assert.equal(binaryResult('%', 'integer', 'integer'), 'integer')
  assert.equal(binaryResult('+', 'boolean', 'integer'), null)
  assert.equal(binaryResult('-', 'datetime', 'datetime'), null)
})

test('types: perbandingan dan logika menghasilkan boolean', () => {
  assert.equal(binaryResult('==', 'id', 'id'), 'boolean')
  assert.equal(binaryResult('==', 'integer', 'real'), 'boolean')
  assert.equal(binaryResult('!=', 'string', 'string'), 'boolean')
  assert.equal(binaryResult('==', 'id', 'string'), null)
  assert.equal(binaryResult('<', 'integer', 'real'), 'boolean')
  assert.equal(binaryResult('>', 'datetime', 'datetime'), 'boolean')
  assert.equal(binaryResult('>=', 'string', 'string'), 'boolean')
  assert.equal(binaryResult('<', 'boolean', 'boolean'), null)
  assert.equal(binaryResult('and', 'boolean', 'boolean'), 'boolean')
  assert.equal(binaryResult('or', 'boolean', 'integer'), null)
})

test('types: unknown pada operator tidak menimbulkan error', () => {
  assert.equal(binaryResult('+', UNKNOWN, 'integer'), UNKNOWN)
  assert.equal(binaryResult('==', UNKNOWN, 'string'), 'boolean')
  assert.equal(binaryResult('and', UNKNOWN, 'boolean'), 'boolean')
})

test('types: unary not dan minus', () => {
  assert.equal(unaryResult('not', 'boolean'), 'boolean')
  assert.equal(unaryResult('not', 'integer'), null)
  assert.equal(unaryResult('-', 'integer'), 'integer')
  assert.equal(unaryResult('-', 'real'), 'real')
  assert.equal(unaryResult('-', 'string'), null)
  assert.equal(unaryResult('not', UNKNOWN), 'boolean')
})

test('types: tipe Kotlin untuk hoisting', () => {
  assert.equal(kotlinType('integer'), 'Int')
  assert.equal(kotlinType('real'), 'Double')
  assert.equal(kotlinType('string'), 'String')
  assert.equal(kotlinType('boolean'), 'Boolean')
  assert.equal(kotlinType('datetime'), 'Instant')
  assert.equal(kotlinType('duration'), 'Duration')
  assert.equal(kotlinType('id'), 'UUID')
  assert.equal(kotlinType('string[]'), 'MutableList<String>')
  assert.equal(kotlinType('ref<Product>'), 'Product?')
  assert.equal(kotlinType('set<Product>'), 'MutableList<Product>')
  assert.equal(kotlinType(VOID), 'Unit')
  assert.equal(kotlinType(UNKNOWN), 'Any?')
})
