package com.shoestore.backend.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonUnwrapped;
import java.time.Instant;
import java.util.Map;

public record OrderDetailResponse(@JsonUnwrapped OrderResponse order, Instant completedAt,
		Instant cancelledAt, String cancelReason,
		@JsonInclude(JsonInclude.Include.NON_NULL) Map<String, OrderReviewState> reviews) {
}
