package com.shoestore.backend.dto.request;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import tools.jackson.databind.annotation.JsonDeserialize;

@JsonIgnoreProperties(ignoreUnknown = true)
public record ExpectedOrderItemRequest(
		@JsonDeserialize(using = CartIdentifierDeserializer.class)
		@NotBlank(message = "Vui lòng cung cấp ID sản phẩm.") String productId,
		@JsonDeserialize(using = CartIdentifierDeserializer.class)
		@NotBlank(message = "Vui lòng nhập SKU.") @Size(max = 80, message = "SKU tối đa 80 ký tự.") String sku,
		@JsonDeserialize(using = CartQuantityDeserializer.class)
		@NotNull(message = "Vui lòng nhập số lượng.") @Positive(message = "Số lượng phải lớn hơn 0.") Integer quantity,
		@JsonDeserialize(using = OrderUnitPriceDeserializer.class)
		@NotNull(message = "Vui lòng xác nhận đơn giá.") @Positive(message = "Đơn giá phải lớn hơn 0.") Long unitPrice) {
}
