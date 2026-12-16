package com.shoestore.backend.dto.request;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.constraints.NotBlank;
import tools.jackson.databind.annotation.JsonDeserialize;

@JsonIgnoreProperties(ignoreUnknown = true)
public record ReviewStatusRequest(
		@JsonDeserialize(using = CartIdentifierDeserializer.class)
		@NotBlank(message = "Vui lòng chọn trạng thái đánh giá.") String status) {
}
