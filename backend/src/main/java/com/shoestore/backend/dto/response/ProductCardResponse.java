package com.shoestore.backend.dto.response;

import com.shoestore.backend.enums.CatalogStatus;
import com.shoestore.backend.enums.Gender;
import java.util.List;

public record ProductCardResponse(String _id, String categoryId, String categoryName, String name, String brand,
		Gender gender, Long price, String image, CatalogStatus status, String createdAt, double rating,
		long reviewCount, long sold, long totalStock, boolean inStock, boolean lowStock,
		List<String> colors, List<Double> sizes) {
}
