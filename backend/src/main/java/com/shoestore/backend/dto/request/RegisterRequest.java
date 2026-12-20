package com.shoestore.backend.dto.request;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.Locale;

@JsonIgnoreProperties({"role", "status", "passwordHash", "_id", "createdAt", "updatedAt"})
public record RegisterRequest(
		@NotBlank(message = "Vui lòng nhập họ và tên.") @Size(max = 120, message = "Họ tên tối đa 120 ký tự.") String fullName,
		@NotBlank(message = "Vui lòng nhập email.") @Email(message = "Email không hợp lệ.")
		@Size(max = 254, message = "Email tối đa 254 ký tự.") String email,
		@NotBlank(message = "Vui lòng nhập số điện thoại.") @Size(max = 40, message = "Số điện thoại quá dài.") String phone,
		@NotBlank(message = "Vui lòng nhập mật khẩu.") @Size(max = 72, message = "Mật khẩu vượt giới hạn BCrypt.") String password) {

	public RegisterRequest {
		if (email != null) email = email.strip().toLowerCase(Locale.ROOT);
	}

	@Override
	public String toString() {
		return "RegisterRequest[redacted]";
	}
}
