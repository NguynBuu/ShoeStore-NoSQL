package com.shoestore.backend.dto.response;

import java.util.List;

public record CartResponse(List<CartItemResponse> items, long subtotal, long shippingFee, long total,
		long totalQuantity, boolean hasIssues, boolean canCheckout) {
}
