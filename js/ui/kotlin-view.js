// kotlin-view.js — tab Kotlin: highlight sederhana buatan sendiri, Salin, Unduh.
// Setiap potongan teks masuk lewat textNode/textContent; tanpa HTML mentah.

const POLA = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(?:package|import|class|object|interface|data|enum|sealed|fun|val|var|private|public|internal|protected|override|open|abstract|when|if|else|for|while|do|return|is|as|in|true|false|null|this|super|throw|try|catch|finally|companion|init|by|lateinit|const|suspend|inline|constructor|get|set)\b|\b\d+(?:\.\d+)?\b)/g

function elemen(tag, kelas, teks) {
  const node = document.createElement(tag)
  if (kelas) node.className = kelas
  if (teks !== undefined) node.textContent = String(teks)
  return node
}

function kelasToken(teks) {
  if (teks.startsWith('//') || teks.startsWith('/*')) return 'token-comment'
  if (teks.startsWith('"') || teks.startsWith("'")) return 'token-string'
  if (/^\d/.test(teks)) return 'token-number'
  return 'token-keyword'
}

export function isiTersorot(pre, kode) {
  pre.replaceChildren()
  POLA.lastIndex = 0
  let indeks = 0
  for (const cocok of kode.matchAll(POLA)) {
    if (cocok.index > indeks) pre.appendChild(document.createTextNode(kode.slice(indeks, cocok.index)))
    pre.appendChild(elemen('span', kelasToken(cocok[0]), cocok[0]))
    indeks = cocok.index + cocok[0].length
  }
  if (indeks < kode.length) pre.appendChild(document.createTextNode(kode.slice(indeks)))
}

function namaBerkas(nama) {
  const dasar = String(nama ?? 'hasil')
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
  return `${dasar || 'hasil'}.kt`
}

export function renderKotlin(container, kotlin, options = {}) {
  if (!container) throw new Error('kontainer Kotlin tidak ditemukan')
  container.replaceChildren()

  if (typeof kotlin !== 'string' || kotlin.length === 0) {
    container.appendChild(elemen('p', 'empty', options.pesan ?? 'Kotlin tidak tersedia untuk kompilasi ini.'))
    return {}
  }

  const toolbar = elemen('div', 'kot-toolbar')
  const salin = elemen('button', 'tombol', 'Salin')
  salin.type = 'button'
  const unduh = elemen('button', 'tombol', 'Unduh .kt')
  unduh.type = 'button'
  const keterangan = elemen('span', 'penanda', '')
  toolbar.append(salin, unduh, keterangan)
  container.appendChild(toolbar)

  const pre = elemen('pre', 'kode')
  isiTersorot(pre, kotlin)
  container.appendChild(pre)

  salin.addEventListener('click', async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(kotlin)
      } else {
        const bantu = document.createElement('textarea')
        bantu.value = kotlin
        bantu.setAttribute('readonly', '')
        bantu.style.position = 'fixed'
        bantu.style.opacity = '0'
        document.body.appendChild(bantu)
        bantu.select()
        const berhasil = document.execCommand('copy')
        bantu.remove()
        if (!berhasil) throw new Error('perintah salin ditolak browser')
      }
      keterangan.textContent = 'Tersalin.'
    } catch (err) {
      keterangan.textContent = `Gagal menyalin: ${err.message}`
    }
  })

  unduh.addEventListener('click', () => {
    try {
      const blob = new Blob([kotlin], { type: 'text/plain;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const taut = document.createElement('a')
      taut.href = url
      taut.download = namaBerkas(options.nama)
      document.body.appendChild(taut)
      taut.click()
      taut.remove()
      URL.revokeObjectURL(url)
      keterangan.textContent = `Mengunduh ${taut.download}.`
    } catch (err) {
      keterangan.textContent = `Gagal mengunduh: ${err.message}`
    }
  })

  return { salin, unduh, pre, keterangan }
}

export default renderKotlin
