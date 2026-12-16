package com.shoestore.backend.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;

public record StockUpdateRequest(
		@NotNull(message = "Vui lòng nhập tồn kho.")
		@PositiveOrZero(message = "Tồn kho phải là số nguyên không âm.") Integer stock,
		@NotNull(message = "Vui lòng cung cấp tồn kho đã đọc.")
		@PositiveOrZero(message = "Tồn kho đã đọc phải là số nguyên không âm.") Integer expectedStock) {
}
