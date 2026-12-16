package com.shoestore.backend.enums;

public enum CatalogStatus {
	ACTIVE,
	INACTIVE;

	public boolean active() {
		return this == ACTIVE;
	}

	public static CatalogStatus from(Boolean status) {
		return Boolean.TRUE.equals(status) ? ACTIVE : INACTIVE;
	}
}
