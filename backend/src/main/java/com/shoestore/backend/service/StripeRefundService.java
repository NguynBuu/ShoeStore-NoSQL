package com.shoestore.backend.service;

import com.shoestore.backend.document.Order;
import com.shoestore.backend.enums.OrderStatus;
import com.shoestore.backend.enums.PaymentMethod;
import com.shoestore.backend.enums.PaymentStatus;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

@Service
class StripeRefundService {
	private static final Logger LOG = LoggerFactory.getLogger(StripeRefundService.class);
	private final StripeCheckoutClient stripe;
	private final OrderQueries orders;
	private final MongoTemplate mongo;

	StripeRefundService(StripeCheckoutClient stripe, OrderQueries orders, MongoTemplate mongo) {
		this.stripe = stripe;
		this.orders = orders;
		this.mongo = mongo;
	}

	// Invoked only after cancellation and restocking have committed.
	Order tryRefund(Order order) {
		if (!pending(order)) return order;
		try {
			Order current = orders.require(order.getId(), order.getUserId());
			if (!pending(current)) return current;
			StripeCheckoutClient.Refund refund = stripe.reconcileRefund(current);
			var payment = current.getPayment();
			Update update = new Update().set("payment.refundProviderStatus", refund.status());
			Instant now = Instant.now().truncatedTo(ChronoUnit.MILLIS);
			if (refund.succeeded()) {
				update.set("payment.refundId", refund.id()).set("payment.status", PaymentStatus.REFUNDED).set("payment.refundedAt", now);
			} else if (refund.failed() && refund.id().equals(payment.getRefundId())) {
				// Only a verified terminal failure permits a fresh idempotency key.
				int attempt = payment.getRefundAttempt() == null ? 0 : payment.getRefundAttempt();
				update.set("payment.refundAttempt", Math.addExact(attempt, 1)).unset("payment.refundId");
			} else {
				update.set("payment.refundId", refund.id());
			}
			if (!now.isAfter(current.getUpdatedAt())) now = current.getUpdatedAt().plusMillis(1);
			var query = OrderQueries.scope(current.getId(), current.getUserId()).addCriteria(
					Criteria.where("status").is(OrderStatus.CANCELLED).and("paymentMethod").is(PaymentMethod.STRIPE)
							.and("payment.status").is(PaymentStatus.REFUND_PENDING)
							.and("payment.refundId").is(payment.getRefundId())
							.and("payment.refundAttempt").is(payment.getRefundAttempt())
							.and("updatedAt").is(current.getUpdatedAt()));
			Order changed = mongo.findAndModify(query, update.set("updatedAt", now),
					FindAndModifyOptions.options().returnNew(true), Order.class);
			return changed != null ? changed : orders.require(current.getId(), current.getUserId());
		} catch (RuntimeException ex) {
			// The cancellation is already durable. Retain REFUND_PENDING and retry
			// via a later cancellation replay or the scheduled reconciler.
			LOG.warn("Stripe refund for order {} will retry: {}", order.getId(), ex.getClass().getSimpleName());
			return order;
		}
	}

	private boolean pending(Order order) {
		return order.getStatus() == OrderStatus.CANCELLED && order.getPaymentMethod() == PaymentMethod.STRIPE
				&& order.getPayment() != null && order.getPayment().getStatus() == PaymentStatus.REFUND_PENDING;
	}

	@Scheduled(fixedDelay = 60_000)
	void retryPendingRefunds() {
		if (!stripe.enabledForSandbox()) return;
		Query query = Query.query(Criteria.where("status").is(OrderStatus.CANCELLED)
				.and("paymentMethod").is(PaymentMethod.STRIPE)
				.and("payment.status").is(PaymentStatus.REFUND_PENDING));
		for (Order order : mongo.find(query, Order.class)) tryRefund(order);
	}
}
