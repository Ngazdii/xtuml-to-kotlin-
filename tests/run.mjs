// run.mjs — menjalankan seluruh tes unit dengan test runner bawaan Node
// (node:test + node:assert; tanpa dependensi, R3). Perintah: node tests/run.mjs
import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const direktoriUnit = path.join(path.dirname(fileURLToPath(import.meta.url)), 'unit')

// Diurutkan alfabet supaya urutan eksekusi tes deterministik (D12).
const fileTes = readdirSync(direktoriUnit)
  .filter((nama) => nama.endsWith('.test.mjs'))
  .sort()
  .map((nama) => path.join(direktoriUnit, nama))

if (fileTes.length === 0) {
  console.error('tests/run.mjs: tidak ada file *.test.mjs di tests/unit/')
  process.exit(1)
}

// `node --test` mengatur exit code 1 bila ada tes gagal; kita warisi.
const hasil = spawnSync(process.execPath, ['--test', ...fileTes], { stdio: 'inherit' })
process.exit(hasil.status ?? 1)
