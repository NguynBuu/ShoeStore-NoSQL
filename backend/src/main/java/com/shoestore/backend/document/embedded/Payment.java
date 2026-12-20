package com.shoestore.backend.document.embedded;

import com.shoestore.backend.enums.PaymentStatus;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class Payment {

	private PaymentStatus status;
	private Long amount;
	private String currency;
	private String checkoutSessionId;
	private String paymentIntentId;
	private String refundId;
	private Integer refundAttempt;
	private String refundProviderStatus;
	private Instant expiresAt;
	private Instant paidAt;
	private Instant refundedAt;
}
