// point_of_sale_system — hasil generate xtUML -> Kotlin.
// JANGAN DIEDIT: berkas ini dihasilkan otomatis oleh compiler.

import java.time.Duration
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

object LOG {
    fun log_info(arg0: Any?): Any? {
        println("[LOG.log_info]" + " " + listOf(arg0).joinToString(" "))
        return null
    }
}

object Display {
    fun showTotal(arg0: Any?): Any? {
        println("[Display.showTotal]" + " " + listOf(arg0).joinToString(" "))
        return null
    }
}

object Receipt {
    fun print(arg0: Any?): Any? {
        println("[Receipt.print]" + " " + listOf(arg0).joinToString(" "))
        return null
    }
}

object Notification {
    fun sendToSupplier(arg0: Any?, arg1: Any?): Any? {
        println("[Notification.sendToSupplier]" + " " + listOf(arg0, arg1).joinToString(" "))
        return null
    }
}

sealed class CashierEvent {
    class StartShift : CashierEvent()
    class CreateTransaction : CashierEvent()
    class EndShift : CashierEvent()
}
enum class CashierState { Idle, OnDuty }

class Cashier : XtActive {
    var id: UUID = UUID.randomUUID()
    var userId: UUID? = null
    var cashierName: String = ""
    val transactions: List<Transaction> get() = Transaction.instances.filter { it.cashierId == id }
    val user: User? get() = User.instances.firstOrNull { it.userId == userId }
    var currentState: CashierState = CashierState.Idle
        private set

    init {
        instances.add(this)
        enterIdle(null)
        Engine.run()
    }

    fun dispatch(event: CashierEvent) {
        Engine.post(this, event, false)
        Engine.run()
    }
    override fun xtDispatch(event: Any) {
        handle(event as CashierEvent)
    }

    private fun accepts(e: CashierEvent): Boolean = when (currentState) {
        CashierState.Idle -> e is CashierEvent.StartShift
        CashierState.OnDuty -> e is CashierEvent.CreateTransaction || e is CashierEvent.EndShift
        else -> false
    }

    private fun nextState(e: CashierEvent): CashierState? = when (currentState) {
        else -> null
    }

    private fun handle(e: CashierEvent) {
        val name = e::class.simpleName
        if (!accepts(e)) { println("[Cashier] " + "event $name diabaikan di state $currentState"); return }
        val next = nextState(e)
        if (next == null) { println("[Cashier] " + "event $name diterima di $currentState (tanpa tujuan transisi)"); return }
        println("[Cashier] " + "$currentState --$name--> $next")
        currentState = next
        when (next) {
            CashierState.Idle -> enterIdle(e)
            CashierState.OnDuty -> enterOnDuty(e)
        }
    }

    private fun enterIdle(rcvdEvt: CashierEvent?) {
    }

    private fun enterOnDuty(rcvdEvt: CashierEvent?) {
    }

    fun createTransaction() { dispatch(CashierEvent.CreateTransaction()) }

    // Menghapus instance dari daftar; referensi yang menunjuk instance ini menjadi menggantung.
    fun delete() {
        instances.remove(this)
    }

    companion object { val instances = mutableListOf<Cashier>() }
}

sealed class TransactionEvent {
    class AddItem(val productId: UUID, val quantity: Int) : TransactionEvent()
    class RemoveItem(val itemId: UUID) : TransactionEvent()
    class Finalize(val payment: Int) : TransactionEvent()
    class Cancel : TransactionEvent()
    class PaymentReceived : TransactionEvent()
    class TransactionCreated : TransactionEvent()
    class ItemAdded : TransactionEvent()
    class ItemRemoved : TransactionEvent()
    class TransactionCompleted : TransactionEvent()
    class TransactionCancelled : TransactionEvent()
}
enum class TransactionState { Open, InProgress, AwaitingPayment, Completed, Cancelled }

class Transaction : XtActive {
    var id: UUID = UUID.randomUUID()
    var cashierId: UUID? = null
    var receiptNumber: String = ""
    var amountPaid: Int = 0
    var change: Int = 0
    var status: String = "Open"
    var createdAt: Instant = Instant.EPOCH
    val cashier: Cashier? get() = Cashier.instances.firstOrNull { it.id == cashierId }
    val transactionItems: List<TransactionItem> get() = TransactionItem.instances.filter { it.transactionId == id }
    var currentState: TransactionState = TransactionState.Open
        private set

    init {
        instances.add(this)
        enterOpen(null)
        Engine.run()
    }

    fun dispatch(event: TransactionEvent) {
        Engine.post(this, event, false)
        Engine.run()
    }
    override fun xtDispatch(event: Any) {
        handle(event as TransactionEvent)
    }

    private fun accepts(e: TransactionEvent): Boolean = when (currentState) {
        TransactionState.Open -> e is TransactionEvent.AddItem || e is TransactionEvent.RemoveItem || e is TransactionEvent.Finalize || e is TransactionEvent.Cancel
        TransactionState.InProgress -> e is TransactionEvent.AddItem || e is TransactionEvent.RemoveItem || e is TransactionEvent.Finalize || e is TransactionEvent.Cancel
        TransactionState.AwaitingPayment -> e is TransactionEvent.PaymentReceived || e is TransactionEvent.Cancel
        else -> false
    }

    private fun nextState(e: TransactionEvent): TransactionState? = when (currentState) {
        else -> null
    }

    private fun handle(e: TransactionEvent) {
        val name = e::class.simpleName
        if (!accepts(e)) { println("[Transaction] " + "event $name diabaikan di state $currentState"); return }
        val next = nextState(e)
        if (next == null) { println("[Transaction] " + "event $name diterima di $currentState (tanpa tujuan transisi)"); return }
        println("[Transaction] " + "$currentState --$name--> $next")
        currentState = next
        when (next) {
            TransactionState.Open -> enterOpen(e)
            TransactionState.InProgress -> enterInProgress(e)
            TransactionState.AwaitingPayment -> enterAwaitingPayment(e)
            TransactionState.Completed -> enterCompleted(e)
            TransactionState.Cancelled -> enterCancelled(e)
        }
    }

    private fun enterOpen(rcvdEvt: TransactionEvent?) {
        this.status = "Open"
        this.createdAt = Instant.now()
        LOG.log_info(("Transaction created: ".toString() + this.receiptNumber.toString()))
    }

    private fun enterInProgress(rcvdEvt: TransactionEvent?) {
        this.status = "InProgress"
    }

    private fun enterAwaitingPayment(rcvdEvt: TransactionEvent?) {
        var total: Int = 0

        this.status = "AwaitingPayment"
        total = this.calculateTotal()
        Display.showTotal(total)
    }

    private fun enterCompleted(rcvdEvt: TransactionEvent?) {
        this.status = "Completed"
        this.change = (this.amountPaid - this.calculateTotal())
        Receipt.print(this.receiptNumber)
        LOG.log_info(("Transaction completed: ".toString() + this.receiptNumber.toString()))
    }

    private fun enterCancelled(rcvdEvt: TransactionEvent?) {
        var items: List<TransactionItem> = emptyList()
        var item: TransactionItem? = null
        var product: Product? = null

        this.status = "Cancelled"
        items = TransactionItem.instances.filter { selected -> (selected.transactionId == this.id) }
        for (item_it in items) {
            item = item_it
            product = item!!.product
            product!!.stock = (product!!.stock + item!!.amount)
            item!!.delete()
        }
        LOG.log_info(("Transaction cancelled: ".toString() + this.receiptNumber.toString()))
    }

    fun addItem(productId: UUID, quantity: Int) { dispatch(TransactionEvent.AddItem(productId, quantity)) }

    fun removeItem(itemId: UUID) { dispatch(TransactionEvent.RemoveItem(itemId)) }

    fun calculateTotal(): Int { TODO("Transaction.calculateTotal: body tidak ada di model") }

    fun finalize(payment: Int) { dispatch(TransactionEvent.Finalize(payment)) }

    fun cancel() { dispatch(TransactionEvent.Cancel()) }

    // Menghapus instance dari daftar; referensi yang menunjuk instance ini menjadi menggantung.
    fun delete() {
        instances.remove(this)
    }

    companion object { val instances = mutableListOf<Transaction>() }
}

class TransactionItem {
    var id: UUID = UUID.randomUUID()
    var transactionId: UUID? = null
    var productId: UUID? = null
    var priceAtSale: Int = 0
    var amount: Int = 0
    val transaction: Transaction? get() = Transaction.instances.firstOrNull { it.id == transactionId }
    val product: Product? get() = Product.instances.firstOrNull { it.id == productId }
    init {
        instances.add(this)
    }

    fun getSubtotal(): Int { TODO("TransactionItem.getSubtotal: body tidak ada di model") }

    // Menghapus instance dari daftar; referensi yang menunjuk instance ini menjadi menggantung.
    fun delete() {
        instances.remove(this)
    }

    companion object { val instances = mutableListOf<TransactionItem>() }
}

sealed class ProductEvent {
    class StockDepleted : ProductEvent()
    class StockReplenished : ProductEvent()
}
enum class ProductState { Available, OutOfStock }

class Product : XtActive {
    var id: UUID = UUID.randomUUID()
    var productName: String = ""
    var price: Int = 0
    var stock: Int = 0
    val transactionItems: List<TransactionItem> get() = TransactionItem.instances.filter { it.productId == id }
    var currentState: ProductState = ProductState.Available
        private set

    init {
        instances.add(this)
        enterAvailable(null)
        Engine.run()
    }

    fun dispatch(event: ProductEvent) {
        Engine.post(this, event, false)
        Engine.run()
    }
    override fun xtDispatch(event: Any) {
        handle(event as ProductEvent)
    }

    private fun accepts(e: ProductEvent): Boolean = when (currentState) {
        ProductState.Available -> e is ProductEvent.StockDepleted
        ProductState.OutOfStock -> e is ProductEvent.StockReplenished
        else -> false
    }

    private fun nextState(e: ProductEvent): ProductState? = when (currentState) {
        else -> null
    }

    private fun handle(e: ProductEvent) {
        val name = e::class.simpleName
        if (!accepts(e)) { println("[Product] " + "event $name diabaikan di state $currentState"); return }
        val next = nextState(e)
        if (next == null) { println("[Product] " + "event $name diterima di $currentState (tanpa tujuan transisi)"); return }
        println("[Product] " + "$currentState --$name--> $next")
        currentState = next
        when (next) {
            ProductState.Available -> enterAvailable(e)
            ProductState.OutOfStock -> enterOutOfStock(e)
        }
    }

    private fun enterAvailable(rcvdEvt: ProductEvent?) {
    }

    private fun enterOutOfStock(rcvdEvt: ProductEvent?) {
        LOG.log_info(("Product out of stock: ".toString() + this.productName.toString()))
    }

    fun updateStock(quantity: Int) { println("[Product.updateStock] dipanggil (body tidak ada di model)") }

    fun getStock_op(): Int { TODO("Product.getStock: body tidak ada di model") }

    // Menghapus instance dari daftar; referensi yang menunjuk instance ini menjadi menggantung.
    fun delete() {
        instances.remove(this)
    }

    companion object { val instances = mutableListOf<Product>() }
}

sealed class UserEvent {
    class Deactivate : UserEvent()
    class Activate : UserEvent()
}
enum class UserState { Active, Inactive }

class User : XtActive {
    var userId: UUID = UUID.randomUUID()
    var username: String = ""
    var passwordHash: String = ""
    var roleId: UUID? = null
    val role: Role? get() = Role.instances.firstOrNull { it.id == roleId }
    val sessions: List<Session> get() = Session.instances.filter { it.userId == userId }
    val cashier: Cashier? get() = Cashier.instances.firstOrNull { it.userId == userId }
    var currentState: UserState = UserState.Active
        private set

    init {
        instances.add(this)
        enterActive(null)
        Engine.run()
    }

    fun dispatch(event: UserEvent) {
        Engine.post(this, event, false)
        Engine.run()
    }
    override fun xtDispatch(event: Any) {
        handle(event as UserEvent)
    }

    private fun accepts(e: UserEvent): Boolean = when (currentState) {
        UserState.Active -> e is UserEvent.Deactivate
        UserState.Inactive -> e is UserEvent.Activate
        else -> false
    }

    private fun nextState(e: UserEvent): UserState? = when (currentState) {
        else -> null
    }

    private fun handle(e: UserEvent) {
        val name = e::class.simpleName
        if (!accepts(e)) { println("[User] " + "event $name diabaikan di state $currentState"); return }
        val next = nextState(e)
        if (next == null) { println("[User] " + "event $name diterima di $currentState (tanpa tujuan transisi)"); return }
        println("[User] " + "$currentState --$name--> $next")
        currentState = next
        when (next) {
            UserState.Active -> enterActive(e)
            UserState.Inactive -> enterInactive(e)
        }
    }

    private fun enterActive(rcvdEvt: UserEvent?) {
    }

    private fun enterInactive(rcvdEvt: UserEvent?) {
    }

    fun changePassword(oldPassword: String, newPassword: String) { println("[User.changePassword] dipanggil (body tidak ada di model)") }

    fun hasPermission(permissionName: String): Boolean { TODO("User.hasPermission: body tidak ada di model") }

    // Menghapus instance dari daftar; referensi yang menunjuk instance ini menjadi menggantung.
    fun delete() {
        instances.remove(this)
    }

    companion object { val instances = mutableListOf<User>() }
}

class Role {
    var id: UUID = UUID.randomUUID()
    var rolename: String = ""
    var permission: MutableList<String> = mutableListOf()
    val users: List<User> get() = User.instances.filter { it.roleId == id }
    init {
        instances.add(this)
    }

    fun addPermission(permissionName: String) { println("[Role.addPermission] dipanggil (body tidak ada di model)") }

    fun removePermission(permissionName: String) { println("[Role.removePermission] dipanggil (body tidak ada di model)") }

    // Menghapus instance dari daftar; referensi yang menunjuk instance ini menjadi menggantung.
    fun delete() {
        instances.remove(this)
    }

    companion object { val instances = mutableListOf<Role>() }
}

sealed class SessionEvent {
    class Expire : SessionEvent()
    class Logout : SessionEvent()
}
enum class SessionState { Active, Expired }

class Session : XtActive {
    var id: UUID = UUID.randomUUID()
    var userId: UUID? = null
    var expireDate: Instant = Instant.EPOCH
    val user: User? get() = User.instances.firstOrNull { it.userId == userId }
    var currentState: SessionState = SessionState.Active
        private set

    init {
        instances.add(this)
        enterActive(null)
        Engine.run()
    }

    fun dispatch(event: SessionEvent) {
        Engine.post(this, event, false)
        Engine.run()
    }
    override fun xtDispatch(event: Any) {
        handle(event as SessionEvent)
    }

    private fun accepts(e: SessionEvent): Boolean = when (currentState) {
        SessionState.Active -> e is SessionEvent.Expire || e is SessionEvent.Logout
        else -> false
    }

    private fun nextState(e: SessionEvent): SessionState? = when (currentState) {
        else -> null
    }

    private fun handle(e: SessionEvent) {
        val name = e::class.simpleName
        if (!accepts(e)) { println("[Session] " + "event $name diabaikan di state $currentState"); return }
        val next = nextState(e)
        if (next == null) { println("[Session] " + "event $name diterima di $currentState (tanpa tujuan transisi)"); return }
        println("[Session] " + "$currentState --$name--> $next")
        currentState = next
        when (next) {
            SessionState.Active -> enterActive(e)
            SessionState.Expired -> enterExpired(e)
        }
    }

    private fun enterActive(rcvdEvt: SessionEvent?) {
        this.expireDate = (Instant.now()).plus(Duration.ofHours(8))
        LOG.log_info(("Session created for user: ".toString() + this.userId.toString()))
    }

    private fun enterExpired(rcvdEvt: SessionEvent?) {
        LOG.log_info(("Session expired: ".toString() + this.id.toString()))
    }

    fun isValid(): Boolean { TODO("Session.isValid: body tidak ada di model") }

    fun logout() { dispatch(SessionEvent.Logout()) }

    // Menghapus instance dari daftar; referensi yang menunjuk instance ini menjadi menggantung.
    fun delete() {
        instances.remove(this)
    }

    companion object { val instances = mutableListOf<Session>() }
}

sealed class PurchaseOrderEvent {
    class Approve : PurchaseOrderEvent()
    class Cancel : PurchaseOrderEvent()
    class Receive : PurchaseOrderEvent()
    class OrderCreated : PurchaseOrderEvent()
}
enum class PurchaseOrderState { Pending, Approved, Received, Cancelled }

class PurchaseOrder : XtActive {
    var id: UUID = UUID.randomUUID()
    var supplierId: UUID? = null
    var orderDate: Instant = Instant.EPOCH
    var status: String = "Pending"
    var total: Int = 0
    val supplier: Supplier? get() = Supplier.instances.firstOrNull { it.id == supplierId }
    var currentState: PurchaseOrderState = PurchaseOrderState.Pending
        private set

    init {
        instances.add(this)
        enterPending(null)
        Engine.run()
    }

    fun dispatch(event: PurchaseOrderEvent) {
        Engine.post(this, event, false)
        Engine.run()
    }
    override fun xtDispatch(event: Any) {
        handle(event as PurchaseOrderEvent)
    }

    private fun accepts(e: PurchaseOrderEvent): Boolean = when (currentState) {
        PurchaseOrderState.Pending -> e is PurchaseOrderEvent.Approve || e is PurchaseOrderEvent.Cancel
        PurchaseOrderState.Approved -> e is PurchaseOrderEvent.Receive || e is PurchaseOrderEvent.Cancel
        else -> false
    }

    private fun nextState(e: PurchaseOrderEvent): PurchaseOrderState? = when (currentState) {
        else -> null
    }

    private fun handle(e: PurchaseOrderEvent) {
        val name = e::class.simpleName
        if (!accepts(e)) { println("[PurchaseOrder] " + "event $name diabaikan di state $currentState"); return }
        val next = nextState(e)
        if (next == null) { println("[PurchaseOrder] " + "event $name diterima di $currentState (tanpa tujuan transisi)"); return }
        println("[PurchaseOrder] " + "$currentState --$name--> $next")
        currentState = next
        when (next) {
            PurchaseOrderState.Pending -> enterPending(e)
            PurchaseOrderState.Approved -> enterApproved(e)
            PurchaseOrderState.Received -> enterReceived(e)
            PurchaseOrderState.Cancelled -> enterCancelled(e)
        }
    }

    private fun enterPending(rcvdEvt: PurchaseOrderEvent?) {
        this.status = "Pending"
        this.orderDate = Instant.now()
        LOG.log_info(("Purchase order created: ".toString() + this.id.toString()))
    }

    private fun enterApproved(rcvdEvt: PurchaseOrderEvent?) {
        var supplier: Supplier? = null

        this.status = "Approved"
        supplier = this.supplier
        Notification.sendToSupplier(supplier!!.contact, ("Order approved: ".toString() + this.id.toString()))
    }

    private fun enterReceived(rcvdEvt: PurchaseOrderEvent?) {
        this.status = "Received"
        LOG.log_info(("Purchase order received: ".toString() + this.id.toString()))
    }

    private fun enterCancelled(rcvdEvt: PurchaseOrderEvent?) {
        this.status = "Cancelled"
        LOG.log_info(("Purchase order cancelled: ".toString() + this.id.toString()))
    }

    fun createOrder(supplierId: UUID) { println("[PurchaseOrder.createOrder] dipanggil (body tidak ada di model)") }

    fun cancelOrder() { println("[PurchaseOrder.cancelOrder] dipanggil (body tidak ada di model)") }

    fun receiveOrder() { println("[PurchaseOrder.receiveOrder] dipanggil (body tidak ada di model)") }

    // Menghapus instance dari daftar; referensi yang menunjuk instance ini menjadi menggantung.
    fun delete() {
        instances.remove(this)
    }

    companion object { val instances = mutableListOf<PurchaseOrder>() }
}

sealed class SupplierEvent {
    class Deactivate : SupplierEvent()
    class Activate : SupplierEvent()
}
enum class SupplierState { Active, Inactive }

class Supplier : XtActive {
    var id: UUID = UUID.randomUUID()
    var supplierName: String = ""
    var contact: String = ""
    val purchaseOrders: List<PurchaseOrder> get() = PurchaseOrder.instances.filter { it.supplierId == id }
    var currentState: SupplierState = SupplierState.Active
        private set

    init {
        instances.add(this)
        enterActive(null)
        Engine.run()
    }

    fun dispatch(event: SupplierEvent) {
        Engine.post(this, event, false)
        Engine.run()
    }
    override fun xtDispatch(event: Any) {
        handle(event as SupplierEvent)
    }

    private fun accepts(e: SupplierEvent): Boolean = when (currentState) {
        SupplierState.Active -> e is SupplierEvent.Deactivate
        SupplierState.Inactive -> e is SupplierEvent.Activate
        else -> false
    }

    private fun nextState(e: SupplierEvent): SupplierState? = when (currentState) {
        else -> null
    }

    private fun handle(e: SupplierEvent) {
        val name = e::class.simpleName
        if (!accepts(e)) { println("[Supplier] " + "event $name diabaikan di state $currentState"); return }
        val next = nextState(e)
        if (next == null) { println("[Supplier] " + "event $name diterima di $currentState (tanpa tujuan transisi)"); return }
        println("[Supplier] " + "$currentState --$name--> $next")
        currentState = next
        when (next) {
            SupplierState.Active -> enterActive(e)
            SupplierState.Inactive -> enterInactive(e)
        }
    }

    private fun enterActive(rcvdEvt: SupplierEvent?) {
    }

    private fun enterInactive(rcvdEvt: SupplierEvent?) {
    }

    fun supplyProduct(productId: UUID, quantity: Int) { println("[Supplier.supplyProduct] dipanggil (body tidak ada di model)") }

    // Menghapus instance dari daftar; referensi yang menunjuk instance ini menjadi menggantung.
    fun delete() {
        instances.remove(this)
    }

    companion object { val instances = mutableListOf<Supplier>() }
}

fun main() {
    val cashier = Cashier()
    println("Cashier: " + cashier.currentState)
    val transaction = Transaction()
    println("Transaction: " + transaction.currentState)
    val product = Product()
    println("Product: " + product.currentState)
    val user = User()
    println("User: " + user.currentState)
    val session = Session()
    println("Session: " + session.currentState)
    val purchaseOrder = PurchaseOrder()
    println("PurchaseOrder: " + purchaseOrder.currentState)
    val supplier = Supplier()
    println("Supplier: " + supplier.currentState)
}
