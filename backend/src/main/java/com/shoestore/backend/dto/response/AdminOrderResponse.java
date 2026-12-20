package com.shoestore.backend.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonUnwrapped;

public record AdminOrderResponse(@JsonUnwrapped OrderDetailResponse order, Customer customer) {
	public record Customer(@JsonProperty("_id") String id, String fullName, String email, String phone) {
	}
}
