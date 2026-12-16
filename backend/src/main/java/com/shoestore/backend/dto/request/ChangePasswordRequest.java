package com.shoestore.backend.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ChangePasswordRequest(
		@NotBlank(message = "Vui lòng nhập mật khẩu hiện tại.")
		@Size(max = 72, message = "Mật khẩu hiện tại vượt giới hạn BCrypt.") String currentPassword,
		@NotBlank(message = "Vui lòng nhập mật khẩu mới.")
		@Size(max = 72, message = "Mật khẩu mới vượt giới hạn BCrypt.") String newPassword,
		@Size(max = 72, message = "Mật khẩu xác nhận vượt giới hạn BCrypt.") String confirmPassword) {

	@Override
	public String toString() {
		return "ChangePasswordRequest[redacted]";
	}
}
