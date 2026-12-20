// gen-examples.mjs — menjalankan compile() pada tiap file di examples/ lalu
// menulis hasilnya ke out/<nama>.kt (dipakai golden test dan G3, T4.6).
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { compile, formatDiagnostic } from '../js/compiler/compile.js'

const AKAR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const DIR_CONTOH = path.join(AKAR, 'examples')
const DIR_OUT = path.join(AKAR, 'out')

mkdirSync(DIR_OUT, { recursive: true })

const berkas = readdirSync(DIR_CONTOH)
  .filter((nama) => nama.endsWith('.json') && nama !== 'index.json')
  .sort()

if (berkas.length === 0) {
  console.error('gen-examples: tidak ada examples/*.json')
  process.exit(1)
}

let gagal = 0
for (const namaBerkas of berkas) {
  const nama = namaBerkas.replace(/\.json$/, '')
  const hasil = compile(readFileSync(path.join(DIR_CONTOH, namaBerkas), 'utf8'))
  if (!hasil.ok || hasil.kotlin === null) {
    gagal += 1
    console.error(`[${nama}] GAGAL (${hasil.diagnostics.length} diagnostik)`)
    for (const d of hasil.diagnostics) console.error(`  ${formatDiagnostic(d)}`)
    continue
  }
  const tujuan = path.join(DIR_OUT, `${nama}.kt`)
  writeFileSync(tujuan, hasil.kotlin)
  console.log(`[${nama}] ${hasil.kotlin.split('\n').length} baris -> out/${nama}.kt`)
}

if (gagal > 0) {
  console.error(`gen-examples: ${gagal} contoh gagal digenerate`)
  process.exit(1)
}
