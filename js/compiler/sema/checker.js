// checker.js — analisis semantik OAL (spec §7): T001–T013.
//
// Satu Checker dipakai untuk satu action. `checkProgram` menjalankan checker
// untuk semua AST hasil parser dan membagi satu peta bentuk bridge ke seluruh
// program (T007: bridge tak terdeklarasi harus konsisten antar-action).
//
// Hasil per action (dipakai T5 untuk hoisting):
//   { vars: [{name,type,pos,kind}], hops: [{relation,direction,from,to,pos}],
//     rcvdEvt: [{name,type}] }
// Anotasi `ty` ditulis pada setiap node ekspresi dan `resolved` pada hop.

import { makeDiagnostic } from '../diagnostics.js'
import { withSuggestion } from '../suggest.js'
import * as T from './types.js'

const NAMA_KHUSUS = new Set(['self', 'selected', 'rcvd_evt', 'param'])

export function checkProgram(model, asts, options = {}) {
  const bridgeShapes = options.bridgeShapes ?? new Map()
  const checker = new Checker(model, bridgeShapes)
  const diagnostics = []
  const actions = {}

  for (const kelas of model.classes) {
    for (const state of kelas.states) {
      const kunci = `${kelas.name}.state.${state.name}`
      const statements = asts[kunci]
      if (!Array.isArray(statements)) continue // action gagal parse (O001/O002)
      const hasil = checker.run(kelas, { state }, statements)
      diagnostics.push(...hasil.diagnostics)
      actions[kunci] = hasil.meta
    }
    for (const operasi of kelas.operations) {
      if (operasi.body === null) continue
      const kunci = `${kelas.name}.op.${operasi.name}`
      const statements = asts[kunci]
      if (!Array.isArray(statements)) continue
      const hasil = checker.run(kelas, { operation: operasi }, statements)
      diagnostics.push(...hasil.diagnostics)
      actions[kunci] = hasil.meta
    }
  }

  return { diagnostics, actions, bridgeShapes }
}

// API untuk tes/unit dan pemakai lain: periksa satu action.
export function checkAction(model, kelas, konteks, statements, options = {}) {
  const checker = new Checker(model, options.bridgeShapes ?? new Map())
  return checker.run(kelas, konteks, statements)
}

class Checker {
  constructor(model, bridgeShapes) {
    this.model = model
    this.classes = model.classes
    this.relationships = model.relationships
    this.bridgeShapes = bridgeShapes
    this.enums = Array.isArray(model.enums) ? model.enums : []
    this.enumNames = new Set(this.enums.map((e) => e.name))
  }

  run(kelas, konteks, statements) {
    this.kelas = kelas
    this.state = konteks.state ?? null
    this.operasi = konteks.operation ?? null
    this.diagnostics = []
    this.vars = new Map()
    this.varOrder = []
    this.undefinedReported = new Set()
    this.whereCandidate = null
    this.whereAliases = new Set()
    this.hops = []
    this.usedRcvd = new Map()
    this.rcvd = this.state ? this.hitungRcvd(kelas, this.state) : null
    this.baseWhere = this.state
      ? { class: kelas.name, state: this.state.name }
      : { class: kelas.name, operation: this.operasi.name }

    this.periksaStatements(statements)

    return {
      diagnostics: this.diagnostics,
      meta: {
        vars: this.varOrder.map((v) => ({ name: v.name, type: v.type, pos: v.pos, kind: v.kind })),
        hops: this.hops,
        rcvdEvt: [...this.usedRcvd].map(([name, info]) => ({ name, type: info.type })),
      },
    }
  }

  // ---------- diagnostik ----------

  err(code, message, pos) {
    const where = { ...this.baseWhere }
    if (pos && typeof pos.line === 'number') {
      where.line = pos.line
      where.col = pos.col
    }
    this.diagnostics.push(makeDiagnostic('error', code, message, where))
  }

  // ---------- resolusi model ----------

  resolveClass(nama) {
    if (typeof nama !== 'string') return { kelas: null, ambigu: false }
    const kunci = nama.toLowerCase()
    const cocok = this.classes.filter(
      (k) => k.name.toLowerCase() === kunci || k.kl.toLowerCase() === kunci,
    )
    if (cocok.length === 1) return { kelas: cocok[0], ambigu: false }
    if (cocok.length > 1) return { kelas: null, ambigu: true, kandidat: cocok }
    return { kelas: null, ambigu: false }
  }

  classOrError(nama, pos) {
    const hasil = this.resolveClass(nama)
    if (hasil.kelas) return hasil.kelas
    if (hasil.ambigu) {
      this.err('T002', `referensi class "${nama}" ambigu (${hasil.kandidat.map((k) => k.name).join(', ')})`, pos)
      return null
    }
    const kandidat = this.classes.flatMap((k) => [k.name, k.kl])
    this.err('T002', `class "${nama}" tidak ditemukan${withSuggestion(nama, kandidat)}`, pos)
    return null
  }

  classById(id) {
    return this.classes.find((k) => k.id === id) ?? null
  }

  classByCanonical(nama) {
    return this.classes.find((k) => k.name === nama) ?? null
  }

  cariRelasi(nama) {
    const persis = this.relationships.find((r) => r.id === nama)
    if (persis) return persis
    const kunci = nama.toLowerCase()
    const cocok = this.relationships.filter((r) => r.id.toLowerCase() === kunci)
    return cocok.length === 1 ? cocok[0] : null
  }

  // data_type JSON → tipe semantic; nama class di ref<>/set<> dinormalkan
  // lewat KL/nama (D11).
  tipeData(dataType) {
    if (typeof dataType === 'string' && this.enumNames.has(dataType)) return T.enumType(dataType)
    const tipe = T.fromDataType(dataType)
    if (T.isRef(tipe)) {
      const hasil = this.resolveClass(T.refClass(tipe))
      return hasil.kelas ? T.ref(hasil.kelas.name) : tipe
    }
    if (T.isSet(tipe)) {
      const hasil = this.resolveClass(T.setClass(tipe))
      return hasil.kelas ? T.set(hasil.kelas.name) : tipe
    }
    return tipe
  }

  // Atribut referential menyimpan nilai naming milik class target (spec §6.4).
  tipeAtribut(kelas, attr) {
    if (attr.attributeType === 'referential_attribute') {
      const target = this.classById(attr.targetId)
      if (!target) return T.UNKNOWN
      const naming = target.attributes.find((a) => a.naming)
      return naming ? this.tipeData(naming.dataType) : T.UNKNOWN
    }
    return this.tipeData(attr.dataType)
  }

  // Atribut bernama `id`: atribut id bila ada; jika tidak, tepat satu naming
  // attribute (spec §6.4).
  cariAtribut(kelas, nama) {
    const langsung = kelas.attributes.find((a) => a.name === nama)
    if (langsung) return langsung
    if (nama === 'id') {
      const naming = kelas.attributes.filter((a) => a.naming)
      if (naming.length === 1) return naming[0]
    }
    return null
  }

  // ---------- tabel variabel ----------

  getVar(nama) {
    return this.vars.get(nama) ?? null
  }

  laporUndefined(nama, pos) {
    if (this.undefinedReported.has(nama)) return
    this.undefinedReported.add(nama)
    this.err('T001', `variabel "${nama}" dipakai sebelum didefinisikan`, pos)
  }

  defineVar(nama, tipe, pos, kind) {
    const ada = this.vars.get(nama)
    if (ada) {
      if (ada.type === T.UNKNOWN && tipe !== T.UNKNOWN) {
        ada.type = tipe // unknown bukan tipe nyata; assignment pertama yang diketahui mengisi
      } else if (ada.type !== T.UNKNOWN && tipe !== T.UNKNOWN && !T.compatible(ada.type, tipe)) {
        this.err('T009', `variabel "${nama}" sudah bertipe ${ada.type}, tidak bisa diubah menjadi ${tipe}`, pos)
      }
      return ada
    }
    const variabel = { name: nama, type: tipe, pos, kind }
    this.vars.set(nama, variabel)
    this.varOrder.push(variabel)
    return variabel
  }

  // Nama yang bisa menjadi objek atribut/instance call: variabel, self,
  // selected (di where), atau alias kandidat select.
  resolveObj(nama, pos) {
    if (this.whereCandidate !== null && this.whereAliases.has(nama)) {
      return { tipe: this.whereCandidate, kelas: this.classByCanonical(T.refClass(this.whereCandidate)) }
    }
    if (nama === 'self') {
      return { tipe: T.ref(this.kelas.name), kelas: this.kelas }
    }
    if (nama === 'selected') {
      this.err('T010', '"selected" hanya tersedia di dalam klausa where', pos)
      return { tipe: T.UNKNOWN, kelas: null }
    }
    if (nama === 'rcvd_evt' || nama === 'param') {
      this.err('T010', `"${nama}" harus diikuti ".nama" dan hanya tersedia di konteksnya`, pos)
      return { tipe: T.UNKNOWN, kelas: null }
    }
    const variabel = this.getVar(nama)
    if (!variabel) {
      this.laporUndefined(nama, pos)
      return { tipe: T.UNKNOWN, kelas: null }
    }
    const kelas = T.isRef(variabel.type) ? this.classByCanonical(T.refClass(variabel.type)) : null
    return { tipe: variabel.type, kelas }
  }

  withWhere(candidate, aliases, fn) {
    const lamaCandidate = this.whereCandidate
    const lamaAliases = this.whereAliases
    this.whereCandidate = candidate
    this.whereAliases = aliases
    try {
      fn()
    } finally {
      this.whereCandidate = lamaCandidate
      this.whereAliases = lamaAliases
    }
  }

  // ---------- statement ----------

  periksaStatements(statements) {
    for (const statement of statements) this.periksaStatement(statement)
  }

  periksaStatement(node) {
    switch (node.type) {
      case 'Assign': return this.periksaAssign(node)
      case 'Create': return this.periksaCreate(node)
      case 'Delete': return this.periksaDelete(node)
      case 'Select': return this.periksaSelect(node)
      case 'Relate': return this.periksaRelate(node, 'relate')
      case 'Unrelate': return this.periksaRelate(node, 'unrelate')
      case 'Generate': return this.periksaGenerate(node)
      case 'If': return this.periksaIf(node)
      case 'ForEach': return this.periksaForEach(node)
      case 'CallStmt': return this.periksaExpr(node.call)
      case 'Return': return this.periksaReturn(node)
      case 'Unsupported': return undefined // W003 ditangani generator (T5)
      default: return undefined
    }
  }

  periksaAssign(node) {
    const tipeNilai = this.periksaExpr(node.value)

    if (node.target.type === 'Var') {
      const nama = node.target.name
      if (NAMA_KHUSUS.has(nama)) {
        this.err('T010', `"${nama}" tidak bisa dijadikan target assignment`, node.target.pos)
        return
      }
      this.defineVar(nama, tipeNilai, node.target.pos, 'assign')
      return
    }

    if (node.target.type === 'Attr') {
      const obj = this.resolveObj(node.target.obj, node.target.pos)
      if (obj.tipe === T.UNKNOWN) return
      if (!T.isRef(obj.tipe)) {
        this.err('T008', `atribut "${node.target.attr}" tidak bisa diakses pada tipe ${obj.tipe} (bukan referensi instance)`, node.target.pos)
        return
      }
      const kelas = obj.kelas
      if (!kelas) return
      const attr = this.cariAtribut(kelas, node.target.attr)
      if (!attr) {
        this.laporAtributTidakAda(kelas, node.target.attr, node.target.pos)
        return
      }
      const tipeTarget = this.tipeAtribut(kelas, attr)
      if (!T.compatible(tipeTarget, tipeNilai)) {
        this.err('T008', `tidak bisa menetapkan ${tipeNilai} ke atribut "${node.target.attr}" bertipe ${tipeTarget} pada ${kelas.name}`, node.value.pos ?? node.target.pos)
      }
    }
  }

  periksaCreate(node) {
    const kelas = this.classOrError(node.classRef, node.pos)
    if (!kelas) {
      this.defineVar(node.var, T.UNKNOWN, node.pos, 'create')
      return
    }
    if (kelas.kind === 'external') {
      this.err('T002', `class "${kelas.name}" adalah external entity dan tidak bisa diinstansiasi`, node.pos)
      this.defineVar(node.var, T.UNKNOWN, node.pos, 'create')
      return
    }
    this.defineVar(node.var, T.ref(kelas.name), node.pos, 'create')
  }

  periksaDelete(node) {
    const obj = this.resolveObj(node.var, node.pos)
    if (obj.tipe === T.UNKNOWN) return
    if (!T.isRef(obj.tipe)) {
      this.err('T008', `delete membutuhkan referensi instance, "${node.var}" bertipe ${obj.tipe}`, node.pos)
    }
  }

  periksaSelect(node) {
    let kandidat = null

    if (node.source.from === 'instances') {
      kandidat = this.classOrError(node.source.classRef, node.pos)
    } else {
      const mulai = this.resolveObj(node.source.start, node.pos)
      if (mulai.tipe === T.UNKNOWN) {
        kandidat = null
      } else if (!T.isRef(mulai.tipe)) {
        this.err('T008', `select related membutuhkan referensi instance, "${node.source.start}" bertipe ${mulai.tipe}`, node.pos)
        kandidat = null
      } else {
        let sekarang = mulai.kelas
        for (const hop of node.source.hops) {
          if (!sekarang) break
          sekarang = this.resolveHop(hop, sekarang)
        }
        kandidat = sekarang
      }
    }

    if (kandidat !== null) {
      const tipeKandidat = T.ref(kandidat.name)
      const alias = new Set(['selected', node.var, bentukTunggal(node.var)])
      this.withWhere(tipeKandidat, alias, () => {
        if (node.where === null) return
        const tipe = this.periksaExpr(node.where)
        if (tipe !== T.UNKNOWN && tipe !== 'boolean') {
          this.err('T008', `kondisi where harus boolean, ditemukan ${tipe}`, node.where.pos)
        }
      })
    }

    const tipeHasil = kandidat === null
      ? T.UNKNOWN
      : (node.card === 'many' ? T.set(kandidat.name) : T.ref(kandidat.name))
    this.defineVar(node.var, tipeHasil, node.pos, 'select')
  }

  resolveHop(hop, kelasSekarang) {
    const aKelas = this.resolveClass(hop.a)
    const bKelas = this.resolveClass(hop.b)
    const aRel = this.cariRelasi(hop.a)
    const bRel = this.cariRelasi(hop.b)

    let rel = null
    let berikut = null

    if (aKelas.kelas && bRel) {
      rel = bRel
      berikut = aKelas.kelas
    } else if (bKelas.kelas && aRel) {
      rel = aRel
      berikut = bKelas.kelas
    } else if (aKelas.ambigu || bKelas.ambigu) {
      const nama = aKelas.ambigu ? hop.a : hop.b
      this.err('T002', `referensi class "${nama}" ambigu`, hop.pos)
      return null
    } else if (aKelas.kelas && bKelas.kelas) {
      this.err('T004', `relasi pada hop ->${hop.a}[${hop.b}] tidak ditemukan${withSuggestion(hop.b, this.relationships.map((r) => r.id))}`, hop.pos)
      return null
    } else if (aRel && bRel) {
      this.err('T002', `class pada hop ->${hop.a}[${hop.b}] tidak ditemukan`, hop.pos)
      return null
    } else if (aKelas.kelas) {
      this.err('T004', `relasi "${hop.b}" tidak ditemukan${withSuggestion(hop.b, this.relationships.map((r) => r.id))}`, hop.pos)
      return null
    } else if (bKelas.kelas) {
      this.err('T004', `relasi "${hop.a}" tidak ditemukan${withSuggestion(hop.a, this.relationships.map((r) => r.id))}`, hop.pos)
      return null
    } else {
      this.err('T002', `class "${hop.a}" tidak ditemukan${withSuggestion(hop.a, this.classes.flatMap((k) => [k.name, k.kl]))}`, hop.pos)
      return null
    }

    if (rel.type === 'associative') {
      if (rel.skipped || !rel.associativeClass) {
        this.err('T004', `relasi "${rel.id}" tidak bisa dinavigasi`, hop.pos)
        return null
      }
      const awalOk = kelasSekarang.name === rel.from || kelasSekarang.name === rel.to
      const assocOk = berikut.name === rel.associativeClass
      const dariAssoc = kelasSekarang.name === rel.associativeClass
        && (berikut.name === rel.from || berikut.name === rel.to)
      if (!((awalOk && assocOk) || dariAssoc)) {
        this.err('T004', `relasi "${rel.id}" tidak menghubungkan "${kelasSekarang.name}" dengan "${berikut.name}"`, hop.pos)
        return null
      }
      const peta = {
        relation: rel.id,
        direction: kelasSekarang.name === rel.from ? 'maju' : 'mundur',
        from: kelasSekarang.name,
        to: berikut.name,
      }
      hop.resolved = peta
      this.hops.push({ ...peta, pos: hop.pos })
      return berikut
    }

    if (rel.type === 'generalization') {
      if (rel.skipped || !rel.superclass || !Array.isArray(rel.subclasses)) {
        this.err('T004', `relasi "${rel.id}" tidak bisa dinavigasi`, hop.pos)
        return null
      }
      const superOk = kelasSekarang.name === rel.superclass && rel.subclasses.includes(berikut.name)
      const subOk = rel.subclasses.includes(kelasSekarang.name) && berikut.name === rel.superclass
      if (!superOk && !subOk) {
        this.err('T004', `relasi "${rel.id}" tidak menghubungkan "${kelasSekarang.name}" dengan "${berikut.name}"`, hop.pos)
        return null
      }
      const peta = {
        relation: rel.id,
        direction: superOk ? 'maju' : 'mundur',
        from: kelasSekarang.name,
        to: berikut.name,
      }
      hop.resolved = peta
      this.hops.push({ ...peta, pos: hop.pos })
      return berikut
    }

    if (rel.type !== 'binary' || rel.skipped || rel.holder === null) {
      this.err('T004', `relasi "${rel.id}" tidak punya pemegang sehingga tidak bisa dinavigasi`, hop.pos)
      return null
    }
    if (rel.from === rel.to) {
      this.err('T004', `relasi "${rel.id}" reflexive tidak bisa dinavigasi`, hop.pos)
      return null
    }
    if (kelasSekarang.name !== rel.from && kelasSekarang.name !== rel.to) {
      this.err('T004', `relasi "${rel.id}" tidak menghubungkan class "${kelasSekarang.name}"`, hop.pos)
      return null
    }

    const kelasLain = kelasSekarang.name === rel.from ? rel.to : rel.from
    if (berikut.name !== kelasLain) {
      this.err('T004', `relasi "${rel.id}" tidak menghubungkan "${kelasSekarang.name}" dengan "${berikut.name}"`, hop.pos)
      return null
    }

    const arah = kelasSekarang.name === rel.from ? 'maju' : 'mundur'
    const peta = { relation: rel.id, direction: arah, from: kelasSekarang.name, to: berikut.name }
    hop.resolved = peta
    this.hops.push({ ...peta, pos: hop.pos })
    return berikut
  }

  periksaRelate(node, jenis) {
    const rel = this.cariRelasi(node.rel)
    if (!rel) {
      this.err('T004', `relasi "${node.rel}" tidak ditemukan${withSuggestion(node.rel, this.relationships.map((r) => r.id))}`, node.pos)
      return
    }
    if (rel.type === 'associative') {
      if (rel.skipped || !rel.associativeClass) {
        this.err('T004', `relasi "${rel.id}" tidak bisa di-${jenis}`, node.pos)
        return
      }
      const a = this.resolveObj(node.a, node.pos)
      const b = this.resolveObj(node.b, node.pos)
      if (a.tipe === T.UNKNOWN || b.tipe === T.UNKNOWN) return
      if (!T.isRef(a.tipe) || !T.isRef(b.tipe)) {
        this.err('T011', `operand ${jenis} harus referensi instance`, node.pos)
        return
      }
      const kelasA = T.refClass(a.tipe)
      const kelasB = T.refClass(b.tipe)
      const cocok = (kelasA === rel.from && kelasB === rel.to)
        || (kelasA === rel.to && kelasB === rel.from)
      if (!cocok) {
        this.err('T011', `operand ${jenis} tidak cocok dengan relasi "${rel.id}" (${rel.from}, ${rel.to}); ditemukan (${kelasA}, ${kelasB})`, node.pos)
      }
      if (node.using === null || node.using === undefined) {
        this.err('T011', `${jenis} relasi associative "${rel.id}" membutuhkan "using <variabel>" bertipe ${rel.associativeClass}`, node.pos)
        return
      }
      const wadah = this.resolveObj(node.using, node.pos)
      if (wadah.tipe === T.UNKNOWN) return
      if (!T.isRef(wadah.tipe) || T.refClass(wadah.tipe) !== rel.associativeClass) {
        this.err('T011', `variabel "using" untuk relasi "${rel.id}" harus bertipe ${rel.associativeClass}`, node.pos)
      }
      return
    }

    if (rel.type === 'generalization') {
      if (rel.skipped || !rel.superclass || !Array.isArray(rel.subclasses)) {
        this.err('T004', `relasi "${rel.id}" tidak bisa di-${jenis}`, node.pos)
        return
      }
      const a = this.resolveObj(node.a, node.pos)
      const b = this.resolveObj(node.b, node.pos)
      if (a.tipe === T.UNKNOWN || b.tipe === T.UNKNOWN) return
      if (!T.isRef(a.tipe) || !T.isRef(b.tipe)) {
        this.err('T011', `operand ${jenis} harus referensi instance`, node.pos)
        return
      }
      const kelasA = T.refClass(a.tipe)
      const kelasB = T.refClass(b.tipe)
      const cocok = (kelasA === rel.superclass && rel.subclasses.includes(kelasB))
        || (kelasB === rel.superclass && rel.subclasses.includes(kelasA))
      if (!cocok) {
        this.err('T011', `operand ${jenis} tidak cocok dengan relasi "${rel.id}" (${rel.superclass}, ${rel.subclasses.join('/')}); ditemukan (${kelasA}, ${kelasB})`, node.pos)
      }
      return
    }

    if (rel.type !== 'binary' || rel.skipped || rel.holder === null) {
      this.err('T004', `relasi "${rel.id}" tidak punya pemegang sehingga tidak bisa di-${jenis}`, node.pos)
      return
    }
    if (rel.from === rel.to) {
      this.err('T004', `relasi "${rel.id}" reflexive tidak bisa di-${jenis}`, node.pos)
      return
    }

    const a = this.resolveObj(node.a, node.pos)
    const b = this.resolveObj(node.b, node.pos)
    if (a.tipe === T.UNKNOWN || b.tipe === T.UNKNOWN) return
    if (!T.isRef(a.tipe) || !T.isRef(b.tipe)) {
      this.err('T011', `operand ${jenis} harus referensi instance`, node.pos)
      return
    }

    const kelasA = T.refClass(a.tipe)
    const kelasB = T.refClass(b.tipe)
    const cocok = (kelasA === rel.from && kelasB === rel.to)
      || (kelasA === rel.to && kelasB === rel.from)
    if (!cocok) {
      this.err('T011', `operand ${jenis} tidak cocok dengan relasi "${rel.id}" (${rel.from}, ${rel.to}); ditemukan (${kelasA}, ${kelasB})`, node.pos)
    }
  }

  periksaGenerate(node) {
    const target = this.resolveObj(node.target, node.pos)
    if (target.tipe === T.UNKNOWN) {
      this.checkArgs(node, null)
      return
    }
    if (!T.isRef(target.tipe)) {
      this.err('T005', `target generate harus referensi instance, "${node.target}" bertipe ${target.tipe}`, node.pos)
      this.checkArgs(node, null)
      return
    }

    const kelas = target.kelas
    if (!kelas) {
      this.checkArgs(node, null)
      return
    }
    if (kelas.kind !== 'active') {
      this.err('T005', `target generate "${node.target}" bukan active class (${kelas.name})`, node.pos)
      this.checkArgs(node, null)
      return
    }

    let event = null
    if (node.label !== null) {
      event = kelas.events.find((e) => e.id === node.label && e.name === node.event) ?? null
      if (!event) {
        const idAda = kelas.events.find((e) => e.id === node.label)
        if (idAda) {
          this.err('T005', `label "${node.label}" milik event "${idAda.name}", bukan "${node.event}" pada ${kelas.name}`, node.pos)
        } else {
          this.err('T005', `event "${node.label}:${node.event}" tidak terdefinisi pada ${kelas.name}${withSuggestion(node.event, kelas.events.map((e) => e.name))}`, node.pos)
        }
      }
    } else {
      event = kelas.events.find((e) => e.name === node.event) ?? null
      if (!event) {
        this.err('T005', `event "${node.event}" tidak terdefinisi pada ${kelas.name}${withSuggestion(node.event, kelas.events.map((e) => e.name))}`, node.pos)
      }
    }

    this.checkArgs(node, event ? event.params : null)
  }

  periksaIf(node) {
    for (const branch of node.branches) {
      const tipe = this.periksaExpr(branch.cond)
      if (tipe !== T.UNKNOWN && tipe !== 'boolean') {
        this.err('T008', `kondisi if harus boolean, ditemukan ${tipe}`, branch.cond.pos)
      }
      this.periksaStatements(branch.body)
    }
    if (node.elseBody !== null) this.periksaStatements(node.elseBody)
  }

  periksaForEach(node) {
    const sumber = this.resolveObj(node.set, node.pos)
    let elemen = T.UNKNOWN
    if (sumber.tipe === T.UNKNOWN) {
      elemen = T.UNKNOWN
    } else if (!T.isSet(sumber.tipe)) {
      this.err('T012', `for each membutuhkan himpunan, "${node.set}" bertipe ${sumber.tipe}`, node.pos)
      elemen = T.UNKNOWN
    } else {
      elemen = T.ref(T.setClass(sumber.tipe))
    }
    this.defineVar(node.var, elemen, node.pos, 'loop')
    this.periksaStatements(node.body)
  }

  periksaReturn(node) {
    if (!this.operasi) {
      this.err('T010', 'return hanya tersedia di body operasi', node.pos)
      if (node.value !== null) this.periksaExpr(node.value)
      return
    }

    const diharapkan = this.operasi.returnType === null
      ? null
      : this.tipeData(this.operasi.returnType)

    if (node.value === null) {
      if (diharapkan !== null) {
        this.err('T013', `operasi "${this.operasi.name}" harus mengembalikan ${diharapkan}`, node.pos)
      }
      return
    }

    const aktual = this.periksaExpr(node.value)
    if (diharapkan === null) {
      this.err('T013', `operasi "${this.operasi.name}" tidak mengembalikan nilai`, node.value.pos ?? node.pos)
      return
    }
    if (!T.compatible(diharapkan, aktual)) {
      this.err('T013', `tipe return tidak cocok: diharapkan ${diharapkan}, ditemukan ${aktual}`, node.value.pos ?? node.pos)
    }
  }

  // ---------- ekspresi ----------

  periksaExpr(node) {
    let tipe = T.UNKNOWN

    switch (node.type) {
      case 'Int': tipe = 'integer'; break
      case 'Real': tipe = 'real'; break
      case 'Str': tipe = 'string'; break
      case 'Bool': tipe = 'boolean'; break
      case 'CurrentTime': tipe = 'datetime'; break
      case 'Duration': tipe = 'duration'; break
      case 'EnumLit': tipe = this.periksaEnumLit(node); break
      case 'Var': tipe = this.resolveObj(node.name, node.pos).tipe; break
      case 'Attr': tipe = this.periksaAttr(node); break
      case 'EvtParam': tipe = this.periksaEvtParam(node); break
      case 'OpParam': tipe = this.periksaOpParam(node); break
      case 'Unary': tipe = this.periksaUnary(node); break
      case 'Binary': tipe = this.periksaBinary(node); break
      case 'Test': tipe = this.periksaTest(node); break
      case 'Call': tipe = this.periksaCall(node); break
      default: tipe = T.UNKNOWN
    }

    node.ty = tipe
    return tipe
  }

  periksaEnumLit(node) {
    const enumDef = this.enums.find((e) => e.name === node.enumName)
    if (!enumDef) {
      this.err('T008', `enumerasi "${node.enumName}" tidak ditemukan`, node.pos)
      return T.UNKNOWN
    }
    if (!enumDef.values.includes(node.value)) {
      this.err('T008', `nilai "${node.value}" tidak ada pada enumerasi "${node.enumName}"`, node.pos)
    }
    return T.enumType(enumDef.name)
  }

  periksaAttr(node) {
    const obj = this.resolveObj(node.obj, node.pos)
    if (obj.tipe === T.UNKNOWN) return T.UNKNOWN
    if (!T.isRef(obj.tipe)) {
      this.err('T008', `atribut "${node.attr}" tidak bisa diakses pada tipe ${obj.tipe} (bukan referensi instance)`, node.pos)
      return T.UNKNOWN
    }
    const kelas = obj.kelas
    if (!kelas) return T.UNKNOWN
    const attr = this.cariAtribut(kelas, node.attr)
    if (!attr) {
      this.laporAtributTidakAda(kelas, node.attr, node.pos)
      return T.UNKNOWN
    }
    return this.tipeAtribut(kelas, attr)
  }

  laporAtributTidakAda(kelas, nama, pos) {
    const saran = withSuggestion(nama, kelas.attributes.map((a) => a.name))
    this.err('T003', `atribut "${nama}" tidak ada pada ${kelas.name}${saran}`, pos)
  }

  periksaEvtParam(node) {
    if (!this.state) {
      this.err('T010', '"rcvd_evt" hanya tersedia di entry action state', node.pos)
      return T.UNKNOWN
    }
    if (this.rcvd.initial) {
      this.err('T010', `"rcvd_evt" tidak tersedia di state awal "${this.state.name}"`, node.pos)
      return T.UNKNOWN
    }
    if (this.rcvd.incoming.length === 0) {
      this.err('T010', `state "${this.state.name}" tidak punya transisi masuk sehingga "rcvd_evt" tidak tersedia`, node.pos)
      return T.UNKNOWN
    }

    const info = this.rcvd.params.get(node.name)
    if (!info) {
      this.err('T010', `parameter "${node.name}" tidak dibawa oleh event yang masuk ke state "${this.state.name}"`, node.pos)
      return T.UNKNOWN
    }

    let tipe = info.types.size === 1 ? [...info.types][0] : T.UNKNOWN
    if (info.missing.length > 0) {
      this.err('T010', `parameter "${node.name}" tidak dibawa oleh semua transisi masuk ke state "${this.state.name}"`, node.pos)
    }
    if (info.types.size > 1) {
      this.err('T010', `parameter "${node.name}" memiliki tipe berbeda pada transisi masuk state "${this.state.name}"`, node.pos)
      tipe = T.UNKNOWN
    }

    this.usedRcvd.set(node.name, { type: tipe })
    return tipe
  }

  periksaOpParam(node) {
    if (!this.operasi) {
      this.err('T010', '"param" hanya tersedia di body operasi', node.pos)
      return T.UNKNOWN
    }
    const param = this.operasi.params.find((p) => p.name === node.name)
    if (!param) {
      this.err('T010', `parameter "${node.name}" tidak ada pada operasi "${this.operasi.name}"`, node.pos)
      return T.UNKNOWN
    }
    return this.tipeData(param.type)
  }

  periksaUnary(node) {
    const operand = this.periksaExpr(node.operand)
    const hasil = T.unaryResult(node.op, operand)
    if (hasil === null) {
      this.err('T008', `operator "${node.op}" tidak bisa dipakai pada tipe ${operand}`, node.pos)
      return T.UNKNOWN
    }
    return hasil
  }

  periksaBinary(node) {
    const kiri = this.periksaExpr(node.left)
    const kanan = this.periksaExpr(node.right)
    const hasil = T.binaryResult(node.op, kiri, kanan)
    if (hasil === null) {
      this.err('T008', `tipe tidak cocok untuk operator "${node.op}": ${kiri} dan ${kanan}`, node.pos)
      return T.UNKNOWN
    }
    return hasil
  }

  periksaTest(node) {
    const obj = this.resolveObj(node.var, node.pos)
    const tipe = obj.tipe

    if (node.fn === 'cardinality') {
      if (tipe === T.UNKNOWN) return 'integer'
      if (!T.isSet(tipe)) {
        this.err('T012', `"cardinality" membutuhkan himpunan, "${node.var}" bertipe ${tipe}`, node.pos)
      }
      return 'integer'
    }

    if (tipe === T.UNKNOWN) return 'boolean'
    if (!T.isRef(tipe) && !T.isSet(tipe)) {
      this.err('T012', `"${node.fn}" membutuhkan referensi/himpunan, "${node.var}" bertipe ${tipe}`, node.pos)
    }
    return 'boolean'
  }

  periksaCall(node) {
    const tipe = node.target.type === 'Bridge'
      ? this.periksaBridgeCall(node)
      : this.periksaInstanceCall(node)
    node.ty = tipe
    return tipe
  }

  periksaBridgeCall(node) {
    const entity = node.target.entity
    const hasil = this.resolveClass(entity)

    if (hasil.ambigu) {
      this.err('T002', `referensi class "${entity}" ambigu (${hasil.kandidat.map((k) => k.name).join(', ')})`, node.pos)
      this.checkArgs(node, null)
      return T.UNKNOWN
    }

    if (hasil.kelas && hasil.kelas.kind === 'external') {
      const kelas = hasil.kelas
      const operasi = kelas.operations.find((o) => o.name === node.name) ?? null
      if (!operasi) {
        this.err('T007', `bridge "${entity}" tidak punya fungsi "${node.name}"${withSuggestion(node.name, kelas.operations.map((o) => o.name))}`, node.pos)
        this.checkArgs(node, null)
        return T.UNKNOWN
      }
      this.checkArgs(node, operasi.params)
      return operasi.returnType === null ? T.VOID : this.tipeData(operasi.returnType)
    }

    // Tidak ada external class yang mendeklarasikan bridge ini: stub
    // disimpulkan dari pemakaian (D9). Hanya bentuk argumen yang bisa
    // diperiksa, dan harus konsisten antar-action (T007).
    this.checkArgs(node, null)
    this.checkBridgeShape(node)
    return T.UNKNOWN
  }

  periksaInstanceCall(node) {
    const obj = this.resolveObj(node.target.obj, node.pos)
    if (obj.tipe === T.UNKNOWN) {
      this.checkArgs(node, null)
      return T.UNKNOWN
    }
    if (!T.isRef(obj.tipe)) {
      this.err('T008', `operasi "${node.name}" dipanggil pada tipe ${obj.tipe} (bukan referensi instance)`, node.pos)
      this.checkArgs(node, null)
      return T.UNKNOWN
    }

    const kelas = obj.kelas
    if (!kelas) {
      this.checkArgs(node, null)
      return T.UNKNOWN
    }
    const operasi = kelas.operations.find((o) => o.name === node.name) ?? null
    if (!operasi) {
      this.err('T007', `operasi "${node.name}" tidak ada pada class ${kelas.name}${withSuggestion(node.name, kelas.operations.map((o) => o.name))}`, node.pos)
      this.checkArgs(node, null)
      return T.UNKNOWN
    }

    this.checkArgs(node, operasi.params)
    return operasi.returnType === null ? T.VOID : this.tipeData(operasi.returnType)
  }

  // ---------- argumen (T006) ----------

  checkArgs(node, expected) {
    const items = node.args.items
    const tipeAktual = items.map((item) => this.periksaExpr(item.value))

    const posisional = items.filter((item) => item.name === null)
    const bernama = items.filter((item) => item.name !== null)
    if (posisional.length > 0 && bernama.length > 0) {
      this.err('T006', 'argumen posisional dan named tidak boleh dicampur', node.pos)
    }

    if (expected === null) return

    if (bernama.length > 0) {
      const terlihat = new Set()
      items.forEach((item, i) => {
        if (item.name === null) return
        const param = expected.find((p) => p.name === item.name)
        if (!param) {
          const daftar = expected.map((p) => p.name).join(', ') || '-'
          this.err('T006', `parameter "${item.name}" tidak ada (parameter: ${daftar})`, item.value.pos ?? node.pos)
          return
        }
        if (terlihat.has(item.name)) {
          this.err('T006', `parameter "${item.name}" diberikan lebih dari sekali`, item.value.pos ?? node.pos)
        }
        terlihat.add(item.name)
        this.checkArgType(tipeAktual[i], param, item.name, item.value.pos ?? node.pos)
      })
      for (const param of expected) {
        if (!terlihat.has(param.name)) {
          this.err('T006', `parameter "${param.name}" belum diberikan`, node.pos)
        }
      }
      return
    }

    if (items.length !== expected.length) {
      this.err('T006', `jumlah argumen tidak cocok: diharapkan ${expected.length}, ditemukan ${items.length}`, node.pos)
    }
    const jumlah = Math.min(items.length, expected.length)
    for (let i = 0; i < jumlah; i += 1) {
      this.checkArgType(tipeAktual[i], expected[i], `ke-${i + 1}`, items[i].value.pos ?? node.pos)
    }
  }

  checkArgType(aktual, param, label, pos) {
    const diharapkan = this.tipeData(param.type)
    if (!T.compatible(diharapkan, aktual)) {
      this.err('T006', `tipe argumen ${label} tidak cocok: diharapkan ${diharapkan}, ditemukan ${aktual}`, pos)
    }
  }

  // ---------- bridge tak terdeklarasi (T007) ----------

  checkBridgeShape(node) {
    const kunci = `${node.target.entity}::${node.name}`
    const bentuk = {
      named: node.args.items.every((item) => item.name !== null),
      names: node.args.items.map((item) => item.name ?? '#'),
    }
    const ada = this.bridgeShapes.get(kunci)
    if (!ada) {
      this.bridgeShapes.set(kunci, { bentuk, pos: node.pos, entity: node.target.entity, name: node.name })
      return
    }
    if (ada.bentuk.named !== bentuk.named || ada.bentuk.names.length !== bentuk.names.length
      || ada.bentuk.names.some((nama, i) => nama !== bentuk.names[i])) {
      const lokasi = ada.pos ? `${ada.pos.line}:${ada.pos.col}` : '?'
      this.err('T007', `bridge tak terdeklarasi "${kunci}" dipanggil dengan bentuk argumen berbeda dari pemakaian pertama (${lokasi})`, node.pos)
    }
  }

  // ---------- rcvd_evt ----------

  hitungRcvd(kelas, state) {
    const initial = kelas.stateInitial === state.name
    const incoming = kelas.transitions.filter((t) => t.to === state.name)
    const params = new Map()

    for (const transisi of incoming) {
      const event = kelas.events.find((e) => e.name === transisi.event)
      if (!event) continue
      for (const param of event.params) {
        const tipe = this.tipeData(param.type)
        if (!params.has(param.name)) params.set(param.name, { types: new Set(), missing: [] })
        params.get(param.name).types.add(tipe)
      }
    }

    for (const [nama, info] of params) {
      info.missing = incoming.filter((transisi) => {
        const event = kelas.events.find((e) => e.name === transisi.event)
        return !event || !event.params.some((p) => p.name === nama)
      })
    }

    return { initial, incoming, params }
  }
}

// Bentuk tunggal generik untuk alias di dalam where: "items" → "item",
// "categories" → "category". Dipakai karena fixture pos menulis
// `select many items ... where (item.transactionId == ...)`.
function bentukTunggal(nama) {
  if (nama.length > 3 && nama.endsWith('ies')) return `${nama.slice(0, -3)}y`
  if (nama.length > 1 && nama.endsWith('s') && !nama.endsWith('ss')) return nama.slice(0, -1)
  return nama
}
