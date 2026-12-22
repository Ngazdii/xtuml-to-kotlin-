// Tes model data class diagram gaya BridgePoint (T6.1/T6.3, spec §9.1).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { normalize } from '../../js/compiler/normalize.js'
import { buildClassModel, hitungPersilangan } from '../../js/compiler/diagram/class-model.js'

const AKAR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const FIXTURES = ['vending_machine', 'tema_kelompok', 'pos']

function muatFixture(nama) {
  return JSON.parse(readFileSync(path.join(AKAR, 'tests', 'fixtures', `${nama}.json`), 'utf8'))
}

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

// Irisan interior kotak; garis yang hanya menyentuh tepi tidak dihitung.
function segmenMasukKotak(seg, box) {
  const x1 = Math.min(seg.x1, seg.x2)
  const x2 = Math.max(seg.x1, seg.x2)
  const y1 = Math.min(seg.y1, seg.y2)
  const y2 = Math.max(seg.y1, seg.y2)
  return x2 > box.x + 1 && x1 < box.x + box.width - 1
    && y2 > box.y + 1 && y1 < box.y + box.height - 1
}

function tumpangTindih(a, b) {
  return a.x < b.x + b.width && b.x < a.x + a.width
    && a.y < b.y + b.height && b.y < a.y + a.height
}

function diTepiKotak(port, box) {
  const eps = 0.5
  const dalamX = port.x >= box.x - eps && port.x <= box.x + box.width + eps
  const dalamY = port.y >= box.y - eps && port.y <= box.y + box.height + eps
  const tepiVertikal = (Math.abs(port.x - box.x) <= eps || Math.abs(port.x - (box.x + box.width)) <= eps) && dalamY
  const tepiHorizontal = (Math.abs(port.y - box.y) <= eps || Math.abs(port.y - (box.y + box.height)) <= eps) && dalamX
  return tepiVertikal || tepiHorizontal
}

function cekInvarian(d, label) {
  // Kotak tidak boleh beririsan.
  for (let i = 0; i < d.boxes.length; i++) {
    for (let j = i + 1; j < d.boxes.length; j++) {
      assert.equal(tumpangTindih(d.boxes[i], d.boxes[j]), false,
        `${label}: kotak ${d.boxes[i].name} dan ${d.boxes[j].name} beririsan`)
    }
  }

  // Setiap segmen harus horizontal atau vertikal dan tidak menembus kotak.
  for (const edge of d.edges) {
    assert.ok(edge.segments.length > 0, `${label}: relasi ${edge.id} tanpa segmen`)
    const kotakFrom = d.boxes.find((b) => b.name === edge.from)
    const kotakTo = d.boxes.find((b) => b.name === edge.to)
    assert.ok(kotakFrom && kotakTo, `${label}: kotak ujung relasi ${edge.id} tidak ada`)
    assert.ok(diTepiKotak(edge.portFrom, kotakFrom), `${label}: port awal ${edge.id} tidak di tepi kotak`)
    assert.ok(diTepiKotak(edge.portTo, kotakTo), `${label}: port akhir ${edge.id} tidak di tepi kotak`)
    for (const seg of edge.segments) {
      assert.ok(seg.y1 === seg.y2 || seg.x1 === seg.x2,
        `${label}: segmen ${edge.id} tidak ortogonal (${seg.x1},${seg.y1})-(${seg.x2},${seg.y2})`)
      for (const box of d.boxes) {
        assert.equal(segmenMasukKotak(seg, box), false,
          `${label}: relasi ${edge.id} menembus kotak ${box.name}`)
      }
    }
  }

  // Label tidak boleh bertumpuk dan harus berada di dalam area gambar.
  for (let i = 0; i < d.labels.length; i++) {
    const a = d.labels[i]
    assert.ok(a.x >= 0 && a.y >= 0
      && a.x + a.width <= d.width && a.y + a.height <= d.height,
    `${label}: label "${a.text}" keluar area`)
    for (let j = i + 1; j < d.labels.length; j++) {
      assert.equal(tumpangTindih(a, d.labels[j]), false,
        `${label}: label "${a.text}" dan "${d.labels[j].text}" bertumpuk`)
    }
  }

  assert.equal(d.crossings, hitungPersilangan(d.edges),
    `${label}: hitungan persilangan tidak konsisten`)
}

test('T6.1 kotak class: meta {id,KL}, tanpa bagian State, akhiran {I}/{R}', () => {
  const d = buildClassModel(modelDari(modelMini()))
  assert.equal(d.boxes.length, 3)
  assert.deepEqual(d.boxes.map((b) => b.name), ['Alpha', 'Beta', 'Gateway'])

  for (const b of d.boxes) {
    assert.deepEqual(Object.keys(b.sections), ['attributes', 'operations'])
    assert.equal('states' in b.sections, false)
    assert.match(b.meta, /^\{[^,]+,[^}]+\}$/)
    assert.ok(b.width > 0 && b.height > 0)
  }

  const alpha = d.boxes.find((b) => b.name === 'Alpha')
  assert.equal(alpha.meta, '{C1,ALP}')
  assert.equal(alpha.active, true)
  assert.equal(alpha.stereotype, null)
  assert.ok(alpha.sections.attributes.some((a) => a.text.endsWith(' {I}') && a.marker === 'naming'))

  const beta = d.boxes.find((b) => b.name === 'Beta')
  assert.ok(beta.sections.attributes.some((a) => a.text.includes(' {R1}') && a.marker === 'referential'))

  const gateway = d.boxes.find((b) => b.name === 'Gateway')
  assert.equal(gateway.external, true)
  assert.equal(gateway.stereotype, '«external»')
  assert.ok(gateway.kind === 'external')
})

test('T6.1 class external di baris bawah tanpa garis relasi', () => {
  const d = buildClassModel(modelDari(modelMini()))
  const internal = d.boxes.filter((b) => !b.external)
  const external = d.boxes.filter((b) => b.external)
  assert.ok(external.length > 0)
  const bawahInternal = Math.max(...internal.map((b) => b.y + b.height))
  const atasExternal = Math.min(...external.map((b) => b.y))
  assert.ok(atasExternal > bawahInternal, 'external harus di bawah semua class internal')
  assert.equal(d.edges.some((e) => e.from === 'Gateway' || e.to === 'Gateway'), false)
  const r3 = d.relations.find((r) => r.id === 'R3')
  assert.equal(r3.dashed, true)
})

test('T6.1 external entity tanpa relasi tidak digambar, class internal tetap tampil', () => {
  const mentah = modelMini()
  // Hapus R1/R2/R3: tidak ada relasi sama sekali.
  mentah.relationships = []
  const d = buildClassModel(modelDari(mentah))
  assert.deepEqual(d.boxes.map((b) => b.name).sort(), ['Alpha', 'Beta'])
  assert.equal(d.boxes.some((b) => b.external), false)

  // Tambah external entity yang punya relasi: tetap digambar sebagai «external».
  mentah.model.push({
    type: 'class', class_id: 'C4', class_name: 'RelExt', KL: 'REX', is_external: true,
    attributes: [], operations: ['kirim()'], states: [],
  })
  mentah.relationships = [{
    rel_id: 'R9', type: 'binary',
    from_class: 'C1', from_class_role: 'owner', from_class_multiplicity: '1',
    to_class: 'C4', to_class_role: 'callee', to_class_multiplicity: '0_star',
  }]
  const d2 = buildClassModel(modelDari(mentah))
  const ext = d2.boxes.filter((b) => b.external)
  assert.deepEqual(ext.map((b) => b.name), ['RelExt'])
  assert.equal(ext[0].stereotype, '«external»')
})

test('T6.1 enum tampil sebagai kotak «enumeration» berisi nilai', () => {
  const mentah = modelMini()
  mentah.enums = [{
    enum_id: 'E1',
    enum_name: 'StatusPesanan',
    values: ['MenungguPembayaran', 'Diproses', 'Dikirim', 'Selesai'],
  }]
  const d = buildClassModel(modelDari(mentah))
  const kotak = d.boxes.find((b) => b.name === 'StatusPesanan')
  assert.ok(kotak, 'kotak enum tidak ada')
  assert.equal(kotak.kind, 'enum')
  assert.equal(kotak.stereotype, '«enumeration»')
  assert.equal(kotak.external, false)
  assert.equal(kotak.meta, null)
  assert.deepEqual(
    kotak.sections.values.map((v) => v.text),
    ['MenungguPembayaran', 'Diproses', 'Dikirim', 'Selesai'],
  )
  assert.equal(d.boxes.filter((b) => b.kind === 'enum').length, 1)
  assert.equal(d.edges.some((e) => e.from === 'StatusPesanan' || e.to === 'StatusPesanan'), false)
  assert.ok(d.legend.items.some((i) => i.text === '«enumeration»'))
  cekInvarian(d, 'enum')
})

test('T6.1 relasi ortogonal, label terpisah, dan reflexive loop', () => {
  const d = buildClassModel(modelDari(modelMini()))
  const r1 = d.edges.find((e) => e.id === 'R1')
  assert.equal(r1.from, 'Alpha')
  assert.equal(r1.to, 'Beta')
  assert.equal(r1.dashed, false)
  assert.equal(r1.arrow, 'open')
  assert.equal(r1.arrowSide, 'end')
  assert.equal(r1.idLabel.text, 'R1')
  assert.equal(r1.fromLabel.mult.text, '1')
  assert.equal(r1.fromLabel.role.text, 'owns')
  assert.equal(r1.toLabel.mult.text, '0..*')
  assert.equal(r1.toLabel.role.text, 'belongsTo')

  const loop = d.edges.find((e) => e.id === 'R2')
  assert.equal(loop.from, loop.to)
  assert.ok(loop.segments.length >= 3)
  assert.ok(loop.segments.every((s) => s.x1 === s.x2 || s.y1 === s.y2))

  cekInvarian(d, 'mini')
})

test('T6.1 tata letak deterministik', () => {
  const a = buildClassModel(modelDari(modelMini()))
  const b = buildClassModel(modelDari(modelMini()))
  assert.equal(JSON.stringify(a.boxes), JSON.stringify(b.boxes))
  assert.equal(JSON.stringify(a.edges), JSON.stringify(b.edges))
  assert.equal(JSON.stringify(a.labels), JSON.stringify(b.labels))
})

for (const nama of FIXTURES) {
  test(`T6.3 invarian diagram class fixture ${nama}`, () => {
    const mentah = muatFixture(nama)
    const model = modelDari(mentah)
    const d = buildClassModel(model)

    const namaBerelasi = new Set()
    for (const r of model.relationships) {
      for (const nama of [r.from, r.to, r.superclass, r.associativeClass, ...(r.subclasses ?? [])]) {
        if (typeof nama === 'string' && nama !== '') namaBerelasi.add(nama)
      }
    }
    const kelasTampil = model.classes.filter((k) => k.kind !== 'external' || namaBerelasi.has(k.name))
    assert.equal(d.boxes.length, kelasTampil.length)
    assert.ok(d.boxes.length > 0)
    assert.equal(d.boxes.some((b) => b.external && !namaBerelasi.has(b.name)), false)
    assert.ok(d.legend.items.length >= 4)
    assert.ok(d.width > 0 && d.height > d.legend.y)

    const internal = d.boxes.filter((b) => !b.external)
    const external = d.boxes.filter((b) => b.external)
    if (external.length > 0) {
      const bawahInternal = Math.max(...internal.map((b) => b.y + b.height))
      assert.ok(Math.min(...external.map((b) => b.y)) > bawahInternal,
        `${nama}: external tidak di baris terpisah di bawah`)
    }

    const relasiInternal = model.relationships.filter((r) => {
      const dari = model.classes.find((k) => k.name === r.from)
      const ke = model.classes.find((k) => k.name === r.to)
      return dari && ke && dari.kind !== 'external' && ke.kind !== 'external'
    })
    assert.equal(d.edges.length, relasiInternal.length)
    for (const r of relasiInternal) {
      const edge = d.edges.find((e) => e.id === r.id)
      assert.ok(edge, `${nama}: relasi ${r.id} tidak punya garis`)
      assert.equal(edge.dashed, r.skipped === true)
      assert.equal(edge.idLabel.text, r.id)
      if (r.fromMultLabel) assert.equal(edge.fromLabel.mult.text, r.fromMultLabel)
      if (r.roleFrom) assert.equal(edge.fromLabel.role.text, r.roleFrom)
      if (r.toMultLabel) assert.equal(edge.toLabel.mult.text, r.toMultLabel)
      if (r.roleTo) assert.equal(edge.toLabel.role.text, r.roleTo)
      if (edge.fromLabel.mult && edge.fromLabel.role) {
        const a = edge.fromLabel.mult
        const b = edge.fromLabel.role
        const port = edge.portFrom
        const vertikal = edge.sideFrom === 'left' || edge.sideFrom === 'right'
        if (vertikal) assert.ok((a.cy - port.y) * (b.cy - port.y) <= 0,
          `${nama}: mult/role ${edge.id} tidak di sisi berlawanan`)
        else assert.ok((a.cx - port.x) * (b.cx - port.x) <= 0,
          `${nama}: mult/role ${edge.id} tidak di sisi berlawanan`)
      }
    }

    cekInvarian(d, nama)
    console.log(`${nama}: ${d.boxes.length} kotak, ${d.edges.length} relasi, `
      + `${d.labels.length} label, ${d.crossings} persilangan garis`)
  })
}
