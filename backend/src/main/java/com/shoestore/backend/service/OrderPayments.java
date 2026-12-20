package com.shoestore.backend.service;

import com.shoestore.backend.document.Order;
import com.shoestore.backend.document.embedded.Payment;
import com.shoestore.backend.enums.OrderStatus;
import com.shoestore.backend.enums.PaymentMethod;
import com.shoestore.backend.enums.PaymentStatus;
import java.time.Instant;

final class OrderPayments {
	private OrderPayments() {
	}

	static Payment cod(long amount, OrderStatus orderStatus, Instant completedAt) {
		Payment payment = new Payment();
		payment.setAmount(amount);
		payment.setCurrency("VND");
		payment.setStatus(switch (orderStatus) {
			case COMPLETED -> PaymentStatus.PAID;
			case CANCELLED -> PaymentStatus.VOIDED;
			default -> PaymentStatus.UNPAID;
		});
		if (orderStatus == OrderStatus.COMPLETED) payment.setPaidAt(completedAt);
		return payment;
	}

	static Payment stripeReservation(long amount, Instant expiresAt) {
		Payment payment = new Payment();
		payment.setAmount(amount);
		payment.setCurrency("VND");
		payment.setStatus(PaymentStatus.UNPAID);
		payment.setExpiresAt(expiresAt);
		return payment;
	}

	static Payment effective(Order order) {
		if (order.getPayment() != null) return order.getPayment();
		// Older COD records have no embedded payment. Derive it without writing to MongoDB.
		return order.getPaymentMethod() == PaymentMethod.COD
				? cod(order.getTotalAmount(), order.getStatus(), order.getCompletedAt()) : null;
	}
}
