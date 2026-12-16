package com.shoestore.backend.dto.response;

import java.util.List;

public record HomeResponse(List<CategoryResponse> categories, List<ProductCardResponse> newArrivals,
		List<ProductCardResponse> featured, List<ProductCardResponse> bestSellers) {
}
