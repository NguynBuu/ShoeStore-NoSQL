package com.shoestore.backend.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.Instant;

public record ProductReviewsResponse(PageResponse<PublicReview> page, ProductDetailResponse.RatingSummary summary) {
	public record PublicReview(@JsonProperty("_id") String id, int rating, String comment, String userName,
			boolean isMine, Instant createdAt, Instant updatedAt) {
	}
}
