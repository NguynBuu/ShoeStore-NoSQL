package com.shoestore.backend.dto.request;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import tools.jackson.databind.annotation.JsonDeserialize;

@JsonIgnoreProperties(ignoreUnknown = true)
public record UpdateOrderStatusRequest(
		@JsonDeserialize(using = CartIdentifierDeserializer.class)
		@NotBlank(message = "Vui lòng chọn trạng thái đơn hàng.") String status,
		@JsonDeserialize(using = CartIdentifierDeserializer.class)
		@Size(max = 500, message = "Lý do hủy tối đa 500 ký tự.") String reason) {
}
