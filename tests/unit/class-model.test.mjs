// Tes model data class diagram (T6.1/T6.3, spec §9.1).
import test from 'node:test'
import assert from 'node:assert/strict'
import { normalize } from '../../js/compiler/normalize.js'
import { buildClassModel } from '../../js/compiler/diagram/class-model.js'

function modelMini() {
  return {
    type: 'subsystem',
    sub_id: 's1',
    sub_name: 'mini',
    model: [
      {
        type: 'class', class_id: 'C1', class_name: 'Alpha', KL: 'ALP',
        attributes: [
          { attribute_type: 'naming_attribute', attribute_name: 'code', data_type: 'id' },
        ],
        operations: ['run()'],
        states: [
          { state_id: '1', state_name: 'Ready', state_event: [], action: '' },
        ],
      },
      {
        type: 'class', class_id: 'C2', class_name: 'Beta', KL: 'BTA',
        attributes: [
          { attribute_type: 'naming_attribute', attribute_name: 'code', data_type: 'id' },
          {
            attribute_type: 'referential_attribute', attribute_name: 'alphaCode', data_type: 'inst_ref<Alpha>',
            related_class_id: 'C1', related_class_name: 'Alpha', relationship_id: 'R1',
          },
        ],
        operations: [],
        states: [],
      },
      {
        type: 'class', class_id: 'C3', class_name: 'Gateway', KL: 'GTW', is_external: true,
        attributes: [],
        operations: ['send(text: string)'],
        states: [],
      },
    ],
    events: [],
    relationships: [
      {
        rel_id: 'R1', type: 'binary',
        from_class: 'C1', from_class_role: 'owns', from_class_multiplicity: '1',
        to_class: 'C2', to_class_role: 'belongsTo', to_class_multiplicity: '0_star',
      },
      {
        rel_id: 'R2', type: 'binary',
        from_class: 'C1', from_class_role: 'parent', from_class_multiplicity: '1',
        to_class: 'C1', to_class_role: 'child', to_class_multiplicity: '0_star',
      },
      {
        rel_id: 'R3', type: 'ternary',
        from_class: 'C2', from_class_role: 'uses', from_class_multiplicity: '1',
        to_class: 'C3', to_class_role: 'serves', to_class_multiplicity: '1',
      },
    ],
  }
}

function modelDari(mentah) {
  return normalize(mentah).model
}

test('T6.1 satu kotak per class dengan tiga bagian', () => {
  const d = buildClassModel(modelDari(modelMini()))
  assert.equal(d.boxes.length, 3)
  assert.deepEqual(d.boxes.map((b) => b.name), ['Alpha', 'Beta', 'Gateway'])
  for (const b of d.boxes) {
    assert.deepEqual(Object.keys(b.sections), ['attributes', 'operations', 'states'])
    assert.ok(b.width > 0 && b.height > 0)
  }
  const alpha = d.boxes[0]
  assert.equal(alpha.active, true)
  assert.ok(alpha.sections.states.some((s) => s.text === 'Ready' && s.marker === 'initial'))
  assert.ok(alpha.sections.attributes.some((a) => a.marker === 'naming'))
  assert.equal(d.boxes[1].active, false)
  assert.equal(d.boxes[2].external, true)
  assert.match(d.boxes[2].label, /«external»/)
})

test('T6.1 label mult/role mengikuti sisi kotak masing-masing', () => {
  const d = buildClassModel(modelDari(modelMini()))
  const r1 = d.edges.find((e) => e.id === 'R1')
  assert.equal(r1.kind, 'line')
  assert.equal(r1.from, 'Alpha')
  assert.equal(r1.to, 'Beta')
  assert.equal(r1.fromLabel.mult, '1')
  assert.equal(r1.fromLabel.role, 'owns')
  assert.equal(r1.fromLabel.text, 'owns 1')
  assert.equal(r1.toLabel.mult, '0..*')
  assert.equal(r1.toLabel.role, 'belongsTo')
  assert.equal(r1.toLabel.text, 'belongsTo 0..*')
})

test('T6.1 reflexive loop dan relasi dilewati putus-putus', () => {
  const d = buildClassModel(modelDari(modelMini()))
  const loop = d.edges.find((e) => e.id === 'R2')
  assert.equal(loop.kind, 'loop')
  assert.equal(loop.from, loop.to)
  assert.equal(loop.style, 'solid')
  const skipped = d.edges.find((e) => e.id === 'R3')
  assert.equal(skipped.kind, 'line')
  assert.equal(skipped.dashed, true)
  assert.equal(skipped.style, 'dashed')
  assert.equal(skipped.toLabel.text, 'serves 1')
})

test('T6.1 grid tidak tumpang tindih dan legenda hadir', () => {
  const d = buildClassModel(modelDari(modelMini()))
  for (let i = 0; i < d.boxes.length; i++) {
    for (let j = i + 1; j < d.boxes.length; j++) {
      const a = d.boxes[i]
      const b = d.boxes[j]
      const terpisah = a.x + a.width <= b.x || b.x + b.width <= a.x
        || a.y + a.height <= b.y || b.y + b.height <= a.y
      assert.equal(terpisah, true, `${a.name} dan ${b.name} tumpang tindih`)
    }
  }
  assert.ok(d.legend.items.length >= 4)
  assert.ok(d.width > 0 && d.height > d.legend.y)
})

test('T6.1 tidak ada relasi: satu box tetap tampil', () => {
  const mentah = modelMini()
  mentah.relationships = []
  const d = buildClassModel(modelDari(mentah))
  assert.equal(d.boxes.length, 3)
  assert.equal(d.edges.length, 0)
})
