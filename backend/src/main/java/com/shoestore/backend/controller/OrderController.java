package com.shoestore.backend.controller;

import com.shoestore.backend.dto.request.CheckoutRequest;
import com.shoestore.backend.dto.request.CancelOrderRequest;
import com.shoestore.backend.dto.request.OrderSearchRequest;
import com.shoestore.backend.dto.response.OrderDetailResponse;
import com.shoestore.backend.dto.response.OrderPageResponse;
import com.shoestore.backend.dto.response.OrderResponse;
import com.shoestore.backend.enums.OrderStatus;
import com.shoestore.backend.service.OrderManagementService;
import com.shoestore.backend.service.OrderService;
import jakarta.validation.Valid;
import org.bson.types.ObjectId;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/orders")
public class OrderController {
	public static final String IDEMPOTENCY_KEY = "Idempotency-Key";
	private final OrderService orders;
	private final OrderManagementService management;

	public OrderController(OrderService orders, OrderManagementService management) {
		this.orders = orders;
		this.management = management;
	}

	@PostMapping
	public ResponseEntity<OrderResponse> checkout(@AuthenticationPrincipal Jwt jwt,
			@RequestHeader(value = IDEMPOTENCY_KEY, required = false) String key,
			@Valid @RequestBody CheckoutRequest request) {
		var result = orders.checkout(new ObjectId(jwt.getSubject()), key, request);
		return ResponseEntity.status(result.replayed() ? HttpStatus.OK : HttpStatus.CREATED)
				.cacheControl(CacheControl.noStore()).body(result.order());
	}

	@GetMapping("/me")
	public OrderPageResponse<OrderDetailResponse> history(@AuthenticationPrincipal Jwt jwt,
			@RequestParam(required = false) String q, @RequestParam(required = false) OrderStatus status,
			@RequestParam(required = false) Integer page, @RequestParam(required = false) Integer size) {
		return management.customerOrders(new ObjectId(jwt.getSubject()),
				new OrderSearchRequest(q, status, null, null, page, size));
	}

	@GetMapping("/me/{id}")
	public OrderDetailResponse detail(@AuthenticationPrincipal Jwt jwt, @PathVariable String id) {
		return management.customerOrder(new ObjectId(jwt.getSubject()), id);
	}

	@PostMapping("/me/{id}/confirm-received")
	public OrderDetailResponse confirmReceived(@AuthenticationPrincipal Jwt jwt, @PathVariable String id) {
		return management.confirmReceived(new ObjectId(jwt.getSubject()), id);
	}

	@PostMapping("/me/{id}/cancel")
	public OrderDetailResponse cancel(@AuthenticationPrincipal Jwt jwt, @PathVariable String id,
			@Valid @RequestBody CancelOrderRequest request) {
		return management.cancelCustomer(new ObjectId(jwt.getSubject()), id, request);
	}
}
