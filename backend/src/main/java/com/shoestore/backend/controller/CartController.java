package com.shoestore.backend.controller;

import com.shoestore.backend.dto.request.AddCartItemRequest;
import com.shoestore.backend.dto.request.UpdateCartItemRequest;
import com.shoestore.backend.dto.response.CartResponse;
import com.shoestore.backend.service.CartService;
import jakarta.validation.Valid;
import org.bson.types.ObjectId;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/cart")
public class CartController {
	private final CartService cart;

	public CartController(CartService cart) {
		this.cart = cart;
	}

	@GetMapping
	public CartResponse get(@AuthenticationPrincipal Jwt jwt) {
		return cart.get(new ObjectId(jwt.getSubject()));
	}

	@PostMapping("/items")
	public CartResponse add(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody AddCartItemRequest request) {
		return cart.add(new ObjectId(jwt.getSubject()), request);
	}

	@PutMapping("/items/{productId}/{sku}")
	public CartResponse updateQuantity(@AuthenticationPrincipal Jwt jwt, @PathVariable String productId,
			@PathVariable String sku, @Valid @RequestBody UpdateCartItemRequest request) {
		return cart.updateQuantity(new ObjectId(jwt.getSubject()), productId, sku, request);
	}

	@DeleteMapping("/items/{productId}/{sku}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void remove(@AuthenticationPrincipal Jwt jwt, @PathVariable String productId, @PathVariable String sku) {
		cart.remove(new ObjectId(jwt.getSubject()), productId, sku);
	}
}
