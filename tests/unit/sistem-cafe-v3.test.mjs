// Tes model v3 (enum, unique_id/timestamp, relasi associative/generalization,
// state extensions, demo invoke) memakai fixture sistem_cafe_v3.json.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compile } from '../../js/compiler/compile.js'
import { normalize } from '../../js/compiler/normalize.js'

const teks = readFileSync(new URL('../fixtures/sistem_cafe_v3.json', import.meta.url), 'utf8')

function kelas(model, nama) {
  return model.classes.find((k) => k.name === nama)
}

test('v3: fixture sistem_cafe_v3.json valid tanpa diagnostik', () => {
  const hasil = compile(teks)
  assert.equal(hasil.ok, true, JSON.stringify(hasil.diagnostics))
  assert.deepEqual(hasil.diagnostics, [])
  assert.equal(hasil.model.enums.length, 6)
  assert.equal(hasil.model.classes.length, 12)
  assert.equal(hasil.model.relationships.length, 4)
  assert.equal(Object.keys(hasil.asts).length, 25)
  assert.equal(hasil.fragments.length, 25)
})

test('v3: enum, tipe data baru, initial_state, dan state extension masuk IR', () => {
  const { model, diagnostics } = normalize(JSON.parse(teks))
  assert.deepEqual(diagnostics, [])
  const jenis = Object.fromEntries(model.enums.map((e) => [e.name, e.values]))
  assert.deepEqual(jenis.PaymentMethod, ['Cash', 'Qris', 'Card'])
  assert.deepEqual(jenis.TableStatus, ['Free', 'Occupied', 'Cleaning'])

  const table = kelas(model, 'Table')
  assert.equal(table.stateInitial, 'Free')
  assert.equal(table.attributes.find((a) => a.name === 'tableId').kotlinType, 'UUID')
  assert.equal(table.attributes.find((a) => a.name === 'status').kotlinType, 'TableStatus')
  assert.equal(table.attributes.find((a) => a.name === 'status').kotlinDefault, 'TableStatus.Free')
  assert.deepEqual(table.states[0].ignoredEvents, ['Release', 'Cleaned'])
  assert.deepEqual(table.states[0].cantHappenEvents, [])

  const order = kelas(model, 'Order')
  assert.equal(order.attributes.find((a) => a.name === 'tableId').kotlinType, 'UUID?')
  assert.equal(order.attributes.find((a) => a.name === 'submittedAt').kotlinType, 'Instant')
  assert.equal(order.attributes.find((a) => a.name === 'total').kotlinDefault, '0.0')
  assert.equal(order.attributes.find((a) => a.name === 'paymentMethod').kotlinDefault, 'PaymentMethod.Cash')
})

test('v3: relasi associative dan generalization dinormalisasi', () => {
  const { model } = normalize(JSON.parse(teks))
  const r3 = model.relationships.find((r) => r.id === 'R3')
  assert.equal(r3.type, 'associative')
  assert.equal(r3.from, 'Order')
  assert.equal(r3.to, 'MenuItem')
  assert.equal(r3.associativeClass, 'OrderItem')
  assert.equal(r3.skipped, false)

  const r4 = model.relationships.find((r) => r.id === 'R4')
  assert.equal(r4.type, 'generalization')
  assert.equal(r4.superclass, 'MenuItem')
  assert.deepEqual(r4.subclasses, ['Food', 'Beverage'])
  assert.equal(r4.skipped, false)
})

test('v3: Kotlin yang dihasilkan memuat enum, navigasi, dan demo invoke', () => {
  const hasil = compile(teks)
  const kt = hasil.kotlin
  assert.match(kt, /enum class PaymentMethod \{ Cash, Qris, Card \}/)
  assert.match(kt, /enum class OrderStatus \{ Draft, Submitted,/)
  assert.match(kt, /var status: OrderStatus = OrderStatus\.Draft/)
  assert.match(kt, /var paymentMethod: PaymentMethod = PaymentMethod\.Cash/)
  assert.match(kt, /fun requestPayment\(orderId: UUID, amount: Double, method: PaymentMethod\)/)
  assert.match(kt, /val orderItems: List<OrderItem>/)
  assert.match(kt, /class OrderItem \{/)
  assert.match(kt, /val menuItem: MenuItem\?/)
  assert.match(kt, /class Food \{/)
  assert.match(kt, /class Beverage \{/)
  assert.match(kt, /line!!\.subtotal = \(item!!\.price \* line!!\.quantity\.toDouble\(\)\)/)
  assert.match(kt, /o1\.addItem\(menuItemId = m1\.menuItemId, quantity = 2\)/)
  assert.match(kt, /OrderEvent\.Pay\(amountPaid = 100000\.0, method = PaymentMethod\.Qris\)/)
})

test('v3: diagram class dan state terbangun untuk sistem_cafe_v3', () => {
  const hasil = compile(teks)
  const cd = hasil.diagrams.classDiagram
  // 5 external entity tanpa relasi tidak digambar di diagram class.
  // 6 enumerasi tampil sebagai kotak «enumeration» tanpa relasi.
  assert.equal(cd.boxes.length, 13)
  assert.deepEqual(
    cd.boxes.filter((b) => b.kind !== 'enum').map((b) => b.name).sort(),
    ['Beverage', 'Food', 'KitchenTicket', 'MenuItem', 'Order', 'OrderItem', 'Table'],
  )
  const enumBoxes = cd.boxes.filter((b) => b.kind === 'enum')
  assert.deepEqual(
    enumBoxes.map((b) => b.name).sort(),
    ['BeverageCategory', 'FoodCategory', 'OrderStatus', 'PaymentMethod', 'TableStatus', 'TicketStatus'],
  )
  for (const kotak of enumBoxes) {
    assert.equal(kotak.stereotype, '«enumeration»')
    assert.equal(kotak.meta, null)
    assert.ok(kotak.sections.values.length > 0)
  }
  const orderStatus = cd.boxes.find((b) => b.name === 'OrderStatus')
  assert.deepEqual(
    orderStatus.sections.values.map((v) => v.text),
    ['Draft', 'Submitted', 'InKitchen', 'Ready', 'Served', 'Paying', 'Paid', 'Cancelled'],
  )
  assert.equal(cd.boxes.some((b) => b.external), false)
  assert.deepEqual(cd.relations.map((r) => r.id), ['R1', 'R2', 'R3', 'R4'])
  assert.equal(cd.relations.find((r) => r.id === 'R3').associativeClass, 'OrderItem')
  const orderItem = cd.boxes.find((b) => b.name === 'OrderItem')
  assert.equal(orderItem.associative, true)
  assert.equal(cd.boxes.filter((b) => b.associative).length, 1)
  assert.equal(cd.edges.length, 5)
  const konektor = cd.edges.find((e) => e.associative === true)
  assert.ok(konektor, 'garis putus-putus class asosiatif tidak ada')
  assert.equal(konektor.from, 'OrderItem')
  assert.equal(konektor.relationId, 'R3')
  assert.equal(konektor.dashed, true)
  assert.equal(konektor.arrow, undefined)
  assert.ok(konektor.segments.length > 0)
  assert.ok(konektor.segments.every((s) => s.x1 === s.x2 || s.y1 === s.y2))
  assert.equal(cd.edges.find((e) => e.id === 'R3').dashed, false)
  const r1 = cd.edges.find((e) => e.id === 'R1')
  assert.equal(r1.arrow, 'open')
  assert.equal(r1.arrowSide, 'end')
  const r3 = cd.edges.find((e) => e.id === 'R3')
  assert.equal(r3.arrow, 'open')
  assert.equal(r3.arrowSide, 'end')
  const r4 = cd.edges.find((e) => e.id === 'R4')
  assert.equal(r4.arrow, 'triangle')
  assert.equal(r4.arrowSide, 'start')
  assert.equal(r4.type, 'generalization')
  assert.equal(cd.crossings, 0)
  const sd = hasil.diagrams.stateDiagrams
  assert.deepEqual(sd.map((d) => d.classKey), ['Table', 'Order', 'KitchenTicket'])
  assert.equal(sd.find((d) => d.classKey === 'Order').nodes.length, 8)
  assert.equal(sd.find((d) => d.classKey === 'KitchenTicket').nodes.length, 5)
})

test('v3: V010 menolak argumen ref invoke yang variabelnya tidak ada', () => {
  const json = JSON.parse(teks)
  json.demo = [
    { op: 'create', class: 'Order', var: 'o1' },
    { op: 'invoke', target: 'o1', operation: 'addItem', args: { menuItemId: { ref: 'tidakAda.menuItemId' }, quantity: 1 } },
  ]
  const hasil = compile(JSON.stringify(json))
  assert.equal(hasil.ok, false)
  assert.ok(hasil.diagnostics.some((d) => d.code === 'V010' && /tidakAda/.test(d.message)))
})
