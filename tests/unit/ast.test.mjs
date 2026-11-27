// Tes ast.js — bentuk node sesuai spec §6.3 dan aturan `pos`/`ty`.
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  action, assign, attrExpr, binary, call, bridgeTarget, args, hop,
  sourceRelated, sourceInstances, intLit, varExpr, varLValue, duration,
} from '../../js/compiler/oal/ast.js'

const P = { line: 2, col: 5 }

test('ast: node ekspresi punya ty null, node statement tidak', () => {
  const e = binary('+', intLit(1, P), intLit(2, P), P)
  assert.equal(e.type, 'Binary')
  assert.equal(e.ty, null)
  assert.equal(e.pos, P)
  assert.equal(e.left.ty, null)

  const s = assign(varLValue('x', P), e, P)
  assert.equal(s.type, 'Assign')
  assert.equal('ty' in s, false)
})

test('ast: action membungkus statements', () => {
  const a = action([assign(varLValue('x', P), intLit(0, P), P)], P)
  assert.equal(a.type, 'Action')
  assert.equal(a.statements.length, 1)
})

test('ast: attrExpr, call, args, dan target bridge/instance', () => {
  const attr = attrExpr('self', 'status', P)
  assert.deepEqual(attr, { type: 'Attr', pos: P, ty: null, obj: 'self', attr: 'status' })

  const items = [{ name: 'message', value: attr }]
  const c = call(bridgeTarget('LOG', P), 'log_info', args(items, true), P)
  assert.equal(c.type, 'Call')
  assert.deepEqual(c.target, { type: 'Bridge', entity: 'LOG', pos: P })
  assert.equal(c.args.named, true)
  assert.equal(c.args.items[0].name, 'message')
})

test('ast: select related menyimpan hop apa adanya', () => {
  const src = sourceRelated('self', [hop('UI', 'R2', P), hop('R3', 'Product', P)])
  assert.deepEqual(src, {
    from: 'related',
    start: 'self',
    hops: [{ a: 'UI', b: 'R2', pos: P }, { a: 'R3', b: 'Product', pos: P }],
  })
  assert.deepEqual(sourceInstances('Product'), { from: 'instances', classRef: 'Product' })
})

test('ast: duration membawa nilai dan satuan', () => {
  const d = duration(8, 'hours', P)
  assert.deepEqual(d, { type: 'Duration', pos: P, ty: null, value: 8, unit: 'hours' })
})

test('ast: varExpr berbeda dari lvalue var', () => {
  assert.deepEqual(varExpr('x', P), { type: 'Var', pos: P, ty: null, name: 'x' })
  assert.deepEqual(varLValue('x', P), { type: 'Var', pos: P, name: 'x' })
})
