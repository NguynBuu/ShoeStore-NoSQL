package com.shoestore.backend.service;

import com.shoestore.backend.exception.BadRequestException;
import com.shoestore.backend.exception.CheckoutUnavailableException;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Set;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.bson.Document;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class StripeWebhookService {
	private static final long TOLERANCE_SECONDS = 300;
	private static final Set<String> SESSION_EVENTS = Set.of("checkout.session.completed",
			"checkout.session.expired", "checkout.session.async_payment_succeeded",
			"checkout.session.async_payment_failed");
	private final StripeCheckoutService checkout;
	private final String secret;

	StripeWebhookService(StripeCheckoutService checkout,
			@Value("${shoestore.stripe.webhook-secret:}") String secret) {
		this.checkout = checkout;
		this.secret = secret;
	}

	public void receive(byte[] payload, String signature) {
		checkout.requireConfigured();
		if (!secret.matches("whsec_[A-Za-z0-9_]+")) {
			throw new CheckoutUnavailableException("STRIPE_WEBHOOK_UNAVAILABLE", "Webhook Stripe Sandbox chưa được cấu hình.");
		}
		verifySignature(payload, signature, Instant.now().getEpochSecond());

		Document event;
		Document session;
		try {
			event = Document.parse(new String(payload, StandardCharsets.UTF_8));
			if (!"event".equals(event.getString("object")) || !Boolean.FALSE.equals(event.getBoolean("livemode"))) {
				throw invalidEvent();
			}
			String eventId = event.getString("id");
			String type = event.getString("type");
			if (eventId == null || !eventId.startsWith("evt_") || type == null) throw invalidEvent();
			if (!SESSION_EVENTS.contains(type)) return;
			Document data = event.get("data", Document.class);
			session = data == null ? null : data.get("object", Document.class);
			if (session == null || !"checkout.session".equals(session.getString("object"))
					|| !Boolean.FALSE.equals(session.getBoolean("livemode"))) throw invalidEvent();
		} catch (RuntimeException ex) {
			throw invalidEvent();
		}
		checkout.reconcileWebhook(session);
	}

	private void verifySignature(byte[] payload, String header, long now) {
		if (payload == null || header == null || header.isBlank()) throw invalidSignature();
		String timestamp = null;
		List<String> signatures = new ArrayList<>();
		for (String part : header.split(",")) {
			String[] pair = part.strip().split("=", 2);
			if (pair.length != 2) continue;
			if ("t".equals(pair[0])) {
				if (timestamp != null) throw invalidSignature();
				timestamp = pair[1];
			} else if ("v1".equals(pair[0]) && pair[1].matches("[0-9a-fA-F]{64}")) {
				signatures.add(pair[1]);
			}
		}
		if (timestamp == null || !timestamp.matches("[0-9]{1,19}") || signatures.isEmpty()) throw invalidSignature();
		try {
			long signedAt = Long.parseLong(timestamp);
			if (signedAt < now - TOLERANCE_SECONDS || signedAt > now + TOLERANCE_SECONDS) throw invalidSignature();
			Mac mac = Mac.getInstance("HmacSHA256");
			mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
			mac.update((timestamp + ".").getBytes(StandardCharsets.UTF_8));
			byte[] expected = mac.doFinal(payload);
			for (String candidate : signatures) {
				if (MessageDigest.isEqual(expected, HexFormat.of().parseHex(candidate))) return;
			}
		} catch (GeneralSecurityException | IllegalArgumentException ex) {
			throw invalidSignature();
		}
		throw invalidSignature();
	}

	private static BadRequestException invalidSignature() {
		return new BadRequestException("Stripe-Signature", "Chữ ký webhook Stripe không hợp lệ.");
	}

	private static BadRequestException invalidEvent() {
		return new BadRequestException("event", "Sự kiện Stripe Sandbox không hợp lệ.");
	}
}
