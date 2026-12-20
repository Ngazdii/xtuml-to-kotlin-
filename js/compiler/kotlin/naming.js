// naming.js — aturan penamaan dan tipe Kotlin yang dipakai semua emit-*.
//
// Semua identifier melewati `ident()`: karakter tidak sah disanitasi (V011)
// dan keyword keras Kotlin diberi backtick (W005). Tipe data JSON dipetakan
// ke tipe Kotlin, termasuk `inst_ref<X>` yang nama class-nya boleh KL/nama
// (D11) dan diselesaikan lewat indeks IR.

import { sanitizeIdentifier } from '../validate.js'

// Sama dengan daftar validate.js (spec §8.1): identifier ini wajib backtick.
const KEYWORD_KERAS = new Set([
  'as', 'break', 'class', 'continue', 'do', 'else', 'false', 'for', 'fun', 'if', 'in',
  'interface', 'is', 'null', 'object', 'package', 'return', 'super', 'this', 'throw',
  'true', 'try', 'typealias', 'typeof', 'val', 'var', 'when', 'while',
])

// Nama dasar tanpa backtick; dipakai saat menempel akhiran (State/Event/enter).
export function baseName(nama) {
  return sanitizeIdentifier(nama) ?? '_'
}

// Identifier Kotlin siap tulis.
export function ident(nama) {
  const dasar = baseName(nama)
  return KEYWORD_KERAS.has(dasar) ? `\`${dasar}\`` : dasar
}

export function upperFirst(nama) {
  const dasar = baseName(nama)
  return dasar.charAt(0).toUpperCase() + dasar.slice(1)
}

export function lowerFirst(nama) {
  const dasar = baseName(nama)
  return dasar.charAt(0).toLowerCase() + dasar.slice(1)
}

// Nama fungsi Kotlin untuk operasi. `getStock()` bentrok dengan getter JVM
// milik properti `stock` (platform declaration clash), jadi diberi akhiran
// `_op`; pemanggil OAL memakai helper yang sama supaya tetap konsisten.
export function operationName(kelas, operasi) {
  const nama = baseName(operasi)
  const bentrok = kelas.attributes.some((a) => {
    const h = upperFirst(a.name)
    return nama === `get${h}` || nama === `set${h}` || nama === `is${h}`
  })
  return ident(bentrok ? `${nama}_op` : nama)
}

// Nama turunan active class (spec §8.7). Disatukan dulu baru di-backtick.
export function eventTypeName(kelas) {
  return ident(`${baseName(kelas.name)}Event`)
}

export function stateEnumName(kelas) {
  return ident(`${baseName(kelas.name)}State`)
}

// Nama kelas event = event_name dengan huruf pertama kapital.
export function eventClassName(nama) {
  return ident(upperFirst(nama))
}

// Sisi pemegang banyak → properti navigasi balik berupa daftar (spec §8.4).
export function isManyMult(mult) {
  return mult === '1_star' || mult === '0_star' || mult === 'star'
}

const TIPE_SEDERHANA = {
  id: 'UUID',
  unique_id: 'UUID',
  string: 'String',
  integer: 'Int',
  real: 'Double',
  boolean: 'Boolean',
  datetime: 'Instant',
  timestamp: 'Instant',
  'string[]': 'MutableList<String>',
  'integer[]': 'MutableList<Int>',
}

// data_type JSON → tipe Kotlin. `inst_ref<X>` boleh menyebut KL atau nama.
export function kotlinTypeOf(model, dataType) {
  if (typeof dataType !== 'string') return 'Any?'
  const ref = /^inst_ref<(.+)>$/.exec(dataType)
  if (ref !== null) return `${ident(resolveClass(model, ref[1]))}?`
  const set = /^inst_ref_set<(.+)>$/.exec(dataType)
  if (set !== null) return `MutableList<${ident(resolveClass(model, set[1]))}>`
  if (TIPE_SEDERHANA[dataType]) return TIPE_SEDERHANA[dataType]
  if ((model?.enums ?? []).some((e) => e.name === dataType)) return ident(dataType)
  return 'Any?'
}

function resolveClass(model, nama) {
  const kunci = String(nama).toLowerCase()
  return model.indexes.byKl[kunci] ?? model.indexes.byName[kunci] ?? nama
}

// Nilai default untuk tipe hasil fungsi bridge (spec §8.6).
export function defaultForKotlinType(tipe, model = null) {
  if (tipe === null || tipe === undefined) return null
  const enumDef = (model?.enums ?? []).find((e) => e.name === tipe)
  if (enumDef && enumDef.values.length > 0) return `${ident(enumDef.name)}.${ident(enumDef.values[0])}`
  if (tipe === 'UUID') return 'UUID.randomUUID()'
  if (tipe === 'String') return '""'
  if (tipe === 'Int') return '0'
  if (tipe === 'Double') return '0.0'
  if (tipe === 'Boolean') return 'false'
  if (tipe === 'Instant') return 'Instant.EPOCH'
  if (tipe.startsWith('MutableList<')) return 'mutableListOf()'
  return 'null' // nullable class reference / Any?
}
