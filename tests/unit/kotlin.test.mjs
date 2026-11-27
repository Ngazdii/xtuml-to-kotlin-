// Tes generator Kotlin struktur (T4): golden per fixture, determinisme,
// header/import, class aktif/pasif/eksternal, backtick, navigasi dua arah,
// bridge terdeklarasi/tak terdeklarasi, dan main tanpa demo.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { compile } from '../../js/compiler/compile.js'
import { buildNavigation } from '../../js/compiler/kotlin/emit-class.js'

const FIXTURE = ['pos', 'vending_machine', 'tema_kelompok']

function fixture(nama) {
  return readFileSync(new URL(`../fixtures/${nama}.json`, import.meta.url), 'utf8')
}

// ---------- pembangun model kecil ----------

const N = (name = 'id', type = 'id') => ({ attribute_type: 'naming_attribute', attribute_name: name, data_type: type })
const A = (name, type) => ({ attribute_type: 'descriptive_attribute', attribute_name: name, data_type: type })

function kelas({ id, name, kl = name.toUpperCase(), attrs = [N()], ops = [], states = [], external = false }) {
  return {
    type: 'class',
    class_id: id,
    class_name: name,
    KL: kl,
    ...(external ? { is_external: true } : {}),
    attributes: attrs,
    operations: ops,
    states,
  }
}

function state(name, action = '') {
  return { state_id: name, state_name: name, action, state_event: [] }
}

function raw(classes, relationships = [], events = []) {
  return JSON.stringify({ type: 'subsystem', sub_id: 's', sub_name: 'S', model: classes, relationships, events })
}

// ---------- golden ----------

for (const nama of FIXTURE) {
  test(`Kotlin golden: ${nama}.kt identik`, () => {
    const hasil = compile(fixture(nama))
    assert.equal(hasil.ok, true)
    assert.equal(typeof hasil.kotlin, 'string')

    const berkas = new URL(`../golden/${nama}.kt`, import.meta.url)
    if (process.env.UPDATE_GOLDEN === '1') {
      writeFileSync(berkas, hasil.kotlin)
      return
    }
    const diharapkan = readFileSync(berkas, 'utf8').replace(/\r\n/g, '\n')
    assert.equal(hasil.kotlin.replace(/\r\n/g, '\n'), diharapkan)
  })
}

test('Kotlin: deterministik (dua kali identik)', () => {
  for (const nama of FIXTURE) {
    const teks = fixture(nama)
    assert.equal(compile(teks).kotlin, compile(teks).kotlin)
  }
})

test('Kotlin: header tanpa tanggal/waktu dan import hanya yang dipakai', () => {
  const hasil = compile(fixture('vending_machine'))
  const baris = hasil.kotlin.split('\n')
  assert.match(baris[0], /vending_machine_qris/)
  assert.match(baris[1], /JANGAN DIEDIT/)
  assert.doesNotMatch(hasil.kotlin, /\b20\d\d-\d\d-\d\d\b/)

  const imports = baris.filter((b) => b.startsWith('import '))
  const diizinkan = new Set(['import java.time.Duration', 'import java.time.Instant', 'import java.util.UUID'])
  for (const imp of imports) assert.ok(diizinkan.has(imp), `import tak terduga: ${imp}`)
  assert.ok(imports.includes('import java.util.UUID'))
})

test('Kotlin: active/passive/external menghasilkan bentuk yang tepat', () => {
  const classes = [
    kelas({ id: 'A1', name: 'Active', states: [state('Idle')] }),
    kelas({ id: 'P1', name: 'Passive', attrs: [N(), A('jumlah', 'integer')] }),
    kelas({ id: 'E1', name: 'External', kl: 'EXT', attrs: [], ops: ['kirim(x: integer)'], external: true }),
  ]
  const hasil = compile(raw(classes))
  assert.equal(hasil.ok, true)
  assert.match(hasil.kotlin, /class Active : XtActive/)
  assert.match(hasil.kotlin, /class Passive \{/)
  assert.match(hasil.kotlin, /object External \{/)
  assert.doesNotMatch(hasil.kotlin, /class External/)
  assert.match(hasil.kotlin, /sealed class ActiveEvent/)
  assert.match(hasil.kotlin, /enum class ActiveState \{ Idle \}/)
  assert.match(hasil.kotlin, /companion object \{ val instances = mutableListOf<Passive>\(\) \}/)
})

test('Kotlin: keyword keras Kotlin diberi backtick (W005)', () => {
  const classes = [kelas({ id: 'C1', name: 'Thing', attrs: [N(), A('class', 'integer')] })]
  const hasil = compile(raw(classes))
  assert.equal(hasil.ok, true)
  assert.ok(hasil.diagnostics.some((d) => d.code === 'W005'))
  assert.match(hasil.kotlin, /var `class`: Int = 0/)
})

test('Kotlin: navigasi dua arah dan nama bentrok diberi id relasi', () => {
  const model = {
    classes: [
      {
        name: 'Alpha',
        naming: { name: 'id' },
        attributes: [{ name: 'id' }, { name: 'betaId', relId: 'R1' }],
      },
      {
        name: 'Beta',
        naming: { name: 'id' },
        attributes: [{ name: 'id' }, { name: 'alphaId', relId: 'R2' }],
      },
    ],
    relationships: [
      { id: 'R1', holder: 'Alpha', target: 'Beta', holderMult: '1', skipped: false },
      { id: 'R2', holder: 'Beta', target: 'Alpha', holderMult: '0_star', skipped: false },
    ],
  }
  const nav = buildNavigation(model)
  const beta = nav.get('Beta').map((p) => p.name)
  assert.deepEqual(beta, ['alpha', 'alphaR2']) // bentrok → akhiran id relasi
  const alpha = nav.get('Alpha').map((p) => p.name)
  assert.deepEqual(alpha, ['beta', 'betas'])
  assert.equal(nav.get('Alpha').find((p) => p.name === 'beta').type, 'Beta?')
  assert.equal(nav.get('Alpha').find((p) => p.name === 'betas').type, 'List<Beta>')
})

test('Kotlin: bridge terdeklarasi memakai tipe deklarasi', () => {
  const ext = kelas({ id: 'E1', name: 'Ext', kl: 'EXT', attrs: [], ops: ['doIt(x: integer): string'], external: true })
  const active = kelas({
    id: 'A1', name: 'Thing',
    states: [{ state_id: '1', state_name: 'Idle', action: 'EXT::doIt(1);', state_event: [] }],
  })
  const hasil = compile(raw([active, ext]))
  assert.equal(hasil.ok, true)
  assert.match(hasil.kotlin, /object Ext \{/)
  assert.match(hasil.kotlin, /fun doIt\(x: Int\): String \{/)
  assert.match(hasil.kotlin, /return ""/)
})

test('Kotlin: bridge tak terdeklarasi memakai arg0 dan Any?', () => {
  const active = kelas({
    id: 'A1', name: 'Thing',
    states: [{ state_id: '1', state_name: 'Idle', action: 'LOG::catat(1);', state_event: [] }],
  })
  const hasil = compile(raw([active]))
  assert.equal(hasil.ok, true)
  assert.match(hasil.kotlin, /object LOG \{/)
  assert.match(hasil.kotlin, /fun catat\(arg0: Any\?\): Any\? \{/)
})

test('Kotlin: main tanpa demo membuat satu instance tiap active class', () => {
  const classes = [
    kelas({ id: 'A1', name: 'Satu', states: [state('Idle')] }),
    kelas({ id: 'A2', name: 'Dua', states: [state('Mulai')] }),
  ]
  const hasil = compile(raw(classes))
  assert.match(hasil.kotlin, /fun main\(\) \{/)
  assert.match(hasil.kotlin, /val satu = Satu\(\)/)
  assert.match(hasil.kotlin, /println\("Satu: " \+ satu\.currentState\)/)
  assert.match(hasil.kotlin, /val dua = Dua\(\)/)
})

test('Kotlin: error O/T tidak menghasilkan Kotlin (spec §4)', () => {
  const classes = [kelas({
    id: 'C1', name: 'Thing',
    attrs: [N(), A('count', 'integer')],
    states: [state('Idle', 'assign self.stok = 1;')],
  })]
  const hasil = compile(raw(classes))
  assert.equal(hasil.ok, false)
  assert.equal(hasil.kotlin, null)
  assert.deepEqual(hasil.fragments, [])
})
