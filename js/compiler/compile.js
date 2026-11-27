// compile.js — API publik kompiler (spec §4): compile(sourceText) dan
// formatDiagnostic(d).
//
// Pipeline: JSON.parse (V001) → validate (V002–V011, W004/W005) →
// normalize (IR + W001/W002/W006/W007) → parser OAL → checker → generator.
// Diagram dibangun sebagai data murni dari IR (T6); UI T7 yang merender elemen vektor.

import { formatDiagnostic, makeDiagnostic } from './diagnostics.js'
import { validate } from './validate.js'
import { normalize } from './normalize.js'
import { parseOAL } from './oal/parser.js'
import { checkProgram } from './sema/checker.js'
import { generateKotlin } from './kotlin/emit-program.js'
import { buildClassModel } from './diagram/class-model.js'
import { buildStateModels } from './diagram/state-model.js'

export { formatDiagnostic }

export function compile(sourceText) {
  const kosong = {
    ok: false,
    diagnostics: [],
    model: null,
    kotlin: null,
    fragments: [],
    asts: {},
    diagrams: null,
  }

  let json
  try {
    json = JSON.parse(sourceText)
  } catch (err) {
    // V001: sertakan posisi dari pesan engine (spec §5).
    return { ...kosong, diagnostics: [diagnosticV001(sourceText, err)] }
  }

  const valid = validate(json)
  if (!valid.structureOk) {
    // Error struktur/model (V) → hanya diagnostics, tanpa IR/Kotlin/diagram.
    return { ...kosong, diagnostics: valid.diagnostics }
  }

  const normal = normalize(json)
  const diagnostics = [...valid.diagnostics, ...normal.diagnostics]
  // Spec §4: error OAL (O/T) tetap menghasilkan diagram; hanya Kotlin yang batal.
  const diagrams = {
    classDiagram: buildClassModel(normal.model),
    stateDiagrams: buildStateModels(normal.model),
  }
  const asts = {}
  for (const k of normal.model.classes) {
    for (const s of k.states) {
      const kunci = `${k.name}.state.${s.name}`
      const hasil = parseOAL(s.action)
      if (hasil.diagnostics.length > 0) {
        diagnostics.push(...denganKonteks(hasil.diagnostics, { class: k.name, state: s.name }))
      } else {
        asts[kunci] = hasil.ast.statements
      }
    }
    for (const o of k.operations) {
      if (o.body === null) continue // wrapper/stub/TODO tidak punya OAL
      const kunci = `${k.name}.op.${o.name}`
      const hasil = parseOAL(o.body)
      if (hasil.diagnostics.length > 0) {
        diagnostics.push(...denganKonteks(hasil.diagnostics, { class: k.name, operation: o.name }))
      } else {
        asts[kunci] = hasil.ast.statements
      }
    }
  }

  const check = checkProgram(normal.model, asts)
  diagnostics.push(...check.diagnostics)

  const ok = !diagnostics.some((d) => d.severity === 'error')
  let kotlin = null
  let fragments = []
  if (ok) {
    const hasil = generateKotlin(normal.model, asts, check.actions, diagnostics)
    kotlin = hasil.kotlin
    fragments = hasil.fragments
  }

  return {
    ...kosong,
    ok,
    diagnostics,
    model: normal.model,
    kotlin,
    fragments,
    asts,
    diagrams,
  }
}

// O001/O002 lahir tanpa konteks class/state/op; tambahkan di sini supaya
// formatDiagnostic menghasilkan 'Transaction.state.Open 3:8' (spec §6.2).
function denganKonteks(diagnostics, konteks) {
  return diagnostics.map((d) => ({ ...d, where: { ...konteks, ...d.where } }))
}

// Pesan JSON.parse V8 kadang memuat "line L column C", kadang "position N",
// kadang tidak ada posisi sama sekali ("Unexpected end of JSON input").
// Fallback terakhir untuk JSON terpotong: posisi = akhir teks.
function diagnosticV001(teks, err) {
  return makeDiagnostic('error', 'V001', `bukan JSON valid: ${err.message}`, posisiDariPesan(teks, err.message))
}

function posisiDariPesan(teks, pesan) {
  const adaBaris = pesan.match(/line (\d+) column (\d+)/)
  if (adaBaris) return { line: Number(adaBaris[1]), col: Number(adaBaris[2]) }

  const adaOffset = pesan.match(/position (\d+)/)
  if (adaOffset) return hitungBarisKolom(teks, Number(adaOffset[1]))

  if (pesan.includes('Unexpected end of JSON input')) return hitungBarisKolom(teks, teks.length)
  return {} // lokasi tidak diketahui; pesan engine tetap ikut tercetak
}

function hitungBarisKolom(teks, offset) {
  const sebelum = teks.slice(0, offset)
  const baris = sebelum.split('\n')
  return { line: baris.length, col: baris[baris.length - 1].length + 1 }
}
