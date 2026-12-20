package com.shoestore.backend.dto.response;

public record CartItemIssueResponse(Type type, String message) {
	public enum Type {
		PRODUCT_NOT_FOUND,
		PRODUCT_INACTIVE,
		CATEGORY_INACTIVE,
		VARIANT_UNAVAILABLE,
		OUT_OF_STOCK,
		INSUFFICIENT_STOCK,
		AMOUNT_OVERFLOW
	}
}
