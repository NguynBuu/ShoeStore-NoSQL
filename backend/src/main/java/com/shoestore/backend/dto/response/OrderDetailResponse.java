package com.shoestore.backend.dto.response;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import java.time.Instant;

public record OrderDetailResponse(@JsonUnwrapped OrderResponse order, Instant completedAt,
		Instant cancelledAt, String cancelReason) {
}
