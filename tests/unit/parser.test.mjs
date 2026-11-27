// Tes parser.js — satu tes per aturan grammar utama (spec §6.2), presedensi,
// dua urutan hop, Unsupported (§6.5), dan O001 berposisi.
import test from 'node:test'
import assert from 'node:assert/strict'
import { parseOAL } from '../../js/compiler/oal/parser.js'

function parse(teks) {
  const hasil = parseOAL(teks)
  assert.deepEqual(hasil.diagnostics, [], `harus parse bersih: ${teks}`)
  return hasil.ast
}

function stmt(teks) {
  const ast = parse(teks)
  assert.equal(ast.statements.length, 1)
  return ast.statements[0]
}

function galat(teks) {
  const hasil = parseOAL(teks)
  assert.equal(hasil.ast, null)
  assert.equal(hasil.diagnostics.length, 1)
  assert.equal(hasil.diagnostics[0].code, 'O001')
  return hasil.diagnostics[0]
}

test('parser: assign dengan dan tanpa keyword', () => {
  const dengan = stmt('assign self.status = "Open";')
  assert.equal(dengan.type, 'Assign')
  assert.deepEqual(dengan.target, { type: 'Attr', pos: { line: 1, col: 8 }, obj: 'self', attr: 'status' })
  assert.equal(dengan.value.type, 'Str')
  assert.equal(dengan.value.value, 'Open')

  const tanpa = stmt('sum = 0;')
  assert.equal(tanpa.type, 'Assign')
  assert.equal(tanpa.target.type, 'Var')
  assert.equal(tanpa.value.value, 0)
})

test('parser: create dan delete object instance', () => {
  const c = stmt('create object instance t of TXN;')
  assert.deepEqual({ type: c.type, var: c.var, classRef: c.classRef }, {
    type: 'Create', var: 't', classRef: 'TXN',
  })
  const d = stmt('delete object instance t;')
  assert.deepEqual({ type: d.type, var: d.var }, { type: 'Delete', var: 't' })
})

test('parser: select from instances + where memakai nama variabel', () => {
  const s = stmt('select many items from instances of TransactionItem where (item.transactionId == self.id);')
  assert.equal(s.type, 'Select')
  assert.equal(s.card, 'many')
  assert.equal(s.var, 'items')
  assert.deepEqual(s.source, { from: 'instances', classRef: 'TransactionItem' })
  assert.equal(s.where.type, 'Binary')
  assert.equal(s.where.op, '==')
  assert.deepEqual({ obj: s.where.left.obj, attr: s.where.left.attr }, { obj: 'item', attr: 'transactionId' })
})

test('parser: select related menerima dua urutan hop dan rantai hop', () => {
  const kelasDulu = stmt('select one ui related by self->UI[R2];')
  assert.deepEqual(kelasDulu.source.hops.map((h) => [h.a, h.b]), [['UI', 'R2']])

  const relDulu = stmt('select one product related by item->R3[Product];')
  assert.deepEqual(relDulu.source.hops.map((h) => [h.a, h.b]), [['R3', 'Product']])

  const rantai = stmt('select one tbl related by self->ORD[R4]->TBL[R1];')
  assert.deepEqual(rantai.source.hops.map((h) => [h.a, h.b]), [['ORD', 'R4'], ['TBL', 'R1']])
})

test('parser: relate dan unrelate hanya IDENT', () => {
  const r = stmt('relate self to p across R1;')
  assert.deepEqual({ type: r.type, a: r.a, b: r.b, rel: r.rel }, {
    type: 'Relate', a: 'self', b: 'p', rel: 'R1',
  })
  const u = stmt('unrelate self from p across R1;')
  assert.deepEqual({ type: u.type, a: u.a, b: u.b, rel: u.rel }, {
    type: 'Unrelate', a: 'self', b: 'p', rel: 'R1',
  })
})

test('parser: generate dengan/tanpa label dan argumen', () => {
  const berlabel = stmt('generate VM2:StockAvailable() to self;')
  assert.deepEqual({
    type: berlabel.type, label: berlabel.label, event: berlabel.event,
    target: berlabel.target, args: berlabel.args,
  }, {
    type: 'Generate', label: 'VM2', event: 'StockAvailable', target: 'self',
    args: { named: false, items: [] },
  })
  const tanpaLabel = stmt('generate ORD5:Cancel() to self;')
  assert.equal(tanpaLabel.label, 'ORD5')
  assert.equal(tanpaLabel.event, 'Cancel')
})

test('parser: if / elif / else / end if', () => {
  const s = stmt('if (a == 1) x = 1; elif (a == 2) x = 2; else x = 3; end if;')
  assert.equal(s.type, 'If')
  assert.equal(s.branches.length, 2)
  assert.equal(s.branches[0].body.length, 1)
  assert.equal(s.branches[1].body.length, 1)
  assert.equal(s.elseBody.length, 1)
})

test('parser: for each / end for', () => {
  const s = stmt('for each item in items\n  delete object instance item;\nend for;')
  assert.equal(s.type, 'ForEach')
  assert.equal(s.var, 'item')
  assert.equal(s.set, 'items')
  assert.equal(s.body.length, 1)
  assert.equal(s.body[0].type, 'Delete')
})

test('parser: return dengan dan tanpa nilai', () => {
  assert.equal(stmt('return;').value, null)
  assert.equal(stmt('return sum;').value.type, 'Var')
  assert.equal(stmt('return self.isActive;').value.type, 'Attr')
})

test('parser: call statement bridge dan instance', () => {
  const bridge = stmt('LOG::log_info("halo");')
  assert.equal(bridge.type, 'CallStmt')
  assert.deepEqual(bridge.call.target, { type: 'Bridge', entity: 'LOG', pos: { line: 1, col: 1 } })
  assert.equal(bridge.call.name, 'log_info')
  assert.equal(bridge.call.args.items[0].value.type, 'Str')

  const inst = stmt('ui.showMessage(message: "halo");')
  assert.deepEqual(inst.call.target, { type: 'Instance', obj: 'ui', pos: { line: 1, col: 1 } })
  assert.equal(inst.call.args.named, true)
  assert.equal(inst.call.args.items[0].name, 'message')
})

test('parser: presedensi 1 + 2 * 3 dan not a == b', () => {
  const kali = stmt('x = 1 + 2 * 3;').value
  assert.equal(kali.op, '+')
  assert.equal(kali.right.op, '*')
  assert.equal(kali.left.value, 1)

  const not = stmt('x = not a == b;').value
  assert.equal(not.type, 'Unary')
  assert.equal(not.op, 'not')
  assert.equal(not.operand.type, 'Binary')
  assert.equal(not.operand.op, '==')
})

test('parser: Duration, CurrentTime, Test, EvtParam, OpParam', () => {
  const durasi = stmt('self.expireDate = CurrentTime + 8 hours;').value
  assert.equal(durasi.op, '+')
  assert.equal(durasi.left.type, 'CurrentTime')
  assert.deepEqual({ type: durasi.right.type, value: durasi.right.value, unit: durasi.right.unit }, {
    type: 'Duration', value: 8, unit: 'hours',
  })

  assert.equal(stmt('x = cardinality lines == 0;').value.left.type, 'Test')
  assert.equal(stmt('x = not_empty ui;').value.type, 'Test')
  assert.equal(stmt('x = rcvd_evt.amountPaid;').value.type, 'EvtParam')
  assert.equal(stmt('x = param.message;').value.type, 'OpParam')
})

test('parser: named args boleh dikenali; pencampuran dibiarkan untuk T006', () => {
  const campur = stmt('PG::requestPayment(self.id, amount: 3);')
  assert.equal(campur.call.args.named, true)
  assert.equal(campur.call.args.items[0].name, null)
  assert.equal(campur.call.args.items[1].name, 'amount')
})

test('parser: Unsupported while / break / continue / transform / send / create event instance', () => {
  const whileStmt = stmt('while (x < 3)\n  x = x + 1;\nend while;')
  assert.equal(whileStmt.type, 'Unsupported')
  assert.equal(whileStmt.text, 'while (x < 3)\n  x = x + 1;\nend while;')

  for (const teks of ['break;', 'continue;', 'transform x to y;', 'send E to self;', 'create event instance E to self;']) {
    const s = stmt(teks)
    assert.equal(s.type, 'Unsupported', teks)
    assert.equal(s.text, teks)
  }
})

test('parser: action komentar saja menghasilkan statements kosong', () => {
  const ast = parse('// hanya komentar\n/* dan blok */')
  assert.equal(ast.type, 'Action')
  assert.deepEqual(ast.statements, [])
})

test('parser: O001 menyebut baris/kolom dan yang diharapkan', () => {
  const d = galat('x = ;')
  assert.equal(d.where.line, 1)
  assert.equal(d.where.col, 5)
  assert.match(d.message, /diharapkan ekspresi tetapi ditemukan ";"/)

  const d2 = galat('select one p from instances of PRD where selected.x == 1;')
  assert.match(d2.message, /diharapkan '\(' tetapi ditemukan identifier "selected"/)
})

test('parser: unrelate dengan navigasi ditolak dengan pesan spesifik', () => {
  const d = galat('unrelate self from self->PRD[R1] across R1;')
  assert.equal(d.message, 'operand unrelate harus variabel instance; simpan hasil navigasi ke variabel dulu')
  assert.deepEqual(d.where, { line: 1, col: 24 })
})

test('parser: while tanpa end while adalah O001, bukan Unsupported', () => {
  const d = galat('while (true) x = 1;')
  assert.match(d.message, /diharapkan 'end while' tetapi ditemukan akhir action/)
})

test('parser: O002 lexer diteruskan tanpa parse', () => {
  const hasil = parseOAL('x = 1 @ 2;')
  assert.equal(hasil.ast, null)
  assert.equal(hasil.diagnostics[0].code, 'O002')
})

test('parser: pos setiap statement mengikuti token awal', () => {
  const ast = parse('x = 1;\n  y = 2;')
  assert.deepEqual(ast.statements[0].pos, { line: 1, col: 1 })
  assert.deepEqual(ast.statements[1].pos, { line: 2, col: 3 })
})
