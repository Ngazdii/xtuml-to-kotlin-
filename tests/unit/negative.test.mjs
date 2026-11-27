// Tes negatif (spec §12): tiap tests/negative/*.json dibandingkan PERSIS dengan
// baris formatDiagnostic di *.expect.txt (G4).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { compile, formatDiagnostic } from '../../js/compiler/compile.js'

const DIR = new URL('../negative/', import.meta.url)
const kasus = readdirSync(DIR)
  .filter((nama) => nama.endsWith('.json'))
  .sort()

test('negatif: minimal 6 kasus pertama T1 tersedia', () => {
  assert.ok(kasus.length >= 6)
})

for (const berkas of kasus) {
  test(`negatif: ${berkas}`, () => {
    const sumber = readFileSync(new URL(berkas, DIR), 'utf8')
    const diharapkan = readFileSync(new URL(berkas.replace(/\.json$/, '.expect.txt'), DIR), 'utf8')
      .replace(/\r\n/g, '\n')
      .replace(/\n$/, '')

    const hasil = compile(sumber)
    assert.equal(hasil.ok, false, 'kasus negatif tidak boleh lolos')
    assert.equal(hasil.kotlin, null)
    // Spec §4: error V → hanya diagnostics; error O/T → diagram tetap dihasilkan.
    if (hasil.diagnostics.some((d) => d.code.startsWith('V'))) {
      assert.equal(hasil.diagrams, null)
    } else {
      assert.notEqual(hasil.diagrams, null)
      assert.ok(Array.isArray(hasil.diagrams.classDiagram.boxes))
      assert.ok(Array.isArray(hasil.diagrams.stateDiagrams))
    }
    assert.equal(hasil.diagnostics.map(formatDiagnostic).join('\n'), diharapkan)
  })
}
