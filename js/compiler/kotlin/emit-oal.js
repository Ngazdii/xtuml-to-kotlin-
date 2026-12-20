// emit-oal.js — penerjemah AST OAL beranotasi → Kotlin (spec §8.8).
//
// Semua keputusan tipe datang dari checker (node.ty, meta.vars, meta.rcvdEvt);
// modul ini tidak menebak tipe (R12). Variabel OAL di-hoist di awal fungsi
// karena OAL function-scope sedangkan Kotlin block-scope. Nama variabel yang
// bentrok dengan parameter fungsi/`rcvdEvt` diganti akhiran `_var` agar tetap
// kompilasi tanpa mengubah arti `param.x`.

import { makeDiagnostic } from '../diagnostics.js'
import { ident, baseName, upperFirst, operationName } from './naming.js'
import { kutipKotlin } from '../normalize.js'
import * as T from '../sema/types.js'
import { Writer } from './writer.js'

// ---------- API ----------

// Terjemahkan satu action. `konteks` = {kind, kelas, state, operation, meta};
// `gen` = {model, asts, actions, navIndex, diagnostics, fragments}.
export function emitAction(statements, konteks, w, gen) {
  const emitter = new Emitter(konteks, gen)
  emitter.emit(statements, w)
  return emitter
}

// Tulis isi fungsi ke Writer sementara pada indentasi yang sama, salin ke `w`,
// dan kembalikan teksnya untuk `fragments` (tab Action).
export function captureAt(w, callback) {
  const sub = new Writer()
  sub.depth = w.depth
  callback(sub)
  w.lines.push(...sub.lines)
  return sub.lines.join('\n')
}

// ---------- implementasi ----------

class Emitter {
  constructor(konteks, gen) {
    this.kelas = konteks.kelas
    this.state = konteks.state ?? null
    this.operation = konteks.operation ?? null
    this.meta = konteks.meta ?? { vars: [], hops: [], rcvdEvt: [] }
    this.gen = gen
    this.model = gen.model
    this.diagnostics = gen.diagnostics
    this.where = null

    this.vars = new Map(this.meta.vars.map((v) => [v.name, v.type]))
    this.varNames = new Map()
    this.reserved = new Set(
      this.operation ? this.operation.params.map((p) => p.name) : ['rcvdEvt'],
    )
    this.pakaiNama = new Set(this.reserved)

    for (const v of this.meta.vars) {
      let dasar = baseName(v.name)
      if (this.pakaiNama.has(dasar) || dasar === 'self' || dasar === 'selected') dasar = `${dasar}_var`
      while (this.pakaiNama.has(dasar)) dasar = `${dasar}_`
      this.pakaiNama.add(dasar)
      this.varNames.set(v.name, ident(dasar))
    }
  }

  // ---------- kerangka action ----------

  emit(statements, w) {
    const rcvd = this.emitRcvd(w)
    const hoist = this.emitHoisted(w)
    if ((rcvd || hoist) && statements.length > 0) w.blank()

    for (const statement of statements) this.statement(statement, w)

    // Spec §8.8: operasi non-void ditutup dengan throw agar Kotlin yakin
    // semua cabang mengembalikan nilai.
    if (this.operation && this.operation.returnType !== null) {
      w.line(`throw IllegalStateException(${kutipKotlin('tidak ada return')})`)
    }
  }

  emitRcvd(w) {
    if (this.state === null) return false
    let ada = false
    for (const info of this.meta.rcvdEvt) {
      const cabang = []
      for (const transisi of this.kelas.transitions) {
        if (transisi.to !== this.state.name) continue
        const event = this.kelas.events.find((e) => e.name === transisi.event)
        if (!event || !event.params.some((p) => p.name === info.name)) continue
        cabang.push(`is ${this.eventTypeNameOf(this.kelas)}.${this.eventClassNameOf(event.name)} -> rcvdEvt.${ident(info.name)}`)
      }
      w.line(`val ${this.rcvdName(info.name)}: ${T.kotlinType(info.type)} = when (rcvdEvt) {`)
      w.indent(() => {
        for (const baris of cabang) w.line(baris)
        w.line(`else -> error(${kutipKotlin(`rcvd_evt.${info.name} tidak tersedia`)})`)
      })
      w.line('}')
      ada = true
    }
    return ada
  }

  emitHoisted(w) {
    if (this.meta.vars.length === 0) return false
    for (const v of this.meta.vars) {
      w.line(`var ${this.varNames.get(v.name)}: ${this.hoistType(v.type)} = ${this.defaultFor(v.type)}`)
    }
    return true
  }

  hoistType(tipe) {
    if (T.isSet(tipe)) return `List<${T.setClass(tipe)}>`
    return T.kotlinType(tipe)
  }

  defaultFor(tipe) {
    if (T.isRef(tipe)) return 'null'
    if (T.isSet(tipe)) return 'emptyList()'
    if (T.isEnum(tipe)) {
      const nama = T.enumName(tipe)
      const enumDef = (this.model?.enums ?? []).find((e) => e.name === nama)
      return enumDef && enumDef.values.length > 0 ? `${ident(nama)}.${ident(enumDef.values[0])}` : 'null'
    }
    const peta = {
      integer: '0',
      real: '0.0',
      string: '""',
      boolean: 'false',
      datetime: 'Instant.EPOCH',
      duration: 'Duration.ZERO',
      id: 'UUID.randomUUID()',
      unknown: 'null',
      void: 'Unit',
    }
    return peta[tipe] ?? 'null'
  }

  // ---------- statement ----------

  statement(node, w) {
    switch (node.type) {
      case 'Assign': return this.assign(node, w)
      case 'Create': return this.create(node, w)
      case 'Delete': return w.line(`${this.refAccess(node.var)}.delete()`)
      case 'Select': return this.select(node, w)
      case 'Relate': return this.relate(node, w, false)
      case 'Unrelate': return this.relate(node, w, true)
      case 'Generate': return this.generate(node, w)
      case 'If': return this.ifStatement(node, w)
      case 'ForEach': return this.forEach(node, w)
      case 'CallStmt': return w.line(this.expr(node.call))
      case 'Return': return this.returnStatement(node, w)
      case 'Unsupported': return this.unsupported(node, w)
      default:
        this.warn(`pernyataan OAL "${node.type}" belum diterjemahkan`, node.pos)
        return w.line(`// OAL (belum diterjemahkan): ${node.type}`)
    }
  }

  assign(node, w) {
    if (node.target.type === 'Var') {
      const nama = this.varNames.get(node.target.name) ?? ident(node.target.name)
      const tipe = this.vars.get(node.target.name) ?? T.UNKNOWN
      w.line(`${nama} = ${this.coerce(this.expr(node.value), tipe, node.value.ty)}`)
      return
    }

    const kelas = this.classOf(node.target.obj)
    const tipe = kelas ? this.attrType(kelas, node.target.attr) : T.UNKNOWN
    w.line(`${this.attrAccess(node.target.obj, node.target.attr)} = ${this.coerce(this.expr(node.value), tipe, node.value.ty)}`)
  }

  create(node, w) {
    const kelas = this.resolveClass(node.classRef)
    const nama = this.varNames.get(node.var) ?? ident(node.var)
    const tipe = kelas ? ident(kelas.name) : ident(node.classRef)
    w.line(`${nama} = ${tipe}().also { /* terdaftar di init */ }`)
  }

  select(node, w) {
    const nama = this.varNames.get(node.var) ?? ident(node.var)
    w.line(`${nama} = ${this.selectExpression(node)}`)
  }

  selectExpression(node) {
    if (node.source.from === 'instances') {
      const kelas = this.resolveClass(node.source.classRef)
      const tipe = kelas ? ident(kelas.name) : ident(node.source.classRef)
      if (node.card === 'many') {
        if (node.where === null) return `${tipe}.instances.toList()`
        return `${tipe}.instances.filter { selected -> ${this.inWhere(kelas, node.var, () => this.expr(node.where))} }`
      }
      if (node.where === null) return `${tipe}.instances.firstOrNull()`
      return `${tipe}.instances.firstOrNull { selected -> ${this.inWhere(kelas, node.var, () => this.expr(node.where))} }`
    }

    const rantai = this.relatedChain(node.source)
    if (rantai === null) {
      this.warn('navigasi relasi tidak dapat diterjemahkan', node.pos)
      return `error(${kutipKotlin('navigasi relasi tidak dapat diterjemahkan')})`
    }

    if (node.where !== null) {
      const daftar = rantai.many ? rantai.expr : `listOfNotNull(${rantai.expr})`
      const isi = this.inWhere(rantai.kelas, node.var, () => this.expr(node.where))
      return node.card === 'many'
        ? `${daftar}.filter { selected -> ${isi} }`
        : `${daftar}.firstOrNull { selected -> ${isi} }`
    }

    if (node.card === 'many') {
      return rantai.many ? `${rantai.expr}.distinct()` : `listOfNotNull(${rantai.expr})`
    }
    return rantai.many ? `${rantai.expr}.firstOrNull()` : rantai.expr
  }

  // Rangkaian properti navigasi 8.4. `many` = hasil berupa List; `nullable`
  // = ekspresi terakhir bisa null sehingga hop berikut memakai `?.`.
  relatedChain(source) {
    let kelas = this.classOf(source.start)
    if (kelas === null) return null
    let expr = this.refAccess(source.start)
    let many = false
    let nullable = false

    for (const hop of source.hops) {
      const relId = hop.resolved?.relation
      if (!relId) return null
      const tujuan = hop.resolved?.to
      const prop = (tujuan ? this.gen.navIndex.get(`${kelas.name}|${relId}|${tujuan}`) : null)
        ?? this.gen.navIndex.get(`${kelas.name}|${relId}`)
      if (!prop) return null

      if (many) {
        expr = prop.many
          ? `${expr}.flatMap { it.${ident(prop.name)} }`
          : `${expr}.mapNotNull { it.${ident(prop.name)} }`
        many = true
        nullable = false
      } else {
        const akses = nullable ? '?.' : '.'
        expr = `${expr}${akses}${ident(prop.name)}`
        if (prop.many) {
          if (nullable) expr = `${expr}.orEmpty()`
          many = true
          nullable = false
        } else {
          many = false
          nullable = true
        }
      }

      kelas = this.resolveClass(prop.toClass)
      if (kelas === null) return null
    }

    return { expr, many, kelas }
  }

  relate(node, w, unrelate) {
    const rel = this.cariRelasi(node.rel)
    if (rel && !rel.skipped && rel.type === 'associative') {
      return this.relateAssociative(node, w, unrelate, rel)
    }
    if (rel && !rel.skipped && rel.type === 'generalization') {
      return this.relateGeneralization(node, w, unrelate, rel)
    }
    if (!rel || rel.holder === null || rel.skipped) {
      this.warn(`relasi "${node.rel}" tidak bisa di-${unrelate ? 'unrelate' : 'relate'}`, node.pos)
      w.line(`// OAL (belum diterjemahkan): ${unrelate ? 'unrelate' : 'relate'} ${node.a} ${unrelate ? 'from' : 'to'} ${node.b} across ${node.rel}`)
      return
    }

    const holder = this.resolveClass(rel.holder)
    const target = this.resolveClass(rel.target)
    if (!holder || !target) return
    const refAttr = holder.attributes.find((a) => a.relId === rel.id)
    const nameAttr = target.naming
    if (!refAttr || !nameAttr) {
      this.warn(`relasi "${rel.id}" tidak punya atribut referential/naming`, node.pos)
      return
    }

    const kelasA = this.classOf(node.a)
    const kelasB = this.classOf(node.b)
    let operandHolder
    let operandTarget
    if (kelasA === holder) {
      operandHolder = node.a
      operandTarget = node.b
    } else if (kelasB === holder) {
      operandHolder = node.b
      operandTarget = node.a
    } else {
      this.warn(`operand ${unrelate ? 'unrelate' : 'relate'} tidak cocok dengan pemegang "${holder.name}"`, node.pos)
      return
    }

    if (unrelate) {
      w.line(`${this.refAccess(operandHolder)}.${ident(refAttr.name)} = null`)
    } else {
      w.line(`${this.refAccess(operandHolder)}.${ident(refAttr.name)} = ${this.refAccess(operandTarget)}.${ident(nameAttr.name)}`)
    }
  }

  relateAssociative(node, w, unrelate, rel) {
    const asosiatif = this.resolveClass(rel.associativeClass)
    if (!asosiatif || typeof node.using !== 'string') {
      this.warn(`relasi associative "${rel.id}" membutuhkan "using <variabel>"`, node.pos)
      w.line(`// OAL (belum diterjemahkan): ${unrelate ? 'unrelate' : 'relate'} ${node.a} ${unrelate ? 'from' : 'to'} ${node.b} across ${node.rel}`)
      return
    }
    const operands = [
      { node: node.a, kelas: this.classOf(node.a) },
      { node: node.b, kelas: this.classOf(node.b) },
    ]
    const wadah = this.refAccess(node.using)
    for (const attr of asosiatif.attributes) {
      if (attr.relId !== rel.id) continue
      if (unrelate) {
        w.line(`${wadah}.${ident(attr.name)} = null`)
        continue
      }
      const pasangan = operands.find((o) => o.kelas && o.kelas.id === attr.targetId)
      if (!pasangan || !pasangan.kelas.naming) {
        this.warn(`relasi associative "${rel.id}" tidak dapat mencocokkan operand`, node.pos)
        return
      }
      w.line(`${wadah}.${ident(attr.name)} = ${this.refAccess(pasangan.node)}.${ident(pasangan.kelas.naming.name)}`)
    }
  }

  relateGeneralization(node, w, unrelate, rel) {
    const superclass = this.resolveClass(rel.superclass)
    const operands = [
      { node: node.a, kelas: this.classOf(node.a) },
      { node: node.b, kelas: this.classOf(node.b) },
    ]
    const sub = operands.find((o) => o.kelas && (rel.subclasses ?? []).includes(o.kelas.name))
    const sup = operands.find((o) => o.kelas && o.kelas.name === rel.superclass)
    if (!superclass || !superclass.naming || !sub || !sup) {
      this.warn(`relasi generalization "${rel.id}" tidak dapat mencocokkan operand`, node.pos)
      return
    }
    const refAttr = sub.kelas.attributes.find((a) => a.relId === rel.id)
    if (!refAttr) {
      this.warn(`relasi generalization "${rel.id}" tidak punya atribut referential pada subclass`, node.pos)
      return
    }
    if (unrelate) {
      w.line(`${this.refAccess(sub.node)}.${ident(refAttr.name)} = null`)
    } else {
      w.line(`${this.refAccess(sub.node)}.${ident(refAttr.name)} = ${this.refAccess(sup.node)}.${ident(superclass.naming.name)}`)
    }
  }

  generate(node, w) {
    const kelas = this.classOf(node.target)
    if (kelas === null) {
      this.warn(`target generate "${node.target}" tidak dapat ditentukan`, node.pos)
      return
    }
    const event = kelas.events.find((e) => e.name === node.event) ?? null
    const args = this.argsText(node.args, event ? event.params : null)
    const toSelf = node.target === 'self'
    const targetExpr = toSelf ? 'this' : `${this.nameOfVar(node.target)}!!`
    const eventExpr = `${this.eventTypeNameOf(kelas)}.${this.eventClassNameOf(node.event)}(${args})`
    w.line(`Engine.post(${targetExpr}, ${eventExpr}, ${toSelf})`)
  }

  ifStatement(node, w) {
    node.branches.forEach((branch, i) => {
      const awalan = i === 0 ? 'if' : 'else if'
      w.line(`${awalan} (${this.expr(branch.cond)}) {`)
      w.indent(() => {
        for (const statement of branch.body) this.statement(statement, w)
      })
      w.line('}')
    })
    if (node.elseBody !== null) {
      w.line('else {')
      w.indent(() => {
        for (const statement of node.elseBody) this.statement(statement, w)
      })
      w.line('}')
    }
  }

  forEach(node, w) {
    const loop = this.uniqueLoopName(node.var)
    w.line(`for (${loop} in ${this.nameOfVar(node.set)}) {`)
    w.indent(() => {
      const nama = this.varNames.get(node.var) ?? ident(node.var)
      w.line(`${nama} = ${loop}`)
      for (const statement of node.body) this.statement(statement, w)
    })
    w.line('}')
  }

  returnStatement(node, w) {
    if (node.value === null) {
      w.line('return')
      return
    }
    const tipe = this.operation && this.operation.returnType !== null
      ? this.resolveDataType(this.operation.returnType)
      : T.UNKNOWN
    w.line(`return ${this.coerce(this.expr(node.value), tipe, node.value.ty)}`)
  }

  unsupported(node, w) {
    const teks = String(node.text ?? '').trim().replace(/\s*\r?\n\s*/g, ' ')
    for (const baris of teks.split('\n')) w.line(`// OAL (belum diterjemahkan): ${baris}`)
    this.warn(`OAL belum diterjemahkan: ${teks}`, node.pos)
  }

  // ---------- ekspresi ----------

  expr(node) {
    switch (node.type) {
      case 'Int': return String(node.value)
      case 'Real': return realText(node.value)
      case 'Str': return kutipKotlin(node.value)
      case 'Bool': return node.value ? 'true' : 'false'
      case 'Var': return this.nameOfVar(node.name)
      case 'Attr': return this.attrAccess(node.obj, node.attr)
      case 'EvtParam': return this.rcvdName(node.name)
      case 'OpParam': return ident(node.name)
      case 'CurrentTime': return 'Instant.now()'
      case 'Duration': return durationText(node)
      case 'EnumLit': return `${ident(node.enumName)}.${ident(node.value)}`
      case 'Unary': return this.unary(node)
      case 'Binary': return this.binary(node)
      case 'Test': return this.test(node)
      case 'Call': return this.call(node)
      default:
        this.warn(`ekspresi OAL "${node.type}" belum diterjemahkan`, node.pos)
        return `error(${kutipKotlin('OAL tidak dapat diterjemahkan')})`
    }
  }

  unary(node) {
    const operand = this.expr(node.operand)
    return node.op === 'not' ? `!(${operand})` : `(-${operand})`
  }

  binary(node) {
    let kiri = this.expr(node.left)
    let kanan = this.expr(node.right)

    if (node.op === 'and' || node.op === 'or') {
      return `(${kiri} ${node.op === 'and' ? '&&' : '||'} ${kanan})`
    }

    if (node.op === '==' || node.op === '!=') {
      if (node.left.ty === 'integer' && node.right.ty === 'real') kiri = `${kiri}.toDouble()`
      if (node.left.ty === 'real' && node.right.ty === 'integer') kanan = `${kanan}.toDouble()`
      return `(${kiri} ${node.op} ${kanan})`
    }

    if (node.op === '+' && (node.left.ty === 'string' || node.right.ty === 'string')) {
      return `(${kiri}.toString() + ${kanan}.toString())`
    }

    if (['+', '-', '*', '/', '%'].includes(node.op)) {
      if (node.left.ty === 'integer' && node.right.ty === 'real') kiri = `${kiri}.toDouble()`
      if (node.left.ty === 'real' && node.right.ty === 'integer') kanan = `${kanan}.toDouble()`
    }

    if (node.left.ty === 'datetime' && node.right.ty === 'duration') {
      return `(${kiri}).${node.op === '-' ? 'minus' : 'plus'}(${kanan})`
    }
    if (node.left.ty === 'duration' && node.right.ty === 'datetime' && node.op === '+') {
      return `(${kanan}).plus(${kiri})`
    }

    return `(${kiri} ${node.op} ${kanan})`
  }

  test(node) {
    const nama = this.nameOfVar(node.var)
    const tipe = this.varType(node.var)

    if (node.fn === 'cardinality') {
      return T.isSet(tipe) ? `${nama}.size` : `(if (${nama} != null) 1 else 0)`
    }
    if (T.isSet(tipe)) {
      return node.fn === 'empty' ? `${nama}.isEmpty()` : `${nama}.isNotEmpty()`
    }
    return node.fn === 'empty' ? `(${nama} == null)` : `(${nama} != null)`
  }

  call(node) {
    if (node.target.type === 'Bridge') {
      const kelas = this.resolveClass(node.target.entity)
      const deklarasi = kelas && kelas.kind === 'external' ? kelas : null
      const namaObjek = deklarasi ? deklarasi.name : node.target.entity
      const operasi = deklarasi ? deklarasi.operations.find((o) => o.name === node.name) : null
      return `${ident(namaObjek)}.${ident(node.name)}(${this.argsText(node.args, operasi ? operasi.params : null)})`
    }

    const kelas = this.classOf(node.target.obj)
    const operasi = kelas ? kelas.operations.find((o) => o.name === node.name) : null
    const penerima = node.target.obj === 'self' ? 'this' : this.refAccess(node.target.obj)
    const nama = kelas ? operationName(kelas, node.name) : ident(node.name)
    return `${penerima}.${nama}(${this.argsText(node.args, operasi ? operasi.params : null)})`
  }

  argsText(args, expected) {
    if (args.items.length === 0) return ''
    if (args.named) {
      return args.items.map((item, i) => {
        const nama = item.name === null ? null : ident(item.name)
        const tipe = this.expectedType(expected, item.name ?? i)
        const nilai = this.coerce(this.expr(item.value), tipe, item.value.ty)
        return nama === null ? nilai : `${nama} = ${nilai}`
      }).join(', ')
    }
    return args.items.map((item, i) => {
      const tipe = this.expectedType(expected, i)
      return this.coerce(this.expr(item.value), tipe, item.value.ty)
    }).join(', ')
  }

  expectedType(expected, kunci) {
    if (!expected) return T.UNKNOWN
    const param = typeof kunci === 'number'
      ? expected[kunci]
      : expected.find((p) => p.name === kunci)
    return param ? this.resolveDataType(param.type) : T.UNKNOWN
  }

  resolveDataType(dataType) {
    if (typeof dataType === 'string' && (this.model?.enums ?? []).some((e) => e.name === dataType)) {
      return T.enumType(dataType)
    }
    return T.fromDataType(dataType)
  }

  // ---------- util nama/tipe ----------

  nameOfVar(name) {
    if (this.where && this.where.aliases.has(name)) return 'selected'
    if (name === 'self') return 'this'
    return this.varNames.get(name) ?? ident(name)
  }

  refAccess(name) {
    if (this.where && this.where.aliases.has(name)) return 'selected'
    if (name === 'self') return 'this'
    return `${this.nameOfVar(name)}!!`
  }

  attrAccess(obj, attr) {
    const kelas = this.classOf(obj)
    const nama = kelas ? this.attrName(kelas, attr) : attr
    return `${this.refAccess(obj)}.${ident(nama)}`
  }

  attrName(kelas, attr) {
    if (kelas.attributes.some((a) => a.name === attr)) return attr
    if (attr === 'id') {
      const naming = kelas.attributes.filter((a) => a.naming)
      if (naming.length === 1) return naming[0].name
    }
    return attr
  }

  attrType(kelas, attr) {
    const atribut = kelas.attributes.find((a) => a.name === this.attrName(kelas, attr))
    if (!atribut) return T.UNKNOWN
    if (atribut.attributeType === 'referential_attribute') {
      const target = this.model.classes.find((k) => k.id === atribut.targetId)
      const naming = target ? target.naming : null
      return naming ? this.resolveDataType(naming.dataType) : T.UNKNOWN
    }
    return this.resolveDataType(atribut.dataType)
  }

  classOf(name) {
    if (this.where && this.where.aliases.has(name)) return this.where.kelas
    if (name === 'self') return this.kelas
    const tipe = this.vars.get(name)
    if (T.isRef(tipe)) return this.resolveClass(T.refClass(tipe))
    return null
  }

  varType(name) {
    if (this.where && this.where.aliases.has(name)) return T.ref(this.where.kelas.name)
    if (name === 'self') return T.ref(this.kelas.name)
    return this.vars.get(name) ?? T.UNKNOWN
  }

  inWhere(kelas, namaVar, callback) {
    const lama = this.where
    this.where = {
      kelas,
      aliases: new Set(['selected', namaVar, bentukTunggal(namaVar)]),
    }
    try {
      return callback()
    } finally {
      this.where = lama
    }
  }

  uniqueLoopName(nama) {
    let dasar = `${baseName(nama)}_it`
    let hasil = ident(dasar)
    let n = 2
    while (this.pakaiNama.has(dasar)) {
      dasar = `${baseName(nama)}_it${n}`
      hasil = ident(dasar)
      n += 1
    }
    this.pakaiNama.add(dasar)
    return hasil
  }

  coerce(ekspresi, tipeTarget, tipeSumber) {
    if (tipeTarget === 'real' && tipeSumber === 'integer') return `${ekspresi}.toDouble()`
    return ekspresi
  }

  rcvdName(name) {
    return ident(`rcvd_${baseName(name)}`)
  }

  eventTypeNameOf(kelas) {
    return ident(`${baseName(kelas.name)}Event`)
  }

  eventClassNameOf(name) {
    return ident(upperFirst(name))
  }

  resolveClass(name) {
    if (typeof name !== 'string') return null
    const kunci = name.toLowerCase()
    const kanonik = this.model.indexes.byKl[kunci] ?? this.model.indexes.byName[kunci] ?? null
    return kanonik === null ? null : this.model.classes.find((k) => k.name === kanonik) ?? null
  }

  cariRelasi(name) {
    if (typeof name !== 'string') return null
    const persis = this.model.relationships.find((r) => r.id === name)
    if (persis) return persis
    const kunci = name.toLowerCase()
    const cocok = this.model.relationships.filter((r) => r.id.toLowerCase() === kunci)
    return cocok.length === 1 ? cocok[0] : null
  }

  warn(pesan, pos) {
    const where = { class: this.kelas.name }
    if (this.state) where.state = this.state.name
    if (this.operation) where.operation = this.operation.name
    if (pos && typeof pos.line === 'number') {
      where.line = pos.line
      where.col = pos.col
    }
    this.diagnostics.push(makeDiagnostic('warning', 'W003', pesan, where))
  }
}

function realText(nilai) {
  const angka = Number(nilai)
  return Number.isInteger(angka) ? `${angka}.0` : String(angka)
}

function durationText(node) {
  const satuan = String(node.unit).toLowerCase()
  const metode = satuan.startsWith('second') ? 'Seconds'
    : satuan.startsWith('minute') ? 'Minutes'
      : satuan.startsWith('hour') ? 'Hours'
        : 'Days'
  return `Duration.of${metode}(${node.value})`
}

function bentukTunggal(nama) {
  if (nama.length > 3 && nama.endsWith('ies')) return `${nama.slice(0, -3)}y`
  if (nama.length > 1 && nama.endsWith('s') && !nama.endsWith('ss')) return nama.slice(0, -1)
  return nama
}
