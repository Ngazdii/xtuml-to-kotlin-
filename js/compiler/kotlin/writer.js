// writer.js — penyusun teks Kotlin dengan indentasi (spec §8, tugas T4.1).
// Kenapa terpisah: semua fungsi emit-* menulis lewat objek ini supaya gaya
// indentasi seragam, mudah diuji (T0.3), dan tidak ada manipulasi "\n" acak.

const INDENTASI = '    ' // 4 spasi = gaya Kotlin bawaan

export class Writer {
  constructor() {
    this.lines = []   // baris yang sudah jadi, tanpa indentasi di memori
    this.depth = 0     // level indentasi sekarang
  }

  // Tulis satu baris pada indentasi sekarang. String kosong = baris kosong.
  line(text = '') {
    const prefix = text === '' ? '' : INDENTASI.repeat(this.depth)
    this.lines.push(prefix + text)
    return this
  }

  // Jalankan callback satu level lebih dalam; dipastikan kembali ke level awal
  // meski callback melempar error, supaya keluaran tidak berantakan.
  indent(callback) {
    this.depth += 1
    try {
      callback(this)
    } finally {
      this.depth -= 1
    }
    return this
  }

  // Tulis blok: `header {`, isi, `}` — bentuk paling sering di generator.
  block(header, callback) {
    this.line(`${header} {`)
    this.indent(callback)
    this.line('}')
    return this
  }

  blank() {
    return this.line('')
  }

  // Diakhiri newline, seperti file Kotlin pada umumnya.
  toString() {
    return this.lines.join('\n') + '\n'
  }
}
