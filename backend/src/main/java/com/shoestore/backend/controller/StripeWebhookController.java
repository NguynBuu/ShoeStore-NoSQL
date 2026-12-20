package com.shoestore.backend.controller;

import com.shoestore.backend.service.StripeWebhookService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/payments/stripe")
public class StripeWebhookController {
	private final StripeWebhookService webhooks;

	public StripeWebhookController(StripeWebhookService webhooks) {
		this.webhooks = webhooks;
	}

	@PostMapping("/webhook")
	public ResponseEntity<Void> receive(@RequestBody byte[] payload,
			@RequestHeader(value = "Stripe-Signature", required = false) String signature) {
		webhooks.receive(payload, signature);
		return ResponseEntity.noContent().build();
	}
}
