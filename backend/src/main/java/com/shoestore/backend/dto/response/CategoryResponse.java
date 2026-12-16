package com.shoestore.backend.dto.response;

import com.shoestore.backend.enums.CatalogStatus;

public record CategoryResponse(String _id, String name, String description, CatalogStatus status,
		String createdAt, long productCount, String cover) {
}
