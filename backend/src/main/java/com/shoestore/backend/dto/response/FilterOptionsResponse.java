package com.shoestore.backend.dto.response;

import com.shoestore.backend.enums.Gender;
import java.util.List;

public record FilterOptionsResponse(List<CategoryResponse> categories, List<BrandCount> brands, List<Gender> genders,
		List<Double> sizes, List<String> colors, Long minPrice, Long maxPrice) {
	public record BrandCount(String name, long count) {
	}
}
