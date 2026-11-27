// check-kotlin.mjs — mengompilasi setiap out/*.kt dengan kotlinc (gate G3).
// Pengganti scripts/check-kotlin.sh (perintah manusia, T1).
// Bila kotlinc tidak tersedia: cetak MENUNGGU VERIFIKASI MANUSIA dan exit 0 (R10).
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const DIR_OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'out')

const berkas = readdirSync(DIR_OUT)
  .filter((nama) => nama.endsWith('.kt'))
  .sort()

if (berkas.length === 0) {
  console.log('Tidak ada out/*.kt. Jalankan `node scripts/gen-examples.mjs` dulu (T4.6).')
  process.exit(0)
}

const versi = jalankanKotlinc(['-version'])
if (versi.status !== 0) {
  console.log('MENUNGGU VERIFIKASI MANUSIA: `kotlinc` tidak ditemukan atau gagal dijalankan.')
  console.log('Tempel isi out/*.kt ke play.kotlinlang.org, jalankan, lalu laporkan hasilnya.')
  process.exit(0)
}

const dirKerja = mkdtempSync(path.join(tmpdir(), 'xtuml-kotlin-'))
let gagal = 0
try {
  for (const nama of berkas) {
    if (!kompilasi(nama, dirKerja)) gagal += 1
  }
} finally {
  rmSync(dirKerja, { recursive: true, force: true })
}

console.log(`${berkas.length - gagal}/${berkas.length} berkas terkompilasi.`)
process.exit(gagal === 0 ? 0 : 1)

function kompilasi(nama, dirKerja) {
  const sumber = path.join(DIR_OUT, nama)
  const jar = path.join(dirKerja, nama.replace(/\.kt$/, '.jar'))
  const hasil = jalankanKotlinc([sumber, '-include-runtime', '-d', jar])
  if (hasil.status === 0) {
    console.log(`PASS ${nama}`)
    return true
  }
  console.log(`FAIL ${nama}`)
  console.log((hasil.stderr || hasil.stdout || '').trim())
  return false
}

// Di Windows, kotlinc adalah kotlinc.bat sehingga harus dijalankan lewat cmd.exe
// (Node tidak bisa mengeksekusi .bat langsung). Argumen dikutip bila ber-spasi.
function jalankanKotlinc(args) {
  if (process.platform === 'win32') {
    const baris = ['kotlinc', ...args.map(kutip)].join(' ')
    return spawnSync(process.env.ComSpec ?? 'cmd.exe', ['/d', '/s', '/c', baris], {
      encoding: 'utf8',
      windowsVerbatimArguments: true, // biarkan cmd.exe yang menafsirkan kutip
    })
  }
  return spawnSync('kotlinc', args, { encoding: 'utf8' })
}

function kutip(arg) {
  return /[\s"]/.test(arg) ? `"${arg.replace(/"/g, '\\"')}"` : arg
}
