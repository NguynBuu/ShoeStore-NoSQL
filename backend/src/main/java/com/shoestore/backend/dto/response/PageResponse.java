package com.shoestore.backend.dto.response;

import java.util.List;

public record PageResponse<T>(List<T> content, int page, int size, long totalElements, long totalPages) {
	public static <T> PageResponse<T> of(List<T> content, int page, int size, long totalElements) {
		return new PageResponse<>(content, page, size, totalElements, Math.ceilDiv(totalElements, size));
	}
}
