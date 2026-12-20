# xtUML → Kotlin (JSON format kelompok)

## 1. Apa proyek ini

Proyek ini adalah kompiler yang mengubah model xtUML berformat JSON menjadi kode Kotlin, diagram class, dan diagram state. Kompilasi berjalan sepenuhnya di browser lewat aplikasi web statis (HTML, CSS, dan JavaScript ES modules), tanpa build step atau bundler. Model bisa dipilih dari contoh `sistem_cafe_v3`, ditempel langsung, atau diunggah sebagai berkas `.json`.

## 2. Yang perlu dipasang

- **Node.js versi 18 atau lebih baru.** Unduh versi **LTS** di <https://nodejs.org> (pilih tombol LTS), lalu pasang seperti biasa.
- Cek pemasangan di PowerShell dengan:

  ```powershell
  node -v
  ```

  Di repo ini perintah tersebut menampilkan `v26.13.1`, jadi sudah memenuhi syarat.

- **`kotlinc` bersifat opsional.** Tanpa `kotlinc`, cukup buka <https://play.kotlinlang.org> di browser untuk menjalankan kode Kotlin. Bila `kotlinc` tersedia, pengecekan tambahan yang pernah dijalankan di repo ini adalah:

  ```powershell
  node scripts/check-kotlin.mjs
  ```

  Hasilnya `3/3 berkas terkompilasi`.

## 3. Cara memperoleh proyek

1. Ekstrak berkas `.zip` proyek ke sebuah folder, misalnya `xtuml-to-kotlin`.
2. Buka folder hasil ekstraksi di VS Code (**File → Open Folder**), atau buka PowerShell langsung di folder tersebut.
3. Pastikan folder yang dibuka berisi `index.html` dan `package.json`.

## 4. Langkah 1 — jalankan tes

Jalankan di PowerShell, dari folder proyek:

```powershell
node tests/run.mjs
```

Hasil yang diharapkan: `tests 227`, `pass 227`, `fail 0`.

## 5. Langkah 2 — jalankan aplikasi

```powershell
node scripts/serve.mjs
```

Saat server siap, pesan yang tampil adalah `Server statis berjalan di http://localhost:8000`. Buka <http://localhost:8000> di browser (boleh juga <http://localhost:8000/index.html>). Untuk menghentikan server, klik jendela PowerShell lalu tekan **Ctrl+C**.

**Belum dicoba manusia.** Tampilan berikut dideskripsikan berdasarkan `node scripts/check-ui.mjs` (semua pemeriksaan lulus), bukan dari klik manual di browser: halaman menampilkan panel kiri **Spesifikasi JSON** (`Upload .json`, dropdown contoh berisi `sistem cafe v3`, tombol `Compile`, dan kotak teks JSON) serta panel kanan **Hasil kompilasi** dengan bilah status satu baris di atas tiga tab: `Kotlin`, `Class`, dan `State`. Tab `Kotlin` aktif saat halaman pertama dibuka.

## 6. Langkah 3 — cara memakai aplikasi per tab

**Belum dicoba manusia.** Rincian di bawah juga bersumber dari `node scripts/check-ui.mjs`, bukan dari percobaan manual di browser.

- **Contoh**: pilih `sistem cafe v3` dari dropdown di panel kiri untuk memuat `examples/sistem_cafe_v3.json` (satu-satunya contoh di `examples/`), lalu hasil kompilasi langsung ditampilkan dengan 7 kotak class, 4 relasi, dan garis putus-putus class asosiatif `OrderItem`.
- **Compile**: tempel JSON atau unggah berkas `.json`, lalu tekan tombol `Compile`. Bilah status satu baris di atas tab langsung diperbarui: hijau `Berhasil: 0 error, 0 peringatan` untuk model bersih (`sistem_cafe_v3.json`), kuning berisi jumlah peringatan yang bisa dibuka untuk melihat daftarnya (mis. `tests/fixtures/vending_machine.json`: `Berhasil: 0 error, 1 peringatan`), atau merah berisi jumlah error beserta daftar kode, lokasi, dan pesan saat JSON tidak valid.
- **Kotlin**: menampilkan kode Kotlin hasil generate, diawali komentar bahwa berkas dibuat otomatis dan berisi `fun main()`, dengan dua tombol `Salin` dan `Unduh .kt`. Bila kompilasi mengandung error, tab ini menjelaskan bahwa Kotlin tidak dihasilkan, sedangkan tab `Class` dan `State` tetap bisa dibuka.
- **Class**: menampilkan judul `Class`, satu SVG berisi kotak class dan garis relasi. Untuk `sistem_cafe_v3.json` ada 7 kotak, 4 relasi, dan 1 konektor putus-putus untuk class asosiatif; class asosiatif ditandai kotak bergaris putus-putus. Kotak bisa digeser dengan mouse dan garis relasi ikut bergerak.
- **State**: menampilkan satu diagram per class aktif dengan judul `State: <class>`. Untuk `tests/fixtures/vending_machine.json` ada 6 state dan 10 panah event. Kotak state memuat `<id>. <nama>`, penanda awal, garis pemisah, baris `entry/` beserta OAL, dan daftar event tanpa tujuan; panah siku-siku diberi label `<event_id>:<event_name>`. Tombol `+`, `−`, dan `Reset` mengatur zoom, dan diagram bisa digulir.
- **Upload JSON**: klik label `Upload .json` di panel kiri untuk memilih berkas `.json` dari komputer. Dalam uji otomatis, berkas `tests/fixtures/tema_kelompok.json` mengisi kotak teks dan menampilkan 5 kotak class (external tanpa relasi disembunyikan).

## 7. Langkah 4 — menjalankan Kotlin hasilnya

**Belum dicoba manusia.** Salin kode dari tab `Kotlin` memakai tombol `Salin`, atau buka berkas `out/sistem_cafe_v3.kt`, lalu tempel di <https://play.kotlinlang.org> dan tekan **Run**. Kode hasil generate sudah memuat `fun main()`, jadi bisa langsung dijalankan. Pemeriksaan lokal dengan `kotlinc` (opsional) ada di bagian 2.

## 8. Contoh JSON di folder `examples/`

- `sistem_cafe_v3.json` — satu-satunya contoh JSON di folder `examples/`, yaitu model manajemen pesanan kafe format v3 yang menghasilkan 0 error dan 0 peringatan. Contoh ini ditampilkan di dropdown halaman utama melalui `examples/index.json`.
- `index.json` — daftar berkas contoh yang dimuat UI (`sistem_cafe_v3.json`).

Model format v3 tersebut mendukung tipe data `unique_id`/`timestamp`, enumeration bernama (`enums`), relasi `associative` dan `generalization`, ekstensi state (`initial_state`, `ignored_events`, `cant_happen_events`), `referred_attribute`, serta operasi demo `invoke` dan OAL `relate ... using`.

## 9. Pemecahan masalah

**`EADDRINUSE: address already in use :::8000`** berarti port 8000 masih dipakai proses lain, misalnya server proyek yang belum dimatikan. Cari PID pemilik port dengan:

```powershell
netstat -ano | findstr :8000
```

Baris berstatus `LISTENING` menampilkan PID di kolom terakhir; dalam pengujian di repo ini PID-nya `15612`. Matikan proses tersebut dengan:

```powershell
taskkill /PID 15612 /F
```

Ganti `15612` dengan PID yang Anda lihat, lalu jalankan lagi `node scripts/serve.mjs`.

**Halaman kosong atau tidak tampil.** Jangan membuka `index.html` dengan klik file langsung (`file://`); ES modules baru jalan lewat HTTP. Pastikan server masih berjalan, lalu buka <http://localhost:8000> atau <http://localhost:8000/index.html>. Pemeriksaan otomatis yang pernah dijalankan di repo ini adalah `node scripts/check-ui.mjs` (memerlukan Chrome atau Edge terpasang; semua pemeriksaan lulus).

**`node` tidak dikenali.** Itu berarti Node.js belum terpasang atau PowerShell belum di-restart setelah pemasangan. Pasang LTS dari <https://nodejs.org>, tutup dan buka lagi PowerShell, lalu cek dengan `node -v`.

## 10. Struktur folder singkat dan tautan

```text
index.html, css/style.css   tampilan aplikasi
js/                         logika kompiler, parser, diagram, dan UI
examples/                   contoh JSON (`sistem_cafe_v3.json`) dan `index.json`
tests/                      tes otomatis (node tests/run.mjs)
scripts/                    server statis dan skrip pemeriksaan
out/                        berkas Kotlin hasil contoh (`sistem_cafe_v3.kt`)
docs/penjelasan/            penjelasan tahap 00–07
docs/demo-script.md         skrip demo
docs/qna-dosen.md           tanya jawab untuk dosen
docs/progress.md            catatan pekerjaan dan bukti
docs/SPEC.md, docs/PROMPT.md  spesifikasi dan aturan kerja
```

Tautan lanjutan:

- [`docs/penjelasan/`](docs/penjelasan/) — penjelasan per tahap, mulai dari [`00-fondasi.md`](docs/penjelasan/00-fondasi.md).
- [`docs/demo-script.md`](docs/demo-script.md) — skrip demo.
- [`docs/qna-dosen.md`](docs/qna-dosen.md) — Q&A dosen.
