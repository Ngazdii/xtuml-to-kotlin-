// check-ui.mjs — uji UI T7 lewat Chrome headless + CDP, tanpa library.
// Menjalankan server statis proyek (node scripts/serve.mjs), bukan Python.
// Pakai: node scripts/check-ui.mjs

import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const PORT = Number(process.env.UI_PORT ?? 8123)
const CDP = Number(process.env.UI_CDP ?? 9223)
const BASE = `http://localhost:${PORT}`
const TEMP = path.join(os.tmpdir(), `opencode-ui-${Date.now()}`)

function tempatChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH
  const kandidat = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ]
  return kandidat.find((p) => existsSync(p)) ?? null
}

async function tunggu(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function tungguUrl(url, label, batas = 12000) {
  const mulai = Date.now()
  while (Date.now() - mulai < batas) {
    try {
      const res = await fetch(url)
      if (res.ok) return
    } catch { /* server belum siap */ }
    await tunggu(150)
  }
  throw new Error(`${label} tidak siap: ${url}`)
}

async function hubungkan(wsUrl) {
  const ws = new WebSocket(wsUrl)
  await new Promise((resolve, reject) => {
    ws.onopen = resolve
    ws.onerror = () => reject(new Error('WebSocket CDP gagal tersambung'))
  })
  let urut = 0
  const menunggu = new Map()
  ws.onmessage = (event) => {
    const pesan = JSON.parse(event.data)
    if (!pesan.id || !menunggu.has(pesan.id)) return
    const { resolve, reject } = menunggu.get(pesan.id)
    menunggu.delete(pesan.id)
    if (pesan.error) reject(new Error(pesan.error.message))
    else resolve(pesan.result)
  }
  function kirim(method, params = {}) {
    const id = ++urut
    return new Promise((resolve, reject) => {
      menunggu.set(id, { resolve, reject })
      ws.send(JSON.stringify({ id, method, params }))
    })
  }
  return { kirim, tutup: () => ws.close() }
}

async function nilai(cdp, expression) {
  const hasil = await cdp.kirim('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  })
  if (hasil.exceptionDetails) {
    throw new Error(hasil.exceptionDetails.exception?.description ?? 'evaluasi gagal')
  }
  return hasil.result.value
}

function kodeEvaluasi(teks) {
  return `(() => {
    document.getElementById('source').value = ${JSON.stringify(teks)};
    document.getElementById('compile-button').click();
    const panel = (n) => document.getElementById('panel-' + n);
    const bar = document.getElementById('status-bar');
    return {
      statusBar: bar.textContent.trim(),
      statusSummary: (bar.querySelector('summary')?.textContent ?? bar.textContent).trim(),
      statusClass: bar.className,
      statusDetail: Boolean(bar.querySelector('details')),
      statusItems: bar.querySelectorAll('.diagnostic').length,
      tabs: [...document.querySelectorAll('.tab')].map((b) => b.textContent.trim()),
      tabCount: document.querySelectorAll('.tab').length,
      hasStatusTab: Boolean(document.getElementById('panel-status')),
      hasActionTab: Boolean(document.getElementById('panel-action')),
      hasAstTab: Boolean(document.getElementById('panel-ast')),
      kotlin: panel('kotlin').textContent,
      classText: panel('class').textContent,
      stateText: panel('state').textContent,
      classHeading: panel('class').querySelector('h3')?.textContent.trim() ?? '',
      classBoxes: panel('class').querySelectorAll('[data-class]').length,
      classEdges: panel('class').querySelectorAll('[data-relasi]').length,
      classSvg: panel('class').querySelectorAll('svg').length,
      classMeta: panel('class').querySelectorAll('.class-meta').length,
      classSections: [...panel('class').querySelectorAll('.section-label')]
        .map((n) => n.textContent.trim()),
      classZoomButtons: panel('class').querySelectorAll('.zoom-toolbar button').length,
      classNamingSuffix: panel('class').textContent.includes('{I}'),
      classReferentialSuffix: panel('class').textContent.includes('{R1}'),
      classExternal: panel('class').textContent.includes('«external»'),
      classPaths: panel('class').querySelectorAll('[data-relasi] path').length,
      classArrowEnds: panel('class').querySelectorAll('[data-relasi] path[marker-end]').length,
      classArrowStarts: panel('class').querySelectorAll('[data-relasi] path[marker-start]').length,
      classMarkerDefs: panel('class').querySelectorAll('marker').length,
      stateDiagrams: panel('state').querySelectorAll('svg').length,
      stateNodes: panel('state').querySelectorAll('[data-state]').length,
      stateEdges: panel('state').querySelectorAll('[data-event]').length,
      stateLabels: panel('state').querySelectorAll('.label').length,
      stateTitles: [...panel('state').querySelectorAll('h3')].map((h) => h.textContent.trim()),
      zoomButtons: panel('state').querySelectorAll('.zoom-toolbar button').length,
      copyButtons: panel('kotlin').querySelectorAll('button').length,
      highlightTokens: panel('kotlin').querySelectorAll('.token-keyword,.token-string,.token-number,.token-comment').length,
    };
  })()`
}

async function jalankan() {
  const server = spawn(process.execPath, ['scripts/serve.mjs'], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(PORT) },
    stdio: 'ignore',
  })
  const chromePath = tempatChrome()
  if (!chromePath) throw new Error('Chrome/Edge tidak ditemukan; set CHROME_PATH')
  const chrome = spawn(chromePath, [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--remote-allow-origins=*',
    `--remote-debugging-port=${CDP}`,
    `--user-data-dir=${TEMP}`,
    'about:blank',
  ], { stdio: 'ignore' })

  try {
    await tungguUrl(`${BASE}/index.html`, 'server statis')
    await tungguUrl(`http://localhost:${CDP}/json/list`, 'Chrome CDP')
    const daftar = await (await fetch(`http://localhost:${CDP}/json/list`)).json()
    const target = daftar.find((t) => t.type === 'page')
    if (!target) throw new Error('target halaman Chrome tidak ada')
    const cdp = await hubungkan(target.webSocketDebuggerUrl)
    await cdp.kirim('Page.enable')
    await cdp.kirim('Runtime.enable')
    await cdp.kirim('Page.navigate', { url: `${BASE}/index.html` })
    await tungguUrl(`${BASE}/js/app.js`, 'modul app')
    await tunggu(400)

    const contoh = await readFile(path.join(process.cwd(), 'tests', 'fixtures', 'vending_machine.json'), 'utf8')
    const hasil = await nilai(cdp, kodeEvaluasi(contoh))
    const dropdown = await nilai(cdp, `(async () => {
      const pilihan = document.getElementById('example-select');
      const values = pilihan ? [...pilihan.options].map((o) => o.value) : [];
      if (pilihan && values.includes('sistem_cafe_v3.json')) {
        pilihan.value = 'sistem_cafe_v3.json';
        pilihan.dispatchEvent(new Event('change'));
        await new Promise((r) => setTimeout(r, 400));
      }
      const panel = document.getElementById('panel-class');
      return {
        ada: Boolean(pilihan),
        values,
        source: document.getElementById('source').value.slice(0, 120),
        classBoxes: panel.querySelectorAll('[data-class]').length,
        enumBoxes: panel.querySelectorAll('[data-kind="enum"]').length,
        classAssociative: panel.querySelectorAll('[data-associative="true"]').length,
        dashedAssocPath: Boolean(panel.querySelector('[data-associative="true"] path')),
        classArrowEnds: panel.querySelectorAll('[data-relasi] path[marker-end]').length,
        classArrowStarts: panel.querySelectorAll('[data-relasi] path[marker-start]').length,
      };
    })()`)
    const { root } = await cdp.kirim('DOM.getDocument')
    const { nodeId } = await cdp.kirim('DOM.querySelector', { nodeId: root.nodeId, selector: '#file-input' })
    await cdp.kirim('DOM.setFileInputFiles', {
      nodeId,
      files: [path.join(process.cwd(), 'tests', 'fixtures', 'tema_kelompok.json')],
    })
    await tunggu(400)
    const unggahan = await nilai(cdp, `(() => ({
      source: document.getElementById('source').value.slice(0, 60),
      classBoxes: document.querySelectorAll('#panel-class [data-class]').length,
    }))()`)
    const drag = await nilai(cdp, `(() => {
      const box = document.querySelector('#panel-class [data-class]');
      const edge = document.querySelector('#panel-class [data-relasi] path');
      const sebelum = { transform: box.getAttribute('transform'), d: edge?.getAttribute('d') };
      box.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 100, clientY: 100 }));
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 160, clientY: 130 }));
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: 160, clientY: 130 }));
      const setelah = document.querySelector('#panel-class [data-relasi] path');
      return {
        sebelum,
        sesudah: { transform: box.getAttribute('transform'), d: setelah?.getAttribute('d') },
      };
    })()`)
    const hasilXss = await nilai(cdp, kodeEvaluasi(JSON.stringify({
      type: 'subsystem', sub_id: 'x', sub_name: 'XSS',
      model: [{
        type: 'class', class_id: 'C1', class_name: '<img src=x onerror=alert(1)>', KL: 'XSS',
        attributes: [{ attribute_type: 'naming_attribute', attribute_name: 'id', data_type: 'id' }],
        operations: [], states: [],
      }],
      relationships: [], events: [],
    })))
    const aman = await nilai(cdp, `(() => ({
      img: document.querySelectorAll('img').length,
      onerror: document.querySelectorAll('[onerror]').length,
      payloadTertulis: document.body.textContent.includes('<img src=x onerror=alert(1)>'),
    }))()`)
    const hasilRusak = await nilai(cdp, kodeEvaluasi('{ bukan JSON }'))

    const cek = {
      tigaTab: JSON.stringify(hasil.tabs) === JSON.stringify(['Kotlin', 'Class', 'State'])
        && hasil.tabCount === 3,
      tanpaTabLama: !hasil.hasStatusTab && !hasil.hasActionTab && !hasil.hasAstTab,
      statusWarning: hasil.statusClass.includes('warning')
        && hasil.statusSummary === 'Berhasil: 0 error, 1 peringatan'
        && hasil.statusDetail && hasil.statusItems === 1,
      kotlinAda: hasil.kotlin.includes('fun main()'),
      copyDanUnduh: hasil.copyButtons === 2,
      highlightAda: hasil.highlightTokens > 20,
      dragBox: drag.sebelum.transform !== drag.sesudah.transform
        && Number.isFinite(Number.parseFloat(drag.sesudah.transform.replace('translate(', ''))),
      dragGaris: drag.sebelum.d !== drag.sesudah.d
        && String(drag.sesudah.d).startsWith('M') && !String(drag.sesudah.d).includes('NaN'),
      classJudul: hasil.classHeading === 'Class',
      classBoxes: hasil.classBoxes === 5,
      classEdges: hasil.classEdges >= 4 && hasil.classPaths >= 4,
      classArrow: hasil.classArrowEnds >= 4 && hasil.classMarkerDefs === 2,
      classSvg: hasil.classSvg === 1,
      classMeta: hasil.classMeta === 5,
      classTanpaState: !hasil.classSections.includes('State')
        && hasil.classSections.includes('Atribut') && hasil.classSections.includes('Operasi'),
      classAkhiran: hasil.classNamingSuffix && hasil.classReferentialSuffix,
      classExternal: hasil.classExternal,
      classZoom: hasil.classZoomButtons === 3,
      stateDiagram: hasil.stateDiagrams === 1 && hasil.stateNodes === 6,
      stateJudul: JSON.stringify(hasil.stateTitles) === JSON.stringify(['State: VendingMachine']),
      stateEdges: hasil.stateEdges >= 10,
      stateLabels: hasil.stateLabels >= 9,
      stateZoom: hasil.zoomButtons === 3,
      pilihanContoh: dropdown.ada
        && JSON.stringify(dropdown.values) === JSON.stringify(['', 'sistem_cafe_v3.json'])
        && dropdown.source.includes('cafe_order_management')
        && dropdown.classBoxes === 13
        && dropdown.enumBoxes === 6
        && dropdown.classAssociative >= 1
        && dropdown.dashedAssocPath
        && dropdown.classArrowEnds >= 3
        && dropdown.classArrowStarts >= 1,
      uploadBerhasil: unggahan.classBoxes === 5,
      xssTanpaElemen: aman.img === 0 && aman.onerror === 0,
      xssTertulisSebagaiTeks: aman.payloadTertulis && hasilXss.classBoxes === 1,
      jsonRusakMerah: hasilRusak.statusClass.includes('error')
        && hasilRusak.statusBar.includes('Gagal')
        && hasilRusak.statusDetail && hasilRusak.statusItems >= 1,
      jsonRusakKotlinJelas: hasilRusak.kotlin.includes('Kotlin tidak dihasilkan'),
      jsonRusakClassJelas: hasilRusak.classText.includes('Class tidak tersedia')
        && hasilRusak.classText.trim().length > 0,
      jsonRusakStateJelas: hasilRusak.stateText.includes('State tidak tersedia')
        && hasilRusak.stateText.trim().length > 0,
    }
    cdp.tutup()
    console.log(JSON.stringify({ hasil, dropdown, unggahan, drag, aman, hasilRusak, cek }, null, 2))
    const gagal = Object.entries(cek).filter(([, lulus]) => !lulus).map(([nama]) => nama)
    if (gagal.length > 0) {
      console.error(`GAGAL: ${gagal.join(', ')}`)
      process.exitCode = 1
    } else {
      console.log('Semua pemeriksaan UI lulus.')
    }
  } finally {
    chrome.kill()
    server.kill()
    await rm(TEMP, { recursive: true, force: true }).catch(() => {})
  }
}

jalankan().catch((err) => {
  console.error(`Gagal menjalankan uji UI: ${err.message}`)
  process.exitCode = 1
})
