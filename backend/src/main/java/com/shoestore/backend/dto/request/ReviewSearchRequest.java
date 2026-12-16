package com.shoestore.backend.dto.request;

import com.shoestore.backend.enums.ReviewStatus;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import org.springframework.format.annotation.DateTimeFormat;

public record ReviewSearchRequest(
		String productId,
		@Min(value = 1, message = "Điểm đánh giá phải từ 1 đến 5.")
		@Max(value = 5, message = "Điểm đánh giá phải từ 1 đến 5.") Integer rating,
		ReviewStatus status,
		@DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
		@DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
		@Size(max = 128, message = "Từ khóa tối đa 128 ký tự.") String q,
		Integer page,
		Integer size) {
}
