package com.shoestore.backend.dto.response;

public record OrderItemResponse(String productId, String sku, String productName, String image,
		Double size, String color, long unitPrice, int quantity, long totalPrice) {
}
