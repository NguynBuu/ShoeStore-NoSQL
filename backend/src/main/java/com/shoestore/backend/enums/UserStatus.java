package com.shoestore.backend.enums;

public enum UserStatus {
	ACTIVE, LOCKED;

	public boolean active() {
		return this == ACTIVE;
	}

	public static UserStatus from(Boolean active) {
		return Boolean.TRUE.equals(active) ? ACTIVE : LOCKED;
	}
}
