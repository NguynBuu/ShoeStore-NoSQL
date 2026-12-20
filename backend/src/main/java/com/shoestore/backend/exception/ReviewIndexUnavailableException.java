package com.shoestore.backend.exception;

public class ReviewIndexUnavailableException extends RuntimeException {
	public ReviewIndexUnavailableException() {
		super("MongoDB chưa có unique index bắt buộc để tạo đánh giá.");
	}
}
