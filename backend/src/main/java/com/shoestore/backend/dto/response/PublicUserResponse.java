package com.shoestore.backend.dto.response;

import com.shoestore.backend.document.User;
import com.shoestore.backend.enums.Role;
import com.shoestore.backend.enums.UserStatus;
import java.time.Instant;

public record PublicUserResponse(String _id, String fullName, String email, String phone,
		Role role, UserStatus status, String createdAt, String updatedAt) {

	public static PublicUserResponse from(User user) {
		return new PublicUserResponse(user.getId().toHexString(), user.getFullName(), user.getEmail(), user.getPhone(),
				user.getRole(), UserStatus.from(user.getStatus()), date(user.getCreatedAt()), date(user.getUpdatedAt()));
	}

	private static String date(Instant value) {
		return value == null ? null : value.toString();
	}
}
