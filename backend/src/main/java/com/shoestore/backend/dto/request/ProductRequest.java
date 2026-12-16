package com.shoestore.backend.dto.request;

import com.shoestore.backend.enums.CatalogStatus;
import com.shoestore.backend.enums.Gender;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;
import java.util.Map;

public record ProductRequest(
		@NotBlank(message = "Vui lòng nhập tên sản phẩm.")
		@Size(max = 120, message = "Tên sản phẩm tối đa 120 ký tự.") String name,
		@NotBlank(message = "Vui lòng nhập thương hiệu.")
		@Size(max = 80, message = "Thương hiệu tối đa 80 ký tự.") String brand,
		@Size(max = 5000, message = "Mô tả tối đa 5000 ký tự.") String description,
		@NotBlank(message = "Vui lòng chọn danh mục.") String categoryId,
		@NotNull(message = "Vui lòng chọn giới tính.") Gender gender,
		@NotNull(message = "Vui lòng nhập giá bán.")
		@Positive(message = "Giá bán phải lớn hơn 0.")
		@Max(value = 9007199254740991L, message = "Giá bán vượt phạm vi biểu diễn của giao diện.") Long price,
		Map<String, Object> attributes,
		@Size(max = 24, message = "Tối đa 24 ảnh.") List<@NotBlank(message = "Đường dẫn ảnh không được rỗng.")
				@Size(max = 2048, message = "Đường dẫn ảnh quá dài.") String> images,
		@NotEmpty(message = "Vui lòng thêm ít nhất một biến thể.")
		@Size(max = 300, message = "Tối đa 300 biến thể.") List<@NotNull(message = "Biến thể không được rỗng.") @Valid VariantRequest> variants,
		CatalogStatus status) {
}
