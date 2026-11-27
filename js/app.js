// app.js — titik masuk UI (spec §10). Kompiler tetap murni; semua urusan DOM
// ada di sini dan js/ui/*. Setiap kegagalan ditampilkan sebagai pesan.

import { compile } from './compiler/compile.js'
import { renderStatus } from './ui/status.js'
import { renderKotlin } from './ui/kotlin-view.js'
import { renderClassDiagram } from './ui/class-diagram.js'
import { renderStateDiagrams } from './ui/state-diagram.js'
import { renderAction } from './ui/action-view.js'
import { renderAst } from './ui/ast-view.js'

const PESAN_TAB = {
  kotlin: 'Kotlin belum dihasilkan. Kompilasi JSON yang valid untuk melihat kode.',
  class: 'Class Diagram belum tersedia.',
  state: 'State Diagram belum tersedia.',
  action: 'Tab Action belum tersedia.',
  ast: 'Tab AST belum tersedia.',
}

export function kompilasiSumber(teks) {
  try {
    return compile(teks)
  } catch (err) {
    return {
      ok: false,
      diagnostics: [{ severity: 'error', code: 'UI-EXCEPTION', message: err?.message ?? String(err), where: {} }],
      model: null,
      kotlin: null,
      fragments: [],
      asts: {},
      diagrams: null,
    }
  }
}

function elemen(tag, kelas, teks) {
  const node = document.createElement(tag)
  if (kelas) node.className = kelas
  if (teks !== undefined) node.textContent = String(teks)
  return node
}

function pesanPanel(node, teks, kelas = 'empty') {
  if (!node) return
  node.replaceChildren()
  node.appendChild(elemen('p', kelas, teks))
}

function temukan(root, id) {
  const node = root.getElementById(id)
  if (!node) throw new Error(`Elemen #${id} tidak ditemukan`)
  return node
}

export function initApp(root = document) {
  const source = temukan(root, 'source')
  const fileInput = temukan(root, 'file-input')
  const exampleSelect = temukan(root, 'example-select')
  const compileButton = temukan(root, 'compile-button')
  const inputError = temukan(root, 'input-error')
  const ringkasan = temukan(root, 'ringkasan')
  const panelStatus = temukan(root, 'panel-status')
  const tabButtons = [...root.querySelectorAll('.tab')]
  const panels = new Map([...root.querySelectorAll('.tab-panel')].map((p) => [p.dataset.panel, p]))

  function pilihTab(nama) {
    for (const button of tabButtons) {
      const aktif = button.dataset.tab === nama
      button.classList.toggle('aktif', aktif)
      button.setAttribute('aria-selected', String(aktif))
    }
    for (const [key, panel] of panels) {
      const aktif = key === nama
      panel.classList.toggle('aktif', aktif)
      panel.hidden = !aktif
    }
  }

  function tampilkanError(teks) {
    inputError.textContent = teks
  }

  function jalankan() {
    tampilkanError('')
    const hasil = kompilasiSumber(source.value)
    renderStatus(panelStatus, hasil)
    for (const [nama, panel] of panels) {
      if (!['status', 'kotlin', 'class', 'state', 'action', 'ast'].includes(nama)) pesanPanel(panel, PESAN_TAB[nama])
    }
    if (hasil.ok && hasil.kotlin) {
      renderKotlin(panels.get('kotlin'), hasil.kotlin, {
        nama: hasil.model?.subsystem?.name ?? 'hasil',
      })
    } else {
      pesanPanel(panels.get('kotlin'), 'Kotlin tidak ditampilkan karena kompilasi mengandung error. Lihat tab Status.', 'error-box')
    }
    if (hasil.diagrams?.classDiagram) {
      renderClassDiagram(panels.get('class'), hasil.diagrams.classDiagram)
    } else {
      pesanPanel(panels.get('class'), 'Class Diagram tidak tersedia untuk kompilasi ini.', 'error-box')
    }
    if (hasil.diagrams?.stateDiagrams) {
      renderStateDiagrams(panels.get('state'), hasil.diagrams.stateDiagrams)
    } else {
      pesanPanel(panels.get('state'), 'State Diagram tidak tersedia untuk kompilasi ini.', 'error-box')
    }
    if (hasil.ok && Array.isArray(hasil.fragments)) {
      renderAction(panels.get('action'), hasil.fragments, {
        pesan: 'Tidak ada action dengan OAL untuk ditampilkan.',
      })
    } else {
      pesanPanel(panels.get('action'), 'Tab Action tidak tersedia karena kompilasi mengandung error.', 'error-box')
    }
    renderAst(panels.get('ast'), hasil.asts)
    const errors = hasil.diagnostics.filter((d) => d.severity === 'error').length
    const warnings = hasil.diagnostics.filter((d) => d.severity === 'warning').length
    ringkasan.textContent = `${errors} error · ${warnings} peringatan`
    pilihTab('status')
    return hasil
  }

  async function muatTeks(teks) {
    source.value = teks
    exampleSelect.value = ''
    jalankan()
  }

  async function muatContoh(nama) {
    if (!nama) return
    try {
      const respons = await fetch(`examples/${encodeURIComponent(nama)}`)
      if (!respons.ok) throw new Error(`HTTP ${respons.status}`)
      source.value = await respons.text()
      jalankan()
    } catch (err) {
      const pesan = `Gagal memuat contoh "${nama}": ${err.message}`
      tampilkanError(pesan)
      renderStatus(panelStatus, pesan)
      pilihTab('status')
    }
  }

  async function isiDaftarContoh() {
    const respons = await fetch('examples/index.json')
    if (!respons.ok) throw new Error(`HTTP ${respons.status}`)
    const indeks = await respons.json()
    for (const nama of indeks.files ?? []) {
      const opsi = document.createElement('option')
      opsi.value = String(nama)
      opsi.textContent = String(nama).replace(/\.json$/, '').replace(/_/g, ' ')
      exampleSelect.appendChild(opsi)
    }
    const parameter = new URLSearchParams(window.location.search)
    const diminta = parameter.get('contoh')
    if (diminta) {
      const opsi = [...exampleSelect.options].find((o) => o.value === diminta || o.value === `${diminta}.json`)
      if (!opsi) throw new Error(`contoh "${diminta}" tidak ada dalam daftar`)
      exampleSelect.value = opsi.value
      await muatContoh(opsi.value)
    }
    const tab = parameter.get('tab')
    if (tab && panels.has(tab)) pilihTab(tab)
  }

  let penunda = null
  compileButton.addEventListener('click', jalankan)
  source.addEventListener('input', () => {
    clearTimeout(penunda)
    penunda = setTimeout(jalankan, 300)
  })
  exampleSelect.addEventListener('change', () => {
    muatContoh(exampleSelect.value).catch((err) => {
      const pesan = `Gagal memuat contoh: ${err.message}`
      tampilkanError(pesan)
      renderStatus(panelStatus, pesan)
      pilihTab('status')
    })
  })
  fileInput.addEventListener('change', () => {
    const berkas = fileInput.files?.[0]
    if (!berkas) return
    berkas.text().then(muatTeks).catch((err) => {
      const pesan = `Gagal membaca berkas: ${err.message}`
      tampilkanError(pesan)
      renderStatus(panelStatus, pesan)
      pilihTab('status')
    })
  })
  for (const button of tabButtons) {
    button.addEventListener('click', () => pilihTab(button.dataset.tab))
  }

  renderStatus(panelStatus, null)
  for (const [nama, panel] of panels) {
    if (nama !== 'status') pesanPanel(panel, PESAN_TAB[nama])
  }
  isiDaftarContoh().catch((err) => {
    const pesan = `Gagal memuat daftar contoh: ${err.message}`
    tampilkanError(pesan)
    renderStatus(panelStatus, pesan)
    pilihTab('status')
  })

  window.addEventListener('error', (event) => {
    tampilkanError(`Kesalahan tak tertangani: ${event.message}`)
    renderStatus(panelStatus, `Kesalahan tak tertangani: ${event.message}`)
    pilihTab('status')
  })
  window.addEventListener('unhandledrejection', (event) => {
    const pesan = `Janji gagal: ${event.reason?.message ?? String(event.reason)}`
    tampilkanError(pesan)
    renderStatus(panelStatus, pesan)
    pilihTab('status')
  })

  return { jalankan, pilihTab }
}

if (typeof document !== 'undefined') {
  try {
    initApp(document)
  } catch (err) {
    const node = document.getElementById('pesan') ?? document.body
    if (node) node.textContent = `Gagal memulai antarmuka: ${err.message}`
  }
}
