package com.shoestore.backend.controller;

import com.shoestore.backend.dto.request.CheckoutRequest;
import com.shoestore.backend.dto.response.OrderResponse;
import com.shoestore.backend.service.OrderService;
import jakarta.validation.Valid;
import org.bson.types.ObjectId;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/orders")
public class OrderController {
	public static final String IDEMPOTENCY_KEY = "Idempotency-Key";
	private final OrderService orders;

	public OrderController(OrderService orders) {
		this.orders = orders;
	}

	@PostMapping
	public ResponseEntity<OrderResponse> checkout(@AuthenticationPrincipal Jwt jwt,
			@RequestHeader(value = IDEMPOTENCY_KEY, required = false) String key,
			@Valid @RequestBody CheckoutRequest request) {
		var result = orders.checkout(new ObjectId(jwt.getSubject()), key, request);
		return ResponseEntity.status(result.replayed() ? HttpStatus.OK : HttpStatus.CREATED)
				.cacheControl(CacheControl.noStore()).body(result.order());
	}
}
