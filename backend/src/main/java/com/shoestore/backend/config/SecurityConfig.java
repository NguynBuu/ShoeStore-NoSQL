package com.shoestore.backend.config;

import com.shoestore.backend.security.AccountJwtConverter;
import com.shoestore.backend.security.JwtService;
import com.shoestore.backend.security.SecurityErrors;
import jakarta.servlet.DispatcherType;
import java.time.Duration;
import java.time.Instant;
import org.bson.types.ObjectId;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtIssuerValidator;
import org.springframework.security.oauth2.jwt.JwtTimestampValidator;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
@EnableConfigurationProperties(JwtProperties.class)
public class SecurityConfig {

	@Bean
	@ConditionalOnWebApplication(type = ConditionalOnWebApplication.Type.SERVLET)
	SecurityFilterChain apiSecurity(HttpSecurity http, AccountJwtConverter accounts, SecurityErrors errors) throws Exception {
		return http.cors(Customizer.withDefaults())
				.csrf(AbstractHttpConfigurer::disable)
				.sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
				.requestCache(AbstractHttpConfigurer::disable)
				.logout(AbstractHttpConfigurer::disable)
				.exceptionHandling(config -> config.authenticationEntryPoint(errors).accessDeniedHandler(errors))
				.authorizeHttpRequests(auth -> auth
						.dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
						.requestMatchers(HttpMethod.GET, "/uploads/products/**").permitAll()
						.requestMatchers(HttpMethod.HEAD, "/uploads/products/**").permitAll()
						.requestMatchers(HttpMethod.GET, "/api/health", "/api/categories", "/api/categories/{id}",
								"/api/products", "/api/products/{id}", "/api/products/{id}/related", "/api/products/{id}/reviews",
								"/api/products/filter-options", "/api/products/facets", "/api/products/new-arrivals",
								"/api/products/featured", "/api/products/best-sellers", "/api/home").permitAll()
						.requestMatchers(HttpMethod.POST, "/api/auth/register", "/api/auth/login", "/api/payments/stripe/webhook").permitAll()
						.requestMatchers(HttpMethod.GET, "/api/users/me").authenticated()
						.requestMatchers(HttpMethod.PUT, "/api/users/me", "/api/users/me/password").authenticated()
						.requestMatchers(HttpMethod.GET, "/api/cart", "/api/orders/me", "/api/orders/me/{id}").hasRole("CUSTOMER")
						.requestMatchers(HttpMethod.POST, "/api/cart/items", "/api/orders", "/api/orders/me/{id}/cancel", "/api/orders/me/{id}/confirm-received").hasRole("CUSTOMER")
						.requestMatchers(HttpMethod.PUT, "/api/cart/items/{productId}/{sku}").hasRole("CUSTOMER")
						.requestMatchers(HttpMethod.DELETE, "/api/cart/items/{productId}/{sku}").hasRole("CUSTOMER")
						.requestMatchers(HttpMethod.GET, "/api/products/{id}/reviews/me").hasRole("CUSTOMER")
						.requestMatchers(HttpMethod.POST, "/api/reviews").hasRole("CUSTOMER")
						.requestMatchers(HttpMethod.PUT, "/api/reviews/{id}").hasRole("CUSTOMER")
						.requestMatchers(HttpMethod.DELETE, "/api/reviews/{id}").hasRole("CUSTOMER")
						.requestMatchers("/api/admin/**").hasRole("ADMIN")
						.anyRequest().denyAll())
				.oauth2ResourceServer(resource -> resource.authenticationEntryPoint(errors).accessDeniedHandler(errors)
						.jwt(jwt -> jwt.jwtAuthenticationConverter(accounts)))
				.build();
	}

	@Bean
	PasswordEncoder passwordEncoder() {
		return new BCryptPasswordEncoder();
	}

	@Bean
	JwtEncoder jwtEncoder(JwtProperties properties) {
		return NimbusJwtEncoder.withSecretKey(properties.signingKey()).algorithm(MacAlgorithm.HS256).build();
	}

	@Bean
	JwtDecoder jwtDecoder(JwtProperties properties) {
		NimbusJwtDecoder decoder = NimbusJwtDecoder.withSecretKey(properties.signingKey())
				.macAlgorithm(MacAlgorithm.HS256).build();
		decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
				new JwtTimestampValidator(Duration.ZERO), new JwtIssuerValidator(JwtService.ISSUER), jwt -> {
					String subject = jwt.getSubject();
					Instant issued = jwt.getIssuedAt();
					Instant expires = jwt.getExpiresAt();
					boolean valid = subject != null && ObjectId.isValid(subject)
							&& jwt.getAudience() != null && jwt.getAudience().contains(JwtService.AUDIENCE)
							&& issued != null && !issued.isAfter(Instant.now().plusSeconds(5))
							&& expires != null && expires.isAfter(issued)
							&& jwt.getClaim("rev") instanceof Number;
					return valid ? OAuth2TokenValidatorResult.success()
							: OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_token"));
				}));
		return decoder;
	}
}
