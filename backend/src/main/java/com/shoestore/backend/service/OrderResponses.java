package com.shoestore.backend.service;

import com.shoestore.backend.document.Order;
import com.shoestore.backend.dto.response.AdminOrderResponse;
import com.shoestore.backend.dto.response.OrderDetailResponse;
import com.shoestore.backend.dto.response.OrderItemResponse;
import com.shoestore.backend.dto.response.OrderResponse;
import com.shoestore.backend.dto.response.ShippingAddressResponse;

final class OrderResponses {
	private OrderResponses() {
	}

	static OrderResponse basic(Order order) {
		var items = order.getItems().stream().map(item -> new OrderItemResponse(item.getProductId().toHexString(),
				item.getSku(), item.getProductName(), item.getImage(), item.getSize(), item.getColor(),
				item.getUnitPrice(), item.getQuantity(), item.getTotalPrice())).toList();
		var address = order.getShippingAddress();
		var shipping = new ShippingAddressResponse(address.getRecipientName(), address.getPhone(),
				address.getAddress(), address.getProvince(), address.getNote());
		return new OrderResponse(order.getId().toHexString(), order.getOrderCode(), items, shipping, order.getSubtotal(),
				order.getShippingFee(), order.getTotalAmount(), order.getPaymentMethod(), order.getStatus(),
				order.getCreatedAt(), order.getUpdatedAt());
	}

	static OrderDetailResponse detail(Order order) {
		return new OrderDetailResponse(basic(order), order.getCompletedAt(), order.getCancelledAt(), order.getCancelReason());
	}

	static AdminOrderResponse admin(Order order, AdminOrderResponse.Customer customer) {
		return new AdminOrderResponse(detail(order), customer);
	}
}
