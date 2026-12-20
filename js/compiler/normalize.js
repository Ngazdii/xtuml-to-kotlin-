// normalize.js — JSON tervalidasi → IR "Model" (spec §5).
// IR dipakai generator Kotlin (T4–T5) dan model diagram (T6), jadi semua
// keputusan (kind class, pemegang relasi, transisi, state awal, klasifikasi
// operasi) dihitung SEKALI di sini; generator hanya membaca hasilnya.
import { makeDiagnostic } from './diagnostics.js'
import { parseParam, parseSignature, sameParams } from './signature.js'

const TIPE_KOTLIN = {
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

const TAMPIL_MULTIPLISITAS = {
  '1': '1',
  '0_1': '0..1',
  '1_star': '1..*',
  '0_star': '0..*',
  star: '*',
}

const warning = (code, message, where) => makeDiagnostic('warning', code, message, where)

export function normalize(raw) {
  const diagnostics = []
  const kelasMentah = raw.model.filter((c) => c.type === 'class')
  const mentahById = new Map(kelasMentah.map((c) => [c.class_id, c]))
  const enums = (Array.isArray(raw.enums) ? raw.enums : [])
    .filter((e) => e && typeof e === 'object' && typeof e.enum_name === 'string')
    .map((e) => ({
      id: e.enum_id ?? null,
      name: e.enum_name,
      values: Array.isArray(e.values) ? [...e.values] : [],
    }))
  const enumNames = new Set(enums.map((e) => e.name))

  const classes = kelasMentah.map((c) => normalisasiKelas(c, raw, mentahById, enums, enumNames))
  const byId = new Map(classes.map((k) => [k.id, k]))
  const relationships = raw.relationships.map((r) => normalisasiRelasi(r, byId, classes))

  cekW001(classes, diagnostics)
  cekW002(classes, diagnostics)
  cekW006(classes, diagnostics)
  cekW007(classes, diagnostics)

  const model = {
    subsystem: { id: raw.sub_id, name: raw.sub_name },
    enums,
    classes,
    relationships,
    indexes: buatIndeks(classes),
    demo: raw.demo ?? null,
  }
  return { model, diagnostics }
}

// ---------- class ----------

function normalisasiKelas(c, raw, mentahById, enums, enumNames) {
  const kind = c.is_external === true ? 'external' : c.states.length > 0 ? 'active' : 'passive'
  const attributes = c.attributes.map((a) => normalisasiAtribut(a, mentahById, enums, enumNames))
  const naming = attributes.find((a) => a.attributeType === 'naming_attribute') ?? null
  const referentials = attributes.filter((a) => a.attributeType === 'referential_attribute')
  const events = raw.events.filter((e) => e.class_id === c.class_id).map(normalisasiEvent)
  const states = c.states.map(normalisasiState)
  const initialState = typeof c.initial_state === 'string' && states.some((s) => s.name === c.initial_state)
    ? c.initial_state
    : (states.length > 0 ? states[0].name : null)
  const transitions = states.flatMap((s) =>
    s.events.filter((e) => e.to !== null).map((e) => ({ from: s.name, event: e.name, to: e.to })))
  const operations = c.operations.map((o) => normalisasiOperasi(o, kind, events))

  return {
    id: c.class_id,
    name: c.class_name,
    kl: c.KL,
    kind,
    isAssociative: c.is_associative === true,
    associativeRel: c.associative_rel ?? null,
    attributes,
    naming,
    referentials,
    operations,
    events,
    states,
    stateInitial: initialState,
    transitions,
  }
}

function cariEnum(enums, nama) {
  return enums.find((e) => e.name === nama) ?? null
}

function tipeKotlinData(dataType, enums, enumNames) {
  if (typeof dataType !== 'string') return 'Any?'
  if (TIPE_KOTLIN[dataType]) return TIPE_KOTLIN[dataType]
  if (enumNames.has(dataType) || cariEnum(enums, dataType) !== null) return dataType
  return 'Any?'
}

function normalisasiAtribut(a, mentahById, enums, enumNames) {
  const referential = a.attribute_type === 'referential_attribute'
  const kotlinType = referential
    ? `${tipeNamingTarget(a, mentahById, enums, enumNames)}?`
    : tipeKotlinData(a.data_type, enums, enumNames)
  return {
    name: a.attribute_name,
    attributeType: a.attribute_type,
    dataType: a.data_type,
    default: a.default_value ?? null,
    kotlinType,
    kotlinDefault: nilaiDefault(a, referential, enums, enumNames),
    naming: a.attribute_type === 'naming_attribute',
    relId: referential ? a.relationship_id : null,
    targetId: referential ? a.related_class_id : null,
  }
}

// Tipe atribut naming (atau atribut yang dirujuk) milik class target
// (D6: referential menyimpan nilai naming).
function tipeNamingTarget(a, mentahById, enums, enumNames) {
  const target = mentahById.get(a.related_class_id)
  const dirujuk = a.referred_attribute
    ? target?.attributes.find((x) => x.attribute_name === a.referred_attribute)
    : null
  const naming = dirujuk ?? target?.attributes.find((x) => x.attribute_type === 'naming_attribute')
  return (naming && TIPE_KOTLIN[naming.data_type]) ?? (naming ? tipeKotlinData(naming.data_type, enums, enumNames) : 'Any')
}

// Default Kotlin sesuai §3.3; default_value JSON menang bila ada.
function nilaiDefault(a, referential, enums, enumNames) {
  if (a.default_value !== undefined && a.default_value !== null) {
    return literalDefault(a.default_value, a.data_type, enums)
  }
  if (referential) return 'null'
  const enumDef = cariEnum(enums, a.data_type)
  if (enumDef) return enumDef.values.length > 0 ? `${enumDef.name}.${enumDef.values[0]}` : 'null'
  if (a.attribute_type === 'naming_attribute' && (a.data_type === 'id' || a.data_type === 'unique_id')) {
    return 'UUID.randomUUID()'
  }
  const bawaan = {
    string: '""',
    integer: '0',
    real: '0.0',
    boolean: 'false',
    datetime: 'Instant.EPOCH',
    timestamp: 'Instant.EPOCH',
    unique_id: 'UUID.randomUUID()',
    'string[]': 'mutableListOf()',
    'integer[]': 'mutableListOf()',
  }
  return bawaan[a.data_type] ?? 'null'
}

function literalDefault(nilai, dataType, enums) {
  if (dataType === 'string') return kutipKotlin(String(nilai))
  if (dataType === 'real') return Number.isInteger(nilai) ? `${nilai}.0` : String(nilai)
  if (dataType === 'boolean') return nilai ? 'true' : 'false'
  if (dataType === 'datetime' || dataType === 'timestamp') {
    return `Instant.parse(${kutipKotlin(String(nilai))})`
  }
  const enumDef = cariEnum(enums, dataType)
  if (enumDef && typeof nilai === 'string') {
    const bagian = nilai.split('::')
    const nama = bagian.length === 2 ? bagian[0] : enumDef.name
    const isi = bagian.length === 2 ? bagian[1] : nilai
    return `${nama}.${isi}`
  }
  return String(nilai)
}

// Literal string Kotlin: escape backslash, kutip, newline (JSON.stringify) dan
// `$` (template string Kotlin) — §8.8.
export function kutipKotlin(teks) {
  return JSON.stringify(teks).replace(/\$/g, '\\$')
}

function normalisasiEvent(e) {
  return {
    id: e.event_id,
    name: e.event_name,
    params: e.parameters.map(parseParam).filter(Boolean),
  }
}

function normalisasiState(s) {
  return {
    id: s.state_id,
    name: s.state_name,
    action: s.action ?? '',
    nextState: s.next_state ?? null,
    events: s.state_event.map((entri) => {
      const name = typeof entri === 'string' ? entri : entri.event
      const to = typeof entri === 'string' ? (s.next_state ?? null) : (entri.to ?? s.next_state ?? null)
      return { name, to }
    }),
    ignoredEvents: Array.isArray(s.ignored_events) ? [...s.ignored_events] : [],
    cantHappenEvents: Array.isArray(s.cant_happen_events) ? [...s.cant_happen_events] : [],
  }
}

// Klasifikasi §8.5: body → wrapper → stub → TODO (urutan ini penting).
function normalisasiOperasi(o, kind, events) {
  const signature = typeof o === 'string' ? o : o.signature
  const body = typeof o === 'string' ? null : o.action
  const sig = parseSignature(signature)
  const event = events.find((e) => e.name === sig.name)
  const kategori = kategoriOperasi(body, kind, event, sig)
  return {
    name: sig.name,
    params: sig.params,
    returnType: sig.returnType,
    body,
    kategori,
    eventId: kategori === 'wrapper' ? event.id : null,
  }
}

function kategoriOperasi(body, kind, event, sig) {
  if (body !== null) return 'body'
  if (kind === 'active' && event !== undefined && sameParams(sig.params, event.params) && sig.returnType === null) return 'wrapper'
  if (sig.returnType === null) return 'stub'
  return 'todo'
}

// ---------- relasi ----------

function normalisasiRelasi(r, byId, classes) {
  const dari = byId.get(r.from_class) ?? null
  const ke = byId.get(r.to_class) ?? null
  const menyentuhEksternal = dari?.kind === 'external' || ke?.kind === 'external'

  if (r.type === 'associative') {
    const asosiatif = byId.get(r.associative_class) ?? null
    const skipped = asosiatif?.kind === 'external' || dari?.kind === 'external' || ke?.kind === 'external'
    return {
      id: r.rel_id,
      type: r.type,
      from: dari?.name ?? null,
      to: ke?.name ?? null,
      roleFrom: r.from_class_role ?? null,
      roleTo: r.to_class_role ?? null,
      fromMult: r.from_class_multiplicity ?? null,
      toMult: r.to_class_multiplicity ?? null,
      fromMultLabel: TAMPIL_MULTIPLISITAS[r.from_class_multiplicity] ?? null,
      toMultLabel: TAMPIL_MULTIPLISITAS[r.to_class_multiplicity] ?? null,
      holder: null,
      target: null,
      holderMult: null,
      targetMult: null,
      roleHolder: null,
      roleTarget: null,
      associativeClass: asosiatif?.name ?? null,
      associativeClassId: r.associative_class ?? null,
      referential: r.is_referential === true,
      skipped,
    }
  }

  if (r.type === 'generalization') {
    const superclass = byId.get(r.superclass) ?? null
    const subclasses = Array.isArray(r.subclasses)
      ? r.subclasses.map((id) => byId.get(id)).filter(Boolean)
      : []
    const skipped = superclass === null || superclass.kind === 'external'
      || subclasses.length === 0 || subclasses.some((k) => k.kind === 'external')
    return {
      id: r.rel_id,
      type: r.type,
      from: superclass?.name ?? null,
      to: subclasses[0]?.name ?? null,
      roleFrom: r.superclass_role ?? null,
      roleTo: r.subclass_role ?? null,
      fromMult: null,
      toMult: null,
      fromMultLabel: null,
      toMultLabel: null,
      holder: null,
      target: null,
      holderMult: null,
      targetMult: null,
      roleHolder: null,
      roleTarget: null,
      superclass: superclass?.name ?? null,
      superclassId: r.superclass ?? null,
      subclasses: subclasses.map((k) => k.name),
      subclassIds: Array.isArray(r.subclasses) ? [...r.subclasses] : [],
      referential: r.is_referential === true,
      skipped,
    }
  }

  const skipped = r.type !== 'binary' || menyentuhEksternal

  // Pemegang = class yang punya atribut referential dengan relationship_id ini.
  const kandidat = classes.filter((k) => k.referentials.some((a) => a.relId === r.rel_id))
  const holder = !skipped && kandidat.length === 1 ? kandidat[0] : null
  const target = holder === null ? null : (holder === dari ? ke : dari)
  const holderDari = holder !== null && holder === dari

  return {
    id: r.rel_id,
    type: r.type,
    from: dari?.name ?? null,
    to: ke?.name ?? null,
    roleFrom: r.from_class_role ?? null,
    roleTo: r.to_class_role ?? null,
    fromMult: r.from_class_multiplicity ?? null,
    toMult: r.to_class_multiplicity ?? null,
    fromMultLabel: TAMPIL_MULTIPLISITAS[r.from_class_multiplicity] ?? null,
    toMultLabel: TAMPIL_MULTIPLISITAS[r.to_class_multiplicity] ?? null,
    holder: holder?.name ?? null,
    target: target?.name ?? null,
    holderMult: holder === null ? null : (holderDari ? r.from_class_multiplicity : r.to_class_multiplicity),
    targetMult: holder === null ? null : (holderDari ? r.to_class_multiplicity : r.from_class_multiplicity),
    roleHolder: holder === null ? null : (holderDari ? r.from_class_role : r.to_class_role),
    roleTarget: holder === null ? null : (holderDari ? r.to_class_role : r.from_class_role),
    referential: r.is_referential === true,
    skipped,
  }
}

function buatIndeks(classes) {
  const byKl = {}
  const byName = {}
  for (const k of classes) {
    byKl[k.kl.toLowerCase()] = k.name
    byName[k.name.toLowerCase()] = k.name
  }
  return { byKl, byName }
}

// ---------- peringatan tingkat model ----------

function cekW001(classes, d) {
  for (const k of classes) {
    if (k.kind !== 'active') continue
    const tanpaTujuan = []
    for (const s of k.states) {
      for (const ev of s.events) if (ev.to === null) tanpaTujuan.push({ state: s.name, event: ev.name })
    }
    if (tanpaTujuan.length === 0) continue
    d.push(warning('W001', `${k.name}: ${tanpaTujuan.length} event diterima tanpa tujuan transisi (${rincianPerState(tanpaTujuan)})`, { class: k.name }))
  }
}

function rincianPerState(daftar) {
  const perState = new Map()
  for (const { state, event } of daftar) {
    if (!perState.has(state)) perState.set(state, [])
    perState.get(state).push(event)
  }
  return [...perState].map(([state, events]) => `${state}: ${events.join(', ')}`).join('; ')
}

function cekW002(classes, d) {
  for (const k of classes) {
    if (k.kind === 'external') continue // operasi external = stub bridge by design (§8.6)
    const tanpaBody = k.operations.filter((o) => o.kategori !== 'body')
    if (tanpaBody.length === 0) continue
    const jumlah = { wrapper: 0, stub: 0, todo: 0 }
    for (const o of tanpaBody) jumlah[o.kategori] += 1
    d.push(warning('W002', `${k.name}: ${tanpaBody.length} operasi tanpa body (${jumlah.wrapper} wrapper, ${jumlah.stub} stub, ${jumlah.todo} TODO)`, { class: k.name }))
  }
}

function cekW006(classes, d) {
  for (const k of classes) {
    if (k.kind !== 'active' || k.transitions.length === 0) continue
    const terjangkau = new Set([k.stateInitial])
    let berubah = true
    while (berubah) {
      berubah = false
      for (const t of k.transitions) {
        if (terjangkau.has(t.from) && !terjangkau.has(t.to)) {
          terjangkau.add(t.to)
          berubah = true
        }
      }
    }
    for (const s of k.states) {
      if (!terjangkau.has(s.name)) {
        d.push(warning('W006', `${k.name}: state "${s.name}" tidak terjangkau dari state awal "${k.stateInitial}"`, { class: k.name, state: s.name }))
      }
    }
  }
}

function cekW007(classes, d) {
  for (const k of classes) {
    const dipakai = new Set()
    for (const s of k.states) for (const ev of s.events) dipakai.add(ev.name)
    for (const ev of k.events) {
      if (!dipakai.has(ev.name)) {
        d.push(warning('W007', `${k.name}: event "${ev.name}" (${ev.id}) terdefinisi tetapi tidak dipakai state mana pun`, { class: k.name }))
      }
    }
  }
}
