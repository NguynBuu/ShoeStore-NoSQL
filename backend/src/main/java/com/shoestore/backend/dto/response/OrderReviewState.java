package com.shoestore.backend.dto.response;

import com.shoestore.backend.enums.ReviewStatus;

public record OrderReviewState(String reviewId, ReviewStatus status, Integer rating, boolean canReview) {
}
