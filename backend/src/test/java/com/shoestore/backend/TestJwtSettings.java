package com.shoestore.backend;

import java.security.SecureRandom;
import java.util.Base64;
import org.springframework.test.context.DynamicPropertyRegistry;

final class TestJwtSettings {
	private TestJwtSettings() {
	}

	static void configure(DynamicPropertyRegistry properties) {
		byte[] key = new byte[32];
		new SecureRandom().nextBytes(key);
		String secret = Base64.getEncoder().encodeToString(key);
		properties.add("shoestore.jwt.secret", () -> secret);
		properties.add("shoestore.jwt.expiration-seconds", () -> 3600);
	}
}
