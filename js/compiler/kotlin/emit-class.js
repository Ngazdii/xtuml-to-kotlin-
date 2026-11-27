// emit-class.js — deklarasi class biasa (bukan data class), atribut + default
// (spec §3.3), properti navigasi dua arah (§8.4), init, delete(), companion
// instances (§8.3). Active class memakai kerangka dari emit-active.js.

import {
  ident, baseName, lowerFirst, isManyMult, kotlinTypeOf,
  eventTypeName, eventClassName, operationName,
} from './naming.js'
import { emitActivePrelude, emitActiveMembers } from './emit-active.js'
import { emitAction, captureAt } from './emit-oal.js'
import { kutipKotlin } from '../normalize.js'

// Hitung properti navigasi sekali untuk seluruh model, deterministik mengikuti
// urutan relasi di JSON. Nama bentrok dengan atribut/properti lain diberi
// akhiran id relasi (spec §8.4).
function hitungNavigasi(model) {
  const kelasByName = new Map(model.classes.map((k) => [k.name, k]))
  const dipakai = new Map(model.classes.map((k) => [k.name, new Set(k.attributes.map((a) => a.name))]))
  const hasil = new Map(model.classes.map((k) => [k.name, []]))
  const indeks = new Map() // "<class>|<relId>" → properti untuk T5

  for (const rel of model.relationships) {
    if (rel.skipped || rel.holder === null || rel.target === null) continue
    const pemegang = kelasByName.get(rel.holder)
    const target = kelasByName.get(rel.target)
    if (!pemegang || !target) continue

    const refAttr = pemegang.attributes.find((a) => a.relId === rel.id)
    const nameAttr = target.naming
    if (!refAttr || !nameAttr) continue

    // Pemegang → target: selalu satu referensi (atribut referential menyimpan
    // satu nilai naming), bertipe target nullable.
    const maju = namaUnik(lowerFirst(target.name), dipakai.get(pemegang.name), rel.id)
    dipakai.get(pemegang.name).add(maju)
    hasil.get(pemegang.name).push({
      name: maju,
      type: `${ident(target.name)}?`,
      body: `${ident(target.name)}.instances.firstOrNull { it.${ident(nameAttr.name)} == ${ident(refAttr.name)} }`,
    })
    indeks.set(`${pemegang.name}|${rel.id}`, {
      name: maju, many: false, toClass: target.name,
      refAttr: refAttr.name, nameAttr: nameAttr.name,
    })

    // Target → pemegang: satu atau daftar tergantung multiplisitas sisi pemegang.
    const banyak = isManyMult(rel.holderMult)
    const balik = namaUnik(lowerFirst(pemegang.name) + (banyak ? 's' : ''), dipakai.get(target.name), rel.id)
    dipakai.get(target.name).add(balik)
    hasil.get(target.name).push({
      name: balik,
      type: banyak ? `List<${ident(pemegang.name)}>` : `${ident(pemegang.name)}?`,
      body: banyak
        ? `${ident(pemegang.name)}.instances.filter { it.${ident(refAttr.name)} == ${ident(nameAttr.name)} }`
        : `${ident(pemegang.name)}.instances.firstOrNull { it.${ident(refAttr.name)} == ${ident(nameAttr.name)} }`,
    })
    indeks.set(`${target.name}|${rel.id}`, {
      name: balik, many: banyak, toClass: pemegang.name,
      refAttr: refAttr.name, nameAttr: nameAttr.name,
    })
  }

  return { props: hasil, indeks }
}

// Dipakai golden test T4 (bentuk lama) dan generator T5 (data lengkap).
export function buildNavigation(model) {
  return hitungNavigasi(model).props
}

export function buildNavigationIndex(model) {
  return hitungNavigasi(model).indeks
}

export function buildNavigationData(model) {
  return hitungNavigasi(model)
}

function namaUnik(dasar, dipakai, suffixRel) {
  const suffix = baseName(suffixRel)
  let nama = dasar
  if (dipakai.has(nama)) nama = `${dasar}${suffix}`
  let n = 2
  while (dipakai.has(nama)) {
    nama = `${dasar}${suffix}${n}`
    n += 1
  }
  return nama
}

export function emitClass(w, model, kelas, navProps, gen) {
  if (kelas.kind === 'active') emitActivePrelude(w, model, kelas)

  const header = kelas.kind === 'active'
    ? `class ${ident(kelas.name)} : XtActive`
    : `class ${ident(kelas.name)}`

  w.block(header, () => {
    emitAttributes(w, kelas)
    emitNavigation(w, navProps)
    if (kelas.kind === 'active') {
      emitActiveMembers(w, model, kelas, gen)
    } else {
      emitInit(w)
      w.blank()
    }
    emitOperations(w, model, kelas, gen)
    emitDelete(w)
    w.blank()
    emitCompanion(w, kelas)
  })
  w.blank()
}

function emitAttributes(w, kelas) {
  for (const attr of kelas.attributes) {
    w.line(`var ${ident(attr.name)}: ${attr.kotlinType} = ${attr.kotlinDefault}`)
  }
}

function emitNavigation(w, navProps) {
  for (const prop of navProps) {
    w.line(`val ${ident(prop.name)}: ${prop.type} get() = ${prop.body}`)
  }
}

function emitInit(w) {
  w.block('init', () => {
    w.line('instances.add(this)')
  })
}

function emitDelete(w) {
  w.line('// Menghapus instance dari daftar; referensi yang menunjuk instance ini menjadi menggantung.')
  w.block('fun delete()', () => {
    w.line('instances.remove(this)')
  })
}

function emitCompanion(w, kelas) {
  w.line(`companion object { val instances = mutableListOf<${ident(kelas.name)}>() }`)
}

// ---------- operasi (spec §8.5) ----------

function emitOperations(w, model, kelas, gen) {
  for (const op of kelas.operations) {
    if (op.kategori === 'body') emitBody(w, model, kelas, op, gen)
    else if (op.kategori === 'wrapper') emitWrapper(w, model, kelas, op)
    else if (op.kategori === 'stub') emitStub(w, model, kelas, op)
    else emitTodo(w, model, kelas, op)
    w.blank()
  }
}

function tandaTangan(model, kelas, op) {
  const params = op.params.map((p) => `${ident(p.name)}: ${kotlinTypeOf(model, p.type)}`).join(', ')
  const kembali = op.returnType === null ? '' : `: ${kotlinTypeOf(model, op.returnType)}`
  return `fun ${operationName(kelas, op.name)}(${params})${kembali}`
}

function emitBody(w, model, kelas, op, gen) {
  w.block(tandaTangan(model, kelas, op), () => {
    const kunci = `${kelas.name}.op.${op.name}`
    const statements = gen.asts[kunci] ?? []
    const meta = gen.actions[kunci] ?? { vars: [], hops: [], rcvdEvt: [] }
    const teks = captureAt(w, (sub) => {
      emitAction(statements, { kind: 'operation', kelas, state: null, operation: op, meta }, sub, gen)
    })
    gen.fragments.push({
      kind: 'operation', class: kelas.name, name: op.name,
      oal: op.body ?? '', kotlin: teks,
    })
  })
}

function emitWrapper(w, model, kelas, op) {
  // eventId adalah id event; kelas event Kotlin memakai event_name.
  const namaEvent = kelas.events.find((e) => e.id === op.eventId)?.name ?? op.name
  const args = op.params.map((p) => ident(p.name)).join(', ')
  const event = `${eventTypeName(kelas)}.${eventClassName(namaEvent)}`
  w.line(`${tandaTangan(model, kelas, op)} { dispatch(${event}(${args})) }`)
}

function emitStub(w, model, kelas, op) {
  const pesan = `[${kelas.name}.${op.name}] dipanggil (body tidak ada di model)`
  w.line(`${tandaTangan(model, kelas, op)} { println(${kutipKotlin(pesan)}) }`)
}

function emitTodo(w, model, kelas, op) {
  const pesan = `${kelas.name}.${op.name}: body tidak ada di model`
  w.line(`${tandaTangan(model, kelas, op)} { TODO(${kutipKotlin(pesan)}) }`)
}
