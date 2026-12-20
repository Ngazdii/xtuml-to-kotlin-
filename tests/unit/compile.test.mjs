// Tes compile(): pipeline T1 = JSON.parse → validate → normalize (spec §4).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compile, formatDiagnostic } from '../../js/compiler/compile.js'

function fixture(nama) {
  return readFileSync(new URL(`../fixtures/${nama}`, import.meta.url), 'utf8')
}

function modelKosong() {
  return JSON.stringify({
    type: 'subsystem', sub_id: '1', sub_name: 'X',
    model: [], relationships: [], events: [],
  })
}

test('compile: JSON rusak menghasilkan V001 error berlokasi', () => {
  const hasil = compile('{ "type": "subsystem", ')
  assert.equal(hasil.ok, false)
  assert.equal(hasil.diagnostics.length, 1)

  const d = hasil.diagnostics[0]
  assert.equal(d.severity, 'error')
  assert.equal(d.code, 'V001')
  assert.match(d.message, /bukan JSON valid/)
  assert.equal(typeof d.where.line, 'number')
  assert.equal(typeof d.where.col, 'number')

  // formatDiagnostic dipakai tes negatif (G4): 'ERROR V001 [1:24] ...'
  assert.match(formatDiagnostic(d), /^ERROR V001 \[\d+:\d+\] bukan JSON valid:/)
})

test('compile: JSON terkosong tidak crash dan tetap V001', () => {
  const hasil = compile('')
  assert.equal(hasil.ok, false)
  assert.equal(hasil.diagnostics[0].code, 'V001')
})

test('compile: model kosong valid → IR + Kotlin kerangka, asts kosong', () => {
  const hasil = compile(modelKosong())
  assert.equal(hasil.ok, true)
  assert.deepEqual(hasil.diagnostics, [])
  assert.deepEqual(hasil.model.subsystem, { id: '1', name: 'X' })
  assert.deepEqual(hasil.model.classes, [])
  assert.equal(typeof hasil.kotlin, 'string')
  assert.match(hasil.kotlin, /object Engine/)
  assert.match(hasil.kotlin, /fun main\(\)/)
  assert.deepEqual(hasil.fragments, [])
  assert.deepEqual(hasil.asts, {})
  assert.deepEqual(hasil.diagrams.classDiagram.boxes, [])
  assert.deepEqual(hasil.diagrams.stateDiagrams, [])
})

test('compile: error V → hanya diagnostics, model null', () => {
  const hasil = compile('{"type":"subsystem","sub_id":"1","sub_name":"X"}')
  assert.equal(hasil.ok, false)
  assert.equal(hasil.model, null)
  assert.ok(hasil.diagnostics.some((d) => d.code === 'V002'))
})

test('compile: pos.json → ok, IR 9 class, warning W001/W002/W007, 19 AST', () => {
  const hasil = compile(fixture('pos.json'))
  assert.equal(hasil.ok, true)
  assert.equal(hasil.model.classes.length, 9)
  const kode = new Set(hasil.diagnostics.map((d) => d.code))
  assert.deepEqual([...kode].sort(), ['W001', 'W002', 'W007'])
  assert.ok(hasil.diagnostics.every((d) => d.severity === 'warning'))
  assert.equal(Object.keys(hasil.asts).length, 19)
  assert.equal(hasil.asts['Transaction.state.Open'][0].type, 'Assign')
  assert.equal(hasil.diagrams.classDiagram.boxes.length, 9)
  assert.ok(hasil.diagrams.stateDiagrams.length >= 1)
})

test('compile: vending_machine.json → ok, satu W002 (Payment), 12 AST', () => {
  const hasil = compile(fixture('vending_machine.json'))
  assert.equal(hasil.ok, true)
  assert.deepEqual(hasil.diagnostics.map((d) => `${d.code} ${d.where.class}`), ['W002 Payment'])
  assert.equal(Object.keys(hasil.asts).length, 12)
  assert.ok(hasil.asts['VendingMachine.state.CheckingStock'])
  // 3 external entity tanpa relasi tidak digambar di diagram class.
  assert.equal(hasil.diagrams.classDiagram.boxes.length, hasil.model.classes.length - 3)
  assert.equal(hasil.diagrams.stateDiagrams.length, 1)
  assert.equal(hasil.diagrams.stateDiagrams[0].classKey, 'VendingMachine')
})

test('compile: tema_kelompok.json → 0 error, 0 peringatan (G2), 20 AST', () => {
  const hasil = compile(fixture('tema_kelompok.json'))
  assert.equal(hasil.ok, true)
  assert.deepEqual(hasil.diagnostics, [])
  assert.equal(Object.keys(hasil.asts).length, 20)
  // 2 external entity tanpa relasi tidak digambar di diagram class.
  assert.equal(hasil.diagrams.classDiagram.boxes.length, hasil.model.classes.length - 2)
})

test('compile: O001 pada state membawa class/state dan baris:kolom', () => {
  const hasil = compile(JSON.stringify({
    type: 'subsystem', sub_id: 's', sub_name: 'S',
    model: [{
      type: 'class', class_id: 'C1', class_name: 'Thing', KL: 'THG',
      attributes: [{ attribute_type: 'naming_attribute', attribute_name: 'id', data_type: 'id' }],
      operations: [],
      states: [{ state_id: '1', state_name: 'Broken', state_event: [], action: 'x = ;' }],
    }],
    relationships: [], events: [],
  }))
  assert.equal(hasil.ok, false)
  assert.notEqual(hasil.model, null) // error OAL tidak menghapus IR/diagram
  assert.equal(hasil.diagnostics.length, 1)
  const d = hasil.diagnostics[0]
  assert.equal(d.code, 'O001')
  assert.deepEqual(d.where, { class: 'Thing', state: 'Broken', line: 1, col: 5 })
  assert.equal(formatDiagnostic(d), 'ERROR O001 [Thing.state.Broken 1:5] diharapkan ekspresi tetapi ditemukan ";"')
  assert.equal('Thing.state.Broken' in hasil.asts, false)
  assert.notEqual(hasil.diagrams, null)
  assert.deepEqual(hasil.diagrams.stateDiagrams[0].nodes.map((n) => n.name), ['Broken'])
})

test('compile: O001 pada body operasi membawa class/operation', () => {
  const hasil = compile(JSON.stringify({
    type: 'subsystem', sub_id: 's', sub_name: 'S',
    model: [{
      type: 'class', class_id: 'C1', class_name: 'Thing', KL: 'THG',
      attributes: [{ attribute_type: 'naming_attribute', attribute_name: 'id', data_type: 'id' }],
      operations: [{ signature: 'doIt()', action: 'x = ;' }],
      states: [],
    }],
    relationships: [], events: [],
  }))
  assert.equal(hasil.ok, false)
  assert.equal(hasil.diagnostics[0].code, 'O001')
  assert.deepEqual(hasil.diagnostics[0].where, { class: 'Thing', operation: 'doIt', line: 1, col: 5 })
  assert.match(formatDiagnostic(hasil.diagnostics[0]), /^ERROR O001 \[Thing\.op\.doIt 1:5\]/)
})

test('compile: O002 lexer juga membawa konteks action', () => {
  const hasil = compile(JSON.stringify({
    type: 'subsystem', sub_id: 's', sub_name: 'S',
    model: [{
      type: 'class', class_id: 'C1', class_name: 'Thing', KL: 'THG',
      attributes: [{ attribute_type: 'naming_attribute', attribute_name: 'id', data_type: 'id' }],
      operations: [],
      states: [{ state_id: '1', state_name: 'S', state_event: [], action: 'x = 1 @ 2;' }],
    }],
    relationships: [], events: [],
  }))
  assert.equal(hasil.ok, false)
  assert.equal(hasil.diagnostics[0].code, 'O002')
  assert.deepEqual(hasil.diagnostics[0].where, { class: 'Thing', state: 'S', line: 1, col: 7 })
})

test('compile: deterministik (dua kali → identik)', () => {
  const teks = fixture('pos.json')
  assert.equal(JSON.stringify(compile(teks)), JSON.stringify(compile(teks)))
})

test('formatDiagnostic: tanpa lokasi tanpa kurung siku', () => {
  const d = { severity: 'warning', code: 'W004', message: 'relasi dilewati', where: {} }
  assert.equal(formatDiagnostic(d), 'WARNING W004 relasi dilewati')
})
