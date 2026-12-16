package com.shoestore.backend;

import com.shoestore.backend.config.JwtProperties;
import java.util.Base64;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import static org.junit.jupiter.api.Assertions.assertThrows;

@SpringBootTest
class BackendApplicationTests {

	@DynamicPropertySource
	static void security(DynamicPropertyRegistry properties) {
		TestJwtSettings.configure(properties);
	}

	@Test
	void contextLoads() {
	}

	@Test
	void rejectsMissingMalformedAndShortJwtSecret() {
		assertThrows(IllegalArgumentException.class, () -> new JwtProperties("", 3600));
		assertThrows(IllegalArgumentException.class, () -> new JwtProperties("not-base64!", 3600));
		String shortKey = Base64.getEncoder().encodeToString(new byte[16]);
		assertThrows(IllegalArgumentException.class, () -> new JwtProperties(shortKey, 3600));
	}

}
