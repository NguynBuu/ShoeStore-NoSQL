package com.shoestore.backend.dto.response;

import com.shoestore.backend.enums.CatalogStatus;

public record VariantResponse(String sku, Double size, String color, Integer stock, CatalogStatus status) {
}
