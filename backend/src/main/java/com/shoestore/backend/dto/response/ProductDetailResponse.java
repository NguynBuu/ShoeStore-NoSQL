package com.shoestore.backend.dto.response;

import com.shoestore.backend.enums.CatalogStatus;
import com.shoestore.backend.enums.Gender;
import java.util.List;
import java.util.Map;

public record ProductDetailResponse(ProductData product, CategoryResponse category, RatingSummary rating, long sold) {
	public record ProductData(String _id, String categoryId, String categoryName, String name, String brand,
			String description, Gender gender, Long price, Map<String, Object> attributes, List<String> images,
			List<VariantResponse> variants, CatalogStatus status, String createdAt, String updatedAt) {
	}

	public record RatingSummary(double average, long count, Map<Integer, Long> distribution) {
	}
}
