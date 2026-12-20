package com.shoestore.backend.dto.request;

import com.shoestore.backend.enums.OrderStatus;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import org.springframework.format.annotation.DateTimeFormat;

public record OrderSearchRequest(
		@Size(max = 128, message = "Từ khóa tối đa 128 ký tự.") String q,
		OrderStatus status,
		@DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
		@DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
		Integer page,
		Integer size) {
}
