package com.shoestore.backend.dto.request;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import tools.jackson.databind.annotation.JsonDeserialize;

@JsonIgnoreProperties(ignoreUnknown = true)
public record ShippingAddressRequest(
		@JsonDeserialize(using = CartIdentifierDeserializer.class)
		@NotBlank(message = "Vui lòng nhập họ tên người nhận.")
		@Size(max = 100, message = "Họ tên tối đa 100 ký tự.") String recipientName,
		@JsonDeserialize(using = CartIdentifierDeserializer.class)
		@NotBlank(message = "Vui lòng nhập số điện thoại.")
		@Size(max = 24, message = "Số điện thoại tối đa 24 ký tự.") String phone,
		@JsonDeserialize(using = CartIdentifierDeserializer.class)
		@NotBlank(message = "Vui lòng nhập địa chỉ.")
		@Size(max = 255, message = "Địa chỉ tối đa 255 ký tự.") String address,
		@JsonDeserialize(using = CartIdentifierDeserializer.class)
		@NotBlank(message = "Vui lòng nhập tỉnh hoặc thành phố.")
		@Size(max = 100, message = "Tỉnh hoặc thành phố tối đa 100 ký tự.") String province,
		@JsonDeserialize(using = CartIdentifierDeserializer.class)
		@Size(max = 500, message = "Ghi chú tối đa 500 ký tự.") String note) {
}
