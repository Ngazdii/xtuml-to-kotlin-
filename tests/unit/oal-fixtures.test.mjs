// Tes T2.5 — seluruh action/body tiga fixture harus ter-parse tanpa error O,
// dan satu AST (Transaction.state.Open) dikunci sebagai golden.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { compile } from '../../js/compiler/compile.js'

const EKSPEKTASI = {
  pos: { jumlahAst: 19, kunci: 'Transaction.state.Open' },
  vending_machine: { jumlahAst: 12, kunci: 'VendingMachine.state.CheckingStock' },
  tema_kelompok: { jumlahAst: 20, kunci: 'Order.state.Submitted' },
}

function fixture(nama) {
  return readFileSync(new URL(`../fixtures/${nama}.json`, import.meta.url), 'utf8')
}

function kodeO(hasil) {
  return hasil.diagnostics.filter((d) => d.code === 'O001' || d.code === 'O002')
}

// Semua node ber-`type` wajib punya pos (spec §6.3).
function periksaPos(node, jalur) {
  if (Array.isArray(node)) {
    node.forEach((isi, i) => periksaPos(isi, `${jalur}[${i}]`))
    return
  }
  if (node === null || typeof node !== 'object') return
  if (typeof node.type === 'string') {
    assert.ok(node.pos && typeof node.pos.line === 'number' && typeof node.pos.col === 'number',
      `${jalur} (${node.type}) tidak punya pos`)
  }
  for (const [kunci, isi] of Object.entries(node)) {
    if (kunci !== 'pos') periksaPos(isi, `${jalur}.${kunci}`)
  }
}

for (const [nama, ekspektasi] of Object.entries(EKSPEKTASI)) {
  test(`OAL ${nama}: semua action ter-parse, ${ekspektasi.jumlahAst} AST`, () => {
    const hasil = compile(fixture(nama))
    assert.equal(hasil.ok, true)
    assert.deepEqual(kodeO(hasil), [], 'tidak boleh ada O001/O002')
    assert.equal(Object.keys(hasil.asts).length, ekspektasi.jumlahAst)
    assert.ok(Array.isArray(hasil.asts[ekspektasi.kunci]))
    for (const [kunci, statements] of Object.entries(hasil.asts)) {
      assert.ok(Array.isArray(statements), `${kunci} harus array statement`)
      periksaPos(statements, kunci)
    }
  })
}

test('OAL golden: Transaction.state.Open identik dengan tests/golden/oal-transaction-open.json', () => {
  const hasil = compile(fixture('pos'))
  const aktual = JSON.stringify(hasil.asts['Transaction.state.Open'], null, 2)
  const berkas = new URL('../golden/oal-transaction-open.json', import.meta.url)

  if (process.env.UPDATE_GOLDEN === '1') {
    writeFileSync(berkas, `${aktual}\n`)
    return
  }
  const diharapkan = readFileSync(berkas, 'utf8').replace(/\r\n/g, '\n').replace(/\n$/, '')
  assert.equal(aktual, diharapkan)
})
