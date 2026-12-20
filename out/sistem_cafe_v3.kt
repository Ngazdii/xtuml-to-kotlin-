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
    fun requestPayment(orderId: UUID, amount: Double, method: PaymentMethod) {
        println("[PaymentGateway.requestPayment]" + " " + listOf(orderId, amount, method).joinToString(" "))
    }
}

object Logger {
    fun LogInfo(message: String) {
        println("[Logger.LogInfo]" + " " + listOf(message).joinToString(" "))
    }
    fun LogFailure(message: String) {
        println("[Logger.LogFailure]" + " " + listOf(message).joinToString(" "))
    }
}

object Time {
    fun current_clock(): Instant {
        println("[Time.current_clock]")
        return Instant.EPOCH
    }
}

object Notifier {
    fun scheduleCleaning(tableNumber: Int) {
        println("[Notifier.scheduleCleaning]" + " " + listOf(tableNumber).joinToString(" "))
    }
    fun callWaiter(tableNumber: Int, message: String) {
        println("[Notifier.callWaiter]" + " " + listOf(tableNumber, message).joinToString(" "))
    }
}

enum class TableStatus { Free, Occupied, Cleaning }

enum class OrderStatus { Draft, Submitted, InKitchen, Ready, Served, Paying, Paid, Cancelled }

enum class TicketStatus { Queued, Preparing, Ready, Completed, Voided }

enum class BeverageCategory { Coffee, NonCoffee }

enum class PaymentMethod { Cash, Qris, Card }

enum class FoodCategory { Snack, Dessert }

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
    var status: TableStatus = TableStatus.Free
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
        var busy: Boolean = false

        this.status = TableStatus.Free
        busy = this.hasActiveOrders()
        if (busy) {
            Engine.post(this, TableEvent.Occupy(), true)
        }
    }

    private fun enterOccupied(rcvdEvt: TableEvent?) {
        this.status = TableStatus.Occupied
    }

    private fun enterCleaning(rcvdEvt: TableEvent?) {
        this.status = TableStatus.Cleaning
        Notifier.scheduleCleaning(tableNumber = this.number)
    }

    fun hasActiveOrders(): Boolean {
        var orders: List<Order> = emptyList()
        var ord: Order? = null

        orders = this.orders.distinct()
        for (ord_it in orders) {
            ord = ord_it
            if ((ord!!.status != OrderStatus.Draft)) {
                if ((ord!!.status != OrderStatus.Paid)) {
                    if ((ord!!.status != OrderStatus.Cancelled)) {
                        return true
                    }
                }
            }
        }
        return false
        throw IllegalStateException("tidak ada return")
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
    class Pay(val amountPaid: Double, val method: PaymentMethod) : OrderEvent()
    class PaymentOk : OrderEvent()
    class PaymentShort : OrderEvent()
}
enum class OrderState { Draft, Submitted, InKitchen, Ready, Served, Paying, Paid, Cancelled }

class Order : XtActive {
    var orderId: UUID = UUID.randomUUID()
    var tableId: UUID? = null
    var submittedAt: Instant = Instant.EPOCH
    var paidAt: Instant = Instant.EPOCH
    var status: OrderStatus = OrderStatus.Draft
    var paymentMethod: PaymentMethod = PaymentMethod.Cash
    var total: Double = 0.0
    var amountPaid: Double = 0.0
    var change: Double = 0.0
    val table: Table? get() = Table.instances.firstOrNull { it.tableId == tableId }
    val kitchenTicket: KitchenTicket? get() = KitchenTicket.instances.firstOrNull { it.orderId == orderId }
    val orderItems: List<OrderItem> get() = OrderItem.instances.filter { it.orderId == orderId }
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
        this.status = OrderStatus.Draft
    }

    private fun enterSubmitted(rcvdEvt: OrderEvent?) {
        var lines: List<OrderItem> = emptyList()
        var tbl: Table? = null
        var tkt: KitchenTicket? = null

        this.status = OrderStatus.Submitted
        this.submittedAt = Time.current_clock()
        this.total = this.calculateTotal()
        lines = this.orderItems.distinct()
        if (((lines.size == 0) || (this.total <= 0.0))) {
            Logger.LogInfo(message = "Empty order, cancelling")
            Engine.post(this, OrderEvent.Cancel(), true)
        }
        else {
            tbl = this.table
            if ((tbl != null)) {
                Engine.post(tbl!!, TableEvent.Occupy(), false)
            }
            tkt = KitchenTicket().also { /* terdaftar di init */ }
            tkt!!.orderId = this.orderId
            tkt!!.queuedAt = Time.current_clock()
            Engine.post(this, OrderEvent.SendToKitchen(), true)
        }
    }

    private fun enterInKitchen(rcvdEvt: OrderEvent?) {
        var tkt: KitchenTicket? = null

        this.status = OrderStatus.InKitchen
        tkt = this.kitchenTicket
        if ((tkt != null)) {
            Engine.post(tkt!!, KitchenTicketEvent.Accept(), false)
        }
    }

    private fun enterReady(rcvdEvt: OrderEvent?) {
        var tbl: Table? = null

        this.status = OrderStatus.Ready
        tbl = this.table
        if ((tbl != null)) {
            if ((tbl!!.status != TableStatus.Cleaning)) {
                Notifier.callWaiter(tableNumber = tbl!!.number, message = "Order ready")
            }
        }
    }

    private fun enterServed(rcvdEvt: OrderEvent?) {
        var tkt: KitchenTicket? = null

        this.status = OrderStatus.Served
        tkt = this.kitchenTicket
        if ((tkt != null)) {
            if ((tkt!!.status == TicketStatus.Ready)) {
                Engine.post(tkt!!, KitchenTicketEvent.Collected(), false)
            }
        }
    }

    private fun enterPaying(rcvdEvt: OrderEvent?) {
        val rcvd_amountPaid: Double = when (rcvdEvt) {
            is OrderEvent.Pay -> rcvdEvt.amountPaid
            else -> error("rcvd_evt.amountPaid tidak tersedia")
        }
        val rcvd_method: PaymentMethod = when (rcvdEvt) {
            is OrderEvent.Pay -> rcvdEvt.method
            else -> error("rcvd_evt.method tidak tersedia")
        }

        this.status = OrderStatus.Paying
        this.amountPaid = rcvd_amountPaid
        this.paymentMethod = rcvd_method
        if ((this.amountPaid >= this.total)) {
            if ((this.paymentMethod != PaymentMethod.Cash)) {
                PaymentGateway.requestPayment(orderId = this.orderId, amount = this.total, method = this.paymentMethod)
            }
            this.change = (this.amountPaid - this.total)
            Engine.post(this, OrderEvent.PaymentOk(), true)
        }
        else {
            this.change = 0.0
            Logger.LogInfo(message = "Payment insufficient")
            Engine.post(this, OrderEvent.PaymentShort(), true)
        }
    }

    private fun enterPaid(rcvdEvt: OrderEvent?) {
        var tbl: Table? = null
        var busy: Boolean = false

        this.status = OrderStatus.Paid
        this.paidAt = Time.current_clock()
        tbl = this.table
        if ((tbl != null)) {
            busy = tbl!!.hasActiveOrders()
            if (!(busy)) {
                Engine.post(tbl!!, TableEvent.Release(), false)
            }
        }
    }

    private fun enterCancelled(rcvdEvt: OrderEvent?) {
        var tkt: KitchenTicket? = null
        var tbl: Table? = null
        var busy: Boolean = false

        this.status = OrderStatus.Cancelled
        this.releaseStock()
        tkt = this.kitchenTicket
        if ((tkt != null)) {
            Engine.post(tkt!!, KitchenTicketEvent.Void(), false)
        }
        tbl = this.table
        if ((tbl != null)) {
            busy = tbl!!.hasActiveOrders()
            if (!(busy)) {
                Engine.post(tbl!!, TableEvent.Release(), false)
            }
        }
    }

    fun addItem(menuItemId: UUID, quantity: Int) {
        var item: MenuItem? = null
        var ok: Boolean = false
        var line: OrderItem? = null

        if ((this.status != OrderStatus.Draft)) {
            Logger.LogInfo(message = "Items can only be added while the order is Draft")
            return
        }
        if ((quantity <= 0)) {
            Logger.LogFailure(message = "Quantity must be positive")
            return
        }
        item = MenuItem.instances.firstOrNull { selected -> (selected.menuItemId == menuItemId) }
        if ((item == null)) {
            Logger.LogFailure(message = "Menu item not found")
            return
        }
        ok = item!!.canServe(portions = quantity)
        if (!(ok)) {
            Logger.LogInfo(message = ("Insufficient stock for ".toString() + item!!.name.toString()))
            return
        }
        line = this.orderItems.firstOrNull { selected -> (selected.menuItemId == menuItemId) }
        if ((line == null)) {
            line = OrderItem().also { /* terdaftar di init */ }
            line!!.orderId = this.orderId
            line!!.menuItemId = item!!.menuItemId
            line!!.quantity = quantity
        }
        else {
            line!!.quantity = (line!!.quantity + quantity)
        }
        line!!.subtotal = (item!!.price * line!!.quantity.toDouble())
        item!!.reduceStock(portions = quantity)
        if ((item!!.stockPortions <= 0)) {
            item!!.markUnavailable()
        }
        this.total = this.calculateTotal()
    }

    fun removeItem(menuItemId: UUID) {
        var line: OrderItem? = null
        var item: MenuItem? = null

        if ((this.status != OrderStatus.Draft)) {
            Logger.LogInfo(message = "Items can only be removed while the order is Draft")
            return
        }
        line = this.orderItems.firstOrNull { selected -> (selected.menuItemId == menuItemId) }
        if ((line == null)) {
            return
        }
        item = line!!.menuItem
        if ((item != null)) {
            item!!.restock(portions = line!!.quantity)
            line!!.orderId = null
            line!!.menuItemId = null
        }
        line!!.delete()
        this.total = this.calculateTotal()
    }

    fun calculateTotal(): Double {
        var lines: List<OrderItem> = emptyList()
        var sum: Double = 0.0
        var line: OrderItem? = null

        lines = this.orderItems.distinct()
        sum = 0.0
        for (line_it in lines) {
            line = line_it
            sum = (sum + line!!.subtotal)
        }
        return sum
        throw IllegalStateException("tidak ada return")
    }

    fun releaseStock() {
        var lines: List<OrderItem> = emptyList()
        var line: OrderItem? = null
        var item: MenuItem? = null

        lines = this.orderItems.distinct()
        for (line_it in lines) {
            line = line_it
            item = line!!.menuItem
            if ((item != null)) {
                item!!.restock(portions = line!!.quantity)
            }
        }
    }

    // Menghapus instance dari daftar; referensi yang menunjuk instance ini menjadi menggantung.
    fun delete() {
        instances.remove(this)
    }

    companion object { val instances = mutableListOf<Order>() }
}

class OrderItem {
    var orderId: UUID? = null
    var menuItemId: UUID? = null
    var quantity: Int = 0
    var subtotal: Double = 0.0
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
    var price: Double = 0.0
    var stockPortions: Int = 0
    var isActive: Boolean = true
    val orderItems: List<OrderItem> get() = OrderItem.instances.filter { it.menuItemId == menuItemId }
    val foods: List<Food> get() = Food.instances.filter { it.menuItemId == menuItemId }
    val beverages: List<Beverage> get() = Beverage.instances.filter { it.menuItemId == menuItemId }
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

    fun restock(portions: Int) {
        this.stockPortions = (this.stockPortions + portions)
        this.isActive = true
    }

    fun markUnavailable() {
        this.isActive = false
    }

    // Menghapus instance dari daftar; referensi yang menunjuk instance ini menjadi menggantung.
    fun delete() {
        instances.remove(this)
    }

    companion object { val instances = mutableListOf<MenuItem>() }
}

class Food {
    var menuItemId: UUID? = null
    var category: FoodCategory = FoodCategory.Snack
    var isVegetarian: Boolean = false
    var calories: Int = 0
    val menuItem: MenuItem? get() = MenuItem.instances.firstOrNull { it.menuItemId == menuItemId }
    init {
        instances.add(this)
    }

    // Menghapus instance dari daftar; referensi yang menunjuk instance ini menjadi menggantung.
    fun delete() {
        instances.remove(this)
    }

    companion object { val instances = mutableListOf<Food>() }
}

class Beverage {
    var menuItemId: UUID? = null
    var category: BeverageCategory = BeverageCategory.Coffee
    var volumeMl: Int = 0
    var isCold: Boolean = false
    val menuItem: MenuItem? get() = MenuItem.instances.firstOrNull { it.menuItemId == menuItemId }
    init {
        instances.add(this)
    }

    // Menghapus instance dari daftar; referensi yang menunjuk instance ini menjadi menggantung.
    fun delete() {
        instances.remove(this)
    }

    companion object { val instances = mutableListOf<Beverage>() }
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
    var status: TicketStatus = TicketStatus.Queued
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
        this.status = TicketStatus.Queued
    }

    private fun enterPreparing(rcvdEvt: KitchenTicketEvent?) {
        var tbl: Table? = null

        this.status = TicketStatus.Preparing
        this.startedAt = Time.current_clock()
        tbl = this.order?.table
        if ((tbl != null)) {
            KitchenPrinter.printTicket(ticketId = this.ticketId, tableNumber = tbl!!.number)
        }
        Engine.post(this, KitchenTicketEvent.Done(), true)
    }

    private fun enterReady(rcvdEvt: KitchenTicketEvent?) {
        var ord: Order? = null

        this.status = TicketStatus.Ready
        this.readyAt = Time.current_clock()
        ord = this.order
        if ((ord != null)) {
            Engine.post(ord!!, OrderEvent.KitchenDone(), false)
        }
    }

    private fun enterCompleted(rcvdEvt: KitchenTicketEvent?) {
        this.status = TicketStatus.Completed
    }

    private fun enterVoided(rcvdEvt: KitchenTicketEvent?) {
        this.status = TicketStatus.Voided
        Logger.LogInfo(message = "Ticket voided")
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
    m1.price = 28000.0
    m1.stockPortions = 10
    m1.isActive = true
    val b1 = Beverage()
    b1.category = BeverageCategory.Coffee
    b1.volumeMl = 250
    b1.isCold = false
    b1.menuItemId = m1.menuItemId
    val m2 = MenuItem()
    m2.name = "Croissant"
    m2.price = 22000.0
    m2.stockPortions = 1
    m2.isActive = true
    val f1 = Food()
    f1.category = FoodCategory.Snack
    f1.isVegetarian = true
    f1.calories = 310
    f1.menuItemId = m2.menuItemId
    println("--- Skenario 1: 2 Latte + 1 Croissant lewat addItem, stok Croissant habis, bayar kurang lalu cukup ---")
    val o1 = Order()
    o1.tableId = t1.tableId
    o1.addItem(menuItemId = m1.menuItemId, quantity = 2)
    o1.addItem(menuItemId = m2.menuItemId, quantity = 1)
    println("--- Croissant tinggal 0: addItem kedua harus ditolak (Insufficient stock), total tetap 78000 ---")
    o1.addItem(menuItemId = m2.menuItemId, quantity = 1)
    Engine.post(o1, OrderEvent.Submit(), false)
    Engine.run()
    println("--- Pesanan disajikan ---")
    Engine.post(o1, OrderEvent.Serve(), false)
    Engine.run()
    println("--- Pembayaran kurang (50000 < 78000): kembali ke Served, tiket tidak dikirimi Collected lagi ---")
    Engine.post(o1, OrderEvent.Pay(amountPaid = 50000.0, method = PaymentMethod.Cash), false)
    Engine.run()
    println("--- Pembayaran cukup (100000, QRIS), kembalian 22000 ---")
    Engine.post(o1, OrderEvent.Pay(amountPaid = 100000.0, method = PaymentMethod.Qris), false)
    Engine.run()
    println("--- Meja t1 dibersihkan ---")
    Engine.post(t1, TableEvent.Cleaned(), false)
    Engine.run()
    println("--- Skenario 2: pesanan kosong otomatis dibatalkan; meja t2 tetap Free (Release diabaikan) ---")
    val o2 = Order()
    o2.tableId = t2.tableId
    Engine.post(o2, OrderEvent.Submit(), false)
    Engine.run()
    println("--- Skenario 3: gabung item duplikat, removeItem mengembalikan stok, cancel di Draft ---")
    val o3 = Order()
    o3.tableId = t2.tableId
    o3.addItem(menuItemId = m1.menuItemId, quantity = 3)
    o3.addItem(menuItemId = m1.menuItemId, quantity = 2)
    println("--- Baris Latte digabung jadi quantity 5, stok Latte 8 -> 3 ---")
    o3.removeItem(menuItemId = m1.menuItemId)
    println("--- Stok Latte kembali 8, total 0 ---")
    o3.addItem(menuItemId = m1.menuItemId, quantity = 1)
    Engine.post(o3, OrderEvent.Cancel(), false)
    Engine.run()
    println("--- Cancel di Draft: stok dikembalikan (Latte 8), Release ke t2 diabaikan ---")
}
