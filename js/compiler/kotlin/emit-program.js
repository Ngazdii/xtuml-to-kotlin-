// emit-program.js — orkestrator generator Kotlin (urutan spec §8.1):
// header → import yang dipakai → runtime → objek bridge → class (JSON order)
// → fun main(). `gen` membawa AST, meta checker, navIndex, dan diagnostics T5.

import { Writer } from './writer.js'
import { ident } from './naming.js'
import { writeRuntime } from './runtime.js'
import { emitClass, buildNavigationData } from './emit-class.js'
import { collectBridges, emitBridges } from './emit-bridge.js'
import { emitMain } from './emit-main.js'

export function generateKotlin(model, asts, actions = {}, diagnostics = []) {
  // Badan program ditulis dulu supaya import bisa dipilih dari pemakaian nyata.
  const isi = new Writer()
  writeRuntime(isi)
  isi.blank()

  emitBridges(isi, collectBridges(model, asts), model)

  for (const enumDef of model.enums ?? []) {
    isi.line(`enum class ${ident(enumDef.name)} { ${enumDef.values.map((v) => ident(v)).join(', ')} }`)
    isi.blank()
  }

  const { props: navigasi, indeks: navIndex } = buildNavigationData(model)
  const gen = { model, asts, actions, navIndex, diagnostics, fragments: [] }
  for (const kelas of model.classes) {
    if (kelas.kind === 'external') continue
    emitClass(isi, model, kelas, navigasi.get(kelas.name) ?? [], gen)
  }

  emitMain(isi, model)

  const badan = isi.toString()
  const imports = []
  if (/\bDuration\b/.test(badan)) imports.push('import java.time.Duration')
  if (/\bInstant\b/.test(badan)) imports.push('import java.time.Instant')
  if (/\bUUID\b/.test(badan)) imports.push('import java.util.UUID')

  const w = new Writer()
  w.line(`// ${satuBaris(model.subsystem.name)} — hasil generate xtUML -> Kotlin.`)
  w.line('// JANGAN DIEDIT: berkas ini dihasilkan otomatis oleh compiler.')
  if (imports.length > 0) {
    w.blank()
    for (const imp of imports) w.line(imp)
  }
  w.blank()
  w.lines.push(...isi.lines)

  return { kotlin: w.toString(), fragments: gen.fragments }
}

function satuBaris(teks) {
  return String(teks ?? '').replace(/\r?\n/g, ' ')
}
