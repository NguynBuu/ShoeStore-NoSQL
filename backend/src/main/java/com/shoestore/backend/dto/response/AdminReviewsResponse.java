package com.shoestore.backend.dto.response;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import java.util.List;

public record AdminReviewsResponse(PageResponse<AdminReview> page, Summary summary, List<ProductOption> products) {
	public record AdminReview(@JsonUnwrapped ReviewResponse review, String productName, String productImage,
			String customerName, String orderCode) {
	}

	public record Summary(long total, long visible, long hidden, long deleted, double average) {
	}

	public record ProductOption(String id, String name) {
	}
}
