// ast.js — pabrik node AST untuk OAL (bentuk acuan spec §6.3).
// Setiap node membawa `pos: {line, col}`; khusus node ekspresi ada `ty: null`
// yang diisi checker. Pabrik kecil ini membuat bentuk AST konsisten
// dan mudah dibandingkan golden test.

function node(type, pos, fields = {}) {
  return { type, pos, ...fields }
}

function expr(type, pos, fields = {}) {
  return { type, pos, ty: null, ...fields }
}

export function action(statements, pos) {
  return node('Action', pos, { statements })
}

// ---------- statement ----------

export function assign(target, value, pos) {
  return node('Assign', pos, { target, value })
}

export function create(variable, classRef, pos) {
  return node('Create', pos, { var: variable, classRef })
}

export function del(variable, pos) {
  return node('Delete', pos, { var: variable })
}

export function select(card, variable, source, where, pos) {
  return node('Select', pos, { card, var: variable, source, where })
}

export function relate(a, b, rel, pos, using = null) {
  return node('Relate', pos, { a, b, rel, using })
}

export function unrelate(a, b, rel, pos, using = null) {
  return node('Unrelate', pos, { a, b, rel, using })
}

export function generate(label, event, args, target, pos) {
  return node('Generate', pos, { label, event, args, target })
}

export function ifStmt(branches, elseBody, pos) {
  return node('If', pos, { branches, elseBody })
}

export function forEach(variable, set, body, pos) {
  return node('ForEach', pos, { var: variable, set, body })
}

export function callStmt(call, pos) {
  return node('CallStmt', pos, { call })
}

export function ret(value, pos) {
  return node('Return', pos, { value })
}

export function unsupported(text, pos) {
  return node('Unsupported', pos, { text })
}

// ---------- lvalue ----------

export function varLValue(name, pos) {
  return node('Var', pos, { name })
}

export function attrLValue(obj, attr, pos) {
  return node('Attr', pos, { obj, attr })
}

// ---------- ekspresi ----------

export function intLit(value, pos) {
  return expr('Int', pos, { value })
}

export function realLit(value, pos) {
  return expr('Real', pos, { value })
}

export function strLit(value, pos) {
  return expr('Str', pos, { value })
}

export function boolLit(value, pos) {
  return expr('Bool', pos, { value })
}

export function varExpr(name, pos) {
  return expr('Var', pos, { name })
}

export function attrExpr(obj, attr, pos) {
  return expr('Attr', pos, { obj, attr })
}

export function evtParam(name, pos) {
  return expr('EvtParam', pos, { name })
}

export function opParam(name, pos) {
  return expr('OpParam', pos, { name })
}

export function enumLit(enumName, value, pos) {
  return expr('EnumLit', pos, { enumName, value })
}

export function currentTime(pos) {
  return expr('CurrentTime', pos, {})
}

export function duration(value, unit, pos) {
  return expr('Duration', pos, { value, unit })
}

export function unary(op, operand, pos) {
  return expr('Unary', pos, { op, operand })
}

export function binary(op, left, right, pos) {
  return expr('Binary', pos, { op, left, right })
}

export function test(fn, variable, pos) {
  return expr('Test', pos, { fn, var: variable })
}

export function call(target, name, args, pos) {
  return expr('Call', pos, { target, name, args })
}

// Argumen: {named, items:[{name, value}]}; name=null untuk positional.
export function args(items, named) {
  return { named, items }
}

// target Call: {type:'Bridge', entity, pos} atau {type:'Instance', obj, pos}
export function bridgeTarget(entity, pos) {
  return { type: 'Bridge', entity, pos }
}

export function instanceTarget(obj, pos) {
  return { type: 'Instance', obj, pos }
}

// Hop navigasi menyimpan urutan tekstual; checker yang menentukan mana
// class dan mana relasi, karena dua urutan sah (spec §6.2).
export function hop(a, b, pos) {
  return { a, b, pos }
}

export function sourceInstances(classRef) {
  return { from: 'instances', classRef }
}

export function sourceRelated(start, hops) {
  return { from: 'related', start, hops }
}
