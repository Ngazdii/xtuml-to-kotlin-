// Tes signature.js — parser tanda tangan operasi format kelompok.
import test from 'node:test'
import assert from 'node:assert/strict'
import { parseParam, parseParams, parseSignature, sameParams } from '../../js/compiler/signature.js'

test('parseSignature: tanpa parameter dan tanpa tipe kembali', () => {
  assert.deepEqual(parseSignature('cancel()'), { name: 'cancel', params: [], returnType: null })
})

test('parseSignature: parameter dan tipe kembali', () => {
  assert.deepEqual(parseSignature('calculateTotal(): integer'), {
    name: 'calculateTotal',
    params: [],
    returnType: 'integer',
  })
  assert.deepEqual(parseSignature('addItem(productId: id, quantity: integer)'), {
    name: 'addItem',
    params: [
      { name: 'productId', type: 'id' },
      { name: 'quantity', type: 'integer' },
    ],
    returnType: null,
  })
})

test('parseSignature: tipe inst_ref<X> dan spasi berlebih', () => {
  assert.deepEqual(parseSignature('  createQR( txn : inst_ref<Transaction> ) '), {
    name: 'createQR',
    params: [{ name: 'txn', type: 'inst_ref<Transaction>' }],
    returnType: null,
  })
})

test('parseSignature: bentuk salah → null', () => {
  assert.equal(parseSignature('tanpa kurung'), null)
  assert.equal(parseSignature('9nama()'), null)
  assert.equal(parseSignature(null), null)
})

test('parseParam/parseParams: bentuk "nama: tipe"', () => {
  assert.deepEqual(parseParam('amountPaid: integer'), { name: 'amountPaid', type: 'integer' })
  assert.equal(parseParam('tanpa-titik-dua'), null)
  assert.deepEqual(parseParams(''), [])
  assert.deepEqual(parseParams('a: string, b: boolean'), [
    { name: 'a', type: 'string' },
    { name: 'b', type: 'boolean' },
  ])
})

test('sameParams: nama dan tipe harus sama, urut', () => {
  const a = [{ name: 'p', type: 'id' }]
  assert.equal(sameParams(a, [{ name: 'p', type: 'id' }]), true)
  assert.equal(sameParams(a, [{ name: 'p', type: 'string' }]), false)
  assert.equal(sameParams(a, []), false)
})
