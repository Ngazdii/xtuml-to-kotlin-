// runtime.js — potongan kode runtime Kotlin (interface XtActive + object Engine,
// spec §8.2) sebagai konstanta string. Ditulis apa adanya supaya mudah
// dibandingkan dengan spec; G3 yang membuktikan ia bisa dikompilasi.

export const RUNTIME = `interface XtActive { fun xtDispatch(event: Any) }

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
}`

// Tulis runtime pada indentasi sekarang (biasanya level 0).
export function writeRuntime(w) {
  for (const baris of RUNTIME.split('\n')) w.line(baris)
}
