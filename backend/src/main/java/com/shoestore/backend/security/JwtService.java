package com.shoestore.backend.security;

import com.shoestore.backend.config.JwtProperties;
import com.shoestore.backend.document.User;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;

@Service
public class JwtService {
	public static final String ISSUER = "ShoeStore";
	public static final String AUDIENCE = "shoestore-api";
	private final JwtEncoder encoder;
	private final JwtProperties properties;

	public JwtService(JwtEncoder encoder, JwtProperties properties) {
		this.encoder = encoder;
		this.properties = properties;
	}

	public String issue(User user) {
		Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
		JwtClaimsSet claims = JwtClaimsSet.builder()
				.issuer(ISSUER).audience(List.of(AUDIENCE))
				.subject(user.getId().toHexString()).issuedAt(now).expiresAt(now.plusSeconds(expiresIn()))
				.claim("role", user.getRole().name()).claim("rev", revision(user)).build();
		return encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
				.getTokenValue();
	}

	public long expiresIn() {
		return properties.expirationSeconds();
	}

	static long revision(User user) {
		return user.getUpdatedAt() == null ? 0 : user.getUpdatedAt().toEpochMilli();
	}
}
