package com.shoestore.backend.exception;

import java.util.Map;
import lombok.Getter;

@Getter
public class BadRequestException extends RuntimeException {
	private final Map<String, String> fieldErrors;

	public BadRequestException(String field, String message) {
		this(Map.of(field, message));
	}

	public BadRequestException(Map<String, String> fieldErrors) {
		super("Dữ liệu không hợp lệ.");
		this.fieldErrors = Map.copyOf(fieldErrors);
	}
}
