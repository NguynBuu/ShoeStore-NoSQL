package com.shoestore.backend.config;

import java.util.Base64;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("shoestore.jwt")
public record JwtProperties(String secret, long expirationSeconds) {

	public JwtProperties {
		decode(secret);
		if (expirationSeconds < 1 || expirationSeconds > 86400) {
			throw new IllegalArgumentException("JWT_EXPIRATION_SECONDS phải từ 1 đến 86400.");
		}
	}

	SecretKey signingKey() {
		return new SecretKeySpec(decode(secret), "HmacSHA256");
	}

	private static byte[] decode(String value) {
		byte[] bytes;
		try {
			bytes = Base64.getDecoder().decode(value == null ? "" : value);
		} catch (IllegalArgumentException ex) {
			throw invalidSecret();
		}
		if (bytes.length < 32) throw invalidSecret();
		return bytes;
	}

	private static IllegalArgumentException invalidSecret() {
		return new IllegalArgumentException("Hãy đặt JWT_SECRET dạng Base64 của ít nhất 32 byte ngẫu nhiên.");
	}

	@Override
	public String toString() {
		return "JwtProperties[expirationSeconds=" + expirationSeconds + "]";
	}
}
