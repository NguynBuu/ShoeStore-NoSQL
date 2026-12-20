package com.shoestore.backend.service;

import com.mongodb.client.MongoClient;
import com.mongodb.client.MongoClients;
import com.shoestore.backend.document.Order;
import com.shoestore.backend.document.Product;
import com.shoestore.backend.document.embedded.OrderItem;
import com.shoestore.backend.document.embedded.ProductVariant;
import com.shoestore.backend.document.embedded.ShippingAddress;
import com.shoestore.backend.dto.request.CancelOrderRequest;
import com.shoestore.backend.enums.OrderStatus;
import com.shoestore.backend.enums.PaymentMethod;
import com.shoestore.backend.enums.PaymentStatus;
import com.shoestore.backend.exception.CheckoutUnavailableException;
import com.shoestore.backend.exception.ConflictException;
import com.shoestore.backend.repository.ProductRepository;
import jakarta.validation.Validation;
import jakarta.validation.ValidatorFactory;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.bson.Document;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.data.mongodb.MongoTransactionManager;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.SimpleMongoClientDatabaseFactory;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@EnabledIfSystemProperty(named = "shoestore.verifyStripeRefund", matches = "true")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class StripeRefundTest {
	private static final String DATABASE = "ShoeStore_test_" + UUID.randomUUID().toString().replace("-", "");
	private MongoClient client;
	private MongoTemplate mongo;
	private MongoTransactionManager transactions;
	private ValidatorFactory validators;
	private StripeCheckoutClient stripe;
	private OrderManagementService management;
	private StripeRefundService refunds;
	private OrderQueries queries;
	private boolean owned;

	@BeforeAll
	void setup() {
		client = MongoClients.create("mongodb://127.0.0.1:27018/" + DATABASE
				+ "?replicaSet=shoestore-rs&serverSelectionTimeoutMS=5000");
		var factory = new SimpleMongoClientDatabaseFactory(client, DATABASE);
		mongo = new MongoTemplate(factory);
		assertIsolated();
		assertNull(mongo.getDb().listCollectionNames().first());
		owned = true;
		transactions = new MongoTransactionManager(factory);
		validators = Validation.buildDefaultValidatorFactory();
	}

	@BeforeEach
	void services() {
		queries = new OrderQueries(mongo);
		stripe = mock(StripeCheckoutClient.class);
		ProductRepository products = mock(ProductRepository.class);
		when(products.findAllById(any())).thenAnswer(invocation -> {
			Iterable<ObjectId> ids = invocation.getArgument(0);
			var result = new java.util.ArrayList<Product>();
			for (ObjectId id : ids) result.add(mongo.findById(id, Product.class));
			return result;
		});
		refunds = new StripeRefundService(stripe, queries, mongo);
		management = new OrderManagementService(queries, products, mongo, validators.getValidator(), transactions,
				mock(ReviewService.class), stripe, refunds);
	}

	@AfterAll
	void cleanup() {
		try {
			if (owned) {
				assertIsolated();
				mongo.getDb().drop();
			}
		} finally {
			if (validators != null) validators.close();
			if (client != null) client.close();
		}
	}

	@Test
	void unpaidStripeCancellationClosesSessionAndRestocksOnlyOnce() {
		Order order = fixture(PaymentStatus.UNPAID);
		when(stripe.closeOrObservePaid(any())).thenAnswer(invocation -> {
			assertFalse(TransactionSynchronizationManager.isActualTransactionActive());
			return session(order, false);
		});
		cancel(order);
		assertEquals(OrderStatus.CANCELLED, stored(order).getStatus());
		assertEquals(PaymentStatus.VOIDED, stored(order).getPayment().getStatus());
		assertEquals(10, stock(order));
		cancel(order);
		assertEquals(10, stock(order));
		verify(stripe, times(1)).closeOrObservePaid(any());
		verify(stripe, never()).reconcileRefund(any());
	}

	@Test
	void paidOrderRestocksBeforeRefundAndRetriesPendingWithoutRestocking() {
		Order order = fixture(PaymentStatus.PAID);
		when(stripe.reconcileRefund(any())).thenAnswer(invocation -> {
			Order current = invocation.getArgument(0);
			assertFalse(TransactionSynchronizationManager.isActualTransactionActive());
			assertEquals(OrderStatus.CANCELLED, stored(order).getStatus());
			assertEquals(PaymentStatus.REFUND_PENDING, stored(order).getPayment().getStatus());
			assertEquals(10, stock(order));
			return refund("re_fixture", current.getPayment().getRefundId() == null ? "pending" : "succeeded", 0);
		});
		cancel(order);
		assertEquals(PaymentStatus.REFUND_PENDING, stored(order).getPayment().getStatus());
		assertNull(stored(order).getPayment().getRefundedAt());
		cancel(order);
		Order refunded = stored(order);
		assertEquals(PaymentStatus.REFUNDED, refunded.getPayment().getStatus());
		assertNotNull(refunded.getPayment().getRefundedAt());
		cancel(order);
		assertEquals(refunded.getPayment().getRefundedAt(), stored(order).getPayment().getRefundedAt());
		assertEquals(10, stock(order));
		verify(stripe, times(2)).reconcileRefund(any());
		verify(stripe, never()).closeOrObservePaid(any());
	}

	@Test
	void paymentWinsSessionExpiryRaceAndFailedRequestLeavesRefundPending() {
		Order order = fixture(PaymentStatus.UNPAID);
		when(stripe.closeOrObservePaid(any())).thenReturn(session(order, true));
		when(stripe.reconcileRefund(any())).thenThrow(new CheckoutUnavailableException("STRIPE_REQUEST_FAILED", "fixture"))
				.thenReturn(refund("re_recovered", "succeeded", 0));
		cancel(order);
		Order pending = stored(order);
		assertEquals(OrderStatus.CANCELLED, pending.getStatus());
		assertEquals(PaymentStatus.REFUND_PENDING, pending.getPayment().getStatus());
		assertEquals("pi_fixture", pending.getPayment().getPaymentIntentId());
		assertNotNull(pending.getPayment().getPaidAt());
		assertNull(pending.getPayment().getRefundId());
		assertEquals(10, stock(order));
		cancel(order);
		assertEquals(PaymentStatus.REFUNDED, stored(order).getPayment().getStatus());
		assertEquals(10, stock(order));
	}

	@Test
	void verifiedFailedRefundRotatesAttemptOnlyAfterItsIdWasSaved() {
		Order order = fixture(PaymentStatus.PAID);
		when(stripe.reconcileRefund(any())).thenAnswer(invocation -> {
			Order current = invocation.getArgument(0);
			int attempt = current.getPayment().getRefundAttempt();
			return attempt == 0 ? refund("re_failed", "failed", 0) : refund("re_second", "succeeded", 1);
		});
		cancel(order);
		assertEquals("re_failed", stored(order).getPayment().getRefundId());
		assertEquals(0, stored(order).getPayment().getRefundAttempt());
		assertEquals("failed", stored(order).getPayment().getRefundProviderStatus());
		cancel(order);
		assertNull(stored(order).getPayment().getRefundId());
		assertEquals(1, stored(order).getPayment().getRefundAttempt());
		assertEquals(PaymentStatus.REFUND_PENDING, stored(order).getPayment().getStatus());
		cancel(order);
		assertEquals("re_second", stored(order).getPayment().getRefundId());
		assertEquals(PaymentStatus.REFUNDED, stored(order).getPayment().getStatus());
		assertEquals(10, stock(order));
	}

	@Test
	void automaticExpiryDoesNotCancelAConfirmedPayment() {
		Order order = fixture(PaymentStatus.UNPAID);
		when(stripe.closeOrObservePaid(any())).thenReturn(session(order, true));
		assertThrows(ConflictException.class, () -> management.cancelExpiredStripe(order.getId()));
		assertEquals(OrderStatus.PENDING, stored(order).getStatus());
		assertEquals(8, stock(order));
		verify(stripe, never()).reconcileRefund(any());
	}

	@Test
	void concurrentPaidCancellationCommitsOnlyOneRestockAndRefundTimestamp() throws Exception {
		Order order = fixture(PaymentStatus.PAID);
		when(stripe.reconcileRefund(any())).thenReturn(refund("re_concurrent", "succeeded", 0));
		CountDownLatch start = new CountDownLatch(1);
		var first = CompletableFuture.runAsync(() -> { await(start); cancel(order); });
		var second = CompletableFuture.runAsync(() -> { await(start); cancel(order); });
		start.countDown();
		CompletableFuture.allOf(first, second).get(20, TimeUnit.SECONDS);
		assertEquals(10, stock(order));
		Order refunded = stored(order);
		assertEquals(OrderStatus.CANCELLED, refunded.getStatus());
		assertEquals(PaymentStatus.REFUNDED, refunded.getPayment().getStatus());
		cancel(order);
		assertEquals(refunded.getPayment().getRefundedAt(), stored(order).getPayment().getRefundedAt());
		assertEquals(10, stock(order));
	}

	@Test
	void refundVerificationRejectsIncorrectAmountCurrencyIntentAndMetadata() {
		Order order = fixture(PaymentStatus.PAID);
		var actualClient = new StripeCheckoutClient(mongo, true, "sk_test_fixture", "http://localhost:5173");
		Document valid = new Document("object", "refund").append("id", "re_fixture").append("amount", 150_000)
				.append("currency", "vnd").append("payment_intent", "pi_fixture").append("status", "succeeded")
				.append("metadata", new Document("orderId", order.getId().toHexString()).append("refundAttempt", "0"));
		assertTrue(actualClient.verifiedRefund(order, valid).succeeded());
		for (Document invalid : List.of(new Document(valid).append("amount", 150_001),
				new Document(valid).append("currency", "usd"), new Document(valid).append("payment_intent", "pi_wrong"),
				new Document(valid).append("livemode", true), new Document(valid).append("metadata", new Document()))) {
			assertThrows(CheckoutUnavailableException.class, () -> actualClient.verifiedRefund(order, invalid));
		}
	}

	private void assertIsolated() {
		assertTrue(DATABASE.matches("ShoeStore_test_[a-f0-9]{32}"));
		assertEquals(DATABASE, mongo.getDb().getName());
		Document hello = mongo.executeCommand(new Document("hello", 1));
		assertEquals("shoestore-rs", hello.getString("setName"));
		assertEquals("127.0.0.1:27018", hello.getString("me"));
		assertEquals(Boolean.TRUE, hello.getBoolean("isWritablePrimary"));
	}

	private Order fixture(PaymentStatus status) {
		Instant now = Instant.now();
		Product product = new Product();
		product.setId(new ObjectId());
		product.setName("Stripe refund fixture");
		product.setUpdatedAt(now);
		ProductVariant variant = new ProductVariant();
		variant.setSku("REFUND-" + product.getId());
		variant.setStock(8);
		variant.setStatus(true);
		variant.setSize(40.0);
		variant.setColor("Đen");
		product.setVariants(List.of(variant));
		mongo.insert(product);

		Order order = new Order();
		order.setId(new ObjectId());
		order.setUserId(new ObjectId());
		order.setOrderCode("ORD" + order.getId().toHexString());
		order.setStatus(OrderStatus.PENDING);
		order.setPaymentMethod(PaymentMethod.STRIPE);
		order.setShippingAddress(new ShippingAddress());
		order.setCreatedAt(now);
		order.setUpdatedAt(now);
		order.setSubtotal(120_000L);
		order.setShippingFee(30_000L);
		order.setTotalAmount(150_000L);
		order.setPayment(OrderPayments.stripeReservation(order.getTotalAmount(), now.plusSeconds(1800)));
		order.getPayment().setCheckoutSessionId("cs_test_fixture");
		order.getPayment().setStatus(status);
		if (status == PaymentStatus.PAID) {
			order.getPayment().setPaymentIntentId("pi_fixture");
			order.getPayment().setPaidAt(now);
		}

		OrderItem item = new OrderItem();
		item.setProductId(product.getId());
		item.setSku(variant.getSku());
		item.setProductName(product.getName());
		item.setQuantity(2);
		item.setUnitPrice(60_000L);
		item.setTotalPrice(120_000L);
		item.setSize(40.0);
		item.setColor("Đen");
		order.setItems(List.of(item));
		mongo.insert(order);
		return order;
	}

	private void cancel(Order order) {
		management.cancelCustomer(order.getUserId(), order.getId().toHexString(), new CancelOrderRequest("Kiểm thử hủy đơn Stripe"));
	}

	private Order stored(Order order) {
		return queries.require(order.getId(), order.getUserId());
	}

	private int stock(Order order) {
		return mongo.findById(order.getItems().getFirst().getProductId(), Product.class).getVariants().getFirst().getStock();
	}

	private StripeCheckoutClient.Session session(Order order, boolean paid) {
		return new StripeCheckoutClient.Session(order.getPayment().getCheckoutSessionId(), null,
				paid ? "complete" : "expired", paid ? "paid" : "unpaid",
				paid ? "pi_fixture" : null, order.getPayment().getExpiresAt());
	}

	private StripeCheckoutClient.Refund refund(String id, String status, int attempt) {
		return new StripeCheckoutClient.Refund(id, status, attempt);
	}

	private static void await(CountDownLatch latch) {
		try {
			latch.await();
		} catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			throw new AssertionError(e);
		}
	}
}
