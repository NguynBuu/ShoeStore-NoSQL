package com.shoestore.backend.dto.request;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

@JsonIgnoreProperties({"role", "status", "passwordHash", "_id", "email", "createdAt", "updatedAt"})
public record ProfileRequest(
		@NotBlank(message = "Vui lòng nhập họ và tên.") @Size(max = 120, message = "Họ tên tối đa 120 ký tự.") String fullName,
		@NotBlank(message = "Vui lòng nhập số điện thoại.") @Size(max = 40, message = "Số điện thoại quá dài.") String phone) {
}
