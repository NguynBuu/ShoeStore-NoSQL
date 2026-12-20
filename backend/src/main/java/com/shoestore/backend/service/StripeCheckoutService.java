package com.shoestore.backend.service;

import com.shoestore.backend.document.Order;
import com.shoestore.backend.dto.response.OrderResponse;
import com.shoestore.backend.enums.OrderStatus;
import com.shoestore.backend.enums.PaymentMethod;
import com.shoestore.backend.enums.PaymentStatus;
import com.shoestore.backend.exception.CheckoutUnavailableException;
import com.shoestore.backend.exception.BadRequestException;
import com.shoestore.backend.exception.ConflictException;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import org.bson.Document;
import org.bson.types.ObjectId;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

@Service
class StripeCheckoutService {
	private static final Logger LOG = LoggerFactory.getLogger(StripeCheckoutService.class);
	private final StripeCheckoutClient stripe;
	private final OrderQueries orders;
	private final OrderManagementService management;
	private final MongoTemplate mongo;

	StripeCheckoutService(StripeCheckoutClient stripe, OrderQueries orders,
			OrderManagementService management, MongoTemplate mongo) {
		this.stripe = stripe;
		this.orders = orders;
		this.management = management;
		this.mongo = mongo;
	}

	void requireConfigured() {
		stripe.requireConfigured();
	}

	// Called only after the checkout transaction has committed or been reconciled.
	OrderResponse prepare(ObjectId owner, ObjectId id) {
		Order order = orders.require(id, owner);
		if (order.getStatus() != OrderStatus.PENDING || order.getPayment().getStatus() != PaymentStatus.UNPAID) {
			return OrderResponses.basic(order);
		}
		if (order.getPayment().getCheckoutSessionId() == null) {
			StripeCheckoutClient.Session session;
			try {
				// Stripe requires expires_at at least 30 minutes in the future.
				if (order.getPayment().getExpiresAt().isBefore(Instant.now().plus(31, ChronoUnit.MINUTES))) {
					throw new CheckoutUnavailableException("STRIPE_SESSION_EXPIRED", "Thời gian khởi tạo thanh toán đã hết.");
				}
				session = stripe.create(order);
			} catch (RuntimeException failure) {
				// No checkout URL is returned before its Session ID is saved. A concurrent
				// successful attachment prevents this compensation from cancelling that order.
				try {
					management.cancelUnattachedStripe(id);
				} catch (RuntimeException compensationFailure) {
					LOG.warn("Stripe order {} requires checkout compensation: {}", id, compensationFailure.getClass().getSimpleName());
					throw new CheckoutUnavailableException("STRIPE_CHECKOUT_RETRY",
							"Chưa xác định được kết quả thanh toán. Vui lòng gửi lại cùng khóa đặt hàng.");
				}
				throw new CheckoutUnavailableException("STRIPE_SESSION_FAILED",
						"Không thể tạo Checkout Session. Đơn đã hủy và hoàn tồn; bạn có thể đặt lại sản phẩm.");
			}
			Order attached = updatePending(order, new Update()
					.set("payment.checkoutSessionId", session.id()).set("payment.expiresAt", session.expiresAt()));
			order = attached == null ? orders.require(id, owner) : attached;
			if (!session.id().equals(order.getPayment().getCheckoutSessionId())
					|| order.getStatus() == OrderStatus.CANCELLED) {
				throw new ConflictException("ORDER_CHANGED", "Đơn hàng vừa thay đổi. Vui lòng kiểm tra lịch sử đơn.");
			}
			// Re-read Stripe instead of returning a potentially stale result on a replay.
		}
		StripeCheckoutClient.Session session = stripe.retrieve(order);
		return reconcile(order, session);
	}

	// A signed event is a notification, not a source of payment state. Fetch Stripe's
	// current session before reusing the same reconciliation as polling and retry.
	void reconcileWebhook(Document snapshot) {
		String orderId;
		String sessionId;
		try {
			Document metadata = snapshot.get("metadata", Document.class);
			orderId = metadata == null ? null : metadata.getString("orderId");
			sessionId = snapshot.getString("id");
			if (orderId == null || !ObjectId.isValid(orderId)
					|| !orderId.equals(snapshot.getString("client_reference_id"))
					|| sessionId == null || !sessionId.matches("cs_test_[A-Za-z0-9]+")) {
				throw invalidWebhookSession();
			}
		} catch (RuntimeException ex) {
			throw invalidWebhookSession();
		}
		Order order = orders.require(new ObjectId(orderId), null);
		if (order.getPaymentMethod() != PaymentMethod.STRIPE || order.getPayment() == null) {
			throw invalidWebhookSession();
		}
		String savedId = order.getPayment().getCheckoutSessionId();
		try {
			stripe.verifyWebhookSession(order, snapshot);
		} catch (RuntimeException ex) {
			throw invalidWebhookSession();
		}
		if (savedId == null) {
			if (order.getStatus() == OrderStatus.CANCELLED) return;
			throw new CheckoutUnavailableException("STRIPE_SESSION_NOT_ATTACHED", "Checkout Session chưa được lưu. Vui lòng gửi lại sự kiện.");
		}
		if (!savedId.equals(sessionId)) throw invalidWebhookSession();
		// Terminal payment states consume duplicates and older notifications without
		// rewriting paidAt, restoring stock again, or calling Stripe unnecessarily.
		if (order.getStatus() != OrderStatus.PENDING || order.getPayment().getStatus() != PaymentStatus.UNPAID) return;

		StripeCheckoutClient.Session current = stripe.retrieve(order);
		if (current.paid() || current.expiredUnpaid()) {
			OrderResponse result = reconcile(order, current);
			if (current.paid() && result.payment().status() != PaymentStatus.PAID) {
				throw new CheckoutUnavailableException("STRIPE_RECONCILIATION_RETRY", "Chưa thể lưu kết quả thanh toán. Vui lòng gửi lại sự kiện.");
			}
		}
	}

	private BadRequestException invalidWebhookSession() {
		return new BadRequestException("session", "Checkout Session không khớp đơn hàng Stripe Sandbox.");
	}

	private OrderResponse reconcile(Order order, StripeCheckoutClient.Session session) {
		if (session.paid()) {
			Order changed = updatePending(order, new Update()
					.set("payment.status", PaymentStatus.PAID)
					.set("payment.paidAt", Instant.now().truncatedTo(ChronoUnit.MILLIS))
					.set("payment.paymentIntentId", session.paymentIntentId()));
			return OrderResponses.basic(changed != null ? changed : orders.require(order.getId(), order.getUserId()));
		}
		if (session.expiredUnpaid()) {
			management.cancelExpiredStripe(order.getId());
			return OrderResponses.basic(orders.require(order.getId(), order.getUserId()));
		}
		Order latest = orders.require(order.getId(), order.getUserId());
		if (latest.getStatus() != OrderStatus.PENDING || latest.getPayment().getStatus() != PaymentStatus.UNPAID) {
			return OrderResponses.basic(latest);
		}
		if (session.openUnpaid() && session.expiresAt().isAfter(Instant.now())) {
			return OrderResponses.basic(latest, session.url());
		}
		throw new CheckoutUnavailableException("STRIPE_CHECKOUT_RETRY", "Chưa xác định được trạng thái thanh toán Stripe.");
	}

	private Order updatePending(Order current, Update update) {
		var query = OrderQueries.scope(current.getId(), current.getUserId()).addCriteria(
				Criteria.where("status").is(OrderStatus.PENDING)
						.and("paymentMethod").is(PaymentMethod.STRIPE)
						.and("payment.status").is(PaymentStatus.UNPAID)
						.and("payment.checkoutSessionId").is(current.getPayment().getCheckoutSessionId())
						.and("updatedAt").is(current.getUpdatedAt()));
		Instant now = Instant.now().truncatedTo(ChronoUnit.MILLIS);
		if (!now.isAfter(current.getUpdatedAt())) now = current.getUpdatedAt().plusMillis(1);
		return mongo.findAndModify(query, update.set("updatedAt", now),
				FindAndModifyOptions.options().returnNew(true), Order.class);
	}

	// Recover abandoned reservations, including when an earlier request crashed
	// between committing the order and saving its Checkout Session.
	@Scheduled(fixedDelay = 60_000)
	void reconcilePendingOrders() {
		if (!stripe.enabledForSandbox()) return;
		var query = Query.query(Criteria.where("paymentMethod").is(PaymentMethod.STRIPE)
				.and("status").is(OrderStatus.PENDING).and("payment.status").is(PaymentStatus.UNPAID)
				.orOperator(Criteria.where("payment.checkoutSessionId").ne(null),
						Criteria.where("payment.expiresAt").lte(Instant.now())))
				.with(Sort.by("payment.expiresAt"));
		for (Order order : mongo.find(query, Order.class)) {
			try {
				if (order.getPayment().getCheckoutSessionId() == null) {
					management.cancelUnattachedStripe(order.getId());
				} else {
					StripeCheckoutClient.Session session = stripe.retrieve(order);
					if (session.paid() || session.expiredUnpaid()) reconcile(order, session);
					else if ("open".equals(session.status()) && "unpaid".equals(session.paymentStatus())
							&& !session.expiresAt().isAfter(Instant.now())) {
						management.cancelExpiredStripe(order.getId());
					}
				}
			} catch (RuntimeException ex) {
				LOG.warn("Stripe reconciliation for order {} will retry: {}", order.getId(), ex.getClass().getSimpleName());
			}
		}
	}
}
