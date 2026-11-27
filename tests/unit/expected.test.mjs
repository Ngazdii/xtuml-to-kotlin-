// Tes expected (T1.4/T1.5): peringatan ketiga fixture dibandingkan PERSIS
// dengan tests/expected/*.txt. Error apa pun menggagalkan tes.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compile, formatDiagnostic } from '../../js/compiler/compile.js'

const FIXTURE = ['pos', 'vending_machine', 'tema_kelompok']

for (const nama of FIXTURE) {
  test(`expected: ${nama}.json → ${nama}.txt`, () => {
    const sumber = readFileSync(new URL(`../fixtures/${nama}.json`, import.meta.url), 'utf8')
    const diharapkan = readFileSync(new URL(`../expected/${nama}.txt`, import.meta.url), 'utf8')
      .replace(/\r\n/g, '\n')
      .replace(/\n$/, '')

    const hasil = compile(sumber)
    assert.equal(hasil.ok, true)
    assert.deepEqual(hasil.diagnostics.filter((d) => d.severity === 'error'), [])
    assert.equal(hasil.diagnostics.map(formatDiagnostic).join('\n'), diharapkan)
  })
}

test('expected: pos.json tetap 25/6/8/5 (jangan diubah tanpa bukti)', () => {
  const { model } = compile(readFileSync(new URL('../fixtures/pos.json', import.meta.url), 'utf8'))
  let tanpaTujuan = 0
  const jumlah = { wrapper: 0, stub: 0, todo: 0 }
  for (const k of model.classes) {
    for (const s of k.states) for (const e of s.events) if (e.to === null) tanpaTujuan += 1
    for (const o of k.operations) if (o.kategori !== 'body') jumlah[o.kategori] += 1
  }
  assert.equal(tanpaTujuan, 25)
  assert.deepEqual(jumlah, { wrapper: 6, stub: 8, todo: 5 })
})
