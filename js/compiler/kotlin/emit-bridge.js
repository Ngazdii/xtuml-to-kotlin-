// emit-bridge.js — `object X` untuk Bridge/External Entity (spec §8.6).
// Terdeklarasi: class `is_external` memasok nama/tipe parameter. Tak
// terdeklarasi: bentuk argumen disimpulkan dari pemakaian (D9), bertipe Any?.
// Fungsi mencetak pemanggilannya lalu mengembalikan nilai default tipenya.

import { ident, kotlinTypeOf, defaultForKotlinType } from './naming.js'
import { kutipKotlin } from '../normalize.js'

export function collectBridges(model, asts) {
  const entitas = new Map() // nama objek → { name, declared, functions: Map }

  // 1. Bridge terdeklarasi, urut JSON.
  for (const kelas of model.classes) {
    if (kelas.kind !== 'external') continue
    const functions = new Map()
    for (const operasi of kelas.operations) {
      functions.set(operasi.name, {
        name: operasi.name,
        params: operasi.params.map((p) => ({ name: p.name, kotlinType: kotlinTypeOf(model, p.type) })),
        returnKotlin: operasi.returnType === null ? null : kotlinTypeOf(model, operasi.returnType),
      })
    }
    entitas.set(kelas.name, { name: kelas.name, declared: true, functions })
  }

  // Peta KL/nama → external untuk mencocokkan entity di OAL.
  const externalByAlias = new Map()
  for (const kelas of model.classes) {
    if (kelas.kind !== 'external') continue
    externalByAlias.set(kelas.name.toLowerCase(), kelas)
    externalByAlias.set(kelas.kl.toLowerCase(), kelas)
  }

  // 2. Bridge tak terdeklarasi dari pemanggilan `X::fn(...)`.
  for (const node of semuaNode(asts)) {
    if (node.type !== 'Call' || node.target?.type !== 'Bridge') continue
    const mentah = node.target.entity
    if (externalByAlias.has(String(mentah).toLowerCase())) continue // sudah terdeklarasi

    let entitasBridge = entitas.get(mentah)
    if (!entitasBridge) {
      entitasBridge = { name: mentah, declared: false, functions: new Map() }
      entitas.set(mentah, entitasBridge)
    }

    const items = node.args.items
    const bernama = items.length > 0 && items.every((item) => item.name !== null)
    let fungsi = entitasBridge.functions.get(node.name)
    if (!fungsi) {
      fungsi = {
        name: node.name,
        params: items.map((item, i) => ({
          name: bernama ? item.name : `arg${i}`,
          kotlinType: 'Any?',
        })),
        returnKotlin: 'Any?', // R12: tipe tak diketahui, jangan menebak
      }
      entitasBridge.functions.set(node.name, fungsi)
    } else {
      // Bentuk argumen konsisten antar-action (T007), tetapi jaga-jaga bila
      // generator dipakai langsung: perluas parameter yang kurang.
      while (fungsi.params.length < items.length) {
        fungsi.params.push({ name: `arg${fungsi.params.length}`, kotlinType: 'Any?' })
      }
    }
  }

  return [...entitas.values()]
}

export function emitBridges(w, bridges, model = null) {
  for (const entitas of bridges) {
    w.block(`object ${ident(entitas.name)}`, () => {
      if (entitas.functions.size === 0) {
        w.line('// tidak ada fungsi yang dideklarasikan')
        return
      }
      for (const fungsi of entitas.functions.values()) emitBridgeFunction(w, entitas, fungsi, model)
    })
    w.blank()
  }
}

function emitBridgeFunction(w, entitas, fungsi, model) {
  const params = fungsi.params.map((p) => `${ident(p.name)}: ${p.kotlinType}`).join(', ')
  const tipeKembali = fungsi.returnKotlin === null ? '' : `: ${fungsi.returnKotlin}`
  w.block(`fun ${ident(fungsi.name)}(${params})${tipeKembali}`, () => {
    const awalan = kutipKotlin(`[${entitas.name}.${fungsi.name}]`)
    if (fungsi.params.length === 0) {
      w.line(`println(${awalan})`)
    } else {
      const argumen = fungsi.params.map((p) => ident(p.name)).join(', ')
      w.line(`println(${awalan} + " " + listOf(${argumen}).joinToString(" "))`)
    }
    const kembali = defaultForKotlinType(fungsi.returnKotlin, model)
    if (kembali !== null) w.line(`return ${kembali}`)
  })
}

function* semuaNode(asts) {
  for (const statements of Object.values(asts)) {
    yield* turun(statements)
  }
}

function* turun(node) {
  if (Array.isArray(node)) {
    for (const isi of node) yield* turun(isi)
    return
  }
  if (node === null || typeof node !== 'object') return
  if (typeof node.type === 'string') yield node
  for (const [kunci, isi] of Object.entries(node)) {
    if (kunci === 'pos' || kunci === 'ty' || kunci === 'resolved') continue
    yield* turun(isi)
  }
}
