// serve.mjs — server statis kecil tanpa dependensi.
// Kenapa perlu: aplikasi memakai ES modules, dan browser menolak modules dari
// file:// (D1), jadi halaman disajikan lewat HTTP lokal.
// Perintah: node scripts/serve.mjs   (alternatif: python3 -m http.server 8000)
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const AKAR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PORT = Number(process.env.PORT ?? 8000)

// MIME minimal yang dipakai proyek ini saja.
const TIPE = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.md': 'text/markdown; charset=utf-8',
  '.kt': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
}

createServer((req, res) => {
  serveFile(req, res).catch((err) => {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end(`Gagal membaca berkas: ${err.message}`)
  })
}).listen(PORT, () => {
  console.log(`Server statis berjalan di http://localhost:${PORT}`)
})

async function serveFile(req, res) {
  const relatif = pathFromUrl(req.url)
  if (relatif === null) {
    return send(res, 403, 'Permintaan di luar direktori proyek')
  }
  const berkas = path.join(AKAR, relatif)
  if (!isInsideProject(berkas)) {
    return send(res, 403, 'Permintaan di luar direktori proyek')
  }
  try {
    const info = await stat(berkas)
    if (!info.isFile()) return send(res, 404, 'Bukan berkas')
    const isi = await readFile(berkas)
    res.writeHead(200, { 'Content-Type': TIPE[path.extname(berkas)] ?? 'application/octet-stream' })
    res.end(isi)
  } catch {
    return send(res, 404, 'Berkas tidak ditemukan')
  }
}

// URL → path relatif terhadap proyek; null = mencoba keluar dari proyek.
function pathFromUrl(url) {
  const pathname = decodeURIComponent(new URL(url, 'http://localhost').pathname)
  const tanpaRoot = (pathname === '/' ? '/index.html' : pathname).replace(/^\/+/, '')
  return tanpaRoot.includes('..') ? null : tanpaRoot
}

function isInsideProject(berkas) {
  const relatif = path.relative(AKAR, berkas)
  return relatif !== '' && !relatif.startsWith('..') && !path.isAbsolute(relatif)
}

function send(res, kode, teks) {
  res.writeHead(kode, { 'Content-Type': 'text/plain; charset=utf-8' })
  res.end(teks)
}
