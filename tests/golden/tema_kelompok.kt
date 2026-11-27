// cafe_order_management — hasil generate xtUML -> Kotlin.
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

object KitchenPrinter {
    fun printTicket(ticketId: UUID, tableNumber: Int) {
        println("[KitchenPrinter.printTicket]" + " " + listOf(ticketId, tableNumber).joinToString(" "))
    }
}

object PaymentGateway {
    fun requestPayment(orderId: UUID, amount: Int) {
        println("[PaymentGateway.requestPayment]" + " " + listOf(orderId, amount).joinToString(" "))
    }
}

object Notify {
    fun scheduleCleaning(arg0: Any?): Any? {
        println("[Notify.scheduleCleaning]" + " " + listOf(arg0).joinToString(" "))
        return null
    }
    fun callWaiter(arg0: Any?, arg1: Any?): Any? {
        println("[Notify.callWaiter]" + " " + listOf(arg0, arg1).joinToString(" "))
        return null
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

sealed class TableEvent {
    class Occupy : TableEvent()
    class Release : TableEvent()
    class Cleaned : TableEvent()
}
enum class TableState { Free, Occupied, Cleaning }

class Table : XtActive {
    var tableId: UUID = UUID.randomUUID()
    var number: Int = 0
    var seats: Int = 0
    var status: String = "Free"
    val orders: List<Order> get() = Order.instances.filter { it.tableId == tableId }
    var currentState: TableState = TableState.Free
        private set

    init {
        instances.add(this)
        enterFree(null)
        Engine.run()
    }

    fun dispatch(event: TableEvent) {
        Engine.post(this, event, false)
        Engine.run()
    }
    override fun xtDispatch(event: Any) {
        handle(event as TableEvent)
    }

    private fun accepts(e: TableEvent): Boolean = when (currentState) {
        TableState.Free -> e is TableEvent.Occupy
        TableState.Occupied -> e is TableEvent.Release
        TableState.Cleaning -> e is TableEvent.Cleaned
        else -> false
    }

    private fun nextState(e: TableEvent): TableState? = when (currentState) {
        TableState.Free -> when (e) {
            is TableEvent.Occupy -> TableState.Occupied
            else -> null
        }
        TableState.Occupied -> when (e) {
            is TableEvent.Release -> TableState.Cleaning
            else -> null
        }
        TableState.Cleaning -> when (e) {
            is TableEvent.Cleaned -> TableState.Free
            else -> null
        }
        else -> null
    }

    private fun handle(e: TableEvent) {
        val name = e::class.simpleName
        if (!accepts(e)) { println("[Table] " + "event $name diabaikan di state $currentState"); return }
        val next = nextState(e)
        if (next == null) { println("[Table] " + "event $name diterima di $currentState (tanpa tujuan transisi)"); return }
        println("[Table] " + "$currentState --$name--> $next")
        currentState = next
        when (next) {
            TableState.Free -> enterFree(e)
            TableState.Occupied -> enterOccupied(e)
            TableState.Cleaning -> enterCleaning(e)
        }
    }

    private fun enterFree(rcvdEvt: TableEvent?) {
        this.status = "Free"
    }

    private fun enterOccupied(rcvdEvt: TableEvent?) {
        this.status = "Occupied"
    }

    private fun enterCleaning(rcvdEvt: TableEvent?) {
        this.status = "Cleaning"
        Notify.scheduleCleaning(this.number)
    }

    // Menghapus instance dari daftar; referensi yang menunjuk instance ini menjadi menggantung.
    fun delete() {
        instances.remove(this)
    }

    companion object { val instances = mutableListOf<Table>() }
}

sealed class OrderEvent {
    class Submit : OrderEvent()
    class SendToKitchen : OrderEvent()
    class KitchenDone : OrderEvent()
    class Serve : OrderEvent()
    class Cancel : OrderEvent()
    class Pay(val amountPaid: Int) : OrderEvent()
    class PaymentOk : OrderEvent()
    class PaymentShort : OrderEvent()
}
enum class OrderState { Draft, Submitted, InKitchen, Ready, Served, Paying, Paid, Cancelled }

class Order : XtActive {
    var orderId: UUID = UUID.randomUUID()
    var tableId: UUID? = null
    var createdAt: Instant = Instant.EPOCH
    var paidAt: Instant = Instant.EPOCH
    var status: String = "Draft"
    var total: Int = 0
    var amountPaid: Int = 0
    var change: Int = 0
    val table: Table? get() = Table.instances.firstOrNull { it.tableId == tableId }
    val orderItems: List<OrderItem> get() = OrderItem.instances.filter { it.orderId == orderId }
    val kitchenTicket: KitchenTicket? get() = KitchenTicket.instances.firstOrNull { it.orderId == orderId }
    var currentState: OrderState = OrderState.Draft
        private set

    init {
        instances.add(this)
        enterDraft(null)
        Engine.run()
    }

    fun dispatch(event: OrderEvent) {
        Engine.post(this, event, false)
        Engine.run()
    }
    override fun xtDispatch(event: Any) {
        handle(event as OrderEvent)
    }

    private fun accepts(e: OrderEvent): Boolean = when (currentState) {
        OrderState.Draft -> e is OrderEvent.Submit || e is OrderEvent.Cancel
        OrderState.Submitted -> e is OrderEvent.SendToKitchen || e is OrderEvent.Cancel
        OrderState.InKitchen -> e is OrderEvent.KitchenDone || e is OrderEvent.Cancel
        OrderState.Ready -> e is OrderEvent.Serve
        OrderState.Served -> e is OrderEvent.Pay
        OrderState.Paying -> e is OrderEvent.PaymentOk || e is OrderEvent.PaymentShort
        else -> false
    }

    private fun nextState(e: OrderEvent): OrderState? = when (currentState) {
        OrderState.Draft -> when (e) {
            is OrderEvent.Submit -> OrderState.Submitted
            is OrderEvent.Cancel -> OrderState.Cancelled
            else -> null
        }
        OrderState.Submitted -> when (e) {
            is OrderEvent.SendToKitchen -> OrderState.InKitchen
            is OrderEvent.Cancel -> OrderState.Cancelled
            else -> null
        }
        OrderState.InKitchen -> when (e) {
            is OrderEvent.KitchenDone -> OrderState.Ready
            is OrderEvent.Cancel -> OrderState.Cancelled
            else -> null
        }
        OrderState.Ready -> when (e) {
            is OrderEvent.Serve -> OrderState.Served
            else -> null
        }
        OrderState.Served -> when (e) {
            is OrderEvent.Pay -> OrderState.Paying
            else -> null
        }
        OrderState.Paying -> when (e) {
            is OrderEvent.PaymentOk -> OrderState.Paid
            is OrderEvent.PaymentShort -> OrderState.Served
            else -> null
        }
        else -> null
    }

    private fun handle(e: OrderEvent) {
        val name = e::class.simpleName
        if (!accepts(e)) { println("[Order] " + "event $name diabaikan di state $currentState"); return }
        val next = nextState(e)
        if (next == null) { println("[Order] " + "event $name diterima di $currentState (tanpa tujuan transisi)"); return }
        println("[Order] " + "$currentState --$name--> $next")
        currentState = next
        when (next) {
            OrderState.Draft -> enterDraft(e)
            OrderState.Submitted -> enterSubmitted(e)
            OrderState.InKitchen -> enterInKitchen(e)
            OrderState.Ready -> enterReady(e)
            OrderState.Served -> enterServed(e)
            OrderState.Paying -> enterPaying(e)
            OrderState.Paid -> enterPaid(e)
            OrderState.Cancelled -> enterCancelled(e)
        }
    }

    private fun enterDraft(rcvdEvt: OrderEvent?) {
        this.status = "Draft"
        this.createdAt = Instant.now()
        this.total = 0
        LOG.log_info("Order created")
    }

    private fun enterSubmitted(rcvdEvt: OrderEvent?) {
        var lines: List<OrderItem> = emptyList()
        var tbl: Table? = null
        var tkt: KitchenTicket? = null

        this.status = "Submitted"
        lines = this.orderItems.distinct()
        if ((lines.size == 0)) {
            LOG.log_info("Empty order, cancelling")
            Engine.post(this, OrderEvent.Cancel(), true)
        }
        else {
            this.total = this.calculateTotal()
            tbl = this.table
            if ((tbl != null)) {
                Engine.post(tbl!!, TableEvent.Occupy(), false)
            }
            tkt = KitchenTicket().also { /* terdaftar di init */ }
            tkt!!.orderId = this.orderId
            Engine.post(this, OrderEvent.SendToKitchen(), true)
        }
    }

    private fun enterInKitchen(rcvdEvt: OrderEvent?) {
        var tkt: KitchenTicket? = null

        this.status = "InKitchen"
        tkt = this.kitchenTicket
        if ((tkt != null)) {
            Engine.post(tkt!!, KitchenTicketEvent.Accept(), false)
        }
    }

    private fun enterReady(rcvdEvt: OrderEvent?) {
        var tbl: Table? = null

        this.status = "Ready"
        tbl = this.table
        if ((tbl != null)) {
            Notify.callWaiter(tbl!!.number, "Order ready")
        }
    }

    private fun enterServed(rcvdEvt: OrderEvent?) {
        var tkt: KitchenTicket? = null

        this.status = "Served"
        tkt = this.kitchenTicket
        if ((tkt != null)) {
            Engine.post(tkt!!, KitchenTicketEvent.Collected(), false)
        }
    }

    private fun enterPaying(rcvdEvt: OrderEvent?) {
        val rcvd_amountPaid: Int = when (rcvdEvt) {
            is OrderEvent.Pay -> rcvdEvt.amountPaid
            else -> error("rcvd_evt.amountPaid tidak tersedia")
        }

        this.amountPaid = rcvd_amountPaid
        if ((this.amountPaid == this.total)) {
            this.change = 0
            Engine.post(this, OrderEvent.PaymentOk(), true)
        }
        else if ((this.amountPaid > this.total)) {
            this.change = (this.amountPaid - this.total)
            Engine.post(this, OrderEvent.PaymentOk(), true)
        }
        else {
            LOG.log_info("Payment insufficient")
            Engine.post(this, OrderEvent.PaymentShort(), true)
        }
    }

    private fun enterPaid(rcvdEvt: OrderEvent?) {
        var tbl: Table? = null

        this.status = "Paid"
        this.paidAt = Instant.now()
        PaymentGateway.requestPayment(orderId = this.orderId, amount = this.total)
        tbl = this.table
        if ((tbl != null)) {
            Engine.post(tbl!!, TableEvent.Release(), false)
        }
    }

    private fun enterCancelled(rcvdEvt: OrderEvent?) {
        var tkt: KitchenTicket? = null
        var tbl: Table? = null

        this.status = "Cancelled"
        tkt = this.kitchenTicket
        if ((tkt != null)) {
            Engine.post(tkt!!, KitchenTicketEvent.Void(), false)
        }
        tbl = this.table
        if ((tbl != null)) {
            Engine.post(tbl!!, TableEvent.Release(), false)
        }
    }

    fun addItem(menuItemId: UUID, quantity: Int) {
        var item: MenuItem? = null
        var line: OrderItem? = null

        item = MenuItem.instances.firstOrNull { selected -> (selected.menuItemId == menuItemId) }
        if ((item == null)) {
            LOG.log_error("Menu item not found")
            return
        }
        if (item!!.canServe(quantity)) {
            line = OrderItem().also { /* terdaftar di init */ }
            line!!.quantity = quantity
            line!!.subtotal = (item!!.price * quantity)
            line!!.orderId = this.orderId
            line!!.menuItemId = item!!.menuItemId
            this.total = this.calculateTotal()
        }
        else {
            LOG.log_info(("Insufficient stock for ".toString() + item!!.name.toString()))
        }
    }

    fun calculateTotal(): Int {
        var lines: List<OrderItem> = emptyList()
        var sum: Int = 0
        var line: OrderItem? = null

        lines = this.orderItems.distinct()
        sum = 0
        for (line_it in lines) {
            line = line_it
            sum = (sum + line!!.subtotal)
        }
        return sum
        throw IllegalStateException("tidak ada return")
    }

    // Menghapus instance dari daftar; referensi yang menunjuk instance ini menjadi menggantung.
    fun delete() {
        instances.remove(this)
    }

    companion object { val instances = mutableListOf<Order>() }
}

class OrderItem {
    var orderItemId: UUID = UUID.randomUUID()
    var orderId: UUID? = null
    var menuItemId: UUID? = null
    var quantity: Int = 0
    var subtotal: Int = 0
    val order: Order? get() = Order.instances.firstOrNull { it.orderId == orderId }
    val menuItem: MenuItem? get() = MenuItem.instances.firstOrNull { it.menuItemId == menuItemId }
    init {
        instances.add(this)
    }

    // Menghapus instance dari daftar; referensi yang menunjuk instance ini menjadi menggantung.
    fun delete() {
        instances.remove(this)
    }

    companion object { val instances = mutableListOf<OrderItem>() }
}

class MenuItem {
    var menuItemId: UUID = UUID.randomUUID()
    var name: String = ""
    var price: Int = 0
    var stockPortions: Int = 0
    var isActive: Boolean = true
    val orderItems: List<OrderItem> get() = OrderItem.instances.filter { it.menuItemId == menuItemId }
    init {
        instances.add(this)
    }

    fun canServe(portions: Int): Boolean {
        return (this.isActive && (this.stockPortions >= portions))
        throw IllegalStateException("tidak ada return")
    }

    fun reduceStock(portions: Int) {
        this.stockPortions = (this.stockPortions - portions)
    }

    // Menghapus instance dari daftar; referensi yang menunjuk instance ini menjadi menggantung.
    fun delete() {
        instances.remove(this)
    }

    companion object { val instances = mutableListOf<MenuItem>() }
}

sealed class KitchenTicketEvent {
    class Accept : KitchenTicketEvent()
    class Done : KitchenTicketEvent()
    class Collected : KitchenTicketEvent()
    class Void : KitchenTicketEvent()
}
enum class KitchenTicketState { Queued, Preparing, Ready, Completed, Voided }

class KitchenTicket : XtActive {
    var ticketId: UUID = UUID.randomUUID()
    var orderId: UUID? = null
    var status: String = "Queued"
    var queuedAt: Instant = Instant.EPOCH
    var startedAt: Instant = Instant.EPOCH
    var readyAt: Instant = Instant.EPOCH
    val order: Order? get() = Order.instances.firstOrNull { it.orderId == orderId }
    var currentState: KitchenTicketState = KitchenTicketState.Queued
        private set

    init {
        instances.add(this)
        enterQueued(null)
        Engine.run()
    }

    fun dispatch(event: KitchenTicketEvent) {
        Engine.post(this, event, false)
        Engine.run()
    }
    override fun xtDispatch(event: Any) {
        handle(event as KitchenTicketEvent)
    }

    private fun accepts(e: KitchenTicketEvent): Boolean = when (currentState) {
        KitchenTicketState.Queued -> e is KitchenTicketEvent.Accept || e is KitchenTicketEvent.Void
        KitchenTicketState.Preparing -> e is KitchenTicketEvent.Done || e is KitchenTicketEvent.Void
        KitchenTicketState.Ready -> e is KitchenTicketEvent.Collected || e is KitchenTicketEvent.Void
        else -> false
    }

    private fun nextState(e: KitchenTicketEvent): KitchenTicketState? = when (currentState) {
        KitchenTicketState.Queued -> when (e) {
            is KitchenTicketEvent.Accept -> KitchenTicketState.Preparing
            is KitchenTicketEvent.Void -> KitchenTicketState.Voided
            else -> null
        }
        KitchenTicketState.Preparing -> when (e) {
            is KitchenTicketEvent.Done -> KitchenTicketState.Ready
            is KitchenTicketEvent.Void -> KitchenTicketState.Voided
            else -> null
        }
        KitchenTicketState.Ready -> when (e) {
            is KitchenTicketEvent.Collected -> KitchenTicketState.Completed
            is KitchenTicketEvent.Void -> KitchenTicketState.Voided
            else -> null
        }
        else -> null
    }

    private fun handle(e: KitchenTicketEvent) {
        val name = e::class.simpleName
        if (!accepts(e)) { println("[KitchenTicket] " + "event $name diabaikan di state $currentState"); return }
        val next = nextState(e)
        if (next == null) { println("[KitchenTicket] " + "event $name diterima di $currentState (tanpa tujuan transisi)"); return }
        println("[KitchenTicket] " + "$currentState --$name--> $next")
        currentState = next
        when (next) {
            KitchenTicketState.Queued -> enterQueued(e)
            KitchenTicketState.Preparing -> enterPreparing(e)
            KitchenTicketState.Ready -> enterReady(e)
            KitchenTicketState.Completed -> enterCompleted(e)
            KitchenTicketState.Voided -> enterVoided(e)
        }
    }

    private fun enterQueued(rcvdEvt: KitchenTicketEvent?) {
        this.status = "Queued"
        this.queuedAt = Instant.now()
    }

    private fun enterPreparing(rcvdEvt: KitchenTicketEvent?) {
        var tbl: Table? = null
        var lines: List<OrderItem> = emptyList()
        var line: OrderItem? = null
        var item: MenuItem? = null

        this.status = "Preparing"
        this.startedAt = Instant.now()
        tbl = this.order?.table
        if ((tbl != null)) {
            KitchenPrinter.printTicket(ticketId = this.ticketId, tableNumber = tbl!!.number)
        }
        lines = this.order?.orderItems.orEmpty().distinct()
        for (line_it in lines) {
            line = line_it
            item = line!!.menuItem
            if ((item != null)) {
                item!!.reduceStock(portions = line!!.quantity)
            }
        }
        Engine.post(this, KitchenTicketEvent.Done(), true)
    }

    private fun enterReady(rcvdEvt: KitchenTicketEvent?) {
        var ord: Order? = null

        this.status = "Ready"
        this.readyAt = Instant.now()
        ord = this.order
        if ((ord != null)) {
            Engine.post(ord!!, OrderEvent.KitchenDone(), false)
        }
    }

    private fun enterCompleted(rcvdEvt: KitchenTicketEvent?) {
        this.status = "Completed"
    }

    private fun enterVoided(rcvdEvt: KitchenTicketEvent?) {
        this.status = "Voided"
    }

    // Menghapus instance dari daftar; referensi yang menunjuk instance ini menjadi menggantung.
    fun delete() {
        instances.remove(this)
    }

    companion object { val instances = mutableListOf<KitchenTicket>() }
}

fun main() {
    val t1 = Table()
    t1.number = 5
    t1.seats = 4
    val t2 = Table()
    t2.number = 6
    t2.seats = 2
    val m1 = MenuItem()
    m1.name = "Latte"
    m1.price = 28000
    m1.stockPortions = 10
    m1.isActive = true
    val m2 = MenuItem()
    m2.name = "Croissant"
    m2.price = 22000
    m2.stockPortions = 1
    m2.isActive = true
    val o1 = Order()
    o1.tableId = t1.tableId
    val l1 = OrderItem()
    l1.quantity = 2
    l1.subtotal = 56000
    l1.orderId = o1.orderId
    l1.menuItemId = m1.menuItemId
    val l2 = OrderItem()
    l2.quantity = 1
    l2.subtotal = 22000
    l2.orderId = o1.orderId
    l2.menuItemId = m2.menuItemId
    println("--- Skenario 1: pesanan 2 Latte + 1 Croissant dikirim ke dapur sampai siap ---")
    Engine.post(o1, OrderEvent.Submit(), false)
    Engine.run()
    println("--- Pesanan disajikan ---")
    Engine.post(o1, OrderEvent.Serve(), false)
    Engine.run()
    println("--- Pembayaran kurang (50000 < 78000) ---")
    Engine.post(o1, OrderEvent.Pay(amountPaid = 50000), false)
    Engine.run()
    println("--- Pembayaran cukup (100000), kembalian 22000 ---")
    Engine.post(o1, OrderEvent.Pay(amountPaid = 100000), false)
    Engine.run()
    println("--- Meja dibersihkan ---")
    Engine.post(t1, TableEvent.Cleaned(), false)
    Engine.run()
    println("--- Skenario 2: pesanan kosong otomatis dibatalkan ---")
    val o2 = Order()
    o2.tableId = t2.tableId
    Engine.post(o2, OrderEvent.Submit(), false)
    Engine.run()
}
