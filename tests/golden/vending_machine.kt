// vending_machine_qris — hasil generate xtUML -> Kotlin.
// JANGAN DIEDIT: berkas ini dihasilkan otomatis oleh compiler.

import java.time.Instant
import java.util.UUID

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

object PaymentService {
    fun createQR(txn: Transaction?) {
        println("[PaymentService.createQR]" + " " + listOf(txn).joinToString(" "))
    }
    fun validatePayment() {
        println("[PaymentService.validatePayment]")
    }
}

object InventoryService {
    fun updateStock(productCode: String, newStock: Int) {
        println("[InventoryService.updateStock]" + " " + listOf(productCode, newStock).joinToString(" "))
    }
    fun getStockStatus() {
        println("[InventoryService.getStockStatus]")
    }
}

object Dispenser {
    fun activateMotor() {
        println("[Dispenser.activateMotor]")
    }
}

object LOG {
    fun log_info(arg0: Any?): Any? {
        println("[LOG.log_info]" + " " + listOf(arg0).joinToString(" "))
        return null
    }
    fun log_error(arg0: Any?): Any? {
        println("[LOG.log_error]" + " " + listOf(arg0).joinToString(" "))
        return null
    }
}

class Product {
    var productCode: String = ""
    var name: String = ""
    var price: Double = 0.0
    var stock: Int = 0
    val vendingMachines: List<VendingMachine> get() = VendingMachine.instances.filter { it.selectedProductCode == productCode }
    init {
        instances.add(this)
    }

    fun isAvailable(): Boolean {
        return (this.stock > 0)
        throw IllegalStateException("tidak ada return")
    }

    fun reduceStock() {
        this.stock = (this.stock - 1)
    }

    // Menghapus instance dari daftar; referensi yang menunjuk instance ini menjadi menggantung.
    fun delete() {
        instances.remove(this)
    }

    companion object { val instances = mutableListOf<Product>() }
}

sealed class VendingMachineEvent {
    class ProductSelected(val p_productCode: String) : VendingMachineEvent()
    class StockAvailable : VendingMachineEvent()
    class StockEmpty : VendingMachineEvent()
    class PaymentSuccess : VendingMachineEvent()
    class PaymentFailed : VendingMachineEvent()
    class ItemDispensed : VendingMachineEvent()
    class Reset : VendingMachineEvent()
}
enum class VendingMachineState { Idle, CheckingStock, OutOfStock, WaitingPayment, Dispensing, PaymentError }

class VendingMachine : XtActive {
    var machineId: UUID = UUID.randomUUID()
    var selectedProductCode: String? = null
    var uiScreenId: UUID? = null
    val product: Product? get() = Product.instances.firstOrNull { it.productCode == selectedProductCode }
    val userInterface: UserInterface? get() = UserInterface.instances.firstOrNull { it.screenId == uiScreenId }
    val transactions: List<Transaction> get() = Transaction.instances.filter { it.vendingMachineId == machineId }
    var currentState: VendingMachineState = VendingMachineState.Idle
        private set

    init {
        instances.add(this)
        enterIdle(null)
        Engine.run()
    }

    fun dispatch(event: VendingMachineEvent) {
        Engine.post(this, event, false)
        Engine.run()
    }
    override fun xtDispatch(event: Any) {
        handle(event as VendingMachineEvent)
    }

    private fun accepts(e: VendingMachineEvent): Boolean = when (currentState) {
        VendingMachineState.Idle -> e is VendingMachineEvent.ProductSelected
        VendingMachineState.CheckingStock -> e is VendingMachineEvent.StockAvailable || e is VendingMachineEvent.StockEmpty || e is VendingMachineEvent.Reset
        VendingMachineState.OutOfStock -> e is VendingMachineEvent.Reset
        VendingMachineState.WaitingPayment -> e is VendingMachineEvent.PaymentSuccess || e is VendingMachineEvent.PaymentFailed
        VendingMachineState.Dispensing -> e is VendingMachineEvent.ItemDispensed
        VendingMachineState.PaymentError -> e is VendingMachineEvent.Reset
        else -> false
    }

    private fun nextState(e: VendingMachineEvent): VendingMachineState? = when (currentState) {
        VendingMachineState.Idle -> when (e) {
            is VendingMachineEvent.ProductSelected -> VendingMachineState.CheckingStock
            else -> null
        }
        VendingMachineState.CheckingStock -> when (e) {
            is VendingMachineEvent.StockAvailable -> VendingMachineState.WaitingPayment
            is VendingMachineEvent.StockEmpty -> VendingMachineState.OutOfStock
            is VendingMachineEvent.Reset -> VendingMachineState.Idle
            else -> null
        }
        VendingMachineState.OutOfStock -> when (e) {
            is VendingMachineEvent.Reset -> VendingMachineState.Idle
            else -> null
        }
        VendingMachineState.WaitingPayment -> when (e) {
            is VendingMachineEvent.PaymentSuccess -> VendingMachineState.Dispensing
            is VendingMachineEvent.PaymentFailed -> VendingMachineState.PaymentError
            else -> null
        }
        VendingMachineState.Dispensing -> when (e) {
            is VendingMachineEvent.ItemDispensed -> VendingMachineState.Idle
            else -> null
        }
        VendingMachineState.PaymentError -> when (e) {
            is VendingMachineEvent.Reset -> VendingMachineState.Idle
            else -> null
        }
        else -> null
    }

    private fun handle(e: VendingMachineEvent) {
        val name = e::class.simpleName
        if (!accepts(e)) { println("[VendingMachine] " + "event $name diabaikan di state $currentState"); return }
        val next = nextState(e)
        if (next == null) { println("[VendingMachine] " + "event $name diterima di $currentState (tanpa tujuan transisi)"); return }
        println("[VendingMachine] " + "$currentState --$name--> $next")
        currentState = next
        when (next) {
            VendingMachineState.Idle -> enterIdle(e)
            VendingMachineState.CheckingStock -> enterCheckingStock(e)
            VendingMachineState.OutOfStock -> enterOutOfStock(e)
            VendingMachineState.WaitingPayment -> enterWaitingPayment(e)
            VendingMachineState.Dispensing -> enterDispensing(e)
            VendingMachineState.PaymentError -> enterPaymentError(e)
        }
    }

    private fun enterIdle(rcvdEvt: VendingMachineEvent?) {
        var ui: UserInterface? = null

        ui = this.userInterface
        if ((ui != null)) {
            ui!!.showMessage(message = "Ready. Please select a product.")
        }
    }

    private fun enterCheckingStock(rcvdEvt: VendingMachineEvent?) {
        val rcvd_p_productCode: String = when (rcvdEvt) {
            is VendingMachineEvent.ProductSelected -> rcvdEvt.p_productCode
            else -> error("rcvd_evt.p_productCode tidak tersedia")
        }
        var p: Product? = null
        var ui: UserInterface? = null

        p = Product.instances.firstOrNull { selected -> (selected.productCode == rcvd_p_productCode) }
        if ((p != null)) {
            this.selectedProductCode = p!!.productCode
            if (p!!.isAvailable()) {
                Engine.post(this, VendingMachineEvent.StockAvailable(), true)
            }
            else {
                Engine.post(this, VendingMachineEvent.StockEmpty(), true)
            }
        }
        else {
            ui = this.userInterface
            if ((ui != null)) {
                ui!!.showError(error_msg = "Product not found")
            }
            Engine.post(this, VendingMachineEvent.Reset(), true)
        }
    }

    private fun enterOutOfStock(rcvdEvt: VendingMachineEvent?) {
        var ui: UserInterface? = null
        var p: Product? = null

        ui = this.userInterface
        if ((ui != null)) {
            ui!!.showMessage(message = "Out of stock. Please select another item.")
        }
        p = this.product
        if ((p != null)) {
            this.selectedProductCode = null
        }
        Engine.post(this, VendingMachineEvent.Reset(), true)
    }

    private fun enterWaitingPayment(rcvdEvt: VendingMachineEvent?) {
        var p: Product? = null
        var t: Transaction? = null
        var ui: UserInterface? = null

        p = this.product
        if ((p != null)) {
            t = Transaction().also { /* terdaftar di init */ }
            t!!.amount = p!!.price
            t!!.status = "Pending"
            t!!.vendingMachineId = this.machineId
            PaymentService.createQR(txn = t)
            ui = this.userInterface
            if ((ui != null)) {
                ui!!.showQR()
            }
        }
        else {
            Engine.post(this, VendingMachineEvent.PaymentFailed(), true)
        }
    }

    private fun enterDispensing(rcvdEvt: VendingMachineEvent?) {
        var t: Transaction? = null
        var p: Product? = null
        var ui: UserInterface? = null

        t = this.transactions.firstOrNull()
        if ((t != null)) {
            t!!.markCompleted()
            t!!.vendingMachineId = null
            t!!.delete()
        }
        Dispenser.activateMotor()
        p = this.product
        if ((p != null)) {
            p!!.reduceStock()
            InventoryService.updateStock(productCode = p!!.productCode, newStock = p!!.stock)
            this.selectedProductCode = null
        }
        ui = this.userInterface
        if ((ui != null)) {
            ui!!.showMessage(message = "Item dispensed. Thank you!")
        }
        Engine.post(this, VendingMachineEvent.ItemDispensed(), true)
    }

    private fun enterPaymentError(rcvdEvt: VendingMachineEvent?) {
        var ui: UserInterface? = null
        var t: Transaction? = null
        var p: Product? = null

        ui = this.userInterface
        if ((ui != null)) {
            ui!!.showError(error_msg = "Payment failed. Transaction canceled.")
        }
        t = this.transactions.firstOrNull()
        if ((t != null)) {
            t!!.vendingMachineId = null
            t!!.delete()
        }
        p = this.product
        if ((p != null)) {
            this.selectedProductCode = null
        }
        Engine.post(this, VendingMachineEvent.Reset(), true)
    }

    // Menghapus instance dari daftar; referensi yang menunjuk instance ini menjadi menggantung.
    fun delete() {
        instances.remove(this)
    }

    companion object { val instances = mutableListOf<VendingMachine>() }
}

class UserInterface {
    var screenId: UUID = UUID.randomUUID()
    var displayStatus: String = "Ready"
    val vendingMachine: VendingMachine? get() = VendingMachine.instances.firstOrNull { it.uiScreenId == screenId }
    init {
        instances.add(this)
    }

    fun showMessage(message: String) {
        this.displayStatus = message
        LOG.log_info(message)
    }

    fun showError(error_msg: String) {
        this.displayStatus = error_msg
        LOG.log_error(error_msg)
    }

    fun showQR() {
        LOG.log_info("QRIS code displayed")
    }

    // Menghapus instance dari daftar; referensi yang menunjuk instance ini menjadi menggantung.
    fun delete() {
        instances.remove(this)
    }

    companion object { val instances = mutableListOf<UserInterface>() }
}

class Transaction {
    var transactionId: UUID = UUID.randomUUID()
    var vendingMachineId: UUID? = null
    var amount: Double = 0.0
    var status: String = "Pending"
    var timestamp: Instant = Instant.EPOCH
    val vendingMachine: VendingMachine? get() = VendingMachine.instances.firstOrNull { it.machineId == vendingMachineId }
    val payments: List<Payment> get() = Payment.instances.filter { it.transactionId == transactionId }
    init {
        instances.add(this)
    }

    fun markCompleted() {
        this.status = "Completed"
    }

    // Menghapus instance dari daftar; referensi yang menunjuk instance ini menjadi menggantung.
    fun delete() {
        instances.remove(this)
    }

    companion object { val instances = mutableListOf<Transaction>() }
}

class Payment {
    var paymentId: UUID = UUID.randomUUID()
    var transactionId: UUID? = null
    var qrisCode: String = ""
    var amount: Double = 0.0
    var status: String = "Waiting"
    val transaction: Transaction? get() = Transaction.instances.firstOrNull { it.transactionId == transactionId }
    init {
        instances.add(this)
    }

    fun generateQRIS() { println("[Payment.generateQRIS] dipanggil (body tidak ada di model)") }

    fun verifyQRIS() { println("[Payment.verifyQRIS] dipanggil (body tidak ada di model)") }

    // Menghapus instance dari daftar; referensi yang menunjuk instance ini menjadi menggantung.
    fun delete() {
        instances.remove(this)
    }

    companion object { val instances = mutableListOf<Payment>() }
}

fun main() {
    val ui = UserInterface()
    val p1 = Product()
    p1.productCode = "A1"
    p1.name = "Teh Botol"
    p1.price = 5000.0
    p1.stock = 2
    val p2 = Product()
    p2.productCode = "B2"
    p2.name = "Keripik"
    p2.price = 8000.0
    p2.stock = 0
    val vm = VendingMachine()
    vm.uiScreenId = ui.screenId
    println("--- Skenario 1: beli A1, bayar sukses ---")
    Engine.post(vm, VendingMachineEvent.ProductSelected(p_productCode = "A1"), false)
    Engine.post(vm, VendingMachineEvent.PaymentSuccess(), false)
    Engine.run()
    println("--- Skenario 2: B2 stok habis ---")
    Engine.post(vm, VendingMachineEvent.ProductSelected(p_productCode = "B2"), false)
    Engine.run()
    println("--- Skenario 3: beli A1, pembayaran gagal ---")
    Engine.post(vm, VendingMachineEvent.ProductSelected(p_productCode = "A1"), false)
    Engine.post(vm, VendingMachineEvent.PaymentFailed(), false)
    Engine.run()
    println("--- Skenario 4: kode produk tidak ada ---")
    Engine.post(vm, VendingMachineEvent.ProductSelected(p_productCode = "ZZZ"), false)
    Engine.run()
}
