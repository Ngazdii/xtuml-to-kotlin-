// Tes writer.js: indentasi adalah fondasi gaya keluaran Kotlin (T0.3).
import test from 'node:test'
import assert from 'node:assert/strict'
import { Writer } from '../../js/compiler/kotlin/writer.js'

test('Writer: empat spasi per level indentasi', () => {
  const w = new Writer()
  w.line('class A {')
  w.indent((dalam) => {
    dalam.line('val x = 1')
    dalam.indent((lebih) => lebih.line('val y = 2'))
  })
  w.line('}')
  assert.equal(w.toString(), 'class A {\n    val x = 1\n        val y = 2\n}\n')
})

test('Writer: baris kosong tidak ikut terinden (tanpa spasi menggantung)', () => {
  const w = new Writer()
  w.indent((dalam) => dalam.blank())
  assert.equal(w.toString(), '\n')
})

test('Writer: level kembali ke awal meski callback melempar error', () => {
  const w = new Writer()
  assert.throws(() => w.indent(() => { throw new Error('sengaja') }), /sengaja/)
  w.line('setelah error')
  assert.equal(w.depth, 0)
  assert.equal(w.toString(), 'setelah error\n')
})

test('Writer: block menulis kurung buka, isi, dan kurung tutup', () => {
  const w = new Writer()
  w.block('fun main()', (dalam) => dalam.line('println("halo")'))
  assert.equal(w.toString(), 'fun main() {\n    println("halo")\n}\n')
})
