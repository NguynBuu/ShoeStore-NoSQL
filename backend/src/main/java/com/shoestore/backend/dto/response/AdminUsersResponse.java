package com.shoestore.backend.dto.response;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import com.shoestore.backend.enums.OrderStatus;
import java.util.List;

public record AdminUsersResponse(PageResponse<Row> page, Summary summary) {
	public record Row(@JsonUnwrapped PublicUserResponse user, long orderCount, long totalSpent) {
	}

	public record Summary(long total, long active, long locked) {
	}

	public record Detail(PublicUserResponse user, List<OrderSummary> orders, Stats stats) {
	}

	public record OrderSummary(String _id, String orderCode, String createdAt, long totalAmount, OrderStatus status) {
	}

	public record Stats(long orderCount, long completed, long totalSpent, long reviews) {
	}
}
