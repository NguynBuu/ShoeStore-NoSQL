package com.shoestore.backend.service;

import com.shoestore.backend.controller.StripeWebhookController;
import com.shoestore.backend.document.Order;
import com.shoestore.backend.document.embedded.ShippingAddress;
import com.shoestore.backend.enums.OrderStatus;
import com.shoestore.backend.enums.PaymentMethod;
import com.shoestore.backend.enums.PaymentStatus;
import com.shoestore.backend.exception.BadRequestException;
import com.shoestore.backend.exception.CheckoutUnavailableException;
import com.shoestore.backend.exception.GlobalExceptionHandler;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.bson.Document;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class StripeWebhookTest {
	private final String signingSecret = "whsec_" + UUID.randomUUID().toString().replace("-", "");
	private final StripeCheckoutService checkout = mock(StripeCheckoutService.class);
	private final StripeWebhookService webhook = new StripeWebhookService(checkout, signingSecret);

	@Test
	void verifiesRawPayloadWithMultipleSignaturesAndDispatchesOnlyCheckoutEvents() throws Exception {
		Document session = snapshot(fixture());
		byte[] payload = event("checkout.session.completed", false, session);
		long timestamp = Instant.now().getEpochSecond();
		webhook.receive(payload, "t=" + timestamp + ",v1=" + "0".repeat(64) + ",v1=" + sign(payload, timestamp));
		verify(checkout).reconcileWebhook(argThat(value -> session.getString("id").equals(value.getString("id"))));

		byte[] unrelated = event("charge.updated", false, session);
		webhook.receive(unrelated, header(unrelated, timestamp));
		verify(checkout, times(1)).reconcileWebhook(any());
	}

	@Test
	void httpEndpointPreservesSignedBytesAndRejectsInvalidSignature() throws Exception {
		var mvc = MockMvcBuilders.standaloneSetup(new StripeWebhookController(webhook))
				.setControllerAdvice(new GlobalExceptionHandler()).build();
		byte[] payload = event("checkout.session.completed", false, snapshot(fixture()));
		long now = Instant.now().getEpochSecond();
		mvc.perform(post("/api/payments/stripe/webhook")
				.contentType(MediaType.APPLICATION_JSON).content(payload)
				.header("Stripe-Signature", header(payload, now)))
				.andExpect(status().isNoContent());
		mvc.perform(post("/api/payments/stripe/webhook")
				.contentType(MediaType.APPLICATION_JSON).content(payload)
				.header("Stripe-Signature", "t=" + now + ",v1=" + "0".repeat(64)))
				.andExpect(status().isBadRequest());
		verify(checkout, times(1)).reconcileWebhook(any());
	}

	@Test
	void rejectsTamperingMissingSignatureAndReplayOutsideTolerance() throws Exception {
		byte[] payload = event("checkout.session.completed", false, snapshot(fixture()));
		long now = Instant.now().getEpochSecond();
		byte[] tampered = (new String(payload, StandardCharsets.UTF_8) + " ").getBytes(StandardCharsets.UTF_8);
		assertThrows(BadRequestException.class, () -> webhook.receive(tampered, header(payload, now)));
		assertThrows(BadRequestException.class, () -> webhook.receive(payload, null));
		assertThrows(BadRequestException.class, () -> webhook.receive(payload, header(payload, now - 600)));
		assertThrows(BadRequestException.class, () -> webhook.receive(payload, header(payload, now + 600)));
		verify(checkout, never()).reconcileWebhook(any());
	}

	@Test
	void rejectsLiveEventsAndLiveSessionsEvenWithValidSignature() throws Exception {
		Document session = snapshot(fixture());
		byte[] liveEvent = event("checkout.session.completed", true, session);
		byte[] liveSession = event("checkout.session.completed", false, session.append("livemode", true));
		long now = Instant.now().getEpochSecond();
		assertThrows(BadRequestException.class, () -> webhook.receive(liveEvent, header(liveEvent, now)));
		assertThrows(BadRequestException.class, () -> webhook.receive(liveSession, header(liveSession, now)));
		verify(checkout, never()).reconcileWebhook(any());
	}

	@Test
	void refusesWebhookWhenSigningSecretIsNotConfigured() throws Exception {
		var disabled = new StripeWebhookService(checkout, "");
		byte[] payload = event("checkout.session.completed", false, snapshot(fixture()));
		assertThrows(CheckoutUnavailableException.class, () -> disabled.receive(payload, header(payload, Instant.now().getEpochSecond())));
		verify(checkout, never()).reconcileWebhook(any());
	}

	@Test
	void rejectsWrongAmountCurrencySessionAndOrderBeforeStripeLookup() {
		var f = new ReconciliationFixture();
		for (Document invalid : List.of(snapshot(f.order).append("amount_total", 1),
				snapshot(f.order).append("currency", "usd"),
				snapshot(f.order).append("amount_total", 150_000.5),
				snapshot(f.order).append("id", "cs_test_wrong"),
				snapshot(f.order).append("client_reference_id", new ObjectId().toHexString()))) {
			assertThrows(BadRequestException.class, () -> f.service.reconcileWebhook(invalid));
		}
		verify(f.client, never()).retrieve(any());
		verifyNoInteractions(f.management, f.mongo);
	}

	@Test
	void expiredNotificationUsesCurrentPaidSessionAndKeepsOrderPendingOnlyOnce() {
		var f = new ReconciliationFixture();
		var notification = snapshot(f.order).append("status", "expired").append("payment_status", "unpaid");
		doReturn(f.paidSession()).when(f.client).retrieve(f.order);
		when(f.mongo.findAndModify(any(Query.class), any(Update.class), any(FindAndModifyOptions.class), eq(Order.class)))
				.thenAnswer(invocation -> {
					Update update = invocation.getArgument(1);
					Document fields = update.getUpdateObject().get("$set", Document.class);
					assertFalse(fields.containsKey("status"));
					f.order.getPayment().setStatus(PaymentStatus.PAID);
					f.order.getPayment().setPaidAt((Instant) fields.get("payment.paidAt"));
					return f.order;
				});

		f.service.reconcileWebhook(notification);
		Instant paidAt = f.order.getPayment().getPaidAt();
		assertNotNull(paidAt);
		assertEquals(OrderStatus.PENDING, f.order.getStatus());
		assertEquals(PaymentStatus.PAID, f.order.getPayment().getStatus());
		f.service.reconcileWebhook(notification);
		assertEquals(paidAt, f.order.getPayment().getPaidAt());

		ArgumentCaptor<Query> query = ArgumentCaptor.forClass(Query.class);
		verify(f.mongo, times(1)).findAndModify(query.capture(), any(Update.class), any(FindAndModifyOptions.class), eq(Order.class));
		Document filter = query.getValue().getQueryObject();
		assertEquals(PaymentStatus.UNPAID, filter.get("payment.status"));
		assertEquals(OrderStatus.PENDING, filter.get("status"));
		assertEquals(f.order.getPayment().getCheckoutSessionId(), filter.get("payment.checkoutSessionId"));
		verify(f.client, times(1)).retrieve(f.order);
		verifyNoInteractions(f.management);
	}

	@Test
	void expiredUnpaidSessionDelegatesCancellationOnceAndLateCompletedEventIsIgnored() {
		var f = new ReconciliationFixture();
		doReturn(new StripeCheckoutClient.Session(f.order.getPayment().getCheckoutSessionId(), null,
				"expired", "unpaid", null, f.order.getPayment().getExpiresAt())).when(f.client).retrieve(f.order);
		doAnswer(invocation -> {
			f.order.setStatus(OrderStatus.CANCELLED);
			f.order.getPayment().setStatus(PaymentStatus.VOIDED);
			return null;
		}).when(f.management).cancelExpiredStripe(f.order.getId());
		f.service.reconcileWebhook(snapshot(f.order));
		f.service.reconcileWebhook(snapshot(f.order).append("status", "complete").append("payment_status", "paid"));
		assertEquals(OrderStatus.CANCELLED, f.order.getStatus());
		assertEquals(PaymentStatus.VOIDED, f.order.getPayment().getStatus());
		verify(f.management, times(1)).cancelExpiredStripe(f.order.getId());
		verify(f.client, times(1)).retrieve(f.order);
		verifyNoInteractions(f.mongo);
	}

	@Test
	void concurrentCancellationCannotBeOverwrittenByPaidWebhook() {
		var f = new ReconciliationFixture();
		doReturn(f.paidSession()).when(f.client).retrieve(f.order);
		when(f.mongo.findAndModify(any(Query.class), any(Update.class), any(FindAndModifyOptions.class), eq(Order.class)))
				.thenAnswer(invocation -> {
					f.order.setStatus(OrderStatus.CANCELLED);
					f.order.getPayment().setStatus(PaymentStatus.VOIDED);
					return null;
				});
		assertThrows(CheckoutUnavailableException.class, () -> f.service.reconcileWebhook(snapshot(f.order)));
		assertEquals(OrderStatus.CANCELLED, f.order.getStatus());
		assertEquals(PaymentStatus.VOIDED, f.order.getPayment().getStatus());
		assertNull(f.order.getPayment().getPaidAt());
		verifyNoInteractions(f.management);
	}

	private byte[] event(String type, boolean live, Document session) {
		return new Document("object", "event").append("id", "evt_fixture").append("type", type)
				.append("livemode", live).append("data", new Document("object", session))
				.toJson().getBytes(StandardCharsets.UTF_8);
	}

	private String header(byte[] payload, long timestamp) throws Exception {
		return "t=" + timestamp + ",v1=" + sign(payload, timestamp);
	}

	private String sign(byte[] payload, long timestamp) throws Exception {
		Mac mac = Mac.getInstance("HmacSHA256");
		mac.init(new SecretKeySpec(signingSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
		mac.update((timestamp + ".").getBytes(StandardCharsets.UTF_8));
		return HexFormat.of().formatHex(mac.doFinal(payload));
	}

	private static Order fixture() {
		Order order = new Order();
		order.setId(new ObjectId());
		order.setUserId(new ObjectId());
		order.setOrderCode("ORD" + order.getId().toHexString());
		order.setStatus(OrderStatus.PENDING);
		order.setPaymentMethod(PaymentMethod.STRIPE);
		order.setItems(List.of());
		order.setShippingAddress(new ShippingAddress());
		order.setSubtotal(120_000L);
		order.setShippingFee(30_000L);
		order.setTotalAmount(150_000L);
		order.setCreatedAt(Instant.now());
		order.setUpdatedAt(order.getCreatedAt());
		order.setPayment(OrderPayments.stripeReservation(order.getTotalAmount(), Instant.now().plusSeconds(1800)));
		order.getPayment().setCheckoutSessionId("cs_test_fixture");
		return order;
	}

	private static Document snapshot(Order order) {
		String id = order.getId().toHexString();
		return new Document("object", "checkout.session").append("id", order.getPayment().getCheckoutSessionId())
				.append("livemode", false).append("mode", "payment").append("currency", "vnd")
				.append("amount_total", order.getTotalAmount()).append("expires_at", order.getPayment().getExpiresAt().getEpochSecond())
				.append("client_reference_id", id).append("metadata", new Document("orderId", id))
				.append("status", "complete").append("payment_status", "paid").append("payment_intent", "pi_fixture");
	}

	private static final class ReconciliationFixture {
		final Order order = fixture();
		final MongoTemplate mongo = mock(MongoTemplate.class);
		final StripeCheckoutClient client = spy(new StripeCheckoutClient(mongo, true, "sk_test_fixture", "http://localhost:5173"));
		final OrderQueries orders = mock(OrderQueries.class);
		final OrderManagementService management = mock(OrderManagementService.class);
		final StripeCheckoutService service = new StripeCheckoutService(client, orders, management, mongo);

		ReconciliationFixture() {
			when(orders.require(order.getId(), null)).thenReturn(order);
			when(orders.require(order.getId(), order.getUserId())).thenReturn(order);
		}

		StripeCheckoutClient.Session paidSession() {
			return new StripeCheckoutClient.Session(order.getPayment().getCheckoutSessionId(), null,
					"complete", "paid", "pi_fixture", order.getPayment().getExpiresAt());
		}
	}
}
