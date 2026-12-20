// types.js — representasi tipe semantic dan aturan kompatibilitas (spec §7).
//
// Tipe direpresentasikan sebagai string sederhana supaya mudah dicetak,
// dibandingkan, dan diuji:
//   integer | real | string | boolean | datetime | duration | id | string[]
//   ref<Nama> | set<Nama> | void | unknown
//
// `unknown` berarti "belum/tidak bisa diketahui" (R12: jangan menebak). Ia
// sengaja kompatibel dengan tipe apa pun agar satu kesalahan tidak memicu
// deretan kesalahan palsu di ekspresi berikutnya.

export const UNKNOWN = 'unknown'
export const VOID = 'void'

export function ref(nama) {
  return `ref<${nama}>`
}

export function set(nama) {
  return `set<${nama}>`
}

export function isRef(tipe) {
  return typeof tipe === 'string' && tipe.startsWith('ref<') && tipe.endsWith('>')
}

export function isSet(tipe) {
  return typeof tipe === 'string' && tipe.startsWith('set<') && tipe.endsWith('>')
}

export function refClass(tipe) {
  return isRef(tipe) ? tipe.slice(4, -1) : null
}

export function setClass(tipe) {
  return isSet(tipe) ? tipe.slice(4, -1) : null
}

export function isUnknown(tipe) {
  return tipe === UNKNOWN
}

export function isNumeric(tipe) {
  return tipe === 'integer' || tipe === 'real'
}

export function isBoolean(tipe) {
  return tipe === 'boolean'
}

// data_type JSON → tipe semantic. `inst_ref<X>` menjadi ref<X> apa adanya;
// checker yang menormalkan nama class (KL/nama) lewat indeks model. Tipe di
// luar daftar spec (mis. integer[]) sengaja menjadi unknown (R12).
export function fromDataType(dataType) {
  if (typeof dataType !== 'string') return UNKNOWN
  if (dataType.startsWith('inst_ref_set<') && dataType.endsWith('>')) {
    return set(dataType.slice('inst_ref_set<'.length, -1))
  }
  if (dataType.startsWith('inst_ref<') && dataType.endsWith('>')) {
    return ref(dataType.slice('inst_ref<'.length, -1))
  }
  if (dataType === 'unique_id') return 'id'
  if (dataType === 'timestamp') return 'datetime'
  const dikenal = new Set(['id', 'string', 'integer', 'real', 'boolean', 'datetime', 'string[]'])
  return dikenal.has(dataType) ? dataType : UNKNOWN
}

export function enumType(nama) {
  return `enum:${nama}`
}

export function isEnum(tipe) {
  return typeof tipe === 'string' && tipe.startsWith('enum:')
}

export function enumName(tipe) {
  return isEnum(tipe) ? tipe.slice(5) : null
}

// Kompatibilitas assignment: nilai `source` boleh dimasukkan ke `target`.
// integer → real boleh; id/string tidak saling; unknown selalu boleh.
export function compatible(target, source) {
  if (target === UNKNOWN || source === UNKNOWN) return true
  if (target === source) return true
  if (target === 'real' && source === 'integer') return true
  return false
}

// Tipe hasil operasi biner, atau null bila tidak kompatibel.
export function binaryResult(op, kiri, kanan) {
  if (op === 'and' || op === 'or') {
    if (kiri === UNKNOWN || kanan === UNKNOWN) return 'boolean'
    return isBoolean(kiri) && isBoolean(kanan) ? 'boolean' : null
  }

  if (op === '==' || op === '!=') {
    if (kiri === UNKNOWN || kanan === UNKNOWN) return 'boolean'
    return compatible(kiri, kanan) || compatible(kanan, kiri) ? 'boolean' : null
  }

  if (op === '<' || op === '>' || op === '<=' || op === '>=') {
    if (kiri === UNKNOWN || kanan === UNKNOWN) return 'boolean'
    if (isNumeric(kiri) && isNumeric(kanan)) return 'boolean'
    if (kiri === 'datetime' && kanan === 'datetime') return 'boolean'
    if (kiri === 'string' && kanan === 'string') return 'boolean'
    return null
  }

  if (op === '+') {
    if (kiri === UNKNOWN || kanan === UNKNOWN) return UNKNOWN
    // Spec §7: '+' dengan salah satu sisi string menghasilkan string.
    if (kiri === 'string' || kanan === 'string') return 'string'
    if (isNumeric(kiri) && isNumeric(kanan)) return gabungNumerik(kiri, kanan)
    if (kiri === 'datetime' && kanan === 'duration') return 'datetime'
    if (kiri === 'duration' && kanan === 'datetime') return 'datetime'
    return null
  }

  if (op === '-') {
    if (kiri === UNKNOWN || kanan === UNKNOWN) return UNKNOWN
    if (isNumeric(kiri) && isNumeric(kanan)) return gabungNumerik(kiri, kanan)
    if (kiri === 'datetime' && kanan === 'duration') return 'datetime'
    return null
  }

  if (op === '*' || op === '/' || op === '%') {
    if (kiri === UNKNOWN || kanan === UNKNOWN) return UNKNOWN
    if (isNumeric(kiri) && isNumeric(kanan)) return gabungNumerik(kiri, kanan)
    return null
  }

  return null
}

export function unaryResult(op, operand) {
  if (op === 'not') {
    if (operand === UNKNOWN) return 'boolean'
    return isBoolean(operand) ? 'boolean' : null
  }
  if (op === '-') {
    if (operand === UNKNOWN) return UNKNOWN
    return isNumeric(operand) ? operand : null
  }
  return null
}

function gabungNumerik(a, b) {
  return a === 'real' || b === 'real' ? 'real' : 'integer'
}

// Tipe semantic → tipe Kotlin (dipakai T5 untuk hoisting). `unknown` menjadi
// Any? supaya generator tetap bisa menulis deklarasi tanpa menebak.
export function kotlinType(tipe) {
  if (isRef(tipe)) return `${refClass(tipe)}?`
  if (isSet(tipe)) return `MutableList<${setClass(tipe)}>`
  if (isEnum(tipe)) return enumName(tipe)
  const peta = {
    integer: 'Int',
    real: 'Double',
    string: 'String',
    boolean: 'Boolean',
    datetime: 'Instant',
    duration: 'Duration',
    id: 'UUID',
    'string[]': 'MutableList<String>',
    void: 'Unit',
    unknown: 'Any?',
  }
  return peta[tipe] ?? 'Any?'
}
