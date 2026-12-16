package com.shoestore.backend.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.shoestore.backend.enums.ReviewStatus;
import java.time.Instant;

public record ReviewResponse(@JsonProperty("_id") String id, String productId, String orderId, int rating,
		String comment, ReviewStatus status, Instant createdAt, Instant updatedAt) {
}
