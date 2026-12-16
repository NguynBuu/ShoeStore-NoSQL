package com.shoestore.backend.service;

import com.shoestore.backend.enums.OrderStatus;
import com.shoestore.backend.exception.ConflictException;

final class OrderTransitions {
	private OrderTransitions() {
	}

	static void check(OrderStatus from, OrderStatus to, boolean customer) {
		if (from == to) return;
		boolean allowed = switch (from) {
			case PENDING -> to == OrderStatus.CANCELLED || (!customer && to == OrderStatus.CONFIRMED);
			case CONFIRMED -> !customer && (to == OrderStatus.SHIPPING || to == OrderStatus.CANCELLED);
			case SHIPPING -> !customer && to == OrderStatus.COMPLETED;
			case COMPLETED, CANCELLED -> false;
		};
		if (!allowed) {
			throw new ConflictException("INVALID_ORDER_TRANSITION", "Không thể chuyển đơn hàng sang trạng thái đã chọn.");
		}
	}
}
