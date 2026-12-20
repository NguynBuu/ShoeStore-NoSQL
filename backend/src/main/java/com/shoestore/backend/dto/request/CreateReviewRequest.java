package com.shoestore.backend.dto.request;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import tools.jackson.databind.annotation.JsonDeserialize;

@JsonIgnoreProperties(ignoreUnknown = true)
public record CreateReviewRequest(
		@JsonDeserialize(using = CartIdentifierDeserializer.class)
		@NotBlank(message = "Vui lòng cung cấp ID sản phẩm.") String productId,
		@JsonDeserialize(using = CartIdentifierDeserializer.class)
		@NotBlank(message = "Vui lòng cung cấp ID đơn hàng.") String orderId,
		@JsonDeserialize(using = ReviewRatingDeserializer.class)
		@NotNull(message = "Vui lòng chọn điểm đánh giá.")
		@Min(value = 1, message = "Điểm đánh giá phải từ 1 đến 5.")
		@Max(value = 5, message = "Điểm đánh giá phải từ 1 đến 5.") Integer rating,
		@JsonDeserialize(using = CartIdentifierDeserializer.class)
		@NotBlank(message = "Vui lòng nhập nội dung đánh giá.")
		@Size(max = 500, message = "Nội dung đánh giá tối đa 500 ký tự.") String comment) {
}
