// Tes lexer.js — token, posisi line/col, komentar, string escape, satuan waktu
// kontekstual, dan O002 (spec §6.1).
import test from 'node:test'
import assert from 'node:assert/strict'
import { tokenize } from '../../js/compiler/oal/lexer.js'

function tanpaEof(hasil) {
  return hasil.tokens.filter((t) => t.type !== 'EOF')
}

function ringkas(hasil) {
  return tanpaEof(hasil).map((t) => `${t.type}:${t.value}`)
}

test('lexer: token assign dengan line/col yang benar', () => {
  const hasil = tokenize('assign self.status = "Open";')
  assert.deepEqual(hasil.diagnostics, [])
  assert.deepEqual(ringkas(hasil), [
    'KEYWORD:assign', 'IDENT:self', 'SYMBOL:.', 'IDENT:status',
    'SYMBOL:=', 'STRING:Open', 'SYMBOL:;',
  ])
  const self = hasil.tokens[1]
  assert.deepEqual({ line: self.line, col: self.col }, { line: 1, col: 8 })
  const str = hasil.tokens[5]
  assert.deepEqual({ line: str.line, col: str.col }, { line: 1, col: 22 })
})

test('lexer: keyword vs identifier vs CurrentTime', () => {
  const hasil = tokenize('if not_empty selected CurrentTime total')
  assert.deepEqual(ringkas(hasil), [
    'KEYWORD:if', 'KEYWORD:not_empty', 'IDENT:selected',
    'KEYWORD:CurrentTime', 'IDENT:total',
  ])
})

test('lexer: angka INT/REAL dan satuan waktu tetap IDENT', () => {
  const hasil = tokenize('8 hours 2.5 0')
  assert.deepEqual(ringkas(hasil), [
    'INT:8', 'IDENT:hours', 'REAL:2.5', 'INT:0',
  ])
})

test('lexer: string escape \\" \\\\ \\n', () => {
  const hasil = tokenize('"a\\"b\\\\c\\nd"')
  assert.equal(hasil.tokens[0].type, 'STRING')
  assert.equal(hasil.tokens[0].value, 'a"b\\c\nd')
})

test('lexer: komentar // dan /* */ dilewati, baris bertambah', () => {
  const hasil = tokenize('// komentar\n/* dua\nbaris */ x')
  assert.deepEqual(ringkas(hasil), ['IDENT:x'])
  assert.deepEqual({ line: hasil.tokens[0].line, col: hasil.tokens[0].col }, { line: 3, col: 10 })
})

test('lexer: simbol dua karakter dikenali lebih dulu', () => {
  const hasil = tokenize('-> :: == != <= >= = : < >')
  assert.deepEqual(hasil.tokens.map((t) => t.value), [
    '->', '::', '==', '!=', '<=', '>=', '=', ':', '<', '>', '',
  ])
})

test('lexer: O002 karakter ilegal, tanpa crash', () => {
  const hasil = tokenize('x = 1 @ 2;')
  assert.equal(hasil.diagnostics.length, 1)
  assert.equal(hasil.diagnostics[0].code, 'O002')
  assert.match(hasil.diagnostics[0].message, /karakter ilegal/)
  assert.deepEqual(hasil.diagnostics[0].where, { line: 1, col: 7 })
  assert.equal(hasil.tokens.at(-1).type, 'EOF')
})

test('lexer: O002 string tidak tertutup', () => {
  const hasil = tokenize('LOG::log_info("belum tertutup);')
  assert.equal(hasil.diagnostics.length, 1)
  assert.equal(hasil.diagnostics[0].code, 'O002')
  assert.match(hasil.diagnostics[0].message, /string tidak tertutup/)
  assert.deepEqual(hasil.diagnostics[0].where, { line: 1, col: 15 })
})

test('lexer: O002 komentar blok tidak tertutup', () => {
  const hasil = tokenize('/* belum\ntertutup')
  assert.equal(hasil.diagnostics.length, 1)
  assert.equal(hasil.diagnostics[0].code, 'O002')
  assert.match(hasil.diagnostics[0].message, /komentar .* tidak tertutup/)
  assert.deepEqual(hasil.diagnostics[0].where, { line: 1, col: 1 })
})

test('lexer: teks kosong hanya menghasilkan EOF', () => {
  const hasil = tokenize('')
  assert.deepEqual(hasil.diagnostics, [])
  assert.equal(hasil.tokens.length, 1)
  assert.equal(hasil.tokens[0].type, 'EOF')
})
