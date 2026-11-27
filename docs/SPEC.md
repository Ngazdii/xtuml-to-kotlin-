# spec.md — Kompiler xtUML (JSON kelompok) → Kotlin + Diagram, Web Statis (HTML/CSS/JS)

Versi 2.0. **Sumber kebenaran tunggal.** Menggantikan semua versi sebelumnya (TypeScript, Python).
Jika kode bertentangan dengan dokumen ini, kodenya yang salah, kecuali ada entri di `progress.md` → "Keputusan & Asumsi" yang disetujui manusia.

Dokumen ini adalah gabungan tiga sumber: (1) format JSON dan fixture kelompok (`pos.json`, `vending_machine.json`), (2) prompt teman kelompok (keputusan K1–K9, gate G1–G10, diagram class), (3) rancangan kompiler sungguhan (lexer, parser, AST, semantic analysis) untuk OAL.

---

## 1. Tujuan

Input: teks JSON xtUML dalam **format kelompok** (bagian 3).
Output:
1. **Kode Kotlin**, satu file, yang harus **benar-benar bisa dikompilasi** (`kotlinc`) dan dijalankan di play.kotlinlang.org.
2. **Visualisasi**: diagram class, diagram state per active class, dan tampilan Action (OAL ↔ Kotlin per state/operasi).

Aplikasi web statis: `index.html` + CSS + JS (ES modules). **Seluruh kompiler berjalan di browser.** Tidak ada backend.

**Inti nilai akademis:** bagian "kompiler" adalah **lexer → parser → AST → semantic analysis → code generation untuk OAL**. Bagian ini tidak boleh dipangkas menjadi pencocokan regex per baris atau pengisian template. (Referensi tahun lalu, kompiler kating xtUML→Python, menerjemahkan OAL dengan regex per baris; itu bukan standar yang dituju di sini, dan pendekatannya tidak bisa dibawa ke Kotlin yang bertipe statis.)

**Bukan hanya untuk dua contoh.** Tema proyek kelompok berbeda dari `vending_machine.json` dan `pos.json`. Kompiler harus **generik**: dilarang memasukkan nama class/atribut/event dari contoh ke dalam kode kompiler. Fixture ketiga, `tema_kelompok.json`, disediakan manusia (bagian 12).

## 2. Keputusan tetap

| # | Keputusan |
|---|---|
| D1 | **Stack:** HTML + CSS + JavaScript (ES modules). Tanpa build step, tanpa bundler, tanpa CDN, tanpa dependensi runtime, berjalan offline. Node.js ≥ 18 hanya untuk tes dan skrip. Aplikasi dijalankan lewat server statis (`python3 -m http.server` atau `node scripts/serve.mjs`) karena ES modules tidak jalan dari `file://`. |
| D2 | **Format input = format kelompok** (bagian 3). Tidak boleh diganti diam-diam. Ekstensi hanya yang tercantum di 3.6 dan bersifat opsional. |
| D3 | **`action` = entry action** (dijalankan **saat masuk** ke state). Bukan per transisi. |
| D4 | **Transisi:** event di `state_event` bisa berbentuk string atau `{"event","to"}`. Field `next_state` pada state dipakai sebagai tujuan bagi event di state itu yang belum punya `to`. Event tanpa tujuan **diterima tetapi state tidak berubah**, dengan peringatan. Kompiler dan agent **tidak boleh menebak** tujuan. |
| D5 | **State awal = state pertama** di array `states`. Action state awal **dijalankan saat instance dibuat** (di `init`). |
| D6 | **Referential attribute = nilai atribut naming milik class target** (bukan objek). Bertipe nullable (`UUID?`, `String?`, dst.). Navigasi dua arah dihasilkan sebagai properti terhitung (bagian 8.4). |
| D7 | **Event diproses lewat antrean** (event queue). Event yang di-`generate` ke `self` masuk antrean prioritas yang diproses lebih dulu. `dispatch()` dari luar = kirim lalu proses sampai antrean kosong. |
| D8 | `select one/any` menghasilkan referensi **nullable**; kosong boleh dites dengan `empty`/`not_empty`. Mengakses anggota referensi kosong = error saat runtime (`!!`). |
| D9 | **Bridge/External Entity** (`X::fn(args)`) → `object X` berisi stub yang mencetak pemanggilannya. Jika ada class `is_external: true`, tanda tangannya dipakai (bertipe). Jika tidak dideklarasikan, stub disimpulkan dari pemakaian. |
| D10 | **Operasi tanpa body** (format kelompok hanya menyimpan tanda tangan): lihat 8.5. Dilarang menebak body. |
| D11 | **Referensi class di OAL** boleh memakai `KL` atau `class_name`, tidak peka huruf besar-kecil. Ambigu = error. |
| D12 | **Output deterministik:** input sama → output Kotlin dan diagram yang sama byte per byte. |
| D13 | **Kompiler murni:** modul `js/compiler/**` tidak menyentuh DOM, bisa dijalankan di Node. |
| D14 | **Parser OAL tulisan tangan** (recursive descent). Dilarang library parser/lexer. |

## 3. Format input (kontrak)

### 3.1 Struktur

```jsonc
{
  "type": "subsystem", "sub_id": "...", "sub_name": "...",
  "model": [ /* class */ ],
  "relationships": [ /* relasi */ ],
  "events": [ /* event */ ],
  "demo": [ /* OPSIONAL, ekstensi 3.6 */ ]
}
```

**Class** (`model[]`):
```jsonc
{ "type": "class", "class_id": "1", "class_name": "Product", "KL": "PRD",
  "is_external": true,                       // opsional; class ini = External Entity
  "attributes": [ ... ],
  "operations": [ "addItem(productId: id, quantity: integer)", "calculateTotal(): integer" ],
  "states": [ ... ] }                        // kosong = Passive Class; terisi = Active Class
```
**Atribut:** `attribute_type` ∈ `naming_attribute | descriptive_attribute | referential_attribute`, `attribute_name`, `data_type`, opsional `default_value`. Referential menambah `related_class_id`, `related_class_name`, `relationship_id`.

**State:**
```jsonc
{ "state_id": "1", "state_name": "Open",
  "state_event": [ "addItem", { "event": "finalize", "to": "AwaitingPayment" } ],
  "next_state": "X",                         // opsional, lihat D4
  "action": "OAL multi-baris, dipisah \\n" }
```
**Relasi:** `rel_id`, `type` (`binary`), `from_class`, `to_class` (berisi `class_id`), `from_class_role`, `to_class_role`, `from_class_multiplicity`, `to_class_multiplicity`, `is_referential`.
**Event:** `event_id`, `class_id`, `event_name`, `parameters` (array string `"nama: tipe"`).

### 3.2 Semantik multiplisitas dan pemegang (baca pelan)

Format kelompok memakai **gaya UML**: `X_multiplicity` adalah **jumlah instance X** yang terhubung ke **satu** instance class lawan.
Contoh `pos.json` R1: `from_class` = Cashier mult `1`, `to_class` = Transaction mult `0_star` → "satu Transaction punya tepat 1 Cashier; satu Cashier punya 0..* Transaction".

Nilai multiplisitas: `1`, `0_1`, `1_star`, `0_star`, `star`. Tampilan: `1`, `0..1`, `1..*`, `0..*`, `*`.

**Pemegang (holder)** sebuah relasi = class yang memiliki `referential_attribute` dengan `relationship_id` relasi itu. Harus tepat satu class per relasi. Pemegang menyimpan nilai atribut naming target.

### 3.3 Tipe data

| `data_type` | Kotlin | Default |
|---|---|---|
| `id` | `UUID` | `UUID.randomUUID()` (untuk atribut naming) atau `null` bila referential |
| `string` | `String` | `""` |
| `integer` | `Int` | `0` |
| `real` | `Double` | `0.0` |
| `boolean` | `Boolean` | `false` |
| `datetime` | `java.time.Instant` | `Instant.EPOCH` |
| `string[]` / `integer[]` | `MutableList<String>` / `MutableList<Int>` | `mutableListOf()` |
| `inst_ref<X>` (atribut referential) | `<tipe atribut naming X>?` | `null` |
| `inst_ref<X>` (parameter/operasi) | `X?` | — |

`default_value` JSON dipakai bila ada (angka untuk `real` ditulis dengan `.0`). Tipe tidak dikenal → error V004.

### 3.4 Parameter event
`"parameters": ["productId: id", "quantity: integer"]`. Nama dan tipe dipisah titik dua. Dipakai untuk kelas event Kotlin dan untuk `rcvd_evt.x`.

### 3.5 Semantik transisi
- Active Class = punya minimal satu `state`.
- Transisi = (state asal, event, state tujuan). Asal = state yang mendaftarkan event itu di `state_event`. Tujuan = `to` pada event itu, atau `next_state` state tersebut, atau tidak ada (D4).
- Saat transisi: ubah `currentState`, **jalankan entry action state tujuan**.
- Event yang tidak terdaftar di state saat ini: diabaikan (dicetak).

### 3.6 Ekstensi opsional (ignored oleh alat lain)
1. **Operasi berbody:** elemen `operations[]` boleh berupa objek `{ "signature": "showMessage(message: string)", "action": "OAL" }` selain string. Di dalam body: `self`, `param.<nama>`, `return`.
2. **`demo`:** skenario untuk `fun main()`:
```jsonc
[ { "op": "create", "class": "Product", "var": "p1", "set": { "productCode": "A1", "price": 5000 } },
  { "op": "relate", "a": "vm", "b": "ui", "rel": "R2" },
  { "op": "note", "text": "Skenario 1" },
  { "op": "send", "target": "vm", "event": "ProductSelected", "args": { "p_productCode": "A1" } },
  { "op": "run" } ]
```
`create` menerima nama class atau KL. `set` memakai nama atribut. `relate` mengisi atribut referential pemegang. Tanpa `demo`, `main()` hanya membuat satu instance tiap active class dan mencetak state-nya.

### 3.7 Diterima tetapi dengan peringatan
- Class `is_external: true`: bukan class data; jadi `object` bridge; digambar bergaya terpisah. Relasi yang menyentuhnya: peringatan W004, tidak dinavigasi.
- Relasi `type` selain `binary`: peringatan W004, dilewati (digambar putus-putus jika kedua ujung class biasa).
- Class type lain (association, generalization): lihat bagian 14 (Stretch).

## 4. Arsitektur

```
teks JSON
  │ JSON.parse                          → V001
  ▼
validate.js   (struktur + aturan model)  → V0xx / W0xx
  ▼
normalize.js  → IR "Model": classes, rel+holder, events, transitions (D4), indeks nama
  ▼
untuk tiap action/body OAL:
  lexer.js → parser.js → AST            → O0xx
  checker.js (semantic + anotasi tipe)  → T0xx
  ▼
IR + AST beranotasi
  ├─► kotlin/*   → teks Kotlin + fragments
  └─► diagram/*  → model data diagram (dirender UI sebagai SVG)
```

API publik `js/compiler/compile.js`:
```js
compile(sourceText) → {
  ok,                    // true jika tidak ada diagnostik severity "error"
  diagnostics,           // [{severity:'error'|'warning', code, message, where:{class?,state?,operation?,path?,line?,col?}}]
  model,                 // IR (jika lolos validasi struktur)
  kotlin,                // string (hanya jika ok)
  fragments,             // [{owner, kind:'state'|'operation', name, oal, kotlin}] (hanya jika ok)
  asts,                  // {"Transaction.state.Open": [...], "Product.op.isAvailable": [...]}
  diagrams               // {classDiagram, stateDiagrams:[{classKey, ...}]} (lihat 9)
}
formatDiagnostic(d) → 'ERROR T003 [Transaction.state.Open 3:8] pesan'   // untuk tes negatif
```
**Ketersediaan output:** error struktur/model (V) → hanya diagnostics. Error OAL (O/T) → **diagram tetap dihasilkan**, Kotlin tidak. Hanya warning → semua output.

## 5. Validasi dan normalisasi

Pesan: Bahasa Indonesia, spesifik, menyebut lokasi (`class`/`state`/`path`) dan, bila ada, saran nama mirip (Levenshtein ≤ 2).

| Kode | Sev. | Aturan |
|---|---|---|
| V001 | E | bukan JSON valid (sertakan posisi dari pesan engine) |
| V002 | E | field wajib hilang atau tipe salah (sebut path, mis. `model[2].attributes[1].data_type`) |
| V003 | E | `class_id`/`class_name`/`KL`/`event_id`/`rel_id` duplikat; nama bentrok dengan nama dicadangkan (8.1) |
| V004 | E | `data_type` tidak dikenal, atau `inst_ref<X>` menunjuk class yang tidak ada |
| V005 | E | atribut referential: relasi/class target tidak ada, atau class target tidak punya tepat satu `naming_attribute` |
| V006 | E | relasi: class tidak ada; multiplisitas tidak dikenal; relasi tanpa tepat satu pemegang (kecuali relasi yang menyentuh class eksternal) |
| V007 | E | event: `class_id` tidak ada, atau class-nya bukan active class; parameter tidak berbentuk `nama: tipe` |
| V008 | E | state: nama duplikat dalam satu class; `to`/`next_state` menunjuk state yang tidak ada; event di `state_event` tidak terdefinisi untuk class itu |
| V009 | E | dua entri event yang sama di satu state dengan tujuan berbeda |
| V010 | E | `demo` merujuk class/var/event/atribut/argumen yang tidak ada atau bertipe salah |
| V011 | E | nama memakai karakter yang tidak bisa menjadi identifier Kotlin (setelah sanitasi gagal) |
| W001 | W | (per active class) N event diterima tanpa tujuan transisi (sebut nama event dan state) |
| W002 | W | (per class) operasi tanpa body: sebut jumlah wrapper, stub, dan `TODO` (8.5) |
| W003 | W | pernyataan OAL tidak didukung (6.5); satu peringatan per pernyataan |
| W004 | W | relasi/class tipe lain dilewati (3.7) |
| W005 | W | identifier adalah keyword keras Kotlin; akan diberi backtick |
| W006 | W | state tidak terjangkau dari state awal (hanya jika class punya ≥ 1 transisi bertujuan) |
| W007 | W | event terdefinisi tetapi tidak dipakai state mana pun |

**Normalisasi** menghasilkan: `classes` (dengan `kind: passive|active|external`, atribut terklasifikasi, `naming` tunggal, daftar referential), `relationships` (dengan `holder`, `target`, `holderMult`, `targetMult`, `roleHolder`, `roleTarget`), `events` per class, `transitions` per class (asal, event, tujuan?), `stateInitial`. Semua indeks nama (KL, class_name huruf kecil) dibangun di sini.

## 6. OAL — lexer, grammar, AST

Sensitif huruf besar-kecil; keyword huruf kecil, kecuali `CurrentTime`. Komentar `// ...` dan `/* ... */`. Pernyataan diakhiri `;`.

### 6.1 Token
`IDENT`, `INT`, `REAL`, `STRING` (kutip ganda, escape `\"` `\\` `\n`), simbol `( ) [ ] , ; . : :: -> = == != < > <= >= + - * / %`.
Keyword: `assign create object instance of delete select any one many from instances related by where relate to unrelate across generate if elif else end for each in return and or not true false empty not_empty cardinality CurrentTime`.
Satuan waktu (kontekstual, setelah `INT`): `second seconds minute minutes hour hours day days`.
Setiap token membawa `{line, col}` (mulai 1; relatif terhadap teks action).

### 6.2 Grammar (EBNF, acuan parser)

```
action     := { statement }
statement  := assign | create | delete | select | relate | unrelate | generate
            | if | foreach | return | unsupported | call ';'

assign     := [ 'assign' ] lvalue '=' expr ';'             // 'assign' opsional
lvalue     := IDENT | IDENT '.' IDENT
create     := 'create' 'object' 'instance' IDENT 'of' IDENT ';'
delete     := 'delete' 'object' 'instance' IDENT ';'
select     := 'select' ( 'any' | 'one' | 'many' ) IDENT
              ( 'from' 'instances' 'of' IDENT
              | 'related' 'by' IDENT hop { hop } )
              [ 'where' '(' expr ')' ] ';'
hop        := '->' IDENT '[' IDENT ']'      // dua urutan sah: ->KELAS[Rn]  atau  ->Rn[Kelas]
relate     := 'relate' IDENT 'to' IDENT 'across' IDENT ';'
unrelate   := 'unrelate' IDENT 'from' IDENT 'across' IDENT ';'
generate   := 'generate' [ IDENT ':' ] IDENT '(' [ args ] ')' 'to' IDENT ';'
if         := 'if' '(' expr ')' { statement }
              { 'elif' '(' expr ')' { statement } }
              [ 'else' { statement } ] 'end' 'if' ';'
foreach    := 'for' 'each' IDENT 'in' IDENT { statement } 'end' 'for' ';'
return     := 'return' [ expr ] ';'
call       := IDENT '::' IDENT '(' [ args ] ')'            // bridge
            | IDENT '.'  IDENT '(' [ args ] ')'            // operasi instance
args       := positional | named                           // tidak boleh dicampur
positional := expr { ',' expr }
named      := IDENT ':' expr { ',' IDENT ':' expr }

expr       := orE
orE        := andE { 'or' andE }
andE       := notE { 'and' notE }
notE       := 'not' notE | eqE
eqE        := relE { ( '==' | '!=' ) relE }
relE       := addE { ( '<' | '>' | '<=' | '>=' ) addE }
addE       := mulE { ( '+' | '-' ) mulE }
mulE       := unaryE { ( '*' | '/' | '%' ) unaryE }
unaryE     := '-' unaryE | primary
primary    := INT [ unit ]                                 // "8 hours" = durasi
            | REAL | STRING | 'true' | 'false' | 'CurrentTime'
            | ( 'empty' | 'not_empty' | 'cardinality' ) IDENT
            | call
            | IDENT '.' IDENT                              // atribut, rcvd_evt.x, param.x
            | IDENT                                        // variabel, self, selected
            | '(' expr ')'
```

Catatan:
- `where` dan `if` **wajib** pakai tanda kurung.
- `unrelate self from self->PRD[R1] across R1;` **harus ditolak** (operand `unrelate` hanya IDENT). Pesan: "operand unrelate harus variabel instance; simpan hasil navigasi ke variabel dulu".
- Pembeda awal statement: `IDENT ::` → bridge; `IDENT . IDENT (` → operasi; `IDENT . IDENT =` atau `IDENT =` → assign.
- Parser berhenti pada **error pertama per action** dan melaporkan `Baris L, kolom C: diharapkan X tetapi ditemukan Y` (O001). Lexer: O002 (karakter ilegal, string/komentar tak tertutup).

### 6.3 AST (bentuk acuan; boleh disesuaikan dan dicatat)

```
Stmt: Assign{target:LValue,value:Expr} | Create{var,classRef} | Delete{var}
    | Select{card,var,source:{from:'instances',classRef}|{from:'related',start,hops:[{a,b}]},where?}
    | Relate{a,b,rel} | Unrelate{a,b,rel} | Generate{label?,event,args,target}
    | If{branches:[{cond,body}],elseBody?} | ForEach{var,set,body}
    | CallStmt{call} | Return{value?} | Unsupported{text}
LValue: Var{name} | Attr{obj,attr}
Expr: Int | Real | Str | Bool | Var{name} | Attr{obj,attr} | EvtParam{name} | OpParam{name}
    | CurrentTime | Duration{value,unit} | Unary{op,operand} | Binary{op,left,right}
    | Test{fn,var} | Call{target:Bridge{entity}|Instance{obj}, name, args:{named:bool, items}}
```
Semua node membawa `pos`; node ekspresi punya `ty` (diisi checker).

### 6.4 Semantik
- Variabel **function-scope** (bukan block-scope). Tipe variabel ditetapkan pemberian nilai pertama dan tidak boleh berubah (T009).
- `create` → referensi ke instance baru. `select any/one` → referensi nullable. `select many` → himpunan (`List`).
- Di dalam `where`: **`selected` dan nama variabel hasil select sama-sama mengacu ke kandidat yang sedang diperiksa** (contoh `pos.json` memakai nama variabel, contoh vending memakai `selected`).
- `rcvd_evt.x`: hanya di entry action state yang **bukan state awal**; semua transisi yang masuk ke state itu harus membawa parameter `x` bertipe sama (T010).
- `param.x` dan `return`: hanya di body operasi. `self`: di entry action dan body operasi.
- `id` pada `x.id`: atribut bernama `id` jika ada; jika class tidak punya atribut `id` tetapi punya tepat satu atribut naming, `.id` menunjuk atribut naming itu.
- `generate [LABEL:]Event(args) to target`: `LABEL` = `event_id` dan harus cocok dengan `Event`. Event harus milik class target dan target harus active class.

### 6.5 Pernyataan OAL tidak didukung
Pernyataan valid yang sengaja tidak diterjemahkan (`while ... end while;`, `break;`, `continue;`, `transform`, `send`, `create event instance`): parser mengenali kata awalnya, melompati sampai `;` (atau sampai `end while;`), mencatat node `Unsupported`, dan generator menulis komentar `// OAL (belum diterjemahkan): <teks>`. Setiap kejadian = W003. Pernyataan yang **salah bentuk** tetap error O001, bukan peringatan.

## 7. Semantic analysis (`sema/checker.js`)

Tipe: `integer`, `real`, `string`, `boolean`, `datetime`, `duration`, `id`, `string[]`, `ref<Class>`, `set<Class>`, `void`, `unknown`.
Kompatibilitas: `integer`→`real` boleh; `id`/`string` saling tidak; `datetime ± duration` = `datetime`; `+` dengan salah satu sisi `string` = `string`.

| Kode | Sev. | Aturan |
|---|---|---|
| T001 | E | variabel dipakai sebelum didefinisikan |
| T002 | E | referensi class tidak ditemukan atau ambigu |
| T003 | E | atribut tidak ada pada class itu (beri saran) |
| T004 | E | relasi tidak ada, tidak menghubungkan class yang dinavigasi, atau tidak punya pemegang (tidak bisa dinavigasi/di-`relate`); relasi reflexive |
| T005 | E | event tidak terdefinisi untuk class target, atau target bukan active class |
| T006 | E | argumen call/generate: jumlah, nama, atau tipe tidak cocok; positional dicampur named |
| T007 | E | operasi tidak ada pada class itu; bridge terdeklarasi tetapi fungsi tidak ada; bridge tak terdeklarasi dipanggil dengan bentuk argumen berbeda di tempat lain |
| T008 | E | tipe tidak cocok (assign, operator, kondisi bukan boolean) |
| T009 | E | variabel berubah tipe |
| T010 | E | `rcvd_evt`/`param`/`self`/`selected`/`return` di konteks salah; atau aturan `rcvd_evt.x` pada 6.4 dilanggar |
| T011 | E | operand `relate`/`unrelate` tidak cocok dengan class di kedua ujung relasi |
| T012 | E | `empty`/`not_empty`/`cardinality` pada tipe salah; `for each` pada non-himpunan |
| T013 | E | `return` tidak cocok dengan tipe kembalian operasi |

Hasil checker: anotasi tipe pada setiap ekspresi, **tabel variabel + tipe per action** (dipakai generator untuk hoisting), pemetaan hop navigasi → (relasi, arah), dan daftar parameter `rcvd_evt` yang dipakai per state.

Pesan contoh: `ERROR T003 [Transaction.state.Open 3:8] atribut "stok" tidak ada pada Product (maksud Anda "stock"?)`.

## 8. Generator Kotlin

Satu file. **Tidak boleh ada kode yang membuat kompilasi gagal.** Warning kompilator boleh, error tidak. `TODO(...)` hanya untuk kasus pada 8.5.

### 8.1 Isi file (urutan)
1. Komentar header (`sub_name`, "hasil generate, jangan diedit"). Tanpa tanggal/waktu (D12).
2. `import` hanya yang dipakai: `java.time.Duration`, `java.time.Instant`, `java.util.UUID`.
3. Runtime (8.2).
4. Objek bridge (8.6).
5. Per class dalam urutan JSON: untuk active class, `sealed class <Nama>Event` dan `enum class <Nama>State` mendahului class.
6. `fun main()` (8.7).

Nama dicadangkan (tidak boleh dipakai class/atribut/operasi/state): `Engine`, `XtActive`, `currentState`, `instances`, `delete`, `dispatch`, `xtDispatch`. Identifier yang keyword keras Kotlin diberi backtick (W005). Gaya penamaan (snake_case, dst.) dipertahankan.

### 8.2 Runtime (normatif; **belum diuji kompilasi oleh penulis spec** — gate G3 yang menentukan)

```kotlin
interface XtActive { fun xtDispatch(event: Any) }

object Engine {
    private val selfQueue = ArrayDeque<Pair<XtActive, Any>>()
    private val queue = ArrayDeque<Pair<XtActive, Any>>()
    private var running = false

    fun post(target: XtActive, event: Any, toSelf: Boolean) {
        if (toSelf) selfQueue.addLast(Pair(target, event)) else queue.addLast(Pair(target, event))
    }
    fun run() {
        if (running) return
        running = true
        try {
            while (true) {
                val next = selfQueue.removeFirstOrNull() ?: queue.removeFirstOrNull() ?: break
                next.first.xtDispatch(next.second)
            }
        } finally {
            running = false
        }
    }
}
```

### 8.3 Class dan atribut
- Setiap class (pasif dan aktif) = `class` biasa, **bukan `data class`** (kesamaan nilai akan mencampur dua instance bernilai sama).
- Atribut → `var nama: Tipe = default` (3.3). Atribut referential → nullable, default `null`.
- Setiap class: `companion object { val instances = mutableListOf<Nama>() }` dan `fun delete()` yang menghapus dari `instances` (tanpa kaskade; referensi yang menggantung didokumentasikan).
- Blok `init { instances.add(this) ... }` ditulis **setelah semua deklarasi properti**.
- Operasi → bagian 8.5.

### 8.4 Relasi (properti navigasi, dua arah)
Untuk relasi R dengan pemegang H (atribut referential `refAttr`) dan target T (atribut naming `nameAttr`):
- **H → T:** `val <t> : T? get() = T.instances.firstOrNull { it.<nameAttr> == <refAttr> }`
- **T → H:** jika mult sisi pemegang ∈ {`1`, `0_1`} → `val <h> : H? get() = H.instances.firstOrNull { it.<refAttr> == <nameAttr> }`; selain itu `val <hs> : List<H> get() = H.instances.filter { it.<refAttr> == <nameAttr> }`.
- Nama properti: nama class diawali huruf kecil (daftar diberi akhiran `s`). Bila bentrok dengan atribut/properti lain di class yang sama, tambahkan id relasi (`userR7`). Aturan harus deterministik.
- `relate a to b across R` → `holder.refAttr = target.nameAttr`. `unrelate` → `holder.refAttr = null`. (Relate pada pemegang yang sudah terhubung menimpa nilai lama.)

### 8.5 Operasi
Sumber tanda tangan: string `"nama(p1: t1, p2: t2): ret"` atau objek berbody (3.6). Aturan, berurutan:
1. Ada body (ekstensi 3.6) → terjemahkan OAL.
2. Class aktif, nama operasi = nama event class itu, daftar parameter sama, tanpa tipe kembali → **wrapper**: `fun addItem(productId: UUID, quantity: Int) { dispatch(<Nama>Event.AddItem(productId, quantity)) }`.
3. Tanpa tipe kembali → **stub**: mencetak `[Kelas.op] dipanggil (body tidak ada di model)`.
4. Dengan tipe kembali → `TODO("Kelas.op: body tidak ada di model")`.
Semua kasus 3 dan 4 dihitung di W002. Agent tidak boleh mengarang body.

### 8.6 Bridge / External Entity
Satu `object X` per entity (class `is_external` atau nama yang muncul sebagai `X::fn`). Fungsinya:
- Terdeklarasi (`is_external`, ada tanda tangan) → parameter bertipe sesuai deklarasi.
- Tak terdeklarasi → parameter bernama sesuai pemakaian (bila named) atau `arg0, arg1...`, bertipe `Any?`.
Isi fungsi: `println("[X.fn] ...")` dengan argumennya; bila tipe kembali non-void, kembalikan nilai default tipenya.

### 8.7 Active Class (kerangka)

```kotlin
sealed class TransactionEvent {
    class AddItem(val productId: UUID, val quantity: Int) : TransactionEvent()
    class Cancel : TransactionEvent()
}
enum class TransactionState { Open, InProgress, Cancelled }

class Transaction : XtActive {
    /* atribut, properti navigasi */
    var currentState: TransactionState = TransactionState.Open     // state pertama
        private set

    init {
        instances.add(this)
        enterOpen(null)            // D5: entry action state awal dijalankan saat dibuat
        Engine.run()               // proses event yang di-generate saat init (no-op bila sedang berjalan)
    }

    fun dispatch(event: TransactionEvent) { Engine.post(this, event, false); Engine.run() }
    override fun xtDispatch(event: Any) { handle(event as TransactionEvent) }

    private fun accepts(e: TransactionEvent): Boolean = when (currentState) {
        TransactionState.Open -> e is TransactionEvent.AddItem || e is TransactionEvent.Cancel
        else -> false
    }
    private fun nextState(e: TransactionEvent): TransactionState? = when (currentState) {
        TransactionState.Open -> when (e) {
            is TransactionEvent.Cancel -> TransactionState.Cancelled
            else -> null
        }
        else -> null
    }
    private fun handle(e: TransactionEvent) {
        val name = e::class.simpleName
        if (!accepts(e)) { println("[Transaction] event $name diabaikan di state $currentState"); return }
        val next = nextState(e)
        if (next == null) { println("[Transaction] event $name diterima di $currentState (tanpa tujuan transisi)"); return }
        println("[Transaction] $currentState --$name--> $next")
        currentState = next
        when (next) {
            TransactionState.Open -> enterOpen(e)
            TransactionState.InProgress -> enterInProgress(e)
            TransactionState.Cancelled -> enterCancelled(e)
        }
    }
    private fun enterOpen(rcvdEvt: TransactionEvent?) { /* hasil terjemahan OAL */ }
    /* satu fungsi enter per state, meski action kosong */
    companion object { val instances = mutableListOf<Transaction>() }
}
```
Aturan: setiap `when` yang dipakai sebagai ekspresi memuat `else`; `when (next)` memuat satu cabang untuk **setiap** state. Kelas event tanpa parameter tetap `class` (dipakai `Event.X()`). Nama kelas event = `event_name` dengan huruf pertama kapital.

`rcvd_evt.x` → di awal fungsi `enterX`:
`val rcvd_x: Tipe = when (rcvdEvt) { is E1 -> rcvdEvt.x; is E2 -> rcvdEvt.x; else -> error("rcvd_evt.x tidak tersedia") }` (satu cabang per event masuk), lalu `rcvd_evt.x` → `rcvd_x`.

### 8.8 Pemetaan OAL → Kotlin

Semua variabel OAL **di-hoist**: dikumpulkan dari tabel variabel checker dan dideklarasikan di awal fungsi (`var p: Product? = null`, `var n: Int = 0`, `var xs: List<Item> = emptyList()`), karena OAL function-scope sedangkan Kotlin block-scope.

| OAL | Kotlin |
|---|---|
| `self` | `this` |
| `assign x = e;` / `x = e;` | `x = e` (`integer`→`real`: tambahkan `.toDouble()`) |
| `assign p.a = e;` | `p!!.a = e` |
| `create object instance t of C;` | `t = C().also { /* terdaftar di init */ }` |
| `delete object instance t;` | `t!!.delete()` |
| `select any/one p from instances of C where (c)` | `p = C.instances.firstOrNull { selected -> c }` |
| `select many ps from instances of C where (c)` | `ps = C.instances.filter { selected -> c }` |
| `select one/any x related by v->…` | properti navigasi 8.4; bila hasilnya `List`, tambahkan `.firstOrNull()` |
| `select many xs related by a->B[R1]->C[R2]` | rangkaian properti navigasi dengan `.flatMap { … }.distinct()` |
| `relate`/`unrelate` | 8.4 (urutan operand disesuaikan dengan pemegang, bukan urutan di OAL) |
| `generate L:E(x: v) to self;` | `Engine.post(this, <Nama>Event.E(x = v), true)` |
| `generate E(…) to other;` | `Engine.post(other!!, <NamaTarget>Event.E(…), false)` |
| `if/elif/else` | `if (…) { } else if (…) { } else { }` |
| `for each x in xs … end for;` | `for (x_it in xs) { x = x_it; … }` |
| `X::fn(a, b)` / `X::fn(n: a)` | `X.fn(a, b)` / `X.fn(n = a)` |
| `v.op(args)` | `v!!.op(args)` |
| `empty v` / `not_empty v` | `(v == null)` / `(v != null)`; himpunan: `isEmpty()` / `isNotEmpty()` |
| `cardinality v` | himpunan: `v.size`; referensi: `(if (v != null) 1 else 0)` |
| `and` `or` `not` | `&&` `\|\|` `!` |
| `==` `!=` | `==` `!=` (integer vs real: ubah sisi integer dengan `.toDouble()`) |
| `+` dengan sisi `string` | `(a.toString() + b.toString())` |
| `CurrentTime` | `Instant.now()` |
| `CurrentTime + 8 hours` | `Instant.now().plus(Duration.ofHours(8))` |
| `param.x` | `x` |
| `rcvd_evt.x` | `rcvd_x` |
| `return e;` | `return e` (operasi non-void ditutup dengan `throw IllegalStateException("tidak ada return")`) |

Aturan emisi:
- Akses anggota pada referensi memakai `!!` (kebenaran di atas keindahan; warning "tidak perlu" boleh).
- Literal string di-escape untuk Kotlin: `\`, `"`, `\n`, dan **`$` menjadi `\$`**.
- Ekspresi biner dibungkus kurung. Pemanggilan bernama dipakai untuk call dan konstruktor event.
- Di dalam `where`, nama variabel hasil select dipetakan ke `selected` (lambda parameter).
- Output deterministik (urutan mengikuti JSON).
- `fragments`: simpan potongan Kotlin per state/operasi dan teks OAL asli, untuk tab Action.

### 8.9 `fun main()`
Dengan `demo` (3.6): `note` → `println("--- teks ---")`; `create` → buat instance (isi atribut dari `set`); `relate` → isi atribut referential pemegang; `send` → `Engine.post(target, Event(arg = nilai), false)`; `run` → `Engine.run()`. Nilai `real` ditulis `5000.0`.
Tanpa `demo`: buat satu instance tiap active class dan cetak `currentState`-nya.

## 9. Diagram

Digambar sebagai **SVG buatan sendiri** (tanpa library). Logika layout berupa fungsi murni yang mengembalikan **model data** (diuji di Node); UI yang mengubahnya menjadi elemen SVG dengan `createElementNS` dan `textContent` (tidak pernah `innerHTML` dengan data dari JSON).

### 9.1 Class diagram
- Kotak per class dengan tiga bagian: atribut (`nama: tipe`, naming diberi tanda), operasi (tanda tangan), state (nama state; state awal diberi penanda). Active Class dan Passive Class tampil berbeda; class eksternal bertanda `«external»` dan gaya terpisah.
- Garis relasi per relasi `binary`: **mult dan role sisi X digambar dekat kotak X**. Mult ditampilkan `0..*`, `1`, dst. Relasi reflexive digambar sebagai loop. Relasi yang dilewati (W004) putus-putus.
- Layout otomatis (grid) tanpa tumpang tindih; kotak **bisa digeser** (drag) dan garis mengikuti. Legenda ada. Satu class tanpa relasi tetap tampil.

### 9.2 State diagram (satu per active class)
- State = kotak bersudut bulat disusun melingkar atau grid; penanda state awal; panah berlabel nama event untuk setiap transisi bertujuan; self-loop untuk `to` = state yang sama.
- Event **tanpa tujuan** dicantumkan di dalam kotak state sebagai daftar "diterima (tanpa tujuan)". Kosong = tidak ada daftar.
- Class aktif tanpa satu pun transisi bertujuan tetap tampil sebagai kumpulan kotak state dengan daftar event.

### 9.3 Tampilan Action
Per state dan per operasi berbody: teks OAL asli (kiri) dan hasil Kotlin (kanan), dari `fragments`. Baris yang tidak diterjemahkan ditandai.

### 9.4 Tampilan AST
Pohon AST per action sebagai `<details>` bertingkat, untuk demo parser.

## 10. UI

Satu halaman, dua panel, tanpa framework, tanpa CDN.
- **Kiri:** `<textarea>` monospace untuk JSON, tombol "Upload .json", dropdown contoh (dimuat via `fetch` dari `examples/`), tombol **Compile**. Compile otomatis (debounce ±300 ms) boleh ada selain tombol.
- **Kanan:** tab **Status** (diagnostics: merah/kuning, ringkasan jumlah, urut berdasarkan lokasi), **Kotlin** (syntax highlight sederhana tulisan sendiri, tombol Salin dan Unduh `.kt`), **Class Diagram**, **State Diagram**, **Action**, **AST**.
- Ada error → tab Status aktif; Kotlin tidak ditampilkan (pesan jelas). Kegagalan apa pun (render, fetch) menampilkan pesan, **tidak pernah halaman kosong**.
- Aman: tidak memakai `innerHTML` dengan data pengguna, tidak ada `eval`/`new Function`. Dukung layar laptop; tema terang/gelap mengikuti `prefers-color-scheme`.

## 11. Struktur proyek

```
/
  spec.md  prompt.md  progress.md   (jangan diubah agent, kecuali progress.md)
  README.md  index.html  package.json (tanpa dependencies; "type":"module")
  css/style.css
  js/
    app.js
    ui/        status.js  kotlin-view.js  class-diagram.js  state-diagram.js  action-view.js  ast-view.js
    compiler/  compile.js  diagnostics.js  validate.js  normalize.js  suggest.js
      oal/     lexer.js  parser.js  ast.js
      sema/    types.js  checker.js
      kotlin/  writer.js  runtime.js  emit-class.js  emit-active.js  emit-oal.js  emit-bridge.js  emit-main.js
      diagram/ class-model.js  state-model.js
  examples/    vending_machine.json  pos.json  tema_kelompok.json (bila sudah ada)
  tests/
    run.mjs  unit/*.test.mjs  fixtures/  negative/*.json + *.expect.txt  golden/*.kt  expected/*.txt
  scripts/     serve.mjs  gen-examples.mjs  check-kotlin.sh
  out/         *.kt hasil generate contoh
  docs/        penjelasan/NN-nama.md  laporan-outline.md  demo-script.md  qna-dosen.md
```
Perintah (dicatat di `README.md`): `node tests/run.mjs`, `node scripts/gen-examples.mjs`, `sh scripts/check-kotlin.sh`, `python3 -m http.server 8000` (atau `node scripts/serve.mjs`).

## 12. Strategi tes dan fixture

**Fixture:**
- `tests/fixtures/pos.json` = `xtUMLpos.json` dari repo kating, **tidak boleh diubah**.
- `tests/fixtures/vending_machine.json` = versi yang disediakan di paket ini (format kelompok, entry-action, transisi lengkap, ada `demo`).
- `tests/fixtures/tema_kelompok.json` = model tema kelompok, **disediakan manusia**. Jika belum ada, catat sebagai risiko di `progress.md`.

**Ekspektasi `pos.json`** (bukan tebakan; dihitung dari data): 9 class (7 aktif, 2 pasif), 7 relasi; **25** entri `state_event` tanpa tujuan; 19 operasi: **6 wrapper**, **8 stub**, **5 `TODO`** (non-void); bridge yang muncul: `Display.showTotal`, `LOG.log_info`, `Notification.sendToSupplier`, `Receipt.print`; 0 pernyataan OAL tidak didukung.
**Ekspektasi `vending_machine.json`:** 8 class (3 eksternal, 5 non-eksternal), 4 relasi, 6 state, semua terjangkau, 0 error, 0 peringatan W001; demo menampilkan skenario 1–4 tanpa exception.

**Jenis tes:**
- **Lexer/parser:** satu tes per jenis statement dan ekspresi; presedensi (`not a == b`, `1 + 2 * 3`); kedua urutan hop (`->UI[R2]` dan `->R3[Product]`); argumen positional dan named; `CurrentTime + 8 hours`; error berposisi; `unrelate self from self->PRD[R1] across R1;` ditolak dengan pesan tepat; seluruh action pada tiga fixture ter-parse.
- **Validator dan checker:** minimal satu tes per kode diagnostik.
- **Negatif:** `tests/negative/*.json` + `*.expect.txt` berisi baris `formatDiagnostic` yang diharapkan, dibandingkan **persis**. Minimal 10 kasus, termasuk: JSON rusak (V001), transisi ke state tidak ada (V008), atribut referential tanpa naming target (V005), atribut salah di OAL (T003 + saran), argumen generate salah (T006), relate beda class (T011), relasi tanpa pemegang (T004), `rcvd_evt` di state awal (T010), `unrelate` dengan navigasi (O001), vending asli kating bersemantik per-transisi ditolak dengan pesan yang jelas.
- **Golden file:** `tests/golden/<fixture>.kt` dibandingkan persis; perbarui hanya dengan `UPDATE_GOLDEN=1` dan tinjau diff-nya.
- **Determinisme:** `compile()` dua kali → output identik.
- **Diagram:** tes model data (jumlah kotak, label mult/role, posisi tidak tumpang tindih, transisi/loop pada state diagram).
- **Verifikasi Kotlin:** `sh scripts/check-kotlin.sh` menjalankan `kotlinc` pada `out/*.kt` bila tersedia; jika tidak, tandai **MENUNGGU VERIFIKASI MANUSIA** dan manusia menempel ke play.kotlinlang.org.

## 13. Definition of Done

- [ ] `node tests/run.mjs` lulus (unit, negatif, golden, determinisme).
- [ ] Tiga fixture (`pos`, `vending_machine`, `tema_kelompok`) → tanpa error; peringatan sesuai ekspektasi.
- [ ] Kotlin dari **ketiganya terbukti** dikompilasi (`kotlinc` atau play.kotlinlang.org) dan `main()` vending menampilkan skenario 1–4 yang masuk akal.
- [ ] UI: Compile → tab Status, Kotlin, Class Diagram, State Diagram, Action, AST berfungsi di browser; JSON rusak tidak membuat halaman kosong.
- [ ] Tanpa dependensi, tanpa URL eksternal di `index.html`/`js`/`css`, tanpa `eval`/`innerHTML` bermuatan data.
- [ ] `docs/` lengkap (penjelasan per tahap, laporan, skrip demo, Q&A dosen).
- [ ] `progress.md` mutakhir dengan bukti untuk tiap item.

## 14. Stretch dan batasan jujur

**Stretch (hanya atas perintah manusia, urut prioritas):**
1. **Flowchart dari AST OAL** per state/operasi (jawaban jika dosen menginginkan "action diagram" berupa diagram).
2. Panic-mode error recovery di parser (banyak error sekaligus).
3. Association class (link object) dan generalization (inheritance) — membutuhkan ekstensi skema; kating mendukungnya di codegen Python.
4. Ekspor diagram ke SVG/PNG.
5. Optimasi smart-cast (kurangi `!!`).

**Batasan yang harus ditulis jujur di laporan:** batas bawah multiplisitas tidak ditegakkan saat runtime; `relate` pada pemegang yang sudah terhubung menimpa nilai lama; `delete` tidak mengkaskade; operasi tanpa body menjadi stub atau `TODO`; bridge hanya berupa stub; tujuan transisi tidak pernah ditebak; relasi reflexive, many-to-many, dan relasi ke External Entity tidak dinavigasi; OAL di luar subset (6.5) menjadi komentar dan peringatan.
