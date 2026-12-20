package com.shoestore.backend.service;

import com.shoestore.backend.document.Order;
import com.shoestore.backend.dto.response.AdminOrderResponse;
import com.shoestore.backend.dto.response.OrderDetailResponse;
import com.shoestore.backend.dto.response.OrderItemResponse;
import com.shoestore.backend.dto.response.OrderResponse;
import com.shoestore.backend.dto.response.OrderReviewState;
import com.shoestore.backend.dto.response.PaymentResponse;
import com.shoestore.backend.dto.response.ShippingAddressResponse;
import java.util.Map;

final class OrderResponses {
	private OrderResponses() {
	}

	static OrderResponse basic(Order order) {
		return basic(order, null);
	}

	static OrderResponse basic(Order order, String checkoutUrl) {
		var items = order.getItems().stream().map(item -> new OrderItemResponse(item.getProductId().toHexString(),
				item.getSku(), item.getProductName(), item.getImage(), item.getSize(), item.getColor(),
				item.getUnitPrice(), item.getQuantity(), item.getTotalPrice())).toList();
		var address = order.getShippingAddress();
		var shipping = new ShippingAddressResponse(address.getRecipientName(), address.getPhone(),
				address.getAddress(), address.getProvince(), address.getNote());
		return new OrderResponse(order.getId().toHexString(), order.getOrderCode(), items, shipping, order.getSubtotal(),
				order.getShippingFee(), order.getTotalAmount(), order.getPaymentMethod(), payment(order, checkoutUrl), order.getStatus(),
				order.getCreatedAt(), order.getUpdatedAt());
	}

	private static PaymentResponse payment(Order order, String checkoutUrl) {
		var payment = OrderPayments.effective(order);
		if (payment == null) return null;
		return new PaymentResponse(payment.getStatus(), payment.getAmount(), payment.getCurrency(),
				payment.getCheckoutSessionId(), payment.getPaymentIntentId(), payment.getRefundId(),
				payment.getRefundAttempt(), payment.getRefundProviderStatus(),
				payment.getExpiresAt(), payment.getPaidAt(), payment.getRefundedAt(), checkoutUrl);
	}

	static OrderDetailResponse detail(Order order) {
		return detail(order, null);
	}

	static OrderDetailResponse detail(Order order, Map<String, OrderReviewState> reviews) {
		return new OrderDetailResponse(basic(order), order.getCompletedAt(), order.getCancelledAt(), order.getCancelReason(), reviews);
	}

	static AdminOrderResponse admin(Order order, AdminOrderResponse.Customer customer) {
		return new AdminOrderResponse(detail(order), customer);
	}
}
