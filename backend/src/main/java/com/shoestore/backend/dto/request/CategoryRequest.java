package com.shoestore.backend.dto.request;

import com.shoestore.backend.enums.CatalogStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CategoryRequest(
		@NotBlank(message = "Vui lòng nhập tên danh mục.")
		@Size(max = 60, message = "Tên danh mục tối đa 60 ký tự.") String name,
		@Size(max = 300, message = "Mô tả tối đa 300 ký tự.") String description,
		CatalogStatus status) {
}
