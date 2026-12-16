package com.shoestore.backend.dto.response;

import com.shoestore.backend.dto.request.InventorySearchRequest.Availability;
import com.shoestore.backend.enums.CatalogStatus;

public record InventoryRowResponse(String productId, String productName, CatalogStatus productStatus,
		String categoryId, String categoryName, String image, String sku, Double size, String color,
		Integer stock, CatalogStatus status, Availability availability) {
}
