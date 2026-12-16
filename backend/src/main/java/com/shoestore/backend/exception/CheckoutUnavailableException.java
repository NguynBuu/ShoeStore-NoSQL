package com.shoestore.backend.exception;

public class CheckoutUnavailableException extends RuntimeException {
	private final String code;

	public CheckoutUnavailableException(String code, String message) {
		super(message);
		this.code = code;
	}

	public String getCode() {
		return code;
	}
}
