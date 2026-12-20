// parser.js — parser recursive descent OAL (spec §6.2), satu fungsi per aturan
// grammar. Berhenti pada error pertama per action dengan O001 berposisi.
// Tanpa library parser dan tanpa regex (perintah manusia). Dua urutan hop
// (->Kelas[Rn] / ->Rn[Kelas]) sengaja disimpan apa adanya; checker yang
// menentukan mana class dan mana relasi.
import { makeDiagnostic } from '../diagnostics.js'
import { tokenize } from './lexer.js'
import * as A from './ast.js'

const SATUAN_WAKTU = new Set(['second', 'seconds', 'minute', 'minutes', 'hour', 'hours', 'day', 'days'])

// Kata awal pernyataan yang sengaja tidak didukung (§6.5). Bukan keyword token
// menurut §6.1, jadi lexer mengeluarkannya sebagai IDENT dan parser mengenali
// di sini.
const KATA_UNSUPPORTED = new Set(['while', 'break', 'continue', 'transform', 'send'])

class GalatParse extends Error {
  constructor(diagnostic) {
    super(diagnostic.message)
    this.diagnostic = diagnostic
  }
}

// API utama: teks action → { ast, diagnostics }. Diagnostik lexer (O002)
// dikembalikan tanpa mencoba parse; galat parser (O001) ditangkap di sini.
export function parseOAL(source) {
  const lex = tokenize(source)
  if (lex.diagnostics.length > 0) return { ast: null, diagnostics: lex.diagnostics }

  const parser = new Parser(lex.tokens, source)
  try {
    return { ast: parser.parseAction(), diagnostics: [] }
  } catch (err) {
    if (err instanceof GalatParse) return { ast: null, diagnostics: [err.diagnostic] }
    throw err
  }
}

class Parser {
  constructor(tokens, source) {
    this.tokens = tokens
    this.source = source
    this.i = 0
  }

  // ---------- util token ----------

  get current() {
    return this.tokens[this.i]
  }

  peek(n = 0) {
    return this.tokens[Math.min(this.i + n, this.tokens.length - 1)]
  }

  advance() {
    const t = this.current
    if (t.type !== 'EOF') this.i += 1
    return t
  }

  atSym(value) {
    return this.current.type === 'SYMBOL' && this.current.value === value
  }

  atKw(value) {
    return this.current.type === 'KEYWORD' && this.current.value === value
  }

  eatSym(value) {
    return this.atSym(value) ? this.advance() : null
  }

  expectSym(value) {
    if (!this.atSym(value)) this.galat(`'${value}'`)
    return this.advance()
  }

  expectKw(value) {
    if (!this.atKw(value)) this.galat(`'${value}'`)
    return this.advance()
  }

  expectIdent(label = 'identifier') {
    if (this.current.type !== 'IDENT') this.galat(label)
    return this.advance()
  }

  galat(diharapkan) {
    const t = this.current
    throw new GalatParse(makeDiagnostic(
      'error', 'O001',
      `diharapkan ${diharapkan} tetapi ditemukan ${describeToken(t)}`,
      { line: t.line, col: t.col },
    ))
  }

  galatPesan(pesan) {
    const t = this.current
    throw new GalatParse(makeDiagnostic('error', 'O001', pesan, { line: t.line, col: t.col }))
  }

  // ---------- action & statement ----------

  parseAction() {
    const awal = this.current
    const statements = []
    while (this.current.type !== 'EOF') statements.push(this.parseStatement())
    return A.action(statements, at(awal))
  }

  parseStatement() {
    const t = this.current
    if (t.type === 'KEYWORD') {
      if (t.value === 'assign') return this.parseAssign()
      if (t.value === 'create') return this.parseCreate()
      if (t.value === 'delete') return this.parseDelete()
      if (t.value === 'select') return this.parseSelect()
      if (t.value === 'relate') return this.parseRelate()
      if (t.value === 'unrelate') return this.parseUnrelate()
      if (t.value === 'generate') return this.parseGenerate()
      if (t.value === 'if') return this.parseIf()
      if (t.value === 'for') return this.parseForEach()
      if (t.value === 'return') return this.parseReturn()
      if (t.value === 'while' || t.value === 'break' || t.value === 'continue'
        || t.value === 'transform' || t.value === 'send') {
        return this.parseUnsupported()
      }
    }
    if (t.type === 'IDENT' && KATA_UNSUPPORTED.has(t.value)) return this.parseUnsupported()
    if (t.type === 'IDENT') return this.parseIdentStatement()
    this.galat('pernyataan')
  }

  parseAssign() {
    const awal = this.advance() // 'assign' opsional tetapi sudah pasti ada
    const target = this.parseLValue()
    this.expectSym('=')
    const value = this.parseExpr()
    this.expectSym(';')
    return A.assign(target, value, at(awal))
  }

  parseIdentStatement() {
    const awal = this.advance()
    if (this.atSym('::')) {
      const panggilan = this.parseBridgeCall(awal)
      this.expectSym(';')
      return A.callStmt(panggilan, at(awal))
    }
    if (this.atSym('.')) {
      this.advance()
      const member = this.expectIdent()
      if (this.atSym('(')) {
        const panggilan = this.parseInstanceCall(awal, member)
        this.expectSym(';')
        return A.callStmt(panggilan, at(awal))
      }
      this.expectSym('=')
      const value = this.parseExpr()
      this.expectSym(';')
      return A.assign(A.attrLValue(awal.value, member.value, at(awal)), value, at(awal))
    }
    this.expectSym('=')
    const value = this.parseExpr()
    this.expectSym(';')
    return A.assign(A.varLValue(awal.value, at(awal)), value, at(awal))
  }

  parseLValue() {
    const id = this.expectIdent()
    if (this.eatSym('.')) {
      const attr = this.expectIdent()
      return A.attrLValue(id.value, attr.value, at(id))
    }
    return A.varLValue(id.value, at(id))
  }

  parseCreate() {
    const awal = this.advance()
    if (this.current.type === 'IDENT' && this.current.value === 'event') {
      this.advance() // 'create event instance' = Unsupported (§6.5)
      return this.parseUnsupportedDari(awal)
    }
    this.expectKw('object')
    this.expectKw('instance')
    const variabel = this.expectIdent()
    this.expectKw('of')
    const kelas = this.expectIdent()
    this.expectSym(';')
    return A.create(variabel.value, kelas.value, at(awal))
  }

  parseDelete() {
    const awal = this.advance()
    this.expectKw('object')
    this.expectKw('instance')
    const variabel = this.expectIdent()
    this.expectSym(';')
    return A.del(variabel.value, at(awal))
  }

  parseSelect() {
    const awal = this.advance()
    let card
    if (this.atKw('any') || this.atKw('one') || this.atKw('many')) card = this.advance().value
    else this.galat("'any', 'one', atau 'many'")

    const variabel = this.expectIdent()
    let source
    if (this.atKw('from')) {
      this.advance()
      this.expectKw('instances')
      this.expectKw('of')
      const kelas = this.expectIdent()
      source = A.sourceInstances(kelas.value)
    } else if (this.atKw('related')) {
      this.advance()
      this.expectKw('by')
      const mulai = this.expectIdent()
      const hops = [this.parseHop()]
      while (this.atSym('->')) hops.push(this.parseHop())
      source = A.sourceRelated(mulai.value, hops)
    } else {
      this.galat("'from' atau 'related'")
    }

    let where = null
    if (this.atKw('where')) {
      this.advance()
      this.expectSym('(')
      where = this.parseExpr()
      this.expectSym(')')
    }
    this.expectSym(';')
    return A.select(card, variabel.value, source, where, at(awal))
  }

  parseHop() {
    const awal = this.current
    this.expectSym('->')
    const a = this.expectIdent()
    this.expectSym('[')
    const b = this.expectIdent()
    this.expectSym(']')
    return A.hop(a.value, b.value, at(awal))
  }

  parseRelate() {
    const awal = this.advance()
    const a = this.expectIdent()
    this.expectKw('to')
    const b = this.expectIdent()
    this.expectKw('across')
    const rel = this.expectIdent()
    const using = this.parseUsing()
    this.expectSym(';')
    return A.relate(a.value, b.value, rel.value, at(awal), using)
  }

  parseUnrelate() {
    const awal = this.advance()
    const a = this.expectIdent()
    this.expectKw('from')
    const b = this.expectIdent()
    // §6.2 catatan: operand unrelate hanya IDENT. Bentuk navigasi harus
    // ditolak dengan pesan khusus, bukan pesan generik "diharapkan 'across'".
    if (this.atSym('->')) {
      this.galatPesan('operand unrelate harus variabel instance; simpan hasil navigasi ke variabel dulu')
    }
    this.expectKw('across')
    const rel = this.expectIdent()
    const using = this.parseUsing()
    this.expectSym(';')
    return A.unrelate(a.value, b.value, rel.value, at(awal), using)
  }

  // "using <var>" opsional setelah across (relasi associative).
  parseUsing() {
    if (this.current.type === 'IDENT' && this.current.value === 'using') {
      this.advance()
      return this.expectIdent().value
    }
    return null
  }

  parseGenerate() {
    const awal = this.advance()
    let label = null
    if (this.current.type === 'IDENT' && this.peek(1).type === 'SYMBOL' && this.peek(1).value === ':') {
      label = this.advance().value
      this.advance() // ':'
    }
    const event = this.expectIdent()
    const argumen = this.parseArgs()
    this.expectKw('to')
    const target = this.expectIdent()
    this.expectSym(';')
    return A.generate(label, event.value, argumen, target.value, at(awal))
  }

  parseIf() {
    const awal = this.advance()
    this.expectSym('(')
    const cond = this.parseExpr()
    this.expectSym(')')
    const branches = [{ cond, body: this.parseBody(['elif', 'else', 'end']) }]

    while (this.atKw('elif')) {
      this.advance()
      this.expectSym('(')
      const condElif = this.parseExpr()
      this.expectSym(')')
      branches.push({ cond: condElif, body: this.parseBody(['elif', 'else', 'end']) })
    }

    let elseBody = null
    if (this.atKw('else')) {
      this.advance()
      elseBody = this.parseBody(['end'])
    }

    this.expectKw('end')
    this.expectKw('if')
    this.expectSym(';')
    return A.ifStmt(branches, elseBody, at(awal))
  }

  parseForEach() {
    const awal = this.advance()
    this.expectKw('each')
    const variabel = this.expectIdent()
    this.expectKw('in')
    const himpunan = this.expectIdent()
    const body = this.parseBody(['end'])
    this.expectKw('end')
    this.expectKw('for')
    this.expectSym(';')
    return A.forEach(variabel.value, himpunan.value, body, at(awal))
  }

  parseReturn() {
    const awal = this.advance()
    const value = this.atSym(';') ? null : this.parseExpr()
    this.expectSym(';')
    return A.ret(value, at(awal))
  }

  // Body berhenti sebelum keyword penutup; keyword penutup tetap di token
  // sekarang untuk diperiksa pemanggil (if/elif/else/end, for/end).
  parseBody(penutup) {
    const body = []
    while (this.current.type !== 'EOF' && !(this.current.type === 'KEYWORD' && penutup.includes(this.current.value))) {
      body.push(this.parseStatement())
    }
    return body
  }

  // ---------- Unsupported (§6.5) ----------

  parseUnsupported() {
    const awal = this.advance()
    return this.parseUnsupportedDari(awal)
  }

  // awal = token pertama yang sudah dikonsumsi ('while', 'break', ... atau
  // 'create' pada 'create event instance').
  parseUnsupportedDari(awal) {
    if (awal.value === 'while') return this.lewatiWhile(awal)
    while (this.current.type !== 'EOF' && !this.atSym(';')) this.advance()
    const semi = this.expectSym(';')
    return A.unsupported(this.teks(awal.start, semi.end), at(awal))
  }

  lewatiWhile(awal) {
    let kedalaman = 1
    while (this.current.type !== 'EOF') {
      if (this.current.type === 'IDENT' && this.current.value === 'while') {
        kedalaman += 1
        this.advance()
        continue
      }
      if (this.atKw('end') && this.peek(1).type === 'IDENT' && this.peek(1).value === 'while') {
        kedalaman -= 1
        this.advance()
        this.advance()
        if (kedalaman === 0) {
          const semi = this.expectSym(';')
          return A.unsupported(this.teks(awal.start, semi.end), at(awal))
        }
        continue
      }
      this.advance()
    }
    this.galat("'end while'")
  }

  teks(mulai, akhir) {
    return this.source.slice(mulai, akhir)
  }

  // ---------- call & argumen ----------

  parseBridgeCall(idToken) {
    this.expectSym('::')
    const nama = this.expectIdent()
    const argumen = this.parseArgs()
    return A.call(A.bridgeTarget(idToken.value, at(idToken)), nama.value, argumen, at(idToken))
  }

  parseInstanceCall(objToken, memberToken) {
    const argumen = this.parseArgs()
    return A.call(A.instanceTarget(objToken.value, at(objToken)), memberToken.value, argumen, at(objToken))
  }

  // Argumen positional/named. Pencampuran sengaja dibiarkan lolos di parser
  // (named=true bila ada minimal satu nama) agar checker dapat melaporkan T006.
  parseArgs() {
    this.expectSym('(')
    const items = []
    let named = false
    if (!this.atSym(')')) {
      do {
        if (this.current.type === 'IDENT' && this.peek(1).type === 'SYMBOL' && this.peek(1).value === ':') {
          named = true
          const nama = this.advance()
          this.advance() // ':'
          items.push({ name: nama.value, value: this.parseExpr() })
        } else {
          items.push({ name: null, value: this.parseExpr() })
        }
      } while (this.eatSym(','))
    }
    this.expectSym(')')
    return A.args(items, named)
  }

  // ---------- ekspresi (presedensi §6.2) ----------

  parseExpr() {
    return this.parseOr()
  }

  parseOr() {
    let left = this.parseAnd()
    while (this.atKw('or')) {
      this.advance()
      left = A.binary('or', left, this.parseAnd(), left.pos)
    }
    return left
  }

  parseAnd() {
    let left = this.parseNot()
    while (this.atKw('and')) {
      this.advance()
      left = A.binary('and', left, this.parseNot(), left.pos)
    }
    return left
  }

  parseNot() {
    if (this.atKw('not')) {
      const t = this.advance()
      return A.unary('not', this.parseNot(), at(t))
    }
    return this.parseEq()
  }

  parseEq() {
    let left = this.parseRel()
    while (this.atSym('==') || this.atSym('!=')) {
      const op = this.advance().value
      left = A.binary(op, left, this.parseRel(), left.pos)
    }
    return left
  }

  parseRel() {
    let left = this.parseAdd()
    while (this.atSym('<') || this.atSym('>') || this.atSym('<=') || this.atSym('>=')) {
      const op = this.advance().value
      left = A.binary(op, left, this.parseAdd(), left.pos)
    }
    return left
  }

  parseAdd() {
    let left = this.parseMul()
    while (this.atSym('+') || this.atSym('-')) {
      const op = this.advance().value
      left = A.binary(op, left, this.parseMul(), left.pos)
    }
    return left
  }

  parseMul() {
    let left = this.parseUnary()
    while (this.atSym('*') || this.atSym('/') || this.atSym('%')) {
      const op = this.advance().value
      left = A.binary(op, left, this.parseUnary(), left.pos)
    }
    return left
  }

  parseUnary() {
    if (this.atSym('-')) {
      const t = this.advance()
      return A.unary('-', this.parseUnary(), at(t))
    }
    return this.parsePrimary()
  }

  parsePrimary() {
    const t = this.current

    if (t.type === 'INT') {
      this.advance()
      if (this.current.type === 'IDENT' && SATUAN_WAKTU.has(this.current.value)) {
        const satuan = this.advance()
        return A.duration(Number(t.value), satuan.value, at(t))
      }
      return A.intLit(Number(t.value), at(t))
    }

    if (t.type === 'REAL') {
      this.advance()
      return A.realLit(Number(t.value), at(t))
    }

    if (t.type === 'STRING') {
      this.advance()
      return A.strLit(t.value, at(t))
    }

    if (t.type === 'KEYWORD') {
      if (t.value === 'true' || t.value === 'false') {
        this.advance()
        return A.boolLit(t.value === 'true', at(t))
      }
      if (t.value === 'CurrentTime') {
        this.advance()
        return A.currentTime(at(t))
      }
      if (t.value === 'empty' || t.value === 'not_empty' || t.value === 'cardinality') {
        this.advance()
        const variabel = this.expectIdent()
        return A.test(t.value, variabel.value, at(t))
      }
    }

    if (t.type === 'SYMBOL' && t.value === '(') {
      this.advance()
      const dalam = this.parseExpr()
      this.expectSym(')')
      return dalam
    }

    if (t.type === 'IDENT') {
      this.advance()
      if (this.atSym('::')) {
        // Enum::Value bukan panggilan bridge (bridge selalu diikuti '(').
        if (this.peek(1).type === 'IDENT' && !(this.peek(2).type === 'SYMBOL' && this.peek(2).value === '(')) {
          this.advance() // '::'
          const nilai = this.expectIdent()
          return A.enumLit(t.value, nilai.value, at(t))
        }
        return this.parseBridgeCall(t)
      }
      if (this.atSym('.')) {
        this.advance()
        const member = this.expectIdent()
        if (this.atSym('(')) return this.parseInstanceCall(t, member)
        if (t.value === 'rcvd_evt') return A.evtParam(member.value, at(t))
        if (t.value === 'param') return A.opParam(member.value, at(t))
        return A.attrExpr(t.value, member.value, at(t))
      }
      return A.varExpr(t.value, at(t))
    }

    this.galat('ekspresi')
  }
}

function at(token) {
  return { line: token.line, col: token.col }
}

function describeToken(t) {
  if (t.type === 'EOF') return 'akhir action'
  if (t.type === 'STRING') return 'string'
  if (t.type === 'INT') return 'integer'
  if (t.type === 'REAL') return 'real'
  if (t.type === 'IDENT') return `identifier "${t.value}"`
  return `"${t.value}"`
}
