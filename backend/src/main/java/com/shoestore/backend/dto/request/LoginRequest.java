package com.shoestore.backend.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record LoginRequest(
		@NotBlank(message = "Vui lòng nhập email.") @Size(max = 254, message = "Email quá dài.") String email,
		@NotBlank(message = "Vui lòng nhập mật khẩu.") @Size(max = 72, message = "Mật khẩu vượt giới hạn BCrypt.") String password) {

	@Override
	public String toString() {
		return "LoginRequest[redacted]";
	}
}
