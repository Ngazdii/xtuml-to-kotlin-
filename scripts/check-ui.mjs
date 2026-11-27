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
    return {
      status: panel('status').textContent,
      kotlin: panel('kotlin').textContent,
      classBoxes: panel('class').querySelectorAll('[data-class]').length,
      classEdges: panel('class').querySelectorAll('[data-relasi]').length,
      classSvg: panel('class').querySelectorAll('svg').length,
      stateDiagrams: panel('state').querySelectorAll('svg').length,
      stateNodes: panel('state').querySelectorAll('[data-state]').length,
      stateEdges: panel('state').querySelectorAll('[data-event]').length,
      copyButtons: panel('kotlin').querySelectorAll('button').length,
      highlightTokens: panel('kotlin').querySelectorAll('.token-keyword,.token-string,.token-number,.token-comment').length,
      actionCards: panel('action').querySelectorAll('.action-card').length,
      astEntries: panel('ast').querySelectorAll('details.action-card').length,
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

    const contoh = await readFile(path.join(process.cwd(), 'examples', 'vending_machine.json'), 'utf8')
    const hasil = await nilai(cdp, kodeEvaluasi(contoh))
    const dropdown = await nilai(cdp, `(async () => {
      const pilihan = document.getElementById('example-select');
      pilihan.value = 'pos.json';
      pilihan.dispatchEvent(new Event('change'));
      await new Promise((r) => setTimeout(r, 350));
      return {
        options: pilihan.options.length,
        source: document.getElementById('source').value.slice(0, 60),
        classBoxes: document.querySelectorAll('#panel-class [data-class]').length,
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
      const edge = document.querySelector('#panel-class [data-relasi] line');
      const sebelum = { transform: box.getAttribute('transform'), x1: edge?.getAttribute('x1') };
      box.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 100, clientY: 100 }));
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 160, clientY: 130 }));
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: 160, clientY: 130 }));
      return {
        sebelum,
        sesudah: { transform: box.getAttribute('transform'), x1: edge?.getAttribute('x1') },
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

    const cek = {
      statusBerisiError: hasil.status.includes('peringatan'),
      kotlinAda: hasil.kotlin.includes('fun main()'),
      copyDanUnduh: hasil.copyButtons === 2,
      highlightAda: hasil.highlightTokens > 20,
      dragBox: drag.sebelum.transform !== drag.sesudah.transform
        && Number.isFinite(Number.parseFloat(drag.sesudah.transform.replace('translate(', ''))),
      dragGaris: drag.sebelum.x1 !== drag.sesudah.x1 && Number.isFinite(Number(drag.sesudah.x1)),
      actionAda: hasil.actionCards === 12,
      astAda: hasil.astEntries === 12,
      classBoxes: hasil.classBoxes === 8,
      classEdges: hasil.classEdges >= 4,
      classSvg: hasil.classSvg === 1,
      stateDiagram: hasil.stateDiagrams === 1 && hasil.stateNodes === 6,
      stateEdges: hasil.stateEdges >= 10,
      dropdownBerisi: dropdown.options === 4 && dropdown.classBoxes === 9,
      uploadBerhasil: unggahan.classBoxes === 7,
      xssTanpaElemen: aman.img === 0 && aman.onerror === 0,
      xssTertulisSebagaiTeks: aman.payloadTertulis && hasilXss.classBoxes === 1,
    }
    cdp.tutup()
    console.log(JSON.stringify({ hasil, dropdown, unggahan, drag, aman, cek }, null, 2))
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
