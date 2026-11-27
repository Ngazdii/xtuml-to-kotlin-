// emit-active.js — active class (spec §8.7): sealed class event, enum state,
// currentState, init (D5), dispatch/xtDispatch, accepts/nextState, handle, dan
// satu fungsi enter* per state. Isi enter* adalah hasil terjemahan OAL.

import {
  ident, baseName, kotlinTypeOf,
  eventTypeName, stateEnumName, eventClassName,
} from './naming.js'
import { kutipKotlin } from '../normalize.js'
import { emitAction, captureAt } from './emit-oal.js'

// Nama fungsi enter: enter + nama state; disatukan dulu baru di-backtick.
export function enterName(namaState) {
  return ident(`enter${baseName(namaState)}`)
}

export function emitActivePrelude(w, model, kelas) {
  const eventType = eventTypeName(kelas)
  w.block(`sealed class ${eventType}`, () => {
    for (const event of kelas.events) {
      const params = event.params
        .map((p) => `val ${ident(p.name)}: ${kotlinTypeOf(model, p.type)}`)
        .join(', ')
      w.line(`class ${eventClassName(event.name)}${params === '' ? '' : `(${params})`} : ${eventType}()`)
    }
  })

  const stateType = stateEnumName(kelas)
  w.line(`enum class ${stateType} { ${kelas.states.map((s) => ident(s.name)).join(', ')} }`)
  w.blank()
}

export function emitActiveMembers(w, model, kelas, gen) {
  const eventType = eventTypeName(kelas)
  const stateType = stateEnumName(kelas)
  const awal = kelas.stateInitial ?? kelas.states[0].name

  // currentState: state pertama (spec §8.7).
  w.line(`var currentState: ${stateType} = ${stateType}.${ident(awal)}`)
  w.indent(() => w.line('private set'))
  w.blank()

  // D5: entry action state awal dijalankan saat dibuat, lalu antrean diproses.
  w.block('init', () => {
    w.line('instances.add(this)')
    w.line(`${enterName(awal)}(null)`)
    w.line('Engine.run()')
  })
  w.blank()

  w.block(`fun dispatch(event: ${eventType})`, () => {
    w.line('Engine.post(this, event, false)')
    w.line('Engine.run()')
  })

  w.block('override fun xtDispatch(event: Any)', () => {
    w.line(`handle(event as ${eventType})`)
  })
  w.blank()

  emitAccepts(w, kelas, eventType, stateType)
  w.blank()
  emitNextState(w, kelas, eventType, stateType)
  w.blank()
  emitHandle(w, kelas, eventType, stateType)
  w.blank()

  // Satu fungsi enter per state, meski action kosong (spec §8.7).
  for (const state of kelas.states) {
    const kunci = `${kelas.name}.state.${state.name}`
    w.block(`private fun ${enterName(state.name)}(rcvdEvt: ${eventType}?)`, () => {
      const statements = gen.asts[kunci] ?? []
      const meta = gen.actions[kunci] ?? { vars: [], hops: [], rcvdEvt: [] }
      const teks = captureAt(w, (sub) => {
        emitAction(statements, { kind: 'state', kelas, state, operation: null, meta }, sub, gen)
      })
      gen.fragments.push({
        kind: 'state',
        class: kelas.name,
        name: state.name,
        oal: state.action ?? '',
        kotlin: teks,
      })
    })
    w.blank()
  }
}

function emitAccepts(w, kelas, eventType, stateType) {
  w.line(`private fun accepts(e: ${eventType}): Boolean = when (currentState) {`)
  w.indent(() => {
    for (const state of kelas.states) {
      const nama = namaEventUnik(state.events)
      if (nama.length === 0) continue
      const kondisi = nama.map((n) => `e is ${eventType}.${eventClassName(n)}`).join(' || ')
      w.line(`${stateType}.${ident(state.name)} -> ${kondisi}`)
    }
    w.line('else -> false')
  })
  w.line('}')
}

function emitNextState(w, kelas, eventType, stateType) {
  w.line(`private fun nextState(e: ${eventType}): ${stateType}? = when (currentState) {`)
  w.indent(() => {
    for (const state of kelas.states) {
      const transisi = transisiUnik(state.events)
      if (transisi.length === 0) continue
      w.line(`${stateType}.${ident(state.name)} -> when (e) {`)
      w.indent(() => {
        for (const [nama, tujuan] of transisi) {
          w.line(`is ${eventType}.${eventClassName(nama)} -> ${stateType}.${ident(tujuan)}`)
        }
        w.line('else -> null')
      })
      w.line('}')
    }
    w.line('else -> null')
  })
  w.line('}')
}

function emitHandle(w, kelas, eventType, stateType) {
  const awalan = kutipKotlin(`[${kelas.name}] `)
  w.block(`private fun handle(e: ${eventType})`, () => {
    w.line('val name = e::class.simpleName')
    w.line(`if (!accepts(e)) { println(${awalan} + "event $name diabaikan di state $currentState"); return }`)
    w.line('val next = nextState(e)')
    w.line(`if (next == null) { println(${awalan} + "event $name diterima di $currentState (tanpa tujuan transisi)"); return }`)
    w.line(`println(${awalan} + "$currentState --$name--> $next")`)
    w.line('currentState = next')
    w.line('when (next) {')
    w.indent(() => {
      for (const state of kelas.states) {
        w.line(`${stateType}.${ident(state.name)} -> ${enterName(state.name)}(e)`)
      }
    })
    w.line('}')
  })
}

function namaEventUnik(events) {
  return [...new Set(events.map((e) => e.name))]
}

function transisiUnik(events) {
  const peta = new Map()
  for (const e of events) {
    if (e.to !== null && !peta.has(e.name)) peta.set(e.name, e.to)
  }
  return [...peta]
}
