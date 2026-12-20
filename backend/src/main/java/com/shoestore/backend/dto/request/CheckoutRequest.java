package com.shoestore.backend.dto.request;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.shoestore.backend.enums.PaymentMethod;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.util.List;

@JsonIgnoreProperties(ignoreUnknown = true)
public record CheckoutRequest(
		@NotNull(message = "Vui lòng nhập địa chỉ giao hàng.") @Valid ShippingAddressRequest shippingAddress,
		@NotEmpty(message = "Vui lòng xác nhận các sản phẩm trong giỏ.")
		List<@NotNull(message = "Dòng xác nhận không hợp lệ.") @Valid ExpectedOrderItemRequest> expectedItems,
		PaymentMethod paymentMethod) {

	public CheckoutRequest {
		if (paymentMethod == null) paymentMethod = PaymentMethod.COD;
	}

	public CheckoutRequest(ShippingAddressRequest shippingAddress, List<ExpectedOrderItemRequest> expectedItems) {
		this(shippingAddress, expectedItems, PaymentMethod.COD);
	}
}
