package com.shoestore.backend.service;

import com.shoestore.backend.document.Order;
import com.shoestore.backend.exception.CheckoutUnavailableException;
import com.shoestore.backend.exception.ConflictException;
import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.bson.Document;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.stereotype.Component;

@Component
class StripeCheckoutClient {
	private static final String SESSIONS = "https://api.stripe.com/v1/checkout/sessions";
	private static final String REFUNDS = "https://api.stripe.com/v1/refunds";
	private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
	private final MongoTemplate mongo;
	private final boolean enabled;
	private final String secret;
	private final String returnBase;

	StripeCheckoutClient(MongoTemplate mongo,
			@Value("${shoestore.stripe.enabled:false}") boolean enabled,
			@Value("${shoestore.stripe.secret-key:}") String secret,
			@Value("${shoestore.stripe.return-base-url:}") String returnBase) {
		this.mongo = mongo;
		this.enabled = enabled;
		this.secret = secret;
		this.returnBase = returnBase.replaceAll("/+$", "");
	}

	boolean sandboxDatabase() {
		String name = mongo.getDb().getName();
		return "ShoeStore_demo".equals(name) || "ShoeStore_test".equals(name)
				|| name.matches("ShoeStore_test_[a-f0-9]{32}");
	}

	boolean enabledForSandbox() {
		return enabled && sandboxDatabase();
	}

	void requireConfigured() {
		if (!enabledForSandbox() || !secret.matches("sk_test_[A-Za-z0-9_]+") || !validReturnBase()) {
			throw new CheckoutUnavailableException("STRIPE_UNAVAILABLE",
					"Thanh toán Stripe Sandbox chưa được cấu hình cho môi trường thử nghiệm.");
		}
	}

	private boolean validReturnBase() {
		try {
			URI uri = URI.create(returnBase);
			return ("https".equals(uri.getScheme()) || "http".equals(uri.getScheme()))
					&& uri.getHost() != null && uri.getUserInfo() == null && uri.getQuery() == null
					&& uri.getFragment() == null;
		} catch (IllegalArgumentException ex) {
			return false;
		}
	}

	Session create(Order order) {
		requireConfigured();
		String id = order.getId().toHexString();
		Map<String, String> form = new LinkedHashMap<>();
		form.put("mode", "payment");
		form.put("allowed_payment_method_types[0]", "card");
		form.put("client_reference_id", id);
		form.put("metadata[orderId]", id);
		form.put("success_url", returnBase + "/orders/success/" + id + "?session_id={CHECKOUT_SESSION_ID}");
		form.put("cancel_url", returnBase + "/account/orders/" + id);
		form.put("expires_at", Long.toString(order.getPayment().getExpiresAt().getEpochSecond()));
		form.put("line_items[0][price_data][currency]", "vnd");
		form.put("line_items[0][price_data][unit_amount]", Long.toString(order.getTotalAmount()));
		form.put("line_items[0][price_data][product_data][name]", "ShoeStore " + order.getOrderCode());
		form.put("line_items[0][quantity]", "1");
		String body = form.entrySet().stream().map(e -> encode(e.getKey()) + "=" + encode(e.getValue()))
				.collect(Collectors.joining("&"));
		Document response = request(HttpRequest.newBuilder(URI.create(SESSIONS))
				.header("Content-Type", "application/x-www-form-urlencoded")
				.header("Idempotency-Key", "shoestore-checkout-" + id)
				.POST(HttpRequest.BodyPublishers.ofString(body)));
		return verified(order, response);
	}

	Session retrieve(Order order) {
		requireConfigured();
		String id = sessionId(order);
		return verified(order, request(HttpRequest.newBuilder(URI.create(SESSIONS + "/" + id)).GET()));
	}

	Session closeOrObservePaid(Order order) {
		Session session = retrieve(order);
		if (session.expiredUnpaid() || session.paid()) return session;
		if (!"open".equals(session.status()) || !"unpaid".equals(session.paymentStatus())) throw paymentConflict();
		try {
			session = verified(order, request(HttpRequest.newBuilder(URI.create(SESSIONS + "/" + session.id() + "/expire"))
					.header("Idempotency-Key", "shoestore-expire-" + order.getId().toHexString())
					.POST(HttpRequest.BodyPublishers.noBody())));
		} catch (CheckoutUnavailableException ex) {
			// Expiry can race with payment or another expiry request. Check Stripe's current state.
			session = retrieve(order);
		}
		if (!session.expiredUnpaid() && !session.paid()) throw paymentConflict();
		return session;
	}

	Refund reconcileRefund(Order order) {
		requireConfigured();
		String intent = order.getPayment().getPaymentIntentId();
		Session session = retrieve(order);
		if (!session.paid() || intent == null || !intent.matches("pi_[A-Za-z0-9_]+")
				|| !intent.equals(session.paymentIntentId())) throw invalidRefund();
		String refundId = order.getPayment().getRefundId();
		int attempt = order.getPayment().getRefundAttempt() == null ? 0 : order.getPayment().getRefundAttempt();
		if (refundId != null) {
			if (!refundId.matches("re_[A-Za-z0-9]+")) throw invalidRefund();
			Refund refund = verifiedRefund(order, request(HttpRequest.newBuilder(URI.create(REFUNDS + "/" + refundId)).GET()));
			if (!refundId.equals(refund.id())) throw invalidRefund();
			return refund;
		}
		Refund existing = findRefund(order, attempt);
		if (existing != null) return existing;
		String body = "payment_intent=" + encode(intent) + "&amount=" + order.getTotalAmount()
				+ "&metadata%5BorderId%5D=" + order.getId().toHexString()
				+ "&metadata%5BrefundAttempt%5D=" + attempt;
		return verifiedRefund(order, request(HttpRequest.newBuilder(URI.create(REFUNDS))
				.header("Content-Type", "application/x-www-form-urlencoded")
				.header("Idempotency-Key", "shoestore-refund-" + order.getId().toHexString() + "-" + attempt)
				.POST(HttpRequest.BodyPublishers.ofString(body))));
	}

	private Refund findRefund(Order order, int attempt) {
		// Recover successful or in-flight requests even after Stripe's idempotency cache expires.
		String cursor = "";
		Refund failed = null;
		do {
			Document page = request(HttpRequest.newBuilder(URI.create(REFUNDS + "?limit=100&payment_intent="
					+ encode(order.getPayment().getPaymentIntentId()) + cursor)).GET());
			List<Document> rows = page.getList("data", Document.class);
			if (rows == null || page.getBoolean("has_more") == null) throw invalidRefund();
			for (Document row : rows) {
				String status = row.getString("status");
				if (status == null) throw invalidRefund();
				Document metadata = row.get("metadata", Document.class);
				boolean ours = metadata != null && order.getId().toHexString().equals(metadata.getString("orderId"));
				if (!ours) {
					// A different refund may already have consumed the available amount.
					if (!"failed".equals(status) && !"canceled".equals(status)) throw invalidRefund();
					continue;
				}
				Refund refund = verifiedRefund(order, row);
				if (!refund.failed()) return refund;
				if (refund.attempt() == attempt) failed = refund;
			}
			if (!Boolean.TRUE.equals(page.getBoolean("has_more"))) return failed;
			if (rows.isEmpty()) throw invalidRefund();
			String last = rows.getLast().getString("id");
			if (last == null || !last.matches("re_[A-Za-z0-9]+")) throw invalidRefund();
			String next = "&starting_after=" + encode(last);
			if (next.equals(cursor)) throw invalidRefund();
			cursor = next;
		} while (true);
	}

	Refund verifiedRefund(Order order, Document response) {
		String id = response.getString("id");
		Number amount = response.get("amount", Number.class);
		Document metadata = response.get("metadata", Document.class);
		String attempt = metadata == null ? null : metadata.getString("refundAttempt");
		String status = response.getString("status");
		if (!"refund".equals(response.getString("object")) || Boolean.TRUE.equals(response.getBoolean("livemode"))
				|| id == null || !id.matches("re_[A-Za-z0-9]+")
				|| !order.getPayment().getPaymentIntentId().equals(response.getString("payment_intent"))
				|| !"vnd".equals(response.getString("currency")) || !(amount instanceof Integer || amount instanceof Long)
				|| amount.longValue() != order.getTotalAmount()
				|| metadata == null || !order.getId().toHexString().equals(metadata.getString("orderId"))
				|| attempt == null || !attempt.matches("[0-9]{1,9}") || status == null
				|| !List.of("succeeded", "pending", "requires_action", "failed", "canceled").contains(status)) {
			throw invalidRefund();
		}
		return new Refund(id, status, Integer.parseInt(attempt));
	}

	private static CheckoutUnavailableException invalidRefund() {
		return new CheckoutUnavailableException("STRIPE_REFUND_UNVERIFIED", "Chưa thể xác minh hoàn tiền Stripe Sandbox.");
	}

	record Refund(String id, String status, int attempt) {
		boolean succeeded() { return "succeeded".equals(status); }
		boolean failed() { return "failed".equals(status) || "canceled".equals(status); }
	}

	Session verifyWebhookSession(Order order, Document snapshot) {
		return verified(order, snapshot);
	}

	private Session verified(Order order, Document response) {
		String id = response.getString("id");
		Number amount = response.get("amount_total", Number.class);
		Number expiry = response.get("expires_at", Number.class);
		Document metadata = response.get("metadata", Document.class);
		if (!Boolean.FALSE.equals(response.getBoolean("livemode")) || id == null || !id.matches("cs_test_[A-Za-z0-9]+")
				|| !"payment".equals(response.getString("mode")) || !"vnd".equals(response.getString("currency"))
				|| !(amount instanceof Integer || amount instanceof Long) || amount.longValue() != order.getTotalAmount()
				|| !(expiry instanceof Integer || expiry instanceof Long)
				|| !order.getId().toHexString().equals(response.getString("client_reference_id"))
				|| metadata == null || !order.getId().toHexString().equals(metadata.getString("orderId"))
				|| (order.getPayment().getCheckoutSessionId() != null && !id.equals(order.getPayment().getCheckoutSessionId()))) {
			throw new CheckoutUnavailableException("STRIPE_RESPONSE_INVALID", "Không thể xác minh Checkout Session Sandbox.");
		}
		String url = response.getString("url");
		if (url != null && !url.startsWith("https://checkout.stripe.com/")) {
			throw new CheckoutUnavailableException("STRIPE_RESPONSE_INVALID", "Địa chỉ thanh toán Stripe không hợp lệ.");
		}
		return new Session(id, url, response.getString("status"), response.getString("payment_status"),
				response.getString("payment_intent"), Instant.ofEpochSecond(expiry.longValue()));
	}

	private String sessionId(Order order) {
		String id = order.getPayment().getCheckoutSessionId();
		if (id == null || !id.matches("cs_test_[A-Za-z0-9]+")) {
			throw new CheckoutUnavailableException("STRIPE_RESPONSE_INVALID", "Checkout Session Sandbox không hợp lệ.");
		}
		return id;
	}

	private Document request(HttpRequest.Builder builder) {
		try {
			HttpResponse<String> response = http.send(builder.timeout(Duration.ofSeconds(12))
					.header("Authorization", "Bearer " + secret).build(), HttpResponse.BodyHandlers.ofString());
			if (response.statusCode() < 200 || response.statusCode() >= 300) throw unavailable();
			return Document.parse(response.body());
		} catch (InterruptedException ex) {
			Thread.currentThread().interrupt();
			throw unavailable();
		} catch (IOException | IllegalArgumentException ex) {
			throw unavailable();
		}
	}

	private static String encode(String value) {
		return URLEncoder.encode(value, StandardCharsets.UTF_8);
	}

	private static CheckoutUnavailableException unavailable() {
		return new CheckoutUnavailableException("STRIPE_REQUEST_FAILED", "Không thể kết nối Stripe Sandbox. Vui lòng thử lại.");
	}

	private static ConflictException paymentConflict() {
		return new ConflictException("STRIPE_PAYMENT_UNRESOLVED", "Chưa thể hủy Session vì trạng thái thanh toán đã thay đổi.");
	}

	record Session(String id, String url, String status, String paymentStatus, String paymentIntentId, Instant expiresAt) {
		boolean expiredUnpaid() { return "expired".equals(status) && "unpaid".equals(paymentStatus); }
		boolean paid() { return "complete".equals(status) && "paid".equals(paymentStatus) && paymentIntentId != null; }
		boolean openUnpaid() { return "open".equals(status) && "unpaid".equals(paymentStatus) && url != null; }
	}
}
