package com.shoestore.backend.dto.request;

import com.shoestore.backend.enums.Gender;
import jakarta.validation.constraints.*;
import java.util.List;

public record ProductSearchRequest(
		@Size(max = 100, message = "Từ khóa tối đa 100 ký tự.") String q,
		String categoryId,
		@Size(max = 50, message = "Tối đa 50 danh mục.") List<@NotBlank(message = "Danh mục không được rỗng.") String> categories,
		@Size(max = 50, message = "Tối đa 50 thương hiệu.") List<@NotBlank(message = "Thương hiệu không được rỗng.")
				@Size(max = 80, message = "Thương hiệu tối đa 80 ký tự.") String> brands,
		@Size(max = 3, message = "Tối đa 3 giá trị giới tính.") List<@NotNull(message = "Vui lòng chọn giới tính.") Gender> genders,
		@Size(max = 50, message = "Tối đa 50 size.") List<@NotNull(message = "Size không được rỗng.")
				@DecimalMin(value = "35", message = "Size phải nằm trong khoảng 35–46.")
				@DecimalMax(value = "46", message = "Size phải nằm trong khoảng 35–46.") Double> sizes,
		@Size(max = 50, message = "Tối đa 50 màu.") List<@NotBlank(message = "Màu không được rỗng.")
				@Size(max = 60, message = "Màu tối đa 60 ký tự.") String> colors,
		@PositiveOrZero(message = "Giá tối thiểu phải không âm.") Long minPrice,
		@PositiveOrZero(message = "Giá tối đa phải không âm.") Long maxPrice,
		Boolean inStock,
		String sort,
		@Min(value = 1, message = "Trang bắt đầu từ 1.") Integer page,
		@Min(value = 1, message = "Kích thước trang tối thiểu là 1.")
		@Max(value = 100, message = "Kích thước trang tối đa là 100.") Integer size) {
}
