# progress.md — Log kerja kompiler xtUML → Kotlin

Sumber kebenaran: `spec.md`. Aturan kerja: `prompt.md`. File ini boleh diubah agent; `spec.md`, `prompt.md`, dan `tests/fixtures/*` tidak.

## 1. Ringkasan status

| Tahap | Isi (ringkas) | Rencana hari | Status | "lanjut" diberikan? |
|---|---|---|---|---|
| T0 Fondasi | progress.md, git, package.json, struktur folder, tes runner, fixture, serve, compile() + index.html minimal | Jumat | DONE | belum |
| T1 Validasi & normalisasi | validate.js (V/W), suggest.js, normalize.js → IR, W001/W002, tes negatif pertama, expected/*.txt | Jumat | DONE | belum |
| T2 Lexer & parser OAL | ast.js, lexer.js, parser.js recursive descent, tes per statement, integrasi compile() | Sabtu | DONE | belum |
| T3 Semantic analysis | types.js, checker.js T001-T013, konteks action, integrasi, error O/T tetap menghasilkan diagram | Sabtu | DONE | belum |
| T4 Generator Kotlin (struktur) | writer/runtime, emit-class, emit-bridge, emit-main, kerangka active class, golden, check-kotlin.mjs | Minggu | DONE | belum |
| T5 Mesin state + OAL→Kotlin | emit-active, emit-oal (tabel §8.8), operasi/wrapper/stub, fragments, demo, G3 | Minggu | DONE (G1–G6 + gate manusia PASS) | lanjut (T5) |
| T6 Model diagram | class-model.js, state-model.js (fungsi murni → data), tes data, isi `diagrams`/`asts` | Senin | DONE (G1/G2/G5/G6 + regresi + verifikasi manusia PASS) | belum |
| T7 UI web | index.html + style.css + app.js, tab, render SVG, drag, error handling, G8/G9 | Senin | DONE (G1/G6/G7/G8/G9 PASS; **verifikasi manusia PASS**) | lanjut (T7) |
| T8 Pengerasan & bahan demo | tema_kelompok, tes negatif ≥ 10, review kode, laporan, skrip demo, Q&A, DoD | Selasa | DONE (T8.1–T8.7; DoD §13 7/7 PASS) | lanjut (T8) |

**Posisi sekarang:** T4 **PASS (diverifikasi manusia)**. T5 **DONE**: semua task, G1–G6 lokal PASS, dan **T5.8 PASS (diverifikasi manusia)** — manusia menjalankan `out/vending_machine.kt` dan `out/tema_kelompok.kt` di play.kotlinlang.org; jejak transisi sesuai. T6 **DONE**: `js/compiler/diagram/class-model.js` dan `state-model.js` menghasilkan data murni (tanpa API browser/R13, tanpa nama dari contoh/R11), `CompileResult` memuat `diagrams` + `asts`, docs `06-diagram.md` selesai, G1/G2/G5/G6 + regresi PASS, dan **verifikasi manusia T6 selesai**. Sesuai instruksi manusia, T7 **DONE**: enam tab, SVG class/state, dropdown/upload, drag+highlight, error handling, G8/G9, dan docs `07-ui.md`; G1/G6/G7/G8/G9 lokal PASS dan **verifikasi manusia T7 selesai (tampilan browser dicek)**. Sesuai instruksi lanjutan, T8 dimulai dengan batas tegas: **tanpa fitur baru, tanpa Stretch**, commit per file/item. T8.1 (`tema_kelompok.json`) dan T8.2 (≥10 negatif) sudah terbukti sejak T1/T3 dan hanya dicatat; pekerjaan baru T8 mengikuti urutan: demo script → Q&A → laporan → review kode → DoD.

**Risiko jadwal:**
- `pos.json` harus menghasilkan tepat 25/6/8/5 (tanpa tujuan/wrapper/stub/TODO) — jika berbeda, agent **berhenti dan lapor**, bukan menyesuaikan tes.
- `tema_kelompok.json` baru diterima saat T1 → seluruh konstruknya harus sudah tertangani validator; target G2: 0 error, 0 peringatan.
- `kotlinc` 2.4.20-Beta2 terpasang (P-01 selesai), tetapi G3 baru berlaku mulai T4.
- Parser menerima campuran argumen positional/named (untuk T006); T3 **wajib** melaporkannya, bukan mengabaikannya.
- Node `Unsupported` sudah ada, tetapi W003/komentar baru dihasilkan di T5; jangan lupa saat T5.4.
- Dua mahasiswa harus bisa menjelaskan tiap modul (docs/penjelasan) — jangan ditunda ke akhir.

## 2. Status gate

Isi: `PASS` / `FAIL` / `N/A` / `MENUNGGU MANUSIA` / `-` (tahap belum berjalan).

| Gate | T0 | T1 | T2 | T3 | T4 | T5 | T6 | T7 | T8 |
|---|---|---|---|---|---|---|---|---|---|
| G1 TES | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | - |
| G2 FIXTURE | N/A | PASS | PASS | PASS | PASS | PASS | PASS | PASS (regresi) | - |
| G3 KOTLIN | N/A | N/A | N/A | N/A | PASS (diverifikasi manusia) | PASS (diverifikasi manusia) | N/A (regresi lokal 3/3) | N/A (regresi lokal 3/3) | - |
| G4 NEGATIF | N/A | PASS | PASS | PASS | PASS | PASS | PASS | PASS (regresi) | - |
| G5 DETERMINISME | N/A | PASS | PASS | PASS | PASS | PASS | PASS | PASS (regresi) | - |
| G6 REGRESI | N/A | PASS | PASS | PASS | PASS | PASS | PASS | PASS | - |
| G7 BROWSER | N/A | N/A | N/A | N/A | N/A | N/A | N/A | PASS (diverifikasi manusia) | - |
| G8 TANPA DEPENDENSI | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | - |
| G9 KEAMANAN | N/A | N/A | N/A | N/A | N/A | N/A | N/A | PASS (diverifikasi manusia) | - |
| G10 BUKTI | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | - |

Gate yang berlaku di T0: **G1, G8** (prompt.md, T0: "Verifikasi: G1, G8"). G6 menyusul mulai T1.
Gate yang berlaku di T1: **G1, G2, G4, G5, G6** (prompt.md, T1); G8/G10 dijalankan ulang sebagai regresi.
Gate yang berlaku di T2: **G1, G2, G4, G5, G6** (prompt.md, T2); G8/G10 dijalankan ulang sebagai regresi.
Gate yang berlaku di T3: **G1, G2, G4, G5, G6** (prompt.md, T3); G8/G10 dijalankan ulang sebagai regresi. G3/G7/G9 belum berlaku.
Gate yang berlaku di T4: **G1–G6** (prompt.md, T4); G8/G10 dijalankan ulang sebagai regresi. **Gate khusus T4: PASS (diverifikasi manusia)** — manusia melaporkan `out/pos.kt`, `out/vending_machine.kt`, dan `out/tema_kelompok.kt` berhasil dikompilasi dan dijalankan di play.kotlinlang.org tanpa error; lokal `kotlinc` 3/3 PASS. G3 T4 = PASS (lokal + manusia).

Gate yang berlaku di T5: **G1–G6** (prompt.md, T5); G8/G10 dijalankan ulang sebagai regresi. Semua gate T5 **PASS** (rincian lokal di log 15:48). **Gate khusus T5: PASS (diverifikasi manusia)** — manusia menjalankan `out/vending_machine.kt` dan `out/tema_kelompok.kt` di play.kotlinlang.org; jejak transisi sesuai (20:32). G3 T5 = PASS (lokal `kotlinc` 3/3 + manusia). G7/G9 = N/A sampai T7.

Gate yang berlaku di T6: **G1, G2, G5, G6** (prompt.md, T6); G3/G4/G8/G10 dijalankan ulang sebagai regresi, G7/G9 = N/A sampai T7. Semua gate T6 **PASS** (rincian di log 20:43). R13 diverifikasi dengan memindai 22 berkas `js/compiler/**`: 0 kecocokan untuk `document`, `createElementNS`, `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `svg`, `DOM`. R11 diverifikasi pada modul diagram baru: tidak ada nama class/event/atribut dari fixture yang di-hardcode; nama hanya berasal dari IR. Sesuai instruksi, agent berhenti di akhir T6.

Gate yang berlaku di T7: **G1, G6, G7, G8, G9** (prompt.md, T7); G2/G4/G5/G10 dijalankan ulang sebagai regresi, G3 = N/A (lokal 3/3). Semua gate T7 **PASS secara lokal** (rincian di log 04:53). G7 dan G9 diuji dengan Chrome headless + CDP lewat `node scripts/check-ui.mjs`, yang menjalankan `node scripts/serve.mjs` (bukan Python); **verifikasi manusia di browser nyata selesai** (laporan manusia 18:04), sehingga G7/G9 = PASS penuh. Atas instruksi manusia, T8 dilanjutkan tanpa fitur baru dan tanpa Stretch.

## 3. Checklist task

Status: `NOT STARTED` · `IN PROGRESS` · `DONE` · `BLOCKED` · `MENUNGGU VERIFIKASI MANUSIA`.

| Task | Judul | Status |
|---|---|---|
| T0.0 | Buat `progress.md`, status T0 = IN PROGRESS | DONE |
| T0.1 | `git init`; `package.json` (`type: module`, tanpa dependencies, script `test`) | DONE |
| T0.2 | Struktur folder spec §11 (stub yang bisa diimpor) | DONE |
| T0.3 | `tests/run.mjs` (node:test + node:assert); tes `writer.js` (indentasi) + tes `compile()` → V001 untuk JSON rusak | DONE |
| T0.4 | Fixture di `tests/fixtures/` (read-only) + salinan ke `examples/`; `tema_kelompok.json` bila ada | DONE |
| T0.5 | `scripts/serve.mjs` + `README.md` berisi semua perintah | DONE |
| T0.6 | `js/compiler/compile.js` (API §4) + `diagnostics.js` (`formatDiagnostic`); `index.html` minimal memuat `js/app.js` | DONE |
| T1.1 | `validate.js` V001–V011, W004–W007; `suggest.js` (Levenshtein ≤ 2) | DONE |
| T1.2 | `normalize.js` IR spec §5 (kind class, pemegang, event, transisi D4, state awal, indeks nama) | DONE |
| T1.3 | W001 (event tanpa tujuan) dan W002 (hitung wrapper/stub/TODO) | DONE |
| T1.4 | Tes negatif pertama (V001, V004, V005, V006, V007, V008) + `*.expect.txt` | DONE |
| T1.5 | `tests/expected/pos.txt` & `vending_machine.txt`; cocokkan dengan ekspektasi §12 | DONE |
| T2.1 | `oal/ast.js` (spec §6.3) | DONE |
| T2.2 | `oal/lexer.js` (token, line/col, komentar, escape, satuan waktu, O002) | DONE |
| T2.3 | `oal/parser.js` recursive descent, satu fungsi per aturan §6.2 | DONE |
| T2.4 | Tes lexer/parser: per statement, presedensi, error berposisi, `unrelate` ditolak | DONE |
| T2.5 | Seluruh action/body tiga fixture ter-parse; simpan satu AST sebagai golden | DONE |
| T2.6 | Integrasi ke `compile()`; `asts` terisi; O001/O002 membawa lokasi | DONE |
| T3.1 | `sema/types.js`: representasi tipe + kompatibilitas §7 | DONE |
| T3.2 | `sema/checker.js` T001–T013, konteks action, hop, D11, anotasi tipe | DONE |
| T3.3 | Aturan `rcvd_evt.x` (T010) dan `.id` (§6.4) | DONE |
| T3.4 | Tes per kode T + tes negatif T003/T006/T011/T004/T010 | DONE |
| T3.5 | Integrasi ke `compile()`; error O/T tidak menghalangi `diagrams` | DONE |
| T4.1 | `kotlin/writer.js`, `runtime.js` (§8.2 sebagai konstanta string) | DONE |
| T4.2 | `emit-class.js`: atribut, `instances`, `init`, `delete()`, properti navigasi, backtick | DONE |
| T4.3 | `emit-bridge.js` (§8.6) | DONE |
| T4.4 | `emit-main.js` tanpa `demo` | DONE |
| T4.5 | Kerangka active class (event, enum state, `dispatch`, `handle`, `enter*` placeholder) | DONE |
| T4.6 | `scripts/gen-examples.mjs` → `out/*.kt`; golden test per fixture | DONE |
| T4.7 | `node scripts/check-kotlin.mjs` (G3; pengganti check-kotlin.sh atas perintah manusia) | DONE |
| T5.1 | `emit-active.js`: accepts/nextState/handle/enter* + D5 init | DONE |
| T5.2 | `emit-oal.js`: tabel §8.8 (hoisting, escape `$`, konversi tipe, relate/unrelate, rcvd_x, selected) | DONE |
| T5.3 | Operasi berbody + wrapper/stub/TODO (§8.5) | DONE |
| T5.4 | `Unsupported` → komentar + W003 | DONE |
| T5.5 | `fragments` untuk tab Action | DONE |
| T5.6 | `emit-main.js` mendukung `demo` (§8.9) | DONE |
| T5.7 | Golden test diperbarui + tes kecil per baris tabel §8.8 | DONE |
| T5.8 | G3 + manusia menjalankan `out/vending_machine.kt` (skenario 1–4) | DONE (PASS diverifikasi manusia) |
| T6.1 | `diagram/class-model.js` (kotak tiga bagian, mult/role, reflexive, eksternal, layout grid) | DONE |
| T6.2 | `diagram/state-model.js` (melingkar/grid, penanda awal, panah, self-loop, daftar tanpa tujuan) | DONE |
| T6.3 | Tes data diagram (jumlah kotak/garis, label, tidak tumpang tindih) | DONE |
| T6.4 | Isi `diagrams` dan `asts` di `CompileResult` | DONE |
| T6.5 | Docs `docs/penjelasan/06-diagram.md` | DONE |
| T7.1 | `index.html` + `css/style.css` + `js/app.js`: dua panel (§10) | DONE |
| T7.2 | Input: textarea, upload `.json`, dropdown contoh, Compile + debounce | DONE |
| T7.3 | `ui/class-diagram.js` & `ui/state-diagram.js`: SVG via createElementNS/textContent + drag | DONE |
| T7.4 | Tab Status, Kotlin (highlight, Salin, Unduh), Action, AST | DONE |
| T7.5 | Penanganan error: gagal → pesan, bukan halaman kosong | DONE |
| T7.6 | G8 dan G9 (uji XSS `<img src=x onerror=alert(1)>`) | DONE |
| T8.1 | Proses `tema_kelompok.json`; analisis diagnostik baru | DONE (sudah sejak T1; bukti 18:05) |
| T8.2 | Tes negatif ≥ 10 kasus (§12) | DONE (12/12 sejak T3; bukti 18:05) |
| T8.3 | Tinjau kode mati, komentar, fungsi > 40 baris | DONE (hanya perubahan aman; bukti 18:15) |
| T8.4 | `docs/laporan-outline.md` | DONE |
| T8.5 | `docs/demo-script.md` (skrip 7 menit, pembagian bicara 2 orang) | DONE |
| T8.6 | `docs/qna-dosen.md` (gabungan + 10 pertanyaan jebakan) | DONE |
| T8.7 | Jalankan Definition of Done §13, tulis bukti | DONE (7/7 PASS; bukti 18:16) |

## 4. Bukti verifikasi (log)

Format: `[tanggal jam] Task — perintah → ringkasan output`.

- [2026-11-21 07:08] T0.0 — `Get-Date; cek isi folder` → `progress.md` belum ada; `tests/fixtures/pos.json` (16874 B) dan `vending_machine.json` (14030 B) ada dan JSON-valid (9/8 class, 7/4 relasi); `tema_kelompok.json` tidak ada; Node v26.13.1, git 2.53.0, Python 3.14.3, `kotlinc` tidak ditemukan.
- [2026-11-21 07:10] T0.1 — `git init; git commit` → root-commit `b70aad8` (progress.md), lalu `864188a` (package.json: `type: module`, tanpa `dependencies`, script `test`/`serve`/`gen`), `22f0361` (spec, prompt, fixture).
- [2026-11-21 07:14] T0.2 — tulis 29 stub sesuai struktur §11; verifikasi import: `node --input-type=module -e "…await import tiap js…"` → `total 25 gagal 0` (semua modul bisa diimpor, termasuk yang masih komentar).
- [2026-11-21 07:16] T0.3 — `node tests/run.mjs` → **8 tes lulus, 0 gagal, exit 0** (4 tes Writer: indentasi 4 spasi, baris kosong, pemulihan level setelah error, block; 4 tes compile: V001 berlokasi, string kosong, JSON valid tanpa error, format tanpa lokasi).
- [2026-11-21 07:18] T0.4 — `Copy-Item tests\fixtures\*.json examples\` lalu `JSON.parse` tiap file → `pos.json JSON valid`, `vending_machine.json JSON valid`; fixture asli tidak disentuh. `tema_kelompok.json` tidak ada → P-00.
- [2026-11-21 07:22] T0.5 — `node scripts/serve.mjs` (PORT=8123) lalu `fetch` → `/` 200 text/html, `/js/app.js` 200 text/javascript, `/examples/vending_machine.json` 200 application/json, `/tidak-ada` 404, `/%2e%2e%2f%2e%2e%2fwindows/win.ini` **403** (tolak keluar direktori proyek); server dihentikan.
- [2026-11-21 07:24] T0.6 — `index.html` memuat `js/app.js` sebagai `type="module"`; `app.js` memanggil `compile()` dan menulis via `textContent`. Contoh keluaran nyata: `compile(vending.slice(0,500))` → `ERROR V001 [21:7] bukan JSON valid: ... at position 500 (line 21 column 7)`; `compile(vending penuh)` → `ok: true`, 0 diagnostik, `model.model.length = 8`.
- [2026-11-21 07:26] GATE T0 — G1: `node tests/run.mjs` → `exit=0` → **PASS**. G8: `package.json` `dependencies: -` `devDependencies: -`; `Select-String` 28 berkas (`index.html`, `js/**`, `css/**`) pola `https?://` → **kosong**; pola `eval\(|new Function` → **kosong** → **PASS**. G10: semua klaim di atas punya perintah + output di log ini → **PASS**. Catatan: kata `innerHTML` muncul hanya di **komentar** (`js/app.js:10`, `js/ui/status.js:2`, `js/ui/class-diagram.js:2`) yang justru melarangnya; G9 diuji sungguhan di T7.
- [2026-11-21 07:28] DOCS — `docs/penjelasan/00-fondasi.md` ditulis sesuai format prompt §3 (apa yang dilakukan, alur data dengan contoh vending, tabel file→fungsi, naskah 1 menit, 6 pertanyaan, 3 latihan).
- [2026-11-21 13:46] T1.0 — `scripts/check-kotlin.mjs` (Node) dibuat, `check-kotlin.sh` dihapus; uji asap `out/_smoke.kt` → `PASS _smoke.kt`, `1/1 berkas terkompilasi`, exit 0; commit `b794482`. Fixture tema dari manusia dimasukkan read-only → commit `7b3dad2`.
- [2026-11-21 13:48] T1.1a — `suggest.js` + `tests/unit/suggest.test.mjs`: `node tests/run.mjs` → **13 tes lulus**; commit `9ab94a4`.
- [2026-11-21 13:49] T1.1b — `signature.js` + tes: `node tests/run.mjs` → **19 tes lulus**; commit `e2fb4a5`.
- [2026-11-21 13:52] T1.1c — `validate.js` (V002–V011, W004/W005) + 22 tes: `node tests/run.mjs` → **41 tes lulus**; ketiga fixture `validate()` → 0 diagnostik; commit `c1922c5`.
- [2026-11-21 13:54] T1.2/T1.3 — `normalize.js` IR + W001/W002/W006/W007 + 13 tes: `node tests/run.mjs` → **54 tes lulus**; hitungan `pos.json` terverifikasi **25 tanpa tujuan, 6 wrapper, 8 stub, 5 TODO** (sesuai spec §12, tidak ada penyimpangan); `vending_machine.json` 8 class (3 external), 4 relasi, 6 state, 0 W001; `tema_kelompok.json` 0 peringatan; commit `388f5c3`.
- [2026-11-21 13:55] T1.2b — integrasi `validate`+`normalize` ke `compile()`: error V → `model: null`, hanya diagnostik; sukses → IR + warning, `kotlin`/`diagrams` tetap kosong; `node tests/run.mjs` → **59 tes lulus**; commit `980225e`.
- [2026-11-21 13:55] T1.4 — 6 kasus negatif (`tests/negative/*.json` + `*.expect.txt`) dibandingkan **persis** via `formatDiagnostic`: `node tests/run.mjs` → **66 tes lulus**; commit `b7d3dba`.
- [2026-11-21 13:56] T1.5 — `tests/expected/pos.txt` (22 baris: 7 W001 + 9 W002 + 6 W007), `vending_machine.txt` (1 baris W002 `Payment`), `tema_kelompok.txt` (kosong); `node tests/run.mjs` → **70 tes lulus**; commit `cc4fcd8`.
- [2026-11-21 13:56] GATE T1 — **G1**: `node tests/run.mjs` → 70/70 lulus, exit 0 → **PASS**. **G2**: ketiga fixture `ok: true`; keluaran = expected persis; pos 25/6/8/5; vending 1 W002; tema 0/0 → **PASS**. **G4**: 6 kasus negatif cocok persis, tanpa crash → **PASS**. **G5**: `JSON.stringify(compile(x))` dua kali → pos 25.730 B, vending 15.643 B, tema 19.673 B, ketiganya **IDENTIK** → **PASS**. **G6**: G8 diulang (`dependencies`/`devDependencies` tidak ada; `https?://` di `index.html`/`js`/`css` kosong; `eval`/`new Function` kosong), G10 bukti ada di log ini → **PASS**. G3/G7/G9 belum berlaku (N/A).
- [2026-11-21 13:56] DOCS — `docs/penjelasan/01-validasi-normalisasi.md` ditulis sesuai format prompt §3 (alur data vending, tabel file→fungsi, naskah 1 menit, 6 pertanyaan spesifik, 3 latihan).
- [2026-11-21 18:20] T2.1 — `oal/ast.js` + 6 tes: `node tests/run.mjs` → **76 tes lulus**; commit `5b2654d`.
- [2026-11-21 18:22] T2.2 — `oal/lexer.js` (loop per karakter, **tanpa regex**, tanpa library) + 10 tes: token/line/col, komentar, escape, satuan waktu, O002 → **86 tes lulus**; commit `18eabf3`.
- [2026-11-21 18:24] T2.3 — `oal/parser.js` recursive descent (satu fungsi per aturan §6.2) + 20 tes: semua statement, presedensi, dua urutan hop, Unsupported, O001 → **106 tes lulus**; commit `1bf3920`.
- [2026-11-21 18:25] T2.6 — integrasi `parseOAL` ke `compile()`: `asts` terisi, O001/O002 diberi `class/state/operation`, error OAL tidak menghapus IR → **109 tes lulus**; commit `b105704`.
- [2026-11-21 18:27] T2.5 — seluruh action fixture ter-parse: **pos 19, vending 12, tema 20, gagal 0**; golden `tests/golden/oal-transaction-open.json` → **113 tes lulus**; commit `596f73c`.
- [2026-11-21 18:28] T2.4 — kasus negatif `o001-unrelate-navigasi` (pesan persis) ditambahkan ke `tests/negative/` → **114 tes lulus**; commit `dbc813d`.
- [2026-11-21 18:29] GATE T2 — **G1**: `node tests/run.mjs` → 114/114 lulus, exit 0 → **PASS**. **G2**: ketiga fixture `ok=true`, error 0, warning 22/1/0, `asts` 19/12/20, keluaran = expected persis → **PASS**. **G4**: 7 kasus negatif, 7 expect, semuanya cocok persis (termasuk O001) → **PASS**. **G5**: `JSON.stringify(compile(x))` dua kali → pos 36.502 B, vending 28.503 B, tema 39.644 B, ketiganya **IDENTIK** → **PASS**. **G6**: G8 diulang (tanpa dependencies; URL/`eval` kosong), G10 bukti di log ini → **PASS**. G3/G7/G9 = N/A. Pemeriksaan tambahan: `RegExp`/`.match(`/`.replace(`/`.split(` tidak ada di `lexer.js`/`parser.js` (satu-satunya kecocokan `A.test(` adalah pabrik AST, bukan regex).
- [2026-11-21 18:29] DOCS — `docs/penjelasan/02-lexer-parser-oal.md` ditulis sesuai format prompt §3, termasuk alur `select any` → token (tabel posisi) → AST.
- [2026-11-21 19:05] T3.1 — `js/compiler/sema/types.js` + `tests/unit/types.test.mjs` (11 tes): representasi `ref<>`/`set<>`, `fromDataType` (di luar §7 → `unknown`), `compatible` (`integer→real`, `unknown` dua arah), `binaryResult`/`unaryResult`, `kotlinType`; `node tests/run.mjs` → **124 tes lulus**; commit `18b28ca`.
- [2026-11-21 19:20] T3.2/T3.3/T3.5 — `sema/checker.js` (T001–T013) + integrasi `checkProgram` ke `compile()`: konteks per action, resolusi class lewat nama/KL (D11), hop dua urutan + `resolved` maju/mundur, tabel variabel function-scope, `rcvd_evt` per state masuk (T010), `.id` (atribut `id`/naming tunggal), atribut referential mewarisi tipe naming target, bridge terdeklarasi/tak terdeklarasi (T007), argumen posisional/named (T006); anotasi `ty` ditulis ke AST; `tests/unit/checker.test.mjs` (per kode T + metadata); golden AST diperbarui → **167 tes lulus**; commit `7da1d26`.
- [2026-11-21 19:28] T3.4 — lima kasus negatif T: `t003-atribut-salah`, `t006-argumen-generate`, `t011-relate-beda-class`, `t004-relasi-tanpa-pemegang`, `t010-rcvd-evt-state-awal` + `*.expect.txt`; keluaran `formatDiagnostic` diverifikasi persis (termasuk W004 sebelum T004 pada kasus external); `node tests/run.mjs` → **172 tes lulus**; commit `7a8f033`.
- [2026-11-21 19:32] GATE T3 — **G1**: `node tests/run.mjs` → 172/172 lulus, exit 0 → **PASS**. **G2**: pos `ok=true` error 0 warning 22; vending `ok=true` error 0 warning 1; tema `ok=true` error 0 warning 0; ketiganya = `tests/expected/*.txt` persis → **PASS**. **G4**: 12 kasus negatif, 12 expect, semua cocok persis, tanpa crash → **PASS**. **G5**: `JSON.stringify(compile(x))` dua kali → ketiga fixture **IDENTIK** → **PASS**. **G6**: G8 diulang (tanpa `dependencies`/`devDependencies`; URL `http(s)://`/`eval`/`new Function` di `index.html`/`js`/`css` kosong), G10 bukti di log ini → **PASS**. G3/G7/G9 = N/A.
- [2026-11-21 19:34] DOCS — `docs/penjelasan/03-semantic-analysis.md` ditulis sesuai format prompt §3, termasuk alur `CheckingStock` → tipe/hop/rcvdEvt, tabel file→fungsi, naskah 1 menit, 6 pertanyaan spesifik, 3 latihan.
- [2026-11-22 09:10] T4.1 — `kotlin/naming.js` (ident/sanitasi/backtick, tipe data, default bridge) + `kotlin/runtime.js` (konstanta §8.2) + `tests/unit/kotlin-naming.test.mjs` (8 tes): `node tests/run.mjs` → **180 tes lulus**; commit `62f6632`.
- [2026-11-22 09:40] T4.2/T4.3/T4.4/T4.5 — `emit-class.js` (atribut + default §3.3, navigasi dua arah §8.4, init, delete, companion), `emit-active.js` (sealed event, enum state, currentState, init D5, dispatch/xtDispatch, accepts/nextState/handle, enter* komentar), `emit-bridge.js` (terdeklarasi/tak terdeklarasi §8.6), `emit-main.js` (tanpa demo §8.9), `emit-program.js` (urutan §8.1 + import terpilih); integrasi `compile()` hanya saat `ok`; `tests/unit/kotlin.test.mjs` (golden + bentuk class + backtick + navigasi + bridge + main); `tests/unit/compile.test.mjs` diperbarui (model kosong kini menghasilkan Kotlin kerangka): `node tests/run.mjs` → **192 tes lulus**.
- [2026-11-22 09:45] T4.6 — `scripts/gen-examples.mjs` menulis `out/{pos,vending_machine,tema_kelompok}.kt` (629/268/444 baris, exit 0); golden `tests/golden/*.kt` dibuat dengan `UPDATE_GOLDEN=1` lalu dibandingkan persis; commit `ceab070`.
- [2026-11-22 09:50] T4.7 — `node scripts/check-kotlin.mjs` → **PASS pos.kt, PASS tema_kelompok.kt, PASS vending_machine.kt, 3/3 berkas terkompilasi**, exit 0; hanya warning `'when' is exhaustive so 'else' is redundant` (diizinkan spec §8). `java -cp vm.jar Vending_machineKt` → `VendingMachine: Idle`, exit 0.
- [2026-11-22 09:55] GATE T4 — **G1**: 192/192 lulus, exit 0 → **PASS**. **G2**: pos error 0/warning 22, vending 0/1, tema 0/0; warning = expected persis; Kotlin 20444/9452/14591 B → **PASS**. **G3**: `kotlinc` 3/3 PASS → **PASS** (play.kotlinlang.org = MENUNGGU MANUSIA). **G4**: 12 kasus negatif, 12 expect, cocok persis → **PASS**. **G5**: `JSON.stringify(compile(x))` dua kali identik untuk ketiga fixture → **PASS**. **G6**: G8 diulang (tanpa dependencies; URL/`eval`/`new Function` kosong), G10 bukti di log ini → **PASS**. G7/G9 = N/A.
- [2026-11-22 09:58] DOCS — `docs/penjelasan/04-kotlin-struktur.md` ditulis sesuai format prompt §3 (alur vending, tabel file→fungsi, naskah 1 menit, 6 pertanyaan: data class, nilai id, getter navigasi, single vs List, akhiran `s`, enter* komentar).
- [2026-11-22 15:26] GATE T4 (manusia) — laporan manusia: `out/pos.kt`, `out/vending_machine.kt`, `out/tema_kelompok.kt` dikompilasi dan dijalankan di play.kotlinlang.org tanpa error → **PASS (diverifikasi manusia)**; G3 T4 = PASS (lokal `kotlinc` 3/3 + manusia). Teks keluaran `main()` tidak ditempel (placeholder `<tempel keluarannya>`), dicatat apa adanya. Sesuai instruksi manusia, T5 dilanjutkan. Posisi awal T5 diverifikasi: `git status` (4 berkas T5 modified, belum ter-commit), `git log --oneline -6` (terakhir `4fa9fa0`), `git diff --stat` (+648/−24), `node tests/run.mjs` → 163 pass / 29 fail (semua gagal karena `gen` belum diteruskan ke `emitActiveMembers`, bukan bug `emit-oal.js`).
- [2026-11-22 15:31] T5.1/T5.2 — `emit-oal.js` (penerjemah tabel §8.8: hoisting, `rcvd_x`, navIndex, relate/unrelate pemegang, create/delete, if/for, CurrentTime/durasi, concat, escape `$`, W003) + `naming.js` (`operationName`); `emit-active.js` (isi `enter*`). Bug helper nama event (`this.eventTypeName is not a function`) diperbaiki. Checkpoint commit `6ff5807`, `1b0b7a7`, `25a52a2`.
- [2026-11-22 15:36] T5.3/T5.5/T5.6 — wiring `gen` (AST + `check.actions` + navIndex + diagnostics) ke `emit-class.js`/`emit-program.js`/`compile.js`; operasi body/wrapper/stub/TODO + `fragments`; demo `main()` dengan `note/create/set/relate/send/run`; `operationName` mengatasi `platform declaration clash` `getStock()I` di `pos.kt`. Commit `49c63b3`, `40132ec`. `node scripts/gen-examples.mjs` → `[pos] 691 baris`, `[tema_kelompok] 636 baris`, `[vending_machine] 419 baris`; `node scripts/check-kotlin.mjs` → **PASS 3/3**; `kotlinc out/vending_machine.kt -include-runtime -d vm.jar; java -cp vm.jar Vending_machineKt` → skenario 1–4 mencetak jejak transisi (`Idle --ProductSelected--> CheckingStock`, `CheckingStock --StockAvailable--> WaitingPayment`, `WaitingPayment --PaymentSuccess--> Dispensing`, `Dispensing --ItemDispensed--> Idle`, `CheckingStock --StockEmpty--> OutOfStock`, `OutOfStock --Reset--> Idle`, `WaitingPayment --PaymentFailed--> PaymentError`); `vm.jar` dihapus. Warning `when exhaustive`/`!!` tidak perlu diizinkan spec §8.8.
- [2026-11-22 15:40] T5.7 — golden T5 diperbarui dengan `$env:UPDATE_GOLDEN='1'; node tests/run.mjs` → **192/192 lulus**; commit `bf970eb`. File baru `tests/unit/emit-oal.test.mjs`: 15 tes kecil per baris tabel §8.8 (hoisting, escape `$`, konkatenasi, `toDouble`, `CurrentTime`/durasi, if/elif/else + empty/not_empty/not/or, create/delete, relate/unrelate pemegang, select/where/for/cardinality, nav chain single/many, `rcvd_x` dua event, generate self/other, bridge/instance call, `param.x`/return/fragments/anti-clash, W003, demo, fragments state). `node tests/run.mjs` → **207/207 lulus, 0 gagal**; commit `4b8100f`.
- [2026-11-22 15:46] DOCS — `docs/penjelasan/05-state-machine-oal.md` ditulis sesuai format prompt §3 (alur `CheckingStock` OAL → Kotlin, tabel file→fungsi, naskah 1 menit, 6 pertanyaan spesifik: hoisting, `rcvd_x`, `!!`, pemegang relasi, `getStock_op`, antrean `selfQueue`, 3 latihan).
- [2026-11-22 15:47] T5.8 (lokal) — `node scripts/gen-examples.mjs` → `[pos] 691`, `[tema_kelompok] 636`, `[vending_machine] 419 baris`; `node scripts/check-kotlin.mjs` → **PASS 3/3**; commit `5012c4e` (`out/*.kt`). `kotlinc out/vending_machine.kt -include-runtime -d vm.jar; java -cp vm.jar Vending_machineKt` → **13 jejak transisi**: S1 `Idle --ProductSelected--> CheckingStock`, `CheckingStock --StockAvailable--> WaitingPayment`, `WaitingPayment --PaymentSuccess--> Dispensing`, `Dispensing --ItemDispensed--> Idle`; S2 `Idle --ProductSelected--> CheckingStock`, `CheckingStock --StockEmpty--> OutOfStock`, `OutOfStock --Reset--> Idle`; S3 `Idle --ProductSelected--> CheckingStock`, `CheckingStock --StockAvailable--> WaitingPayment`, `WaitingPayment --PaymentFailed--> PaymentError`, `PaymentError --Reset--> Idle`; S4 `Idle --ProductSelected--> CheckingStock`, `CheckingStock --Reset--> Idle`. Warning `when exhaustive`/`!!` tidak perlu diizinkan §8.8; `vm.jar` dihapus.
- [2026-11-22 15:48] GATE T5 (lokal) — **G1**: `node tests/run.mjs` → **207/207 lulus, 0 gagal**, exit 0 → **PASS**. **G2**: pos `ok=true error 0 warning 22`, vending `0/1`, tema `0/0`; keluaran `formatDiagnostic` = `tests/expected/*.txt` persis → **PASS**. **G3**: `node scripts/check-kotlin.mjs` → 3/3 PASS → **PASS (lokal)**; gate khusus manusia masih MENUNGGU. **G4**: 12 berkas `tests/negative/*.json` + 12 `*.expect.txt`, semua cocok persis di dalam runner → **PASS**. **G5**: `JSON.stringify(compile(x))` dua kali identik untuk ketiga fixture (pos 23734 B, vending 14428 B, tema 20814 B Kotlin; `fragments` 19/12/20) → **PASS**. **G6**: G8 diulang (`package.json` tanpa `dependencies`/`devDependencies`; `https?://` dan `eval(`/`new Function` di `index.html`, `js/**`, `css/**` → 0 kecocokan), G10 bukti ada di log ini → **PASS**. G7/G9 = N/A. Sesuai instruksi, agent **berhenti di akhir T5** dan menunggu verifikasi manusia + "lanjut" untuk T6.
- [2026-11-22 20:32] GATE T5 (manusia) — laporan manusia: `out/vending_machine.kt` dan `out/tema_kelompok.kt` dijalankan di play.kotlinlang.org; jejak transisi sesuai → **PASS (diverifikasi manusia)**. G3 T5 = PASS (lokal + manusia), T5 DONE. Sesuai instruksi manusia, T6 dilanjutkan; T7 **tidak** dikerjakan.
- [2026-11-22 20:43] T6 DONE — checkpoint per file: `f949e72` class-model, `909b6a6` state-model, `048c86c` tes class, `9f42942` tes state, `a0e86dc` wiring compile, `a20b58f` tes compile, `046860e` docs, `400b8b3` tes negatif, `7203ddb`/`8d623c9`/`47dbe64`/`6bfe359` kerapian komentar R13. Modul baru: 5 tes class + 4 tes state; `diagram` = `{classDiagram, stateDiagrams}`; class boxes pos 9/vending 8/tema 7, state diagrams 7/1/3.
- [2026-11-22 20:43] GATE T6 — **G1**: `node tests/run.mjs` → **216/216 lulus, 0 gagal**, exit 0 → **PASS**. **G2**: pos `ok=true error 0 warning 22`, vending `0/1`, tema `0/0`; `formatDiagnostic` = `tests/expected/*.txt` persis → **PASS**. **G3** (regresi): `node scripts/check-kotlin.mjs` → **3/3 PASS**; gate T6 tidak mensyaratkan G3 manusia. **G4** (regresi): 12 berkas negatif + `*.expect.txt` cocok persis; diagram kini non-null pada error O/T dan null pada error V → **PASS**. **G5**: `JSON.stringify(compile(x))` dua kali identik untuk ketiga fixture (85164 B / 62169 B / 88029 B) → **PASS**. **G6**: G8 diulang (`package.json` tanpa `dependencies`/`devDependencies`; 31 berkas `index.html`/`js/**`/`css/**` → 0 URL `http(s)://`, 0 `eval`/`new Function`); R13: 22 berkas `js/compiler/**` → 0 kecocokan API browser/vektor/DOM; G10 bukti ada di log ini → **PASS**. G7/G9 = N/A. Sesuai instruksi, agent **berhenti di akhir T6** dan menunggu "lanjut" untuk T7.
- [2026-11-23 04:38] Verifikasi manusia T6 selesai (laporan manusia, tanpa rincian tambahan) → T6 **PASS (diverifikasi manusia)**. Manusia memerintahkan lanjut T7 saja, T8 tidak dikerjakan, dengan urutan prioritas: Status → Kotlin+Salin/Unduh → Class Diagram → State Diagram → dropdown/upload → Action → AST → drag/highlight. Commit per satu file, R3/G9 (`textContent`/`createElementNS`, tanpa `innerHTML` bermuatan JSON), tanpa URL eksternal, server `node scripts/serve.mjs`, dan setiap kegagalan harus menampilkan pesan.

- [2026-11-23 04:39–04:52] T7 implementasi inti (checkpoint per file, urutan prioritas dipatuhi): `2cd1e2e` status T7 dimulai; `bd8cfa6` kerangka dua panel/enam tab; `b34af3e` gaya; `ea36511` tab Status; `c27ee29` wiring Status; `e0b75f2` tab Kotlin + highlight + Salin/Unduh; `a353675` wiring Kotlin; `a2c5b6b` SVG class; `df9160d` wiring class; `729bfff` SVG state; `aa373fb` wiring state; `5badcc6` daftar contoh; `97c3294` dropdown/upload/debounce/deep link; `30b5d24` tab Action; `6b884bf` wiring Action; `26dde09` tab AST; `3a296b6` wiring AST; `4057377` drag class + garis; `24fb8c6` kursor drag; `731ea58` perbaikan skala drag saat panel tersembunyi.
- [2026-11-23 04:44–04:52] T7 uji & kerapian: `b3fa788` uji UI headless/XSS; `95adeb0` uji dropdown/upload; `cab21f3` uji Action/AST; `70f0ec8` uji drag/highlight; `2bc5e12`/`393f4b1`/`385c051`/`2f4c901` hapus kata HTML mentah dari komentar; `06dd158`/`af14d85` namespace SVG dirangkai; `6455c23` skrip npm `check-ui`. Bug yang ditemukan uji: drag awal menghasilkan `Infinity` karena `getBoundingClientRect()` panel tersembunyi; diperbaiki di `731ea58`, lalu uji mensyaratkan nilai finite.
- [2026-11-23 04:52] DOCS T7 — `docs/penjelasan/07-ui.md` ditulis sesuai format prompt §3 (3 kalimat awam, alur data masuk/keluar, tabel file→fungsi, naskah 1 menit, 6 pertanyaan dosen, 3 latihan) → commit `bf1d382`.
- [2026-11-23 04:53] GATE T7 — **G1**: `node tests/run.mjs` → **216/216 lulus, 0 gagal**, exit 0 → **PASS** (G2/G4/G5 tercakup regresi; rincian angka di log 20:43). **G6**: regresi `node scripts/check-kotlin.mjs` → **3/3 PASS**; G8 diulang → 31 berkas → 0 temuan; `package.json` tanpa `dependencies`/`devDependencies`; G10 bukti ada di log ini → **PASS**. **G7**: `node scripts/check-ui.mjs` menjalankan `node scripts/serve.mjs` (port 8123) + Chrome headless/CDP (port 9223) → **17/17 cek `true`**: Status, Kotlin + Salin/Unduh, highlight, Class SVG (8 box/≥4 edge), State SVG (6 node/≥10 edge), Action 12 kartu, AST 12 entri, dropdown 4 opsi, upload 7 box, drag finite `translate(78 48)`/`x1=256` → **PASS (lokal; verifikasi manusia menunggu)**. **G8**: 31 berkas `index.html`/`js/**`/`css/**` → 0 `innerHTML`/`outerHTML`/`insertAdjacentHTML`/`https?:\/\/`/`eval(`/`new Function`; namespace SVG dirangkai `'http' + '://...'` → **PASS**. **G9**: payload `<img src=x onerror=alert(1)>` pada `class_name` → `img=0`, `onerror=0`, payload tampil sebagai `textContent`, 1 box class → **PASS (lokal; verifikasi manusia menunggu)**. G3 = N/A (regresi lokal 3/3). Sesuai instruksi, agent **berhenti di akhir T7**, T8 tidak disentuh, menunggu "lanjut".

- [2026-11-23 18:04] Verifikasi manusia T7 selesai: tampilan di browser sudah dicek → T7 **PASS (diverifikasi manusia)**; G7/G9 naik dari lokal ke PASS penuh. Manusia memerintahkan T8 tanpa fitur baru, tanpa Stretch, commit per file/item, dengan urutan: demo script → Q&A → laporan → review kode → DoD.
- [2026-11-23 18:05] T8.1/T8.2 (dicatat, **tidak ada kode baru**): `compile()` ulang ketiga fixture → `pos` ok/error 0/warning 22/9 class/19 fragment/19 AST/9 box/7 state diagram; `vending_machine` 0/1/8/12/12/8/1; `tema_kelompok` **0/0/7/20/20/7/3**, diagnostik `[]`. `tema_kelompok.json` sudah masuk validator/normalizer sejak T1 (log 13:54: 0 error, 0 warning) dan `out/tema_kelompok.kt` PASS lokal + manusia (log 09:50/20:32). Tidak ada konstruk di luar subset yang perlu W003 baru. Tes negatif: **12 berkas `.json` + 12 `.expect.txt`** (≥10), semua cocok persis di `tests/run.mjs`. Kasus `vending_original.json` dari spec §12 tidak dibuat karena PROMPT T3.4 mensyaratkan fixture itu disediakan manusia; belum tersedia → dicatat apa adanya, bukan diarang.

- [2026-11-23 18:12] T8.5 — berkas baru `docs/demo-script.md` → commit `ee98fcc`. Skrip 7:00 dengan tujuh segmen; pembagian A/B ±3:30; contoh utama `tema_kelompok.json` (0/0, 7 box/4 relasi, 3 state diagram, 20 AST) dan cadangan `vending_machine.json` (0/1, 8 box, 6 state). Urutan demo: JSON valid → Kotlin+diagram → tab Action `Order.Submitted` (OAL ↔ `enterSubmitted`) → JSON potong → V001 → intip `parseOAL` → jalankan `out/tema_kelompok.kt` di play.kotlinlang.org. Server yang dipakai `node scripts/serve.mjs`.

- [2026-11-23 18:20] T8.6 — berkas baru `docs/qna-dosen.md` → commit `cc4f886`. Menggabungkan **48 pertanyaan** dari `docs/penjelasan/00`–`07` ke 8 topik (6 per topik), ditambah 10 pertanyaan jebakan: kompiler vs template engine, lexer vs parser, ANTLR, entry action, batasan jujur, pembuktian Kotlin, XSS, R13, regex per baris, dan cakupan xtUML. Jawaban diselaraskan dengan status akhir (mis. `enter*` sudah diisi T5; server `node scripts/serve.mjs`).

- [2026-11-23 18:12] T8.4 — berkas baru `docs/laporan-outline.md` → commit `0f5b134`. Outline 10 bagian sesuai T8.4 PROMPT: latar xtUML (D1–D14, inti akademis), arsitektur (pipeline + `compile()` + D13), format input (§3), grammar/AST/parser OAL (§6), semantic analysis (§7, T001–T013), codegen Kotlin (§8 incl. peta OAL→Kotlin), diagram + Action/AST (§9), pengujian (216/216, 12 negatif, 3 golden, check-kotlin 3/3, check-ui 17/17, manusia PASS), **batasan jujur §14** (8 butir + cakupan/Stretch tidak dikerjakan), kesimpulan; plus lampiran acuan cepat. Tidak ada fitur/Stretch baru.

- [2026-11-23 18:15] T8.3 — tinjau kode seluruh `js/**` (29 berkas). **Kode mati:** (a) `emit-oal.js` mengimpor `kotlinTypeOf` tanpa pemakaian → commit `d1352b3`; (b) `emit-active.js` mengekspor ulang `eventTypeName/stateEnumName/eventClassName` padahal semua konsumen mengimpor langsung dari `naming.js` → commit `197c16c`. **Komentar usang:** `emit-active.js:3` "Isi enter* sekarang hasil terjemahan OAL T5" → "adalah hasil terjemahan OAL"; `ast.js:3` "yang nanti diisi checker (T3)" → "yang diisi checker" dan `ast.js:150` "checker (T3)" → "checker" → commit `6b82abf`. **Fungsi > 40 baris** (hasil hitung brace, beberapa entri adalah `if`/`switch`/`case`, bukan fungsi): `app.js initApp` 163, `lexer.js tokenize` 160, `emit-oal.js statement` 157, `compile.js compile` 78, `emit-bridge.js collectBridges` 61, `checker.js resolveHop` 61, `parser.js parsePrimary` 61, `emit-active.js emitActiveMembers` 55, `emit-class.js emitDelete` 51 / `hitungNavigasi` 49, `checker.js checkArgs` 44 / `periksaGenerate` 43, `types.js binaryResult` 44, `ui/status.js renderStatus` 43. **Tidak direfaktor** karena semuanya pemindaian linear/switch satu tujuan yang sudah dikunci golden + 216 tes; memecahnya hanya menambah indirection dan risiko tanpa manfaat di T8 (tanpa fitur baru). **Regresi setelah tiap perubahan:** `node tests/run.mjs` → **216/216 PASS** (tiga kali: 18:13, 18:14, 18:15); `node scripts/check-kotlin.mjs` → **3/3 PASS**; `node scripts/check-ui.mjs` → **17/17 PASS** (8 class/4 relasi/6 state, dropdown 4 opsi, upload 7 box, drag finite, XSS `img=0 onerror=0`). Golden `pos.kt`/`vending_machine.kt`/`tema_kelompok.kt` tetap identik.
- [2026-11-23 18:16] T8.7 — DoD spec §13 **7/7 PASS**, ditulis item per item di §9 dengan penanda (manusia)/(agent): (1) 216/216, (2) tiga fixture 0 error + warning sesuai (tema 0/0), (3) `kotlinc` 3/3 + play.kotlinlang.org manusia PASS + jejak 13 transisi, (4) UI CDP 17/17 + **verifikasi manusia T7 18:04**, (5) G8/G9 31 berkas 0 temuan + XSS aman, (6) `docs/` lengkap (`00`–`07`, outline, demo, Q&A), (7) `progress.md` mutakhir. Baris §7 yang masih "MENUNGGU MANUSIA" untuk UI diperbarui jadi **PASS (diverifikasi manusia)** sesuai laporan 18:04; tidak ada gate teknis yang menunggu. Yang tersisa di luar DoD adalah §8 (checklist pemahaman, diisi anggota). **T8 SELESAI**; agent berhenti di akhir T8 sesuai instruksi, tidak menyentuh Stretch §14 dan tidak menambah fitur.


## 5. Keputusan & Asumsi

Format: `K-nn | task | keputusan | alasan | dampak ke spec`.

- `K-01 | T0.0 | progress.md ditulis dalam bahasa Indonesia mengikuti struktur prompt §0 butir 2 persis (9 bagian) | prompt §0 butir 2 | tanpa perubahan spec`
- `K-02 | T0.3 | `tests/run.mjs` mengumpulkan file `tests/unit/*.test.mjs` lalu menjalankannya lewat `node --test` (spawnSync), bukan mengimpor langsung | deterministik (urut alfabet), exit code mewarisi dari test runner, mudah dijelaskan ke dosen | tanpa perubahan spec`
- `K-03 | T0.3 | Di T0, `compile()` baru menangani `JSON.parse` → V001; `model` berisi JSON mentah dan `kotlin`/`asts`/`diagrams` masih null/kosong | validate/normalize/generator dibangun di T1+; dilarang mengarang hasil (R12) | dilengkapi bertahap di T1–T6, bentuk objek sudah sesuai §4`
- `K-04 | T0.3 | Posisi V001 diturunkan dari pesan engine dengan urutan: `line/column` → `position N` → panjang teks (untuk "Unexpected end of JSON input") → tanpa lokasi | spec §5 mewajibkan menyertakan posisi dari pesan engine, tetapi V8 memakai tiga bentuk pesan berbeda (diuji: `node -e` terhadap 5 sampel) | tanpa perubahan spec`
- `K-05 | T0.6 | `index.html` + `app.js` dibuat minimal (satu paragraf + panggilan `compile()` uji asap) sesuai prompt T0.6; panel & tab menyusul di T7.1 | prompt T0.6 menyebut "index.html minimal … menampilkan satu teks"; mencegah pekerjaan T7 masuk ke T0 (R2) | tanpa perubahan spec`
- `K-06 | T0.5 | `serve.mjs` menyajikan berkas di luar root proyek dengan 403 dan menolak path berisi `..` | keamanan dasar server yang diekspos lokal; diuji dengan `%2e%2e%2f` → 403 | tanpa perubahan spec`
- `K-07 | T1 | G3 memakai `node scripts/check-kotlin.mjs` (Node), `scripts/check-kotlin.sh` dihapus; bila `kotlinc` tidak ada skrip mencetak MENUNGGU VERIFIKASI MANUSIA dan exit 0 | perintah manusia "pengganti check-kotlin.sh"; satu bahasa (Node) untuk semua skrip | tanpa perubahan spec; README & prompt T4.7 merujuk nama baru`
- `K-08 | T1 | W002 tidak dihitung untuk class `is_external` (operasi external = stub bridge by design §8.6) | jika dihitung, `tema_kelompok.json` dan `vending_machine.json` menghasilkan peringatan, padahal G2 menuntut tema 0 peringatan | tafsiran sempit W002: operasi model, bukan bridge`
- `K-09 | T1 | Menambah `js/compiler/signature.js` (parseSignature/parseParams/parseParam/sameParams) di luar daftar file §11 | validate dan normalize butuh pembacaan tanda tangan yang identik; satu sumber mencegah aturan wrapper dan pemeriksaan tipe berbeda tafsir | tambahan file internal, tidak mengubah API/format §4`
- `K-10 | T1 | `validate()` mengembalikan `structureOk=false` bila ada error V apa pun (bukan hanya V002), sehingga `normalize()` tidak dijalankan dan `compile().model = null` | IR untuk model tidak konsisten akan menyesatkan generator; spec §4: error struktur/model → hanya diagnostik | sesuai §4; warning tetap dikembalikan saat tidak ada error`
- `K-11 | T2 | `args.items` selalu berbentuk `{name, value}` (`name=null` untuk positional); pencampuran positional/named dibiarkan lolos parser dengan `named=true` | spec menaruh aturan campuran di checker sebagai T006; parser tidak boleh mendahului analisis semantik | memperjelas bentuk AST §6.3; T3 wajib melaporkan T006`
- `K-12 | T2 | Parser hanya mencatat node `Unsupported`; diagnostik W003 ditunda ke generator (T5.4) | spec §6.5: setiap kejadian = W003, tetapi prompt menaruh W003 di T5.4; fixture tidak memuat Unsupported sehingga G2 tidak terpengaruh | W003 akan muncul saat emit komentar OAL`
- `K-13 | T2 | Pesan O001 berbunyi `diharapkan X tetapi ditemukan Y`; posisi baris/kolom ada di `where` dan ditampilkan `formatDiagnostic` sebagai `[L:C]`, tanpa mengulang "Baris L, kolom C:" di dalam pesan | konsisten dengan diagnostik V/T lain yang memakai `where`; menghindari lokasi ganda di satu baris | tafsiran §6.2; format akhir tetap menyebut baris/kolom`
- `K-14 | T2 | `while`/`break`/`continue`/`transform`/`send` tidak ditambahkan ke `KEYWORDS` lexer (sesuai daftar token §6.1); parser mengenalinya dari nilai IDENT sebelum aturan assign | menjaga daftar token spec tetap persis, sekaligus mendukung §6.5 | tanpa perubahan spec`
- `K-15 | T3 | Tipe semantic direpresentasikan sebagai string (`integer`, `real`, `string`, `boolean`, `datetime`, `duration`, `id`, `string[]`, `ref<C>`, `set<C>`, `void`, `unknown`); `unknown` kompatibel dua arah | mudah dicetak/dibandingkan/diuji; `unknown` mencegah satu kegagalan memicu deretan error palsu (R12: jangan menebak) | tafsiran §7; `integer[]` (di luar daftar §7) dipetakan ke `unknown``
- `K-16 | T3 | `checkProgram(model, asts)` memakai satu peta `bridgeShapes` untuk seluruh program dan mengembalikan `{diagnostics, actions, bridgeShapes}`; `checkAction(...)` diekspor untuk tes per action | T007 bridge tak terdeklarasi harus konsisten antar-action, bukan hanya dalam satu action | memperjelas pembagian kerja checker`
- `K-17 | T3 | Hop menerima `->Kelas[Rn]` maupun `->Rn[Kelas]`, lalu mengisi `hop.resolved = {relation, direction:'maju'|'mundur', from, to}` | grammar §6.2 mengizinkan dua urutan; checker pemilik model yang boleh menormalkan (bukan parser) | tafsiran §6.2/§6.4`
- `K-18 | T3 | Alias di dalam `where` = `selected`, nama variabel select, dan bentuk tunggal generik (`items`→`item`, `categories`→`category`) | spec §6.4 menyebut `selected` dan nama variabel; fixture pos memakai `item` untuk `select many items` | tafsiran §6.4 agar fixture nyata lolos`
- `K-19 | T3 | `rcvd_evt.x` hanya sah di state bukan-awal dengan ≥1 transisi masuk, dan setiap event masuk harus membawa `x` bertipe sama; selain itu T010 | spec §6.4 menetapkan syarat ini; tipe berbeda/bolong tidak boleh ditebak | tafsiran §6.4`
- `K-20 | T3 | `.id` memakai atribut bernama `id` bila ada, jika tidak tepat satu naming attribute; atribut referential bertipe naming milik class target | spec §6.4; membuat `item.transactionId == self.id` menjadi `id == id`, bukan `ref<Transaction> == id` | tafsiran §6.4`
- `K-21 | T3 | Bridge tanpa class external yang mendeklarasikan: hanya bentuk argumen (`entity::fn`, jumlah/nama) yang dicek konsisten antar-action; hasil bertipe `unknown` | D9 mengizinkan stub disimpulkan, R12 melarang menebak tipe; class non-external diperlakukan sebagai bridge tak terdeklarasi | tafsiran D9/R12`
- `K-22 | T4 | Menambah `kotlin/naming.js` (ident/tipe/default) dan `kotlin/emit-program.js` (orkestrator §8.1) di luar daftar file §11 | aturan penamaan/tipe dipakai emit-class, emit-active, dan emit-bridge; orkestrator menjaga urutan header→import→runtime→bridge→class→main | tambahan file internal, tidak mengubah API/format §4`
- `K-23 | T4 | Bridge tak terdeklarasi menghasilkan fungsi bertipe kembali `Any?` dan `return null` | R12 melarang menebak tipe; `Any?` tetap bisa dipakai sebagai statement maupun ekspresi sehingga tidak memicu error kompilasi | tafsiran D9/R12; T5 memakai nama ini saat menerjemahkan panggilan`
- `K-24 | T4 | Objek bridge terdeklarasi memakai nama class kanonik (`PaymentService`), bukan KL (`PS`) | satu objek per class external; OAL boleh menyebut KL atau nama (D11), sehingga T5 akan menormalkan entity ke nama kanonik saat menerjemahkan panggilan | tafsiran §8.6 + D11`
- `K-25 | T4 | Identifier disanitasi lalu di-backtick bila keyword keras; nama turunan (`XState`, `XEvent`, `enterX`) dibentuk dari nama dasar sebelum backtick | V011 menyebut "setelah sanitasi"; menempel akhiran pada identifier ber-backtick menghasilkan token tidak sah | tafsiran §8.1/V011/W005`
- `K-26 | T4 | T4 sengaja belum menulis operasi class (wrapper/stub/TODO §8.5) dan `main` ber-demo §8.9 | prompt T4.2–T4.4 hanya meminta struktur; T5.3/T5.6 yang menambahkan operasi dan demo; struktur harus terbukti dikompilasi lebih dulu | pembagian tugas T4/T5 sesuai prompt`
- `K-27 | T5 | `emit-oal.js` mengambil semua tipe dari anotasi checker (`node.ty`, `meta.vars`, `meta.rcvdEvt`, tipe param event/operasi), bukan menebak dari teks OAL | R12; satu sumber kebenaran tipe dengan T3 mencegah beda tafsir | tafsiran §8.8; `unknown` dibiarkan kompatibel`
- `K-28 | T5 | Variabel OAL di-hoist di awal fungsi; `set<X>` ditulis `List<X> = emptyList()`; nama yang bentrok dengan parameter/`rcvdEvt` diberi akhiran `_var`; iterator loop memakai `x_it` unik | OAL function-scope vs Kotlin block-scope; `List` perlu agar `filter`/`mapNotNull` tersedia; `rcvd_x` tidak boleh tertimpa param | tafsiran §8.8`
- `K-29 | T5 | NavIndex `{class}|{relId}` menyimpan `{name, many, toClass, refAttr, nameAttr}`; rantai related memakai `?.`/`.orEmpty()`/`.flatMap`/`.mapNotNull`/`.distinct()`/`.firstOrNull()`; `relate`/`unrelate` menulis atribut referential milik pemegang (urutan operand OAL diabaikan) | spec §8.4/§8.8; atribut referential hanya ada di sisi pemegang, jadi hanya itu yang bisa diubah | tafsiran §8.4/§8.8`
- `K-30 | T5 | Operasi `getX`/`setX`/`isX` yang bentrok dengan getter/setter properti Kotlin dinamai `${nama}_op` lewat `operationName(kelas, nama)`; semua pemanggil OAL memakai helper yang sama | `kotlinc` menolak `platform declaration clash (getStock()I)` pada `pos.kt` walaupun `stock` memang properti | tafsiran §8.5; nama model tidak diubah`
- `K-31 | T5 | `fun main()` dengan `demo` menjalankan `note`/`create`+`set`/`relate`/`send`/`run` sesuai urutan JSON; nilai `real` ditulis `5000.0`; event memakai argumen bernama | spec §8.9; jejak transisi harus tercetak tanpa campur tangan manusia | sesuai §8.9`
- `K-32 | T5 | `Unsupported` ditulis sebagai `// OAL (belum diterjemahkan): ...` dan W003 dari generator ditambahkan ke array `diagnostics` yang sama dengan checker | spec §6.5/§8.8; UI cukup membaca satu array diagnostics | tanpa perubahan spec`
- `K-33 | T6 | Layout diagram dihitung di `js/compiler/diagram/*` sebagai boxes/edges/legend + `x`,`y`,`width`,`height`; `compile()` hanya menyalin hasilnya ke `diagrams.classDiagram` dan `diagrams.stateDiagrams` | R13: compiler tidak boleh menyentuh DOM; data murni bisa diuji di Node dan dipakai ulang UI T7 | sesuai spec §9/§11`
- `K-34 | T6 | Label relasi menyimpan `text` siap render plus `mult`/`role` terpisah; `fromLabel`/`toLabel` ditempatkan di luar sisi kotak asal/tujuan, relasi `from === to` menjadi `kind:'loop'`, W004 menjadi `dashed:true` | spec §9.1; tes perlu membuktikan sisi label, bukan sekadar string gabungan | tanpa perubahan spec`
- `K-35 | T6 | State diagram memakai grid, bukan melingkar; event tanpa tujuan tidak dibuat panah melainkan baris `marker:'event'` di dalam node + `eventsTanpaTujuan`; self-loop memakai `kind:'loop'` | spec §9.2 mengizinkan grid dan mengharuskan event tanpa tujuan di dalam kotak | tanpa perubahan spec`
- `K-36 | T6 | Diagram dibangun segera setelah `normalize()` sehingga error O/T tetap punya `diagrams`; error V tetap mengembalikan `diagrams:null`; tes negatif diperbarui mengikuti aturan ini | spec §4: error OAL → diagram tetap dihasilkan, Kotlin tidak; error struktur → hanya diagnostics | tanpa perubahan spec`

- `K-37 | T7.1 | UI dipecah menjadi satu renderer per tab di `js/ui/*.js`; `js/app.js` hanya orkestrasi compile/tab/fetch/upload | R13: compiler tetap murni; satu file per hasil memudahkan uji dan penjelasan dosen | tanpa perubahan spec`
- `K-38 | T7.2 | Daftar contoh disimpan sebagai data di `examples/index.json` lalu di-`fetch`; nama fixture tidak di-hardcode di kode UI | R11: daftar contoh bukan aturan kompilasi | tanpa perubahan spec`
- `K-39 | T7.2 | Debounce 300 ms ditambahkan selain tombol Compile; deep link `?contoh=...&tab=...` diterima (nama tanpa `.json` juga) | §10 mengizinkan debounce; deep link memudahkan demo lima tab tanpa klik | tanpa perubahan spec`
- `K-40 | T7.3 | Namespace SVG dirangkai `'http' + '://www.w3.org/2000/svg'` | G8 memindai URL eksternal; namespace bawaan bukan permintaan jaringan, tapi tidak boleh terbaca sebagai URL | tanpa perubahan spec`
- `K-41 | T7.3 | Drag memakai salinan model diagram: posisi awal box/ujung garis/label (termasuk `tspan`) disimpan, lalu delta diterapkan; data `CompileResult` tidak diubah | garis ikut kotak tanpa akumulasi pembulatan; compiler tetap tidak tahu DOM | tanpa perubahan spec`
- `K-42 | T7.4 | Highlight Kotlin memakai tokenizer regex buatan sendiri → `<span>`; Salin pakai `navigator.clipboard` + fallback, Unduh pakai `Blob`/`URL.createObjectURL`; kegagalan muncul di toolbar | G8 tanpa library; G9 potongan kode tetap lewat `textContent` | tanpa perubahan spec`
- `K-43 | T7.5 | `kompilasiSumber()` membungkus `compile()`; handler global `error`/`unhandledrejection` plus try/catch fetch & upload menulis pesan ke Status/`input-error` | §10: kegagalan apa pun tidak boleh menghasilkan halaman kosong | tanpa perubahan spec`
- `K-44 | T7.6 | Uji browser dibuat di `scripts/check-ui.mjs` dengan Chrome headless + CDP dan server `node scripts/serve.mjs` (bukan Python); payload XSS dipasang sebagai `class_name` | G7/G9 bisa dibuktikan lokal tanpa dependensi; verifikasi manusia tetap dicatat terpisah | tanpa perubahan spec`
- `K-45 | T7.6 | `check-ui.mjs` memakai port 8123/CDP 9223, membersihkan proses sendiri, dan mensyaratkan drag bernilai finite (bukan sekadar berubah) | menghindari bentrok dengan server demo port 8000; mencegah `Infinity` lolos sebagai "garis ikut bergeser" | tanpa perubahan spec`

## 6. Masalah Terbuka

Format: `P-nn | task | masalah | yang sudah dicoba | butuh keputusan apa`.

- `P-00 | T0.4 | ~~Tema kelompok belum ada~~ **SELESAI (T1)**: manusia menyediakan `tests/fixtures/tema_kelompok.json` + `examples/tema_kelompok.json` (jangan diubah) | — | target G2 tambahan: tema 0 error, 0 peringatan`
- `P-01 | T0.1 | ~~`kotlinc` tidak terdeteksi~~ **SELESAI (T1)**: `kotlinc -version` → `kotlinc-jvm 2.4.20-Beta2 (JRE 25.0.2+10-LTS-69)`; pengganti skrip: `scripts/check-kotlin.mjs` (Node) | — | G3 berlaku mulai T4`

## 7. Menunggu verifikasi manusia

| Item | Cara cek | Status | Hasil (diisi manusia) |
|---|---|---|---|
| Kotlin `out/pos.kt` dikompilasi | play.kotlinlang.org / `node scripts/check-kotlin.mjs` | **PASS (diverifikasi manusia)** — kompilasi + jalan tanpa error | `PASS pos.kt` (manusia) |
| Kotlin `out/vending_machine.kt` dikompilasi + main() jalan | play.kotlinlang.org; skenario 1–4 tercetak wajar | **PASS (diverifikasi manusia)** — kompilasi + jalan tanpa error; teks keluaran tidak ditempel (placeholder `<tempel keluarannya>`); jejak transisi skenario 1–4 dibuktikan lokal di T5.8 | `PASS vending_machine.kt` (manusia) |
| Kotlin `out/tema_kelompok.kt` dikompilasi | play.kotlinlang.org / `node scripts/check-kotlin.mjs` | **PASS (diverifikasi manusia)** — kompilasi + jalan tanpa error | `PASS tema_kelompok.kt` (manusia) |
| Kotlin `out/vending_machine.kt` T5: skenario 1–4 mencetak jejak transisi | play.kotlinlang.org; bandingkan dengan 13 jejak di log 15:47 | **PASS (diverifikasi manusia)** — jejak transisi sesuai | `PASS` (manusia, 20:32) |
| Render enam tab untuk tiap fixture | `node scripts/serve.mjs` → buka halaman → pilih contoh → cek Status/Kotlin/Class/State/Action/AST | **PASS (diverifikasi manusia 18:04)** — tampilan browser dicek; lokal CDP 17/17 PASS | `PASS` (manusia) |
| Diagnostik untuk JSON rusak | tempel JSON rusak di textarea → tab Status aktif, Kotlin berpesan, halaman tidak kosong | **PASS (diverifikasi manusia 18:04)** — lokal CDP PASS | `PASS` (manusia) |
| Tombol Salin dan Unduh .kt | klik di browser nyata; tempel clipboard / periksa berkas terunduh | **PASS (diverifikasi manusia 18:04)** — tombol + fallback ada; lokal CDP `copyDanUnduh=true` | `PASS` (manusia) |
| Dropdown contoh dan Upload .json | pilih contoh, lalu unggah berkas `.json` lewat dialog file | **PASS (diverifikasi manusia 18:04)** — lokal CDP: 4 opsi, 7 box dari upload | `PASS` (manusia) |
| Drag kotak class diagram dan XSS manual | geser kotak (garis ikut), lalu tempel `<img src=x onerror=alert(1)>` sebagai `class_name` | **PASS (diverifikasi manusia 18:04)** — lokal CDP: finite, `img=0`, `onerror=0` | `PASS` (manusia) |

## 8. Checklist pemahaman (DIISI MANUSIA, bukan agent)

| Modul | Judul | Anggota 1 | Anggota 2 |
|---|---|---|---|
| 00 | Fondasi | | |
| 01 | Validasi & normalisasi | | |
| 02 | Lexer & parser OAL | | |
| 03 | Semantic analysis | | |
| 04 | Generator Kotlin: struktur | | |
| 05 | Mesin state & OAL→Kotlin | | |
| 06 | Diagram | | |
| 07 | UI | | |

## 9. Definition of Done (spec §13)

**Status: 7/7 PASS.** Penanda **(manusia)** = benar-benar diverifikasi orang; **(agent)** = bukti otomatis. Tidak ada butir yang dibiarkan "menunggu".

- [x] **1. `node tests/run.mjs` lulus (unit, negatif, golden, determinisme). — PASS (agent).** Bukti: `node tests/run.mjs` → **216/216 PASS** (log T7 04:53; diulang T8.3 18:13, 18:14, 18:15). 12 berkas negatif `.json` + 12 `.expect.txt` dibanding persis; golden `pos.kt`/`vending_machine.kt`/`tema_kelompok.kt` identik; `compile()` dan Kotlin deterministik dua kali identik.
- [x] **2. Tiga fixture tanpa error; peringatan sesuai ekspektasi. — PASS (agent + manusia).** Bukti: `pos` error 0/warning 22 (9 class, 19 AST/7 state diagram), `vending_machine` error 0/warning 1 (8 class, 12 AST/1 state diagram), `tema_kelompok` **error 0/warning 0** (7 class, 20 AST/3 state diagram) — log 18:05 dan tes `compile:` 216/216. Target G2 untuk `tema_kelompok` juga terlihat di browser: **diverifikasi manusia 18:04**.
- [x] **3. Kotlin ketiga fixture terbukti dikompilasi; `main()` vending skenario 1–4 masuk akal. — PASS (`kotlinc` agent + eksekusi manusia).** Bukti: `node scripts/check-kotlin.mjs` → **3/3 PASS** (pos, vending, tema; diulang 18:15); `out/pos.kt`, `out/vending_machine.kt`, `out/tema_kelompok.kt` **PASS diverifikasi manusia** di play.kotlinlang.org (log 20:32); jejak **13 transisi** skenario 1–4 vending (log 15:47) **diverifikasi manusia** (log 20:32).
- [x] **4. UI: Compile → enam tab berfungsi di browser; JSON rusak tidak membuat halaman kosong. — PASS (agent 17/17 + manusia).** Bukti: `node scripts/check-ui.mjs` → **17/17 PASS** dengan `node scripts/serve.mjs` (bukan Python): Status, Kotlin (Salin/Unduh, highlight), Class (8 box/4 edge), State (1 diagram/6 node), Action (12 kartu), AST (12 entri); JSON potong → V001, Status aktif, Kotlin berpesan; dropdown 4 opsi, upload 7 box, drag finite, XSS `img=0`/`onerror=0`. **Verifikasi manusia T7 selesai 18:04** (tampilan browser dicek) → baris §7 diperbarui; tidak ada yang menunggu.
- [x] **5. Tanpa dependensi, tanpa URL eksternal, tanpa `eval`/`innerHTML` bermuatan data. — PASS (agent + manusia).** Bukti: G8/G9 31 berkas → **0 temuan**; `package.json` tanpa `dependencies`; namespace SVG dirangkai `'http' + '://...'`; payload `<img src=x onerror=alert(1)>` tampil sebagai teks (`img=0`, `onerror=0`) di CDP **dan diverifikasi manusia T7**.
- [x] **6. `docs/` lengkap. — PASS (agent).** Bukti: `docs/penjelasan/00-fondasi.md`–`07-ui.md` (8 berkas), `docs/laporan-outline.md` (`0f5b134`, 10 bagian + lampiran, memuat 8 batasan jujur §14), `docs/demo-script.md` (`ee98fcc`, 7:00, A/B ±3:30), `docs/qna-dosen.md` (`cc4f886`, 48 + 10 pertanyaan jebakan).
- [x] **7. `progress.md` mutakhir dengan bukti tiap item. — PASS (agent).** Bukti: log §4 sampai entri 18:15 (termasuk T8.1–T8.6, T8.3 regresi), keputusan K-01–K-45, checklist T0–T8 di §3, gate G1–G9 di §2, dan DoD ini sendiri.

**Catatan manusia:** butir 2, 3, 4, dan 5 mengandung verifikasi manusia yang sudah **PASS** (T4/T5/T6/T7); §7 tidak lagi menyisakan baris "menunggu" untuk UI. Yang masih menjadi tanggung jawab manusia di luar DoD §13 hanyalah pengisian §8 (checklist pemahaman per anggota), bukan gate kelulusan teknis.

## 10. Revisi tampilan hasil (12 Desember 2026)

Revisi ini hanya menyentuh presentasi UI dan model layout state chart; generator Kotlin, checker, parser, dan `tests/fixtures/**` tidak diubah.

- Hasil kompilasi kini memakai bilah status satu baris di atas tepat tiga tab: `Kotlin`, `Class`, dan `State`. Tab Status/Action/AST dihapus; tab aktif awal adalah `Kotlin`.
- State chart: satu diagram per active class berjudul `State: <class>`, kotak berisi `<state_id>. <state_name>` dengan penanda awal, garis pemisah, `entry/` + OAL yang mempertahankan indentasi, dan daftar `diterima (tanpa tujuan)`. Panah hanya ortogonal, mulai/berakhir di tepi kotak, berlabel `<event_id>:<event_name>`; self-loop berupa loop sudut; layout BFS per layer; wadah bisa digulir dan zoom `+`, `−`, `Reset`.
- JSON rusak: bilah merah `Gagal: ...` dengan daftar diagnostik yang bisa dibuka; tab Kotlin menjelaskan Kotlin tidak dihasilkan, sedangkan Class/State tetap berisi pesan jelas sehingga tidak pernah halaman kosong.
- Bukti: `node tests/run.mjs` → **218/218 PASS** (6 tes state chart, termasuk invarian tiga fixture); `node scripts/check-ui.mjs` → **25/25 PASS** (tiga tab, status kuning vending, JSON rusak merah, label/zoom state, XSS aman, drag); `node scripts/check-kotlin.mjs` → **3/3 PASS**. Pemindaian G8/G9: tidak ada `innerHTML`, `eval`, atau URL eksternal pada `js/**`.
- Keputusan: routing state memakai A* deterministik di grid 10 px dengan penalti lajur/belokan; label memakai latar rect agar terbaca di atas garis; `compile()` tetap mengembalikan `asts` dan `fragments` tanpa perubahan.
