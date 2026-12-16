package com.shoestore.backend.dto.request;

import com.shoestore.backend.enums.CatalogStatus;
import jakarta.validation.constraints.*;

public record InventorySearchRequest(
		@Size(max = 100, message = "Từ khóa tối đa 100 ký tự.") String q,
		String categoryId, String productId, CatalogStatus status, Availability availability,
		@Min(value = 1, message = "Trang bắt đầu từ 1.") Integer page,
		@Min(value = 1, message = "Kích thước trang tối thiểu là 1.")
		@Max(value = 100, message = "Kích thước trang tối đa là 100.") Integer size) {

	public enum Availability {
		OUT_OF_STOCK, LOW_STOCK, IN_STOCK
	}
}
