// lexer.js — lexer OAL tulisan tangan (spec §6.1). Loop per karakter, tanpa
// library dan tanpa regex (perintah manusia). Token membawa line/col relatif
// terhadap teks action; O002 untuk karakter ilegal dan string/komentar tak
// tertutup. Satuan waktu sengaja tetap IDENT: parser yang menafsirkannya secara
// kontekstual setelah INT (mis. "8 hours").
import { makeDiagnostic } from '../diagnostics.js'

export const KEYWORDS = new Set([
  'assign', 'create', 'object', 'instance', 'of', 'delete', 'select',
  'any', 'one', 'many', 'from', 'instances', 'related', 'by', 'where',
  'relate', 'to', 'unrelate', 'across', 'generate', 'if', 'elif', 'else',
  'end', 'for', 'each', 'in', 'return', 'and', 'or', 'not', 'true',
  'false', 'empty', 'not_empty', 'cardinality', 'CurrentTime',
])

const SATU_KARAKTER = '()[],;.:=<>+-*/%'

export function tokenize(source) {
  const tokens = []
  const diagnostics = []
  let i = 0
  let line = 1
  let col = 1

  while (i < source.length) {
    const c = source[i]

    if (c === ' ' || c === '\t' || c === '\r' || c === '\n') {
      maju()
      continue
    }

    const awal = i
    const awalLine = line
    const awalCol = col

    // Komentar baris: // ... sampai akhir baris.
    if (c === '/' && source[i + 1] === '/') {
      while (i < source.length && source[i] !== '\n') maju()
      continue
    }

    // Komentar blok: /* ... */ (tidak bersarang).
    if (c === '/' && source[i + 1] === '*') {
      maju()
      maju()
      let tertutup = false
      while (i < source.length) {
        if (source[i] === '*' && source[i + 1] === '/') {
          maju()
          maju()
          tertutup = true
          break
        }
        maju()
      }
      if (!tertutup) {
        diagnostics.push(o002('komentar /* ... */ tidak tertutup', awalLine, awalCol))
        return selesai()
      }
      continue
    }

    // String: kutip ganda, escape \" \\ \n.
    if (c === '"') {
      const hasil = bacaString()
      if (hasil === null) {
        diagnostics.push(o002('string tidak tertutup', awalLine, awalCol))
        return selesai()
      }
      tokens.push(token('STRING', hasil, awal, awalLine, awalCol))
      continue
    }

    if (isDigit(c)) {
      while (isDigit(source[i])) maju()
      let jenis = 'INT'
      if (source[i] === '.' && isDigit(source[i + 1])) {
        jenis = 'REAL'
        maju()
        while (isDigit(source[i])) maju()
      }
      tokens.push(token(jenis, source.slice(awal, i), awal, awalLine, awalCol))
      continue
    }

    if (isIdentStart(c)) {
      while (isIdentPart(source[i])) maju()
      const teks = source.slice(awal, i)
      tokens.push(token(KEYWORDS.has(teks) ? 'KEYWORD' : 'IDENT', teks, awal, awalLine, awalCol))
      continue
    }

    const simbol = bacaSimbol()
    if (simbol !== null) {
      tokens.push(token('SYMBOL', simbol, awal, awalLine, awalCol))
      continue
    }

    diagnostics.push(o002(`karakter ilegal ${JSON.stringify(c)}`, awalLine, awalCol))
    return selesai()
  }

  tokens.push({ type: 'EOF', value: '', line, col, start: i, end: i })
  return { tokens, diagnostics }

  // ---------- penutup ----------

  function maju() {
    const c = source[i]
    i += 1
    if (c === '\n') {
      line += 1
      col = 1
    } else {
      col += 1
    }
  }

  function token(type, value, start, startLine, startCol) {
    return { type, value, line: startLine, col: startCol, start, end: i }
  }

  function o002(message, atLine, atCol) {
    return makeDiagnostic('error', 'O002', message, { line: atLine, col: atCol })
  }

  // String tak tertutup: berhenti di akhir baris/teks agar tidak menelan sisa
  // action. Mengembalikan isi string (escape sudah diterjemahkan) atau null.
  function bacaString() {
    maju() // kutip pembuka
    let isi = ''
    while (i < source.length) {
      const ch = source[i]
      if (ch === '"') {
        maju()
        return isi
      }
      if (ch === '\n') return null
      if (ch === '\\') {
        maju()
        if (i >= source.length) return null
        const esc = source[i]
        maju()
        if (esc === 'n') isi += '\n'
        else if (esc === '"') isi += '"'
        else if (esc === '\\') isi += '\\'
        else isi += esc // escape lain: pakai karakternya apa adanya
        continue
      }
      isi += ch
      maju()
    }
    return null
  }

  // Simbol terpanjang lebih dulu: -> :: == != <= >=, lalu satu karakter.
  function bacaSimbol() {
    const dua = source[i] + (source[i + 1] ?? '')
    if (dua === '->' || dua === '::' || dua === '==' || dua === '!=' || dua === '<=' || dua === '>=') {
      maju()
      maju()
      return dua
    }
    const c = source[i]
    if (SATU_KARAKTER.includes(c)) {
      maju()
      return c
    }
    return null
  }

  function selesai() {
    tokens.push({ type: 'EOF', value: '', line, col, start: i, end: i })
    return { tokens, diagnostics }
  }
}

function isDigit(c) {
  return c !== undefined && c >= '0' && c <= '9'
}

function isIdentStart(c) {
  return c !== undefined && ((c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || c === '_')
}

function isIdentPart(c) {
  return isIdentStart(c) || isDigit(c)
}
