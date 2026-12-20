package com.shoestore.backend.dto.request;

import com.shoestore.backend.enums.CatalogStatus;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

public record VariantRequest(
		@NotBlank(message = "Vui lòng nhập SKU.") @Size(max = 80, message = "SKU tối đa 80 ký tự.") String sku,
		@NotNull(message = "Vui lòng chọn size.")
		@DecimalMin(value = "35", message = "Size phải nằm trong khoảng 35–46.")
		@DecimalMax(value = "46", message = "Size phải nằm trong khoảng 35–46.") Double size,
		@NotBlank(message = "Vui lòng nhập màu.") @Size(max = 60, message = "Màu tối đa 60 ký tự.") String color,
		@NotNull(message = "Vui lòng nhập tồn kho.")
		@PositiveOrZero(message = "Tồn kho phải là số nguyên không âm.") Integer stock,
		@NotNull(message = "Vui lòng chọn trạng thái biến thể.") CatalogStatus status) {
}
