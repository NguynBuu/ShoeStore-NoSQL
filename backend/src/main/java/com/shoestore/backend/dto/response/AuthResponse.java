package com.shoestore.backend.dto.response;

public record AuthResponse(String accessToken, String tokenType, long expiresIn, PublicUserResponse user) {

	@Override
	public String toString() {
		return "AuthResponse[tokenType=" + tokenType + ", expiresIn=" + expiresIn + "]";
	}
}
