package com.shoestore.backend.dto.response;

import com.shoestore.backend.enums.ReviewStatus;
import java.time.Instant;
import java.util.List;

public record ReviewEligibilityResponse(boolean hasPurchased, List<OrderEligibility> orders,
		List<OrderEligibility> eligible, List<ReviewResponse> mine) {
	public record OrderEligibility(String orderId, String orderCode, Instant completedAt, String reviewId,
			ReviewStatus reviewStatus, boolean canReview) {
	}
}
