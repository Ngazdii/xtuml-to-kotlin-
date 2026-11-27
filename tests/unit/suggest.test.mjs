// Tes suggest.js — saran nama (Levenshtein ≤ 2) dipakai di pesan diagnostik.
import test from 'node:test'
import assert from 'node:assert/strict'
import { levenshtein, suggestName, withSuggestion } from '../../js/compiler/suggest.js'

test('levenshtein: jarak dasar', () => {
  assert.equal(levenshtein('stock', 'stock'), 0)
  assert.equal(levenshtein('stok', 'stock'), 1) // sisip 'c'
  assert.equal(levenshtein('', 'abc'), 3)
  assert.equal(levenshtein('kitten', 'sitting'), 3)
})

test('suggestName: ejaan mirip ditemukan tanpa peduli huruf besar/kecil', () => {
  assert.equal(suggestName('stok', ['stock', 'price']), 'stock')
  assert.equal(suggestName('PRODUCT', ['productName', 'Product']), 'Product')
})

test('suggestName: jarak > 2 tidak disarankan', () => {
  assert.equal(suggestName('zzzz', ['stock']), null)
  assert.equal(suggestName('x', []), null)
})

test('suggestName: seri jarak memilih kandidat pertama (deterministik)', () => {
  assert.equal(suggestName('aa', ['ab', 'ba']), 'ab')
})

test('withSuggestion: potongan pesan siap tempel', () => {
  assert.equal(withSuggestion('stok', ['stock']), ' (maksud Anda "stock"?)')
  assert.equal(withSuggestion('zzz', ['stock']), '')
})
