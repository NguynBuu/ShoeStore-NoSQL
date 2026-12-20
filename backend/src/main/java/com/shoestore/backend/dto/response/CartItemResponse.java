package com.shoestore.backend.dto.response;

public record CartItemResponse(String productId, String sku, int quantity, String name, String brand,
		String image, Double size, String color, long price, int stock, Long totalPrice, CartItemIssueResponse issue) {
}
