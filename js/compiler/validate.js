// validate.js — validasi struktur + aturan model (spec §5).
// Dua fase:
//   1. struktur  : bentuk JSON (V002). Bila gagal, berhenti agar fase 2 tidak crash.
//   2. aturan    : V003–V011, W004, W005 (W001/W002/W006/W007 lahir di normalize).
// Semua pesan memakai makeDiagnostic + saran nama mirip (Levenshtein ≤ 2).
import { makeDiagnostic } from './diagnostics.js'
import { withSuggestion } from './suggest.js'
import { parseParam, parseSignature } from './signature.js'

const TIPE_ATRIBUT = ['naming_attribute', 'descriptive_attribute', 'referential_attribute']
const TIPE_DATA = ['id', 'string', 'integer', 'real', 'boolean', 'datetime', 'string[]', 'integer[]', 'unique_id', 'timestamp']
const MULTIPLISITAS = ['1', '0_1', '1_star', '0_star', 'star']
const TIPE_RELASI_DIDUKUNG = ['binary', 'associative', 'generalization']
const NAMA_DICADANGKAN = ['Engine', 'XtActive', 'currentState', 'instances', 'delete', 'dispatch', 'xtDispatch']
const KEYWORD_KERAS = new Set([
  'as', 'break', 'class', 'continue', 'do', 'else', 'false', 'for', 'fun', 'if', 'in',
  'interface', 'is', 'null', 'object', 'package', 'return', 'super', 'this', 'throw',
  'true', 'try', 'typealias', 'typeof', 'val', 'var', 'when', 'while',
])

const V = (code, message, where) => makeDiagnostic('error', code, message, where)
const W = (code, message, where) => makeDiagnostic('warning', code, message, where)

// Hasil: { diagnostics, structureOk }. structureOk=false → compile() tidak
// memanggil normalize() dan model tidak dikembalikan (spec §4).
export function validate(raw) {
  const d = []
  if (!validasiStruktur(raw, d)) return { diagnostics: d, structureOk: false }

  const kelas = raw.model.filter((c) => c.type === 'class')
  const relasi = raw.relationships.filter((r) => TIPE_RELASI_DIDUKUNG.includes(r.type))
  const enums = Array.isArray(raw.enums) ? raw.enums : []
  const enumNames = new Set(enums.filter((e) => isObject(e) && typeof e.enum_name === 'string').map((e) => e.enum_name))
  const enumMap = new Map()
  for (const e of enums) {
    if (isObject(e) && typeof e.enum_name === 'string' && Array.isArray(e.values)) {
      enumMap.set(e.enum_name, new Set(e.values.filter((v) => typeof v === 'string')))
    }
  }
  const indeks = buatIndeks(kelas)

  cekV003(raw, d)
  cekV004(kelas, raw.events, indeks, enumNames, d)
  cekV005(kelas, raw.relationships, indeks, d)
  cekV006(kelas, raw.relationships, indeks, d)
  cekV007(kelas, raw.events, indeks, d)
  cekV008(kelas, raw.events, d)
  cekV009(kelas, d)
  cekV010(raw, raw.relationships, indeks, enumMap, d)
  cekV011(raw, d)
  cekW004(raw, indeks, d)
  cekW005(raw, d)

  return { diagnostics: d, structureOk: !d.some((x) => x.severity === 'error') }
}

// Nama Kotlin yang aman; null bila sanitasi tetap gagal (dipakai V011 dan T4).
export function sanitizeIdentifier(nama) {
  if (typeof nama !== 'string') return null
  let hasil = nama.trim().replace(/[^A-Za-z0-9_]/g, '_')
  if (hasil === '') return null
  if (/^[0-9]/.test(hasil)) hasil = `_${hasil}`
  return hasil
}

// ---------- fase 1: struktur ----------

function validasiStruktur(raw, d) {
  if (!isObject(raw)) {
    d.push(V('V002', 'JSON tingkat atas harus berupa objek', { path: '' }))
    return false
  }
  let ok = cekTeks(raw, 'type', '', d)
  if (typeof raw.type === 'string' && raw.type !== 'subsystem') {
    d.push(V('V002', 'field "type" harus "subsystem"', { path: 'type' }))
    ok = false
  }
  ok = cekTeks(raw, 'sub_id', '', d) && ok
  ok = cekTeks(raw, 'sub_name', '', d) && ok
  ok = cekArray(raw, 'model', '', d) && ok
  ok = cekArray(raw, 'relationships', '', d) && ok
  ok = cekArray(raw, 'events', '', d) && ok
  if ('enums' in raw) ok = cekArray(raw, 'enums', '', d) && ok
  if ('demo' in raw) ok = cekArray(raw, 'demo', '', d) && ok
  if (!ok) return false

  ok = raw.model.map((c, i) => validasiClass(c, i, d)).every(Boolean) && ok
  ok = raw.relationships.map((r, i) => validasiRelasi(r, i, d)).every(Boolean) && ok
  ok = raw.events.map((e, i) => validasiEvent(e, i, d)).every(Boolean) && ok
  if (Array.isArray(raw.enums)) ok = raw.enums.map((e, i) => validasiEnum(e, i, d)).every(Boolean) && ok
  if ('demo' in raw) ok = raw.demo.map((o, i) => validasiDemoOp(o, i, d)).every(Boolean) && ok
  return ok
}

function validasiClass(c, i, d) {
  const path = `model[${i}]`
  if (!isObject(c)) return gagalObjek(d, path, 'class')
  if (typeof c.type !== 'string') return gagal(d, `${path}.type`, 'string')
  if (c.type !== 'class') return true // W004 (class tipe lain dilewati)

  let ok = true
  ok = cekTeks(c, 'class_id', path, d) && ok
  ok = cekTeks(c, 'class_name', path, d) && ok
  ok = cekTeks(c, 'KL', path, d) && ok
  ok = cekArray(c, 'attributes', path, d) && ok
  ok = cekArray(c, 'operations', path, d) && ok
  if (!('states' in c)) c.states = []
  ok = cekArray(c, 'states', path, d) && ok
  if ('is_external' in c && typeof c.is_external !== 'boolean') {
    d.push(V('V002', 'field "is_external" wajib boolean', { path: `${path}.is_external` }))
    ok = false
  }
  if ('is_associative' in c && typeof c.is_associative !== 'boolean') {
    d.push(V('V002', 'field "is_associative" wajib boolean', { path: `${path}.is_associative` }))
    ok = false
  }
  if ('associative_rel' in c && typeof c.associative_rel !== 'string') {
    d.push(V('V002', 'field "associative_rel" wajib string', { path: `${path}.associative_rel` }))
    ok = false
  }
  if ('initial_state' in c && typeof c.initial_state !== 'string') {
    d.push(V('V002', 'field "initial_state" wajib string', { path: `${path}.initial_state` }))
    ok = false
  }
  if (!ok) return false

  ok = c.attributes.map((a, j) => validasiAtribut(a, `${path}.attributes[${j}]`, d)).every(Boolean) && ok
  ok = c.operations.map((o, j) => validasiOperasi(o, `${path}.operations[${j}]`, d)).every(Boolean) && ok
  ok = c.states.map((s, j) => validasiState(s, `${path}.states[${j}]`, d)).every(Boolean) && ok
  return ok
}

function validasiAtribut(a, path, d) {
  if (!isObject(a)) return gagalObjek(d, path, 'atribut')
  let ok = true
  ok = cekTeks(a, 'attribute_type', path, d) && ok
  if (typeof a.attribute_type === 'string' && !TIPE_ATRIBUT.includes(a.attribute_type)) {
    d.push(V('V002', `attribute_type "${a.attribute_type}" tidak dikenal (harus ${TIPE_ATRIBUT.join(', ')})`, { path: `${path}.attribute_type` }))
    ok = false
  }
  ok = cekTeks(a, 'attribute_name', path, d) && ok
  ok = cekTeks(a, 'data_type', path, d) && ok
  if (a.attribute_type === 'referential_attribute') {
    ok = cekTeks(a, 'related_class_id', path, d) && ok
    ok = cekTeks(a, 'related_class_name', path, d) && ok
    ok = cekTeks(a, 'relationship_id', path, d) && ok
  }
  return ok
}

function validasiOperasi(o, path, d) {
  if (typeof o === 'string') {
    if (parseSignature(o) === null) {
      d.push(V('V002', 'tanda tangan operasi tidak valid (contoh: "nama(p: tipe): hasil")', { path }))
      return false
    }
    return true
  }
  if (!isObject(o)) {
    d.push(V('V002', 'operasi wajib string atau objek {signature, action}', { path }))
    return false
  }
  let ok = cekTeks(o, 'signature', path, d)
  ok = cekTeks(o, 'action', path, d) && ok
  if (typeof o.signature === 'string' && parseSignature(o.signature) === null) {
    d.push(V('V002', 'tanda tangan operasi tidak valid', { path: `${path}.signature` }))
    ok = false
  }
  return ok
}

function validasiState(s, path, d) {
  if (!isObject(s)) return gagalObjek(d, path, 'state')
  let ok = true
  ok = cekTeks(s, 'state_id', path, d) && ok
  ok = cekTeks(s, 'state_name', path, d) && ok
  ok = cekArray(s, 'state_event', path, d) && ok
  if ('action' in s && typeof s.action !== 'string') {
    d.push(V('V002', 'field "action" wajib string', { path: `${path}.action` }))
    ok = false
  }
  if ('next_state' in s && typeof s.next_state !== 'string') {
    d.push(V('V002', 'field "next_state" wajib string', { path: `${path}.next_state` }))
    ok = false
  }
  for (const key of ['ignored_events', 'cant_happen_events']) {
    if (!(key in s)) continue
    if (!Array.isArray(s[key]) || s[key].some((nama) => typeof nama !== 'string')) {
      d.push(V('V002', `field "${key}" wajib array string`, { path: `${path}.${key}` }))
      ok = false
    }
  }
  if (!ok) return false
  ok = s.state_event.map((e, j) => validasiStateEvent(e, `${path}.state_event[${j}]`, d)).every(Boolean) && ok
  return ok
}

function validasiStateEvent(e, path, d) {
  if (typeof e === 'string') return true
  if (!isObject(e)) {
    d.push(V('V002', 'entri state_event wajib string atau {event, to}', { path }))
    return false
  }
  let ok = cekTeks(e, 'event', path, d)
  if ('to' in e && typeof e.to !== 'string') {
    d.push(V('V002', 'field "to" wajib string', { path: `${path}.to` }))
    ok = false
  }
  return ok
}

function validasiRelasi(r, i, d) {
  const path = `relationships[${i}]`
  if (!isObject(r)) return gagalObjek(d, path, 'relasi')
  if (typeof r.type !== 'string') return gagal(d, `${path}.type`, 'string')
  if (!TIPE_RELASI_DIDUKUNG.includes(r.type)) return true // W004 (relasi tipe lain dilewati)

  let ok = true
  if (r.type === 'binary') {
    for (const key of ['rel_id', 'from_class', 'from_class_role', 'from_class_multiplicity', 'to_class', 'to_class_role', 'to_class_multiplicity']) {
      ok = cekTeks(r, key, path, d) && ok
    }
  } else if (r.type === 'associative') {
    ok = cekTeks(r, 'rel_id', path, d) && ok
    for (const key of ['from_class', 'to_class', 'associative_class']) {
      ok = cekTeks(r, key, path, d) && ok
    }
    for (const key of ['from_class_role', 'to_class_role', 'from_class_multiplicity', 'to_class_multiplicity']) {
      if (key in r) ok = cekTeks(r, key, path, d) && ok
    }
  } else if (r.type === 'generalization') {
    ok = cekTeks(r, 'rel_id', path, d) && ok
    ok = cekTeks(r, 'superclass', path, d) && ok
    if (!Array.isArray(r.subclasses) || r.subclasses.some((id) => typeof id !== 'string')) {
      d.push(V('V002', 'field "subclasses" wajib array string', { path: `${path}.subclasses` }))
      ok = false
    }
    for (const key of ['superclass_role', 'subclass_role']) {
      if (key in r) ok = cekTeks(r, key, path, d) && ok
    }
  }
  if ('is_referential' in r && typeof r.is_referential !== 'boolean') {
    d.push(V('V002', 'field "is_referential" wajib boolean', { path: `${path}.is_referential` }))
    ok = false
  }
  return ok
}

function validasiEnum(e, i, d) {
  const path = `enums[${i}]`
  if (!isObject(e)) return gagalObjek(d, path, 'enum')
  let ok = true
  ok = cekTeks(e, 'enum_id', path, d) && ok
  ok = cekTeks(e, 'enum_name', path, d) && ok
  if (!Array.isArray(e.values) || e.values.length === 0 || e.values.some((v) => typeof v !== 'string' || v.trim() === '')) {
    d.push(V('V002', 'field "values" wajib array string tidak kosong', { path: `${path}.values` }))
    ok = false
  }
  return ok
}

function validasiEvent(e, i, d) {
  const path = `events[${i}]`
  if (!isObject(e)) return gagalObjek(d, path, 'event')
  let ok = true
  ok = cekTeks(e, 'event_id', path, d) && ok
  ok = cekTeks(e, 'class_id', path, d) && ok
  ok = cekTeks(e, 'event_name', path, d) && ok
  ok = cekArray(e, 'parameters', path, d) && ok
  if (!ok) return false
  e.parameters.forEach((p, j) => {
    if (typeof p !== 'string') {
      d.push(V('V002', 'parameter event wajib string "nama: tipe"', { path: `${path}.parameters[${j}]` }))
      ok = false
    }
  })
  return ok
}

function validasiDemoOp(op, i, d) {
  const path = `demo[${i}]`
  if (!isObject(op)) return gagalObjek(d, path, 'operasi demo')
  if (typeof op.op !== 'string') return gagal(d, `${path}.op`, 'string')
  return true
}

// ---------- helper struktur ----------

function isObject(nilai) {
  return typeof nilai === 'object' && nilai !== null && !Array.isArray(nilai)
}

function gabungPath(base, key) {
  return base === '' ? key : `${base}.${key}`
}

function cekTeks(obj, key, base, d) {
  if (typeof obj[key] !== 'string') return gagal(d, gabungPath(base, key), 'string')
  return true
}

function cekArray(obj, key, base, d) {
  if (!Array.isArray(obj[key])) return gagal(d, gabungPath(base, key), 'array')
  return true
}

function gagal(d, path, jenis) {
  d.push(V('V002', `field wajib berupa ${jenis}`, { path }))
  return false
}

function gagalObjek(d, path, apa) {
  d.push(V('V002', `${apa} wajib berupa objek`, { path }))
  return false
}

// ---------- fase 2: aturan model ----------

function buatIndeks(kelas) {
  const byName = new Map()
  const byKl = new Map()
  const byId = new Map()
  for (const k of kelas) {
    byName.set(k.class_name.toLowerCase(), k)
    byKl.set(k.KL.toLowerCase(), k)
    byId.set(k.class_id, k)
  }
  return { byName, byKl, byId }
}

function cariKelas(indeks, nama) {
  if (typeof nama !== 'string') return null
  const kunci = nama.toLowerCase()
  return indeks.byName.get(kunci) ?? indeks.byKl.get(kunci) ?? null
}

function jenisKelas(k) {
  if (k.is_external === true) return 'external'
  return k.states.length > 0 ? 'active' : 'passive'
}

function namaSemuaKelas(indeks) {
  return [...indeks.byName.values()].map((k) => k.class_name)
}

function cekV003(raw, d) {
  const idKelas = new Map()
  const namaKelas = new Map()
  const klKelas = new Map()

  raw.model.forEach((k, i) => {
    if (!isObject(k) || k.type !== 'class') return
    const awal = `model[${i}]`
    cekDuplikat(d, idKelas, k.class_id, 'class_id', `${awal}.class_id`)
    cekDuplikat(d, namaKelas, k.class_name.toLowerCase(), 'class_name (tidak peka huruf besar/kecil)', `${awal}.class_name`)
    cekDuplikat(d, klKelas, k.KL.toLowerCase(), 'KL', `${awal}.KL`)
    cekNamaDicadangkan(d, k.class_name, `${awal}.class_name`)

    k.attributes.forEach((a, j) => cekNamaDicadangkan(d, a.attribute_name, `${awal}.attributes[${j}].attribute_name`))
    k.operations.forEach((o, j) => {
      const sig = typeof o === 'string' ? parseSignature(o) : parseSignature(o.signature)
      if (sig !== null) cekNamaDicadangkan(d, sig.name, `${awal}.operations[${j}]`)
    })
    k.states.forEach((s, j) => cekNamaDicadangkan(d, s.state_name, `${awal}.states[${j}].state_name`))
  })

  const idEvent = new Map()
  raw.events.forEach((e, i) => cekDuplikat(d, idEvent, e.event_id, 'event_id', `events[${i}].event_id`))
  const idRelasi = new Map()
  raw.relationships.forEach((r, i) => {
    if (isObject(r) && TIPE_RELASI_DIDUKUNG.includes(r.type)) {
      cekDuplikat(d, idRelasi, r.rel_id, 'rel_id', `relationships[${i}].rel_id`)
    }
  })
  const namaEnum = new Map()
  ;(Array.isArray(raw.enums) ? raw.enums : []).forEach((e, i) => {
    if (!isObject(e) || typeof e.enum_name !== 'string') return
    cekDuplikat(d, namaEnum, e.enum_name.toLowerCase(), 'enum_name', `enums[${i}].enum_name`)
    const nilai = new Map()
    ;(Array.isArray(e.values) ? e.values : []).forEach((v, j) => {
      if (typeof v === 'string') cekDuplikat(d, nilai, v, 'nilai enum', `enums[${i}].values[${j}]`)
    })
  })
}

function cekDuplikat(d, terlihat, kunci, label, path) {
  if (terlihat.has(kunci)) {
    d.push(V('V003', `${label} "${kunci}" duplikat`, { path }))
    return
  }
  terlihat.set(kunci, true)
}

function cekNamaDicadangkan(d, nama, path) {
  if (typeof nama === 'string' && NAMA_DICADANGKAN.includes(nama)) {
    d.push(V('V003', `nama "${nama}" dicadangkan oleh runtime Kotlin (spec §8.1)`, { path }))
  }
}

function cekV004(kelas, events, indeks, enumNames, d) {
  const namaKelas = namaSemuaKelas(indeks)
  for (const k of kelas) {
    k.attributes.forEach((a, j) => {
      cekTipeData(d, a.data_type, `${k.class_name}.attributes[${j}].data_type`, indeks, namaKelas, enumNames)
    })
    for (const o of k.operations) {
      const sig = typeof o === 'string' ? parseSignature(o) : parseSignature(o.signature)
      if (sig === null) continue
      for (const p of sig.params) cekTipeData(d, p.type, `${k.class_name}.operations.${sig.name}.${p.name}`, indeks, namaKelas, enumNames)
      if (sig.returnType !== null) cekTipeData(d, sig.returnType, `${k.class_name}.operations.${sig.name}.return`, indeks, namaKelas, enumNames)
    }
  }
  events.forEach((e, i) => {
    e.parameters.forEach((p, j) => {
      const parsed = parseParam(p)
      if (parsed !== null) cekTipeData(d, parsed.type, `events[${i}].parameters[${j}]`, indeks, namaKelas, enumNames)
    })
  })
}

function cekTipeData(d, tipe, path, indeks, namaKelas, enumNames = new Set()) {
  if (TIPE_DATA.includes(tipe) || enumNames.has(tipe)) return
  const cocok = /^inst_ref<(.+)>$/.exec(tipe)
  if (cocok === null) {
    d.push(V('V004', `data_type "${tipe}" tidak dikenal${withSuggestion(tipe, TIPE_DATA)}`, { path }))
    return
  }
  if (cariKelas(indeks, cocok[1]) === null) {
    d.push(V('V004', `inst_ref<${cocok[1]}> menunjuk class yang tidak ada${withSuggestion(cocok[1], namaKelas)}`, { path }))
  }
}

function cekV005(kelas, semuaRelasi, indeks, d) {
  const idRelasi = semuaRelasi.map((r) => r.rel_id)
  for (const k of kelas) {
    k.attributes.forEach((a, j) => {
      if (a.attribute_type !== 'referential_attribute') return
      const path = `${k.class_name}.attributes[${j}]`
      const rel = semuaRelasi.find((r) => r.rel_id === a.relationship_id)
      if (!rel) {
        d.push(V('V005', `relasi "${a.relationship_id}" tidak ada${withSuggestion(a.relationship_id, idRelasi)}`, { path: `${path}.relationship_id` }))
        return
      }
      const target = indeks.byId.get(a.related_class_id)
      if (!target) {
        d.push(V('V005', `class target "${a.related_class_id}" tidak ada`, { path: `${path}.related_class_id` }))
        return
      }
      const naming = target.attributes.filter((x) => x.attribute_type === 'naming_attribute')
      if (naming.length !== 1) {
        d.push(V('V005', `class target "${target.class_name}" harus punya tepat satu naming_attribute (ditemukan ${naming.length})`, { path }))
      }
    })
  }
}

function cekV006(kelas, relasi, indeks, d) {
  relasi.forEach((r, i) => {
    const path = `relationships[${i}]`
    if (r.type === 'generalization') {
      const superclass = indeks.byId.get(r.superclass)
      if (!superclass) {
        d.push(V('V006', `superclass "${r.superclass}" tidak ada`, { path: `${path}.superclass` }))
      }
      for (const id of Array.isArray(r.subclasses) ? r.subclasses : []) {
        if (!indeks.byId.get(id)) {
          d.push(V('V006', `subclass "${id}" tidak ada`, { path: `${path}.subclasses` }))
        }
      }
      return
    }

    const dari = indeks.byId.get(r.from_class)
    const ke = indeks.byId.get(r.to_class)
    if (!dari) d.push(V('V006', `from_class "${r.from_class}" tidak ada`, { path: `${path}.from_class` }))
    if (!ke) d.push(V('V006', `to_class "${r.to_class}" tidak ada`, { path: `${path}.to_class` }))
    if (r.type === 'associative') {
      const asosiatif = indeks.byId.get(r.associative_class)
      if (!asosiatif) {
        d.push(V('V006', `associative_class "${r.associative_class}" tidak ada`, { path: `${path}.associative_class` }))
      }
      if (r.from_class_multiplicity !== undefined && !MULTIPLISITAS.includes(r.from_class_multiplicity)) {
        d.push(V('V006', `multiplisitas "${r.from_class_multiplicity}" tidak dikenal (harus ${MULTIPLISITAS.join(', ')})`, { path: `${path}.from_class_multiplicity` }))
      }
      if (r.to_class_multiplicity !== undefined && !MULTIPLISITAS.includes(r.to_class_multiplicity)) {
        d.push(V('V006', `multiplisitas "${r.to_class_multiplicity}" tidak dikenal (harus ${MULTIPLISITAS.join(', ')})`, { path: `${path}.to_class_multiplicity` }))
      }
      if (!dari || !ke || !asosiatif) return
      if (jenisKelas(dari) === 'external' || jenisKelas(ke) === 'external' || jenisKelas(asosiatif) === 'external') return
      const refs = asosiatif.attributes.filter((a) =>
        a.attribute_type === 'referential_attribute' && a.relationship_id === r.rel_id)
      const menunjuk = (id) => refs.some((a) => a.related_class_id === id)
      if (!menunjuk(dari.class_id) || !menunjuk(ke.class_id)) {
        d.push(V('V006', `class associative "${asosiatif.class_name}" harus punya atribut referential ke kedua ujung relasi "${r.rel_id}"`, { path }))
      }
      return
    }

    if (!MULTIPLISITAS.includes(r.from_class_multiplicity)) {
      d.push(V('V006', `multiplisitas "${r.from_class_multiplicity}" tidak dikenal (harus ${MULTIPLISITAS.join(', ')})`, { path: `${path}.from_class_multiplicity` }))
    }
    if (!MULTIPLISITAS.includes(r.to_class_multiplicity)) {
      d.push(V('V006', `multiplisitas "${r.to_class_multiplicity}" tidak dikenal (harus ${MULTIPLISITAS.join(', ')})`, { path: `${path}.to_class_multiplicity` }))
    }
    if (!dari || !ke) return
    if (jenisKelas(dari) === 'external' || jenisKelas(ke) === 'external') return

    const pemegang = kelas.filter((k) =>
      k.attributes.some((a) => a.attribute_type === 'referential_attribute' && a.relationship_id === r.rel_id))
    if (pemegang.length !== 1) {
      d.push(V('V006', `relasi "${r.rel_id}" harus punya tepat satu pemegang (ditemukan ${pemegang.length})`, { path }))
      return
    }
    const h = pemegang[0]
    if (h !== dari && h !== ke) {
      d.push(V('V006', `pemegang relasi "${r.rel_id}" adalah "${h.class_name}", bukan salah satu ujung relasi`, { path }))
      return
    }
    const ujungLain = h === dari ? ke : dari
    const idx = h.attributes.findIndex((a) => a.attribute_type === 'referential_attribute' && a.relationship_id === r.rel_id)
    const attr = h.attributes[idx]
    if (attr.related_class_id !== ujungLain.class_id) {
      d.push(V('V006', `atribut "${attr.attribute_name}" menunjuk class "${attr.related_class_id}", bukan ujung relasi "${ujungLain.class_id}"`, { path: `${h.class_name}.attributes[${idx}]` }))
    }
  })
}

function cekV007(kelas, events, indeks, d) {
  events.forEach((e, i) => {
    const path = `events[${i}]`
    const k = indeks.byId.get(e.class_id)
    if (!k) {
      d.push(V('V007', `class_id "${e.class_id}" tidak ada`, { path: `${path}.class_id` }))
      return
    }
    if (jenisKelas(k) !== 'active') {
      d.push(V('V007', `class "${k.class_name}" bukan active class; event tidak bisa didefinisikan`, { path }))
    }
    e.parameters.forEach((p, j) => {
      if (parseParam(p) === null) {
        d.push(V('V007', `parameter "${p}" bukan bentuk "nama: tipe"`, { path: `${path}.parameters[${j}]` }))
      }
    })
  })
}

function cekV008(kelas, events, d) {
  for (const k of kelas) {
    const namaState = new Set(k.states.map((s) => s.state_name))
    const daftarState = [...namaState]
    const namaEvent = events.filter((e) => e.class_id === k.class_id).map((e) => e.event_name)
    if (typeof k.initial_state === 'string' && !namaState.has(k.initial_state)) {
      d.push(V('V008', `initial_state "${k.initial_state}" tidak ada di class "${k.class_name}"${withSuggestion(k.initial_state, daftarState)}`, { path: `${k.class_name}.initial_state` }))
    }

    const terlihat = new Set()
    k.states.forEach((s, i) => {
      if (terlihat.has(s.state_name)) {
        d.push(V('V008', `state "${s.state_name}" duplikat dalam class "${k.class_name}"`, { path: `${k.class_name}.states[${i}].state_name` }))
      }
      terlihat.add(s.state_name)
    })

    k.states.forEach((s, i) => {
      const path = `${k.class_name}.states[${i}]`
      if (s.next_state && !namaState.has(s.next_state)) {
        d.push(V('V008', `next_state "${s.next_state}" tidak ada di class "${k.class_name}"${withSuggestion(s.next_state, daftarState)}`, { path: `${path}.next_state` }))
      }
      s.state_event.forEach((entri, j) => {
        const nama = typeof entri === 'string' ? entri : entri.event
        const to = typeof entri === 'string' ? s.next_state : (entri.to ?? s.next_state)
        if (!namaEvent.includes(nama)) {
          d.push(V('V008', `event "${nama}" tidak terdefinisi untuk class "${k.class_name}"${withSuggestion(nama, namaEvent)}`, { path: `${path}.state_event[${j}]` }))
        }
        if (to !== undefined && !namaState.has(to)) {
          d.push(V('V008', `tujuan "${to}" bukan state di class "${k.class_name}"${withSuggestion(to, daftarState)}`, { path: `${path}.state_event[${j}]` }))
        }
      })
      for (const key of ['ignored_events', 'cant_happen_events']) {
        const daftar = Array.isArray(s[key]) ? s[key] : []
        daftar.forEach((nama, j) => {
          if (typeof nama === 'string' && !namaEvent.includes(nama)) {
            d.push(V('V008', `event "${nama}" tidak terdefinisi untuk class "${k.class_name}"${withSuggestion(nama, namaEvent)}`, { path: `${path}.${key}[${j}]` }))
          }
        })
      }
    })
  }
}

function cekV009(kelas, d) {
  for (const k of kelas) {
    k.states.forEach((s, i) => {
      const tujuan = new Map()
      s.state_event.forEach((entri, j) => {
        const nama = typeof entri === 'string' ? entri : entri.event
        const to = typeof entri === 'string' ? (s.next_state ?? null) : (entri.to ?? s.next_state ?? null)
        if (!tujuan.has(nama)) {
          tujuan.set(nama, { to, j })
          return
        }
        const lama = tujuan.get(nama)
        if (lama.to !== to) {
          d.push(V('V009', `event "${nama}" muncul dua kali di state "${s.state_name}" dengan tujuan berbeda ("${lama.to}" dan "${to}")`, { path: `${k.class_name}.states[${i}].state_event[${j}]` }))
        }
      })
    })
  }
}

// ---------- demo (V010) ----------

function cekV010(raw, relasi, indeks, enumMap, d) {
  if (!Array.isArray(raw.demo)) return
  const vars = new Map()
  raw.demo.forEach((op, i) => {
    const path = `demo[${i}]`
    if (op.op === 'create') cekDemoCreate(op, path, indeks, vars, enumMap, d)
    else if (op.op === 'relate') cekDemoRelate(op, path, relasi, vars, d)
    else if (op.op === 'send') cekDemoSend(op, path, vars, raw.events, indeks, enumMap, d)
    else if (op.op === 'invoke') cekDemoInvoke(op, path, vars, indeks, enumMap, d)
    else if (op.op === 'note') {
      if (typeof op.text !== 'string') d.push(V('V010', 'demo "note" wajib punya field "text" string', { path }))
    } else if (op.op !== 'run') {
      d.push(V('V010', `operasi demo "${op.op}" tidak dikenal (harus create/relate/send/invoke/note/run)`, { path: `${path}.op` }))
    }
  })
}

function cekDemoCreate(op, path, indeks, vars, enumMap, d) {
  const k = cariKelas(indeks, op.class)
  if (!k) {
    d.push(V('V010', `demo membuat class "${op.class}" yang tidak ada${withSuggestion(String(op.class ?? ''), namaSemuaKelas(indeks))}`, { path: `${path}.class` }))
    return
  }
  if (typeof op.var !== 'string' || op.var === '') {
    d.push(V('V010', 'field "var" wajib string tidak kosong', { path: `${path}.var` }))
    return
  }
  if (vars.has(op.var)) {
    d.push(V('V010', `variabel demo "${op.var}" sudah dipakai`, { path: `${path}.var` }))
    return
  }
  if (op.set !== undefined) {
    if (!isObject(op.set)) {
      d.push(V('V010', 'field "set" wajib objek', { path: `${path}.set` }))
    } else {
      for (const [nama, nilai] of Object.entries(op.set)) {
        const attr = k.attributes.find((a) => a.attribute_name === nama)
        if (!attr) {
          d.push(V('V010', `atribut "${nama}" tidak ada pada ${k.class_name}${withSuggestion(nama, k.attributes.map((a) => a.attribute_name))}`, { path: `${path}.set.${nama}` }))
        } else if (!nilaiCocok(nilai, attr.data_type, indeks, enumMap)) {
          d.push(V('V010', `nilai atribut "${nama}" tidak cocok dengan tipe ${attr.data_type}`, { path: `${path}.set.${nama}` }))
        }
      }
    }
  }
  vars.set(op.var, k)
}

function cekDemoRelate(op, path, relasi, vars, d) {
  const a = vars.get(op.a)
  const b = vars.get(op.b)
  if (!a) d.push(V('V010', `variabel demo "${op.a}" belum dibuat`, { path: `${path}.a` }))
  if (!b) d.push(V('V010', `variabel demo "${op.b}" belum dibuat`, { path: `${path}.b` }))
  if (!a || !b) return

  const rel = relasi.find((r) => r.rel_id === op.rel)
  if (!rel) {
    d.push(V('V010', `relasi "${op.rel}" tidak ada${withSuggestion(String(op.rel ?? ''), relasi.map((r) => r.rel_id))}`, { path: `${path}.rel` }))
    return
  }
  let pasangan
  if (rel.type === 'generalization') {
    const subs = Array.isArray(rel.subclasses) ? rel.subclasses : []
    pasangan = (rel.superclass === a.class_id && subs.includes(b.class_id))
      || (rel.superclass === b.class_id && subs.includes(a.class_id))
  } else if (rel.type === 'associative') {
    pasangan = (rel.from_class === a.class_id && rel.to_class === b.class_id)
      || (rel.from_class === b.class_id && rel.to_class === a.class_id)
  } else {
    pasangan = (rel.from_class === a.class_id && rel.to_class === b.class_id)
      || (rel.from_class === b.class_id && rel.to_class === a.class_id)
  }
  if (!pasangan) {
    d.push(V('V010', `relasi "${op.rel}" tidak menghubungkan ${a.class_name} dengan ${b.class_name}`, { path: `${path}.rel` }))
    return
  }
  const pemegang = [a, b].some((k) =>
    k.attributes.some((x) => x.attribute_type === 'referential_attribute' && x.relationship_id === op.rel))
  const eksternal = jenisKelas(a) === 'external' || jenisKelas(b) === 'external'
  if (!eksternal && !pemegang && rel.type !== 'associative') {
    d.push(V('V010', `relasi "${op.rel}" tidak punya pemegang; "relate" tidak bisa mengisi atribut referential`, { path: `${path}.rel` }))
  }
}

function cekDemoSend(op, path, vars, events, indeks, enumMap, d) {
  const target = vars.get(op.target)
  if (!target) {
    d.push(V('V010', `variabel demo "${op.target}" belum dibuat`, { path: `${path}.target` }))
    return
  }
  const ev = events.find((e) => e.class_id === target.class_id && e.event_name === op.event)
  if (!ev) {
    const namaEvent = events.filter((e) => e.class_id === target.class_id).map((e) => e.event_name)
    d.push(V('V010', `event "${op.event}" tidak terdefinisi untuk ${target.class_name}${withSuggestion(String(op.event ?? ''), namaEvent)}`, { path: `${path}.event` }))
    return
  }
  const args = op.args ?? {}
  if (!isObject(args)) {
    d.push(V('V010', 'field "args" wajib objek', { path: `${path}.args` }))
    return
  }
  const params = ev.parameters.map(parseParam).filter(Boolean)
  cekArgDemo(args, params, `event "${ev.event_name}"`, path, indeks, enumMap, d, null)
}

function cekArgDemo(args, params, label, path, indeks, enumMap, d, vars) {
  const namaParam = params.map((p) => p.name)
  for (const nama of Object.keys(args)) {
    if (!namaParam.includes(nama)) {
      d.push(V('V010', `argumen "${nama}" tidak dikenal oleh ${label}${withSuggestion(nama, namaParam)}`, { path: `${path}.args.${nama}` }))
    }
  }
  for (const p of params) {
    if (!(p.name in args)) {
      d.push(V('V010', `argumen "${p.name}" wajib diisi untuk ${label}`, { path: `${path}.args` }))
      continue
    }
    const nilai = args[p.name]
    if (isObject(nilai) && typeof nilai.ref === 'string') {
      const hasil = periksaArgRef(nilai.ref, p.type, vars, indeks)
      if (!hasil.ok) {
        d.push(V('V010', `argumen "${p.name}" tidak cocok dengan tipe ${p.type}: ${hasil.pesan}`, { path: `${path}.args.${p.name}` }))
      }
    } else if (!nilaiCocok(nilai, p.type, indeks, enumMap)) {
      d.push(V('V010', `nilai argumen "${p.name}" tidak cocok dengan tipe ${p.type}`, { path: `${path}.args.${p.name}` }))
    }
  }
}

function tipeSetara(a, b) {
  const alias = (t) => (t === 'id' ? 'unique_id' : t === 'datetime' ? 'timestamp' : t)
  return a === b || alias(a) === alias(b)
}

function periksaArgRef(ref, tipeParam, vars, indeks) {
  const cocok = /^([A-Za-z_][A-Za-z0-9_]*)\.([A-Za-z_][A-Za-z0-9_]*)$/.exec(ref)
  if (cocok === null) return { ok: false, pesan: 'bentuk referensi harus variabel.atribut' }
  if (vars === null) return { ok: false, pesan: 'referensi hanya didukung pada operasi demo "invoke"' }
  const kelas = vars.get(cocok[1])
  if (!kelas) return { ok: false, pesan: `variabel demo "${cocok[1]}" belum dibuat` }
  const attr = kelas.attributes.find((a) => a.attribute_name === cocok[2])
  if (!attr) return { ok: false, pesan: `atribut "${cocok[2]}" tidak ada pada ${kelas.class_name}` }
  if (!tipeSetara(attr.data_type, tipeParam)) {
    return { ok: false, pesan: `atribut bertipe ${attr.data_type}` }
  }
  if (attr.attribute_type === 'referential_attribute') {
    const target = indeks.byId.get(attr.related_class_id)
    const naming = target?.attributes.find((a) => a.attribute_type === 'naming_attribute')
    if (naming && !tipeSetara(naming.data_type, tipeParam)) {
      return { ok: false, pesan: `atribut referential bertipe ${naming.data_type}` }
    }
  }
  return { ok: true }
}

function cekDemoInvoke(op, path, vars, indeks, enumMap, d) {
  const target = vars.get(op.target)
  if (!target) {
    d.push(V('V010', `variabel demo "${op.target}" belum dibuat`, { path: `${path}.target` }))
    return
  }
  if (typeof op.operation !== 'string') {
    d.push(V('V010', 'field "operation" wajib string', { path: `${path}.operation` }))
    return
  }
  const sigs = target.operations.map((o) => {
    const sig = typeof o === 'string' ? parseSignature(o) : parseSignature(o.signature)
    return sig ? { ...sig, sumber: o } : null
  }).filter(Boolean)
  const sig = sigs.find((s) => s.name === op.operation)
  if (!sig) {
    d.push(V('V010', `operasi "${op.operation}" tidak ada pada ${target.class_name}${withSuggestion(op.operation, sigs.map((s) => s.name))}`, { path: `${path}.operation` }))
    return
  }
  const args = op.args ?? {}
  if (!isObject(args)) {
    d.push(V('V010', 'field "args" wajib objek', { path: `${path}.args` }))
    return
  }
  cekArgDemo(args, sig.params, `operasi "${sig.name}"`, path, indeks, enumMap, d, vars)
}

function nilaiCocok(nilai, tipe, indeks, enumMap = new Map()) {
  if (tipe === 'id' || tipe === 'unique_id') return typeof nilai === 'string' || typeof nilai === 'number'
  if (tipe === 'string') return typeof nilai === 'string'
  if (tipe === 'integer') return Number.isInteger(nilai)
  if (tipe === 'real') return typeof nilai === 'number'
  if (tipe === 'boolean') return typeof nilai === 'boolean'
  if (tipe === 'datetime' || tipe === 'timestamp') return typeof nilai === 'string'
  if (tipe === 'string[]') return Array.isArray(nilai) && nilai.every((v) => typeof v === 'string')
  if (tipe === 'integer[]') return Array.isArray(nilai) && nilai.every((v) => Number.isInteger(v))
  if (enumMap.has(tipe)) {
    if (typeof nilai !== 'string') return false
    const bagian = nilai.split('::')
    if (bagian.length !== 2) return false
    return bagian[0] === tipe && enumMap.get(tipe).has(bagian[1])
  }
  const cocok = /^inst_ref<(.+)>$/.exec(tipe)
  if (cocok !== null) return typeof nilai === 'string' && cariKelas(indeks, cocok[1]) !== null
  return false
}

// ---------- V011, W004, W005 ----------

function cekV011(raw, d) {
  for (const { nama, path } of semuaNama(raw)) {
    if (sanitizeIdentifier(nama) === null) {
      d.push(V('V011', `nama "${nama}" tidak bisa menjadi identifier Kotlin`, { path }))
    }
  }
}

function cekW004(raw, indeks, d) {
  raw.model.forEach((c, i) => {
    if (isObject(c) && typeof c.type === 'string' && c.type !== 'class') {
      d.push(W('W004', `class bertipe "${c.type}" dilewati (hanya "class" yang didukung)`, { path: `model[${i}]` }))
    }
  })
  raw.relationships.forEach((r, i) => {
    if (!isObject(r)) return
    if (!TIPE_RELASI_DIDUKUNG.includes(r.type)) {
      d.push(W('W004', `relasi "${r.rel_id}" bertipe "${r.type}"; dilewati (hanya "binary" yang didukung)`, { path: `relationships[${i}]` }))
      return
    }
    if (r.type === 'generalization') {
      const superclass = indeks.byId.get(r.superclass)
      const subs = (Array.isArray(r.subclasses) ? r.subclasses : []).map((id) => indeks.byId.get(id))
      if (superclass && jenisKelas(superclass) === 'external') {
        d.push(W('W004', `relasi "${r.rel_id}" menyentuh external class; tidak dinavigasi`, { path: `relationships[${i}]` }))
      } else if (subs.some((k) => k && jenisKelas(k) === 'external')) {
        d.push(W('W004', `relasi "${r.rel_id}" menyentuh external class; tidak dinavigasi`, { path: `relationships[${i}]` }))
      }
      return
    }
    const dari = indeks.byId.get(r.from_class)
    const ke = indeks.byId.get(r.to_class)
    const asosiatif = r.type === 'associative' ? indeks.byId.get(r.associative_class) : null
    if ((dari && jenisKelas(dari) === 'external') || (ke && jenisKelas(ke) === 'external')
      || (asosiatif && jenisKelas(asosiatif) === 'external')) {
      d.push(W('W004', `relasi "${r.rel_id}" menyentuh external class; tidak dinavigasi`, { path: `relationships[${i}]` }))
    }
  })
}

function cekW005(raw, d) {
  for (const { nama, path } of semuaNama(raw)) {
    if (KEYWORD_KERAS.has(nama)) {
      d.push(W('W005', `identifier "${nama}" adalah keyword keras Kotlin; akan diberi backtick`, { path }))
    }
  }
}

// Semua identifier yang akan muncul di Kotlin (class/atribut/operasi/state/parameter).
function* semuaNama(raw) {
  for (const c of raw.model) {
    if (!isObject(c) || c.type !== 'class') continue
    yield { nama: c.class_name, path: `${c.class_name}.class_name` }
    for (const a of c.attributes) yield { nama: a.attribute_name, path: `${c.class_name}.attributes.${a.attribute_name}` }
    for (const o of c.operations) {
      const sig = typeof o === 'string' ? parseSignature(o) : parseSignature(o.signature)
      if (sig === null) continue
      yield { nama: sig.name, path: `${c.class_name}.operations.${sig.name}` }
      for (const p of sig.params) yield { nama: p.name, path: `${c.class_name}.operations.${sig.name}.${p.name}` }
    }
    for (const s of c.states) yield { nama: s.state_name, path: `${c.class_name}.states.${s.state_name}` }
  }
  for (const e of raw.events) {
    for (const p of e.parameters) {
      const parsed = parseParam(p)
      if (parsed !== null) yield { nama: parsed.name, path: `events.${e.event_id}.${parsed.name}` }
    }
  }
}
