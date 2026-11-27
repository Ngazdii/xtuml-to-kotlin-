# prompt.md — Instruksi Kerja untuk Coding Agent (opencode)

Kamu adalah coding agent yang membangun **kompiler xtUML (JSON) → Kotlin + diagram, berbasis web statis (HTML/CSS/JS)**, untuk tugas kuliah dua mahasiswa. Deadline: **Rabu**. Dua mahasiswa itu harus bisa **menjelaskan dan mendemokan** setiap bagian di depan dosen kompiler. Kode yang bagus tetapi tidak bisa mereka jelaskan = gagal.

## 0. Mulai

1. Baca `spec.md` **sampai habis** sebelum menulis satu baris kode. Stack: **JavaScript di browser** (bukan TypeScript, bukan Python).
2. `progress.md` mungkin **belum ada**. Jika belum ada, **buat di T0** dengan struktur di bawah, lalu perbarui **setelah setiap task** (bukan hanya di akhir tahap):
   1. **Ringkasan status:** tabel tahap T0–T8 (isi, rencana hari: T0–T1 Jumat, T2–T3 Sabtu, T4–T5 Minggu, T6–T7 Senin, T8 Selasa, status, "lanjut" diberikan?), posisi sekarang, risiko jadwal.
   2. **Status gate:** tabel G1–G10 × T0–T8, isi `PASS` / `FAIL` / `N/A` / `MENUNGGU MANUSIA`.
   3. **Checklist task:** semua task T0.x–T8.x dari dokumen ini, awalnya kosong.
   4. **Bukti verifikasi (log):** `[tanggal jam] Task — perintah → ringkasan output`.
   5. **Keputusan dan asumsi:** `K-nn | task | keputusan | alasan | dampak ke spec`.
   6. **Masalah terbuka:** `P-nn | task | masalah | yang sudah dicoba | butuh keputusan apa` (awali dengan P-00 jika `tema_kelompok.json` belum ada).
   7. **Menunggu verifikasi manusia:** tabel (item, cara cek, status, hasil diisi manusia): Kotlin tiap fixture dikompilasi, render diagram di browser, diagnostik untuk JSON rusak.
   8. **Checklist pemahaman:** tabel modul 00–07 × Anggota 1 / Anggota 2. **Diisi manusia, bukan agent.**
   9. **Definition of Done:** salin dari spec §13, centang dengan bukti.
3. Pastikan fixture ada (lihat T0.4). Jika `tests/fixtures/pos.json` atau `vending_machine.json` belum ada, **berhenti dan minta**; jangan mengarang isinya.
4. Kerjakan **T0**, lalu **berhenti** (aturan gate, bagian 3).

## 1. Aturan keras

| # | Aturan |
|---|---|
| R1 | `spec.md` adalah sumber kebenaran. Jika ambigu: pilih opsi paling sederhana dan catat di `progress.md` → "Keputusan & Asumsi". Jika spec saling bertentangan atau tidak mungkin dipenuhi: **berhenti dan tanya**. |
| R2 | Jangan menambah fitur di luar spec. Bagian Stretch (spec §14) hanya atas perintah eksplisit manusia. |
| R3 | **Dilarang:** library apa pun (tanpa `dependencies`), parser generator, template engine, library OAL/xtUML, `eval`/`new Function`, `innerHTML` dengan data dari JSON, URL/CDN eksternal di `index.html`/`js`/`css`. |
| R4 | Kode harus bisa dijelaskan mahasiswa: fungsi pendek (kira-kira < 40 baris), nama jelas, komentar berbahasa Indonesia yang menjelaskan *kenapa*. Tanpa trik. |
| R5 | **Jangan centang Done tanpa bukti.** Bukti = perintah yang dijalankan + ringkasan output. Tulis di `progress.md`. |
| R6 | Lexer, parser, checker: tulis tes **dulu** atau bersamaan, bukan sesudahnya. |
| R7 | Jangan mengedit `spec.md`, `prompt.md`, dan fixture di `tests/fixtures/`. Usul perubahan ditulis di `progress.md` → "Masalah Terbuka". |
| R8 | Masalah yang sama gagal diperbaiki 3 kali: **berhenti**, tulis di "Masalah Terbuka" (apa yang dicoba, error persisnya), tunggu manusia. |
| R9 | `git init` di T0. Commit setiap task selesai (`feat(oal): parser select`). |
| R10 | **Jangan mengklaim Kotlin "terbukti jalan"** kecuali benar-benar dikompilasi dengan `kotlinc`. Jika `kotlinc` tidak ada, tulis **MENUNGGU VERIFIKASI MANUSIA**. Runtime di spec §8.2 belum pernah dikompilasi; perlakukan sebagai hipotesis. |
| R11 | **Generik.** Dilarang menulis nama class/atribut/event/state dari contoh (Product, Cashier, VendingMachine, `pos`, dst.) ke dalam kode di `js/compiler/**`. Tema kelompok berbeda dari kedua contoh. |
| R12 | **Dilarang menebak** tujuan transisi, body operasi, atau tipe. Yang tidak ada di model = peringatan, bukan karangan. |
| R13 | `js/compiler/**` tidak boleh menyentuh DOM (`document`, `window`); harus berjalan di Node. |

## 2. Protokol per task

1. `progress.md`: task → `IN PROGRESS`.
2. Implementasikan dengan tes (R6).
3. Jalankan `node tests/run.mjs`.
4. Perbarui `progress.md`: status, file yang disentuh, bukti, keputusan/asumsi baru.
5. Commit.

## 3. Gate per tahap

Di akhir setiap tahap:

1. Jalankan **semua gate** di bawah yang berlaku, termasuk regresi atas tahap sebelumnya (G6).
2. Tulis `docs/penjelasan/NN-<nama>.md` (format di bawah). Ini bahan belajar mahasiswa, bukan formalitas.
3. Perbarui `progress.md` (tabel status, log bukti).
4. Tulis ringkasan di chat, maksimal 15 baris: yang selesai, bukti, asumsi baru, hal yang perlu diputuskan manusia, rencana tahap berikutnya.
5. **BERHENTI.** Jangan mulai tahap berikutnya sampai manusia membalas **"lanjut"**.

### Daftar gate
| Gate | Isi |
|---|---|
| G1 TES | `node tests/run.mjs` exit 0. |
| G2 FIXTURE | Fixture yang berlaku (`pos`, `vending_machine`, `tema_kelompok` bila ada) diproses tanpa error; peringatan **sama dengan** `tests/expected/<fixture>.txt` dan sesuai ekspektasi spec §12. |
| G3 KOTLIN | Semua `out/*.kt` dikompilasi dengan `kotlinc` (`sh scripts/check-kotlin.sh`). Jika `kotlinc` tidak ada: **MENUNGGU VERIFIKASI MANUSIA**; manusia menempel ke play.kotlinlang.org dan melapor. |
| G4 NEGATIF | Setiap `tests/negative/*.json` punya `*.expect.txt`; keluaran `formatDiagnostic` cocok **persis**; tidak ada crash/exception. |
| G5 DETERMINISME | `compile()` dua kali pada input yang sama → output identik byte per byte. |
| G6 REGRESI | Semua gate tahap sebelumnya dijalankan ulang dan tetap lulus. |
| G7 BROWSER | Jika ada browser headless, render halaman dan cek tab; jika tidak, tulis **MENUNGGU VERIFIKASI MANUSIA** dengan checklist. |
| G8 TANPA DEPENDENSI | `package.json` tanpa `dependencies`/`devDependencies`; `grep` URL `http(s)://` di `index.html`, `js/`, `css/` kosong; tanpa `eval`/`new Function`. |
| G9 KEAMANAN | Tidak ada `innerHTML`/`outerHTML`/`insertAdjacentHTML` bermuatan data JSON; semua teks lewat `textContent`. Uji dengan JSON yang namanya berisi `<img src=x onerror=alert(1)>`. |
| G10 BUKTI | Setiap klaim di ringkasan tahap punya bukti di `progress.md`. |

### Format `docs/penjelasan/NN-<nama>.md`
```
# <Judul modul>
## Apa yang dilakukan modul ini (3 kalimat, bahasa awam)
## Alur data: masuk apa, keluar apa (contoh nyata dari vending_machine.json)
## File dan fungsi penting (file → fungsi → satu baris tugasnya)
## Cara menjelaskan ke dosen dalam 1 menit (naskah singkat)
## 6 pertanyaan yang mungkin ditanyakan dosen + jawaban
## Coba sendiri (3 latihan kecil: ubah JSON/OAL → prediksi hasil → jalankan → cocokkan)
```
Pertanyaan harus spesifik pada kode ini (mis. "kenapa variabel OAL di-hoist di Kotlin?"), bukan teori umum.

### Format laporan di `progress.md`
Ikuti struktur di §0 butir 2. Status: `NOT STARTED` · `IN PROGRESS` · `DONE` · `BLOCKED` · `MENUNGGU VERIFIKASI MANUSIA`.

---

## T0 — Fondasi

- T0.0 Buat `progress.md` sesuai struktur di §0 butir 2 (jika belum ada), dan isi status T0 menjadi `IN PROGRESS`.
- T0.1 `git init`; `package.json` (`"type":"module"`, tanpa dependencies, script `test`).
- T0.2 Struktur folder spec §11 (stub yang bisa diimpor).
- T0.3 `tests/run.mjs` memakai `node:test` + `node:assert` (bawaan Node, bukan dependensi). Tes awal untuk `writer.js` (indentasi) dan satu tes yang memastikan `compile()` mengembalikan V001 untuk JSON rusak.
- T0.4 Fixture: `tests/fixtures/pos.json` (dari manusia, **read-only**), `tests/fixtures/vending_machine.json` (dari manusia), dan `tests/fixtures/tema_kelompok.json` **bila ada**. Salin juga ke `examples/`. Jika `tema_kelompok.json` belum ada, tulis di `progress.md` → "Masalah Terbuka": *"Tema kelompok belum ada; risiko konstruk OAL yang belum teruji. Butuh dari manusia sebelum T4."*
- T0.5 `scripts/serve.mjs` (server statis kecil tanpa dependensi), `README.md` berisi semua perintah.
- T0.6 `js/compiler/compile.js` dengan bentuk API spec §4 dan `diagnostics.js` (`formatDiagnostic`). `index.html` minimal yang memuat `js/app.js` sebagai module dan menampilkan satu teks.

**Verifikasi:** G1, G8. **Docs:** `docs/penjelasan/00-fondasi.md`. **GATE.**

## T1 — Validasi dan normalisasi

- T1.1 `validate.js`: kode V001–V011 dan W004–W007 (spec §5). `suggest.js` (Levenshtein ≤ 2).
- T1.2 `normalize.js`: IR spec §5 (class aktif/pasif/eksternal, pemegang relasi, event, transisi D4 termasuk `next_state`, state awal, indeks nama KL/class_name).
- T1.3 W001 (event tanpa tujuan) dan W002 (operasi tanpa body; **hitung** wrapper/stub/TODO sesuai spec §8.5; klasifikasi dilakukan di normalisasi, generator hanya membaca hasilnya).
- T1.4 Tes negatif pertama (V001, V004, V005, V006, V007, V008) dengan `*.expect.txt`.
- T1.5 Tulis `tests/expected/pos.txt` dan `vending_machine.txt` (peringatan yang diharapkan). Untuk `pos.json`, **bandingkan dengan ekspektasi spec §12** (25 tanpa tujuan, 6 wrapper, 8 stub, 5 TODO); jika berbeda, **berhenti dan laporkan**, jangan menyesuaikan tes diam-diam.

**Verifikasi:** G1, G2, G4, G5, G6. **Docs:** `01-validasi-normalisasi.md`. **GATE.**

## T2 — Lexer dan parser OAL (jantung proyek)

- T2.1 `oal/ast.js` (spec §6.3).
- T2.2 `oal/lexer.js`: loop per karakter, token + `line`/`col`, komentar, string ber-escape, satuan waktu kontekstual; O002.
- T2.3 `oal/parser.js`: recursive descent, **satu fungsi per aturan grammar** (`parseSelect`, `parseIf`, ...), persis mengikuti spec §6.2. Dukungan wajib: dua urutan hop, argumen positional/named, `CurrentTime` dan durasi, `assign` opsional, `Unsupported` (spec §6.5).
- T2.4 Tes: tiap statement dan ekspresi; presedensi; error berposisi (O001); `unrelate self from self->PRD[R1] across R1;` ditolak dengan pesan spesifik.
- T2.5 Seluruh action/body pada `pos`, `vending_machine` (dan `tema_kelompok` bila ada) ter-parse tanpa error O. Simpan satu AST (mis. state `Open` milik Transaction) sebagai golden.
- T2.6 Integrasikan ke `compile()`; `asts` terisi; O001/O002 membawa `where.class/state/operation` dan baris:kolom.

**Verifikasi:** G1, G2, G4, G5, G6. **Docs:** `02-lexer-parser-oal.md` (sertakan alur teks dari satu baris `select any` → token → AST). **GATE.**

## T3 — Semantic analysis

- T3.1 `sema/types.js`: representasi tipe, kompatibilitas (spec §7).
- T3.2 `sema/checker.js`: T001–T013. Konteks per action (`self`, `rcvd_evt`, `param`, `selected`); resolusi hop dua urutan; resolusi class via KL/nama (D11); anotasi tipe; tabel variabel per action; daftar parameter `rcvd_evt` yang dipakai.
- T3.3 Aturan `rcvd_evt.x` (T010) dan `.id` (spec §6.4).
- T3.4 Tes per kode T, dan tes negatif: T003 dengan saran, T006, T011, T004 (relasi tanpa pemegang), T010 (`rcvd_evt` di state awal), vending asli bersemantik per-transisi (bila manusia menyediakan `tests/negative/vending_original.json`; ekspektasinya ditulis setelah melihat keluaran, lalu **ditinjau manusia**).
- T3.5 Integrasikan ke `compile()`; error O/T tidak menghalangi `diagrams`.

**Verifikasi:** G1, G2, G4, G5, G6. **Docs:** `03-semantic-analysis.md`. **GATE.**

## T4 — Generator Kotlin: struktur class dan relasi (tanpa OAL)

- T4.1 `kotlin/writer.js`, `runtime.js` (spec §8.2 sebagai konstanta string).
- T4.2 `emit-class.js`: atribut + default (3.3), `instances`, `init`, `delete()`, properti navigasi dua arah (8.4), penamaan deterministik, backtick keyword (W005).
- T4.3 `emit-bridge.js`: objek bridge (8.6).
- T4.4 `emit-main.js` tanpa `demo` dulu (satu instance tiap active class).
- T4.5 Untuk active class sementara: event, enum state, `dispatch`, kerangka `handle`, **fungsi `enter` berisi komentar `// OAL belum diterjemahkan`** (tahap ini hanya struktur).
- T4.6 `scripts/gen-examples.mjs` menulis `out/*.kt`; golden test per fixture.
- T4.7 **`sh scripts/check-kotlin.sh`** (G3). Jika `kotlinc` tidak ada: **MENUNGGU VERIFIKASI MANUSIA**.

**Gate khusus T4:** manusia menempel `out/pos.kt` dan `out/vending_machine.kt` ke play.kotlinlang.org, menjalankan, dan melapor hasil. Jika ada error kompilasi, **perbaiki generator** (bukan `out/` tulisan tangan), ulangi. **Jangan lanjut ke T5 sebelum struktur terbukti dikompilasi.**
**Verifikasi:** G1–G6. **Docs:** `04-kotlin-struktur.md` (jelaskan: kenapa `class` bukan `data class`, kenapa referential menyimpan nilai id, properti navigasi, kenapa daftar bernama `...s`). **GATE.**

## T5 — Mesin state dan terjemahan OAL → Kotlin

- T5.1 `emit-active.js`: `accepts`/`nextState`/`handle`/`enter*` (spec §8.7), `init` menjalankan entry action state awal (D5) lalu `Engine.run()`.
- T5.2 `emit-oal.js`: terjemahkan AST beranotasi sesuai tabel spec §8.8. Wajib: hoisting variabel, escape string (`$`!), konversi integer/real, string concat, `CurrentTime`/durasi, urutan operand `relate`/`unrelate` mengikuti pemegang, `rcvd_x`, `selected`.
- T5.3 Operasi berbody dan wrapper/stub/TODO (8.5); body menerjemahkan `param.x` dan `return`.
- T5.4 `Unsupported` → komentar + W003.
- T5.5 `fragments` untuk tab Action.
- T5.6 `emit-main.js` mendukung `demo` (8.9).
- T5.7 Golden test diperbarui; tes kecil per baris tabel §8.8.
- T5.8 G3 + manusia menjalankan `out/vending_machine.kt`: **skenario 1–4 harus menampilkan jejak transisi yang masuk akal** (jejak dicetak oleh `handle`).

**Verifikasi:** G1–G6. **Docs:** `05-state-machine-oal.md` (jelaskan: entry action vs per-transisi, kenapa self-queue diutamakan, kenapa hoisting, kenapa `!!`). **GATE.**

## T6 — Model diagram

- T6.1 `diagram/class-model.js`: kotak (tiga bagian), garis relasi dengan mult/role di dekat kotak sisi masing-masing, reflexive, class eksternal, relasi dilewati; layout grid tanpa tumpang tindih. Fungsi murni → data.
- T6.2 `diagram/state-model.js`: tata letak melingkar/grid, penanda awal, panah transisi, self-loop, daftar event tanpa tujuan.
- T6.3 Tes data (jumlah kotak/garis, label mult/role, tidak tumpang tindih, transisi vending sesuai).
- T6.4 Isi `diagrams` dan `asts` di `CompileResult`.

**Verifikasi:** G1, G2, G5, G6. **Docs:** `06-diagram.md`. **GATE.**

## T7 — UI web

- T7.1 `index.html` + `css/style.css` + `js/app.js`: dua panel (spec §10).
- T7.2 Input: textarea, upload `.json`, dropdown contoh (`fetch ./examples/...`), tombol Compile (+ debounce).
- T7.3 `ui/class-diagram.js` dan `ui/state-diagram.js`: render SVG dari model data dengan `createElementNS`/`textContent`; drag kotak pada class diagram.
- T7.4 Tab Status, Kotlin (highlight tulisan sendiri, Salin, Unduh), Action, AST.
- T7.5 Penanganan error: apa pun yang gagal → pesan, bukan halaman kosong.
- T7.6 G8 dan G9 (uji XSS dengan JSON berisi `<img src=x onerror=alert(1)>` pada nama class/atribut).

**Verifikasi:** G1, G6, G7, G8, G9. Manusia menjalankan server statis, membuka halaman, mengompilasi tiap fixture, mengecek tiap tab, lalu menempelkan salah satu JSON rusak. Lapor apa yang tidak bisa kamu uji sendiri.
**Docs:** `07-ui.md`. **GATE.**

## T8 — Pengerasan, tema kelompok, bahan demo

- T8.1 Proses `tema_kelompok.json` (jika ada). Semua diagnostik baru dianalisis: bug kompiler → perbaiki; konstruk di luar subset → pastikan jadi W003 dengan pesan jelas; **jangan memperluas subset tanpa persetujuan manusia**.
- T8.2 Lengkapi tes negatif sampai ≥ 10 kasus (spec §12).
- T8.3 Tinjau kode mati, komentar, fungsi > 40 baris.
- T8.4 `docs/laporan-outline.md` (latar xtUML, arsitektur, format, grammar OAL, semantic analysis, codegen, diagram, pengujian, batasan jujur dari spec §14, kesimpulan).
- T8.5 `docs/demo-script.md`: skrip 7 menit — (1) tempel JSON valid → Kotlin + diagram; (2) tab Action: OAL ↔ Kotlin satu state; (3) tempel JSON rusak → tunjuk diagnostik; (4) tunjuk `parser.js` sebentar; (5) jalankan Kotlin di play.kotlinlang.org. Sertakan pembagian bicara dua orang.
- T8.6 `docs/qna-dosen.md`: gabungkan pertanyaan dari semua docs fase, kelompokkan per topik, tambah 10 pertanyaan jebakan (mis. "ini kompiler atau template engine?", "apa bedanya lexer dan parser?", "kenapa tidak pakai ANTLR?", "kenapa action dijalankan saat masuk state?", "apa yang tidak didukung?").
- T8.7 Jalankan Definition of Done (spec §13) item per item; tulis bukti di `progress.md`.

**GATE akhir.** Lapor item DoD yang belum terpenuhi apa adanya.

---

## Lampiran: kapan agent WAJIB bertanya (jangan menebak)

- Fixture hilang saat T0.
- `tema_kelompok.json` memakai konstruk di luar spec dan perlu keputusan.
- Hasil Kotlin gagal dikompilasi dan penyebabnya tampak berasal dari spec, bukan bug kode.
- Hasil hitungan `pos.json` berbeda dari ekspektasi spec §12.
- Manusia tampak meminta fitur di luar spec: ingatkan bahwa itu di luar scope dan tanyakan apakah masuk Stretch.
