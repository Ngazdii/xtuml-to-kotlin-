// emit-main.js — `fun main()` (spec §8.9). Tanpa `demo`: satu instance tiap
// active class + state-nya. Dengan `demo`: jalankan operasi create/set/relate/
// note/send/run dari JSON supaya jejak transisi tercetak oleh `handle`.

import { ident, lowerFirst, eventTypeName, eventClassName, operationName } from './naming.js'
import { kutipKotlin } from '../normalize.js'

export function emitMain(w, model) {
  w.block('fun main()', () => {
    if (Array.isArray(model.demo) && model.demo.length > 0) {
      emitDemo(w, model, model.demo)
      return
    }
    const aktif = model.classes.filter((k) => k.kind === 'active')
    if (aktif.length === 0) {
      w.line('// tidak ada active class')
      return
    }
    for (const kelas of aktif) {
      const variabel = ident(lowerFirst(kelas.name))
      w.line(`val ${variabel} = ${ident(kelas.name)}()`)
      w.line(`println(${kutipKotlin(`${kelas.name}: `)} + ${variabel}.currentState)`)
    }
  })
}

function emitDemo(w, model, operasi) {
  const vars = new Map() // nama variabel Kotlin → class IR
  for (const op of operasi) {
    if (op.op === 'note') {
      w.line(`println(${kutipKotlin(`--- ${op.text} ---`)})`)
    } else if (op.op === 'create') {
      emitCreate(w, model, op, vars)
    } else if (op.op === 'relate') {
      emitRelate(w, model, op, vars)
    } else if (op.op === 'invoke') {
      emitInvoke(w, model, op, vars)
    } else if (op.op === 'send') {
      emitSend(w, model, op, vars)
    } else if (op.op === 'run') {
      w.line('Engine.run()')
    }
  }
}

function emitCreate(w, model, op, vars) {
  const kelas = resolveClass(model, op.class)
  if (kelas === null) return // V010 sudah menolak model seperti ini
  const variabel = ident(op.var)
  w.line(`val ${variabel} = ${ident(kelas.name)}()`)
  vars.set(variabel, kelas)
  for (const [nama, nilai] of Object.entries(op.set ?? {})) {
    const atribut = kelas.attributes.find((a) => a.name === nama)
    if (atribut === null || atribut === undefined) continue
    w.line(`${variabel}.${ident(nama)} = ${nilaiKotlin(model, nilai, atribut.dataType)}`)
  }
}

function emitRelate(w, model, op, vars) {
  const rel = model.relationships.find((r) => r.id === op.rel)
  if (rel === null || rel === undefined) return
  const a = vars.get(ident(op.a))
  const b = vars.get(ident(op.b))
  if (!a || !b) return

  if (rel.type === 'generalization') {
    const superName = rel.superclass
    const subs = rel.subclasses ?? []
    const superVar = a.name === superName ? ident(op.a) : (b.name === superName ? ident(op.b) : null)
    const subVar = subs.includes(a.name) ? ident(op.a) : (subs.includes(b.name) ? ident(op.b) : null)
    const superclass = model.classes.find((k) => k.name === superName)
    const subclass = subs.includes(a.name) ? a : (subs.includes(b.name) ? b : null)
    const refAttr = subclass?.attributes.find((x) => x.relId === rel.id)
    const nameAttr = superclass?.naming
    if (!superVar || !subVar || !refAttr || !nameAttr) return
    w.line(`${subVar}.${ident(refAttr.name)} = ${superVar}.${ident(nameAttr.name)}`)
    return
  }

  if (rel.holder === null) return
  const holderVar = a.name === rel.holder ? ident(op.a) : ident(op.b)
  const targetVar = a.name === rel.holder ? ident(op.b) : ident(op.a)
  const holder = model.classes.find((k) => k.name === rel.holder)
  const target = model.classes.find((k) => k.name === rel.target)
  const refAttr = holder?.attributes.find((x) => x.relId === rel.id)
  const nameAttr = target?.naming
  if (!refAttr || !nameAttr) return
  w.line(`${holderVar}.${ident(refAttr.name)} = ${targetVar}.${ident(nameAttr.name)}`)
}

function emitInvoke(w, model, op, vars) {
  const kelas = vars.get(ident(op.target))
  if (kelas === null || kelas === undefined) return
  const operasi = kelas.operations.find((o) => o.name === op.operation)
  if (operasi === undefined) return
  const args = op.args ?? {}
  const teks = operasi.params.map((p) => {
    const nilai = args[p.name]
    const isi = isObject(nilai) && typeof nilai.ref === 'string'
      ? refText(nilai.ref)
      : nilaiKotlin(model, nilai, p.type)
    return `${ident(p.name)} = ${isi}`
  }).join(', ')
  w.line(`${ident(op.target)}.${operationName(kelas, op.operation)}(${teks})`)
}

function refText(ref) {
  const bagian = String(ref).split('.')
  if (bagian.length !== 2) return ident(String(ref))
  return `${ident(bagian[0])}.${ident(bagian[1])}`
}

function isObject(nilai) {
  return typeof nilai === 'object' && nilai !== null && !Array.isArray(nilai)
}

function emitSend(w, model, op, vars) {
  const kelas = vars.get(ident(op.target))
  if (kelas === null || kelas === undefined) return
  const event = kelas.events.find((e) => e.name === op.event)
  if (event === undefined) return
  const args = event.params.map((p) => `${ident(p.name)} = ${nilaiKotlin(model, op.args?.[p.name], p.type)}`).join(', ')
  const pesan = `${eventTypeName(kelas)}.${eventClassName(event.name)}(${args})`
  w.line(`Engine.post(${ident(op.target)}, ${pesan}, false)`)
}

function resolveClass(model, nama) {
  const kunci = String(nama).toLowerCase()
  const kanonik = model.indexes.byKl[kunci] ?? model.indexes.byName[kunci]
  return model.classes.find((k) => k.name === kanonik) ?? null
}

// Literal demo JSON → literal Kotlin. Tipe datang dari model (R12: tidak menebak).
function nilaiKotlin(model, nilai, tipe) {
  if (typeof nilai === 'string' && nilai.includes('::')) {
    const bagian = nilai.split('::')
    if (bagian.length === 2) return `${ident(bagian[0])}.${ident(bagian[1])}`
  }
  if ((model?.enums ?? []).some((e) => e.name === tipe)) {
    const enumDef = model.enums.find((e) => e.name === tipe)
    if (enumDef && typeof nilai === 'string' && enumDef.values.includes(nilai)) {
      return `${ident(enumDef.name)}.${ident(nilai)}`
    }
  }
  if (tipe === 'string' || tipe.startsWith('inst_ref<')) return kutipKotlin(String(nilai))
  if (tipe === 'real') return realText(nilai)
  if (tipe === 'boolean') return nilai ? 'true' : 'false'
  if (tipe === 'id' || tipe === 'unique_id') return `UUID.fromString(${kutipKotlin(String(nilai))})`
  if (tipe === 'datetime' || tipe === 'timestamp') return `Instant.parse(${kutipKotlin(String(nilai))})`
  if (tipe === 'string[]' || tipe === 'integer[]') {
    const isi = Array.isArray(nilai) ? nilai.map((v) => nilaiKotlin(model, v, tipe === 'string[]' ? 'string' : 'integer')).join(', ') : ''
    return `mutableListOf(${isi})`
  }
  return String(nilai)
}

function realText(nilai) {
  const angka = Number(nilai)
  return Number.isInteger(angka) ? `${angka}.0` : String(angka)
}
