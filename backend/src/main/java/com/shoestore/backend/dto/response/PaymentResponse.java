package com.shoestore.backend.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.shoestore.backend.enums.PaymentStatus;
import java.time.Instant;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record PaymentResponse(PaymentStatus status, long amount, String currency,
		String checkoutSessionId, String paymentIntentId, String refundId,
		Integer refundAttempt, String refundProviderStatus,
		Instant expiresAt, Instant paidAt, Instant refundedAt, String checkoutUrl) {
}
