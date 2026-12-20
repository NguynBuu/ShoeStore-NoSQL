package com.shoestore.backend.dto.response;

import com.shoestore.backend.enums.OrderStatus;
import com.shoestore.backend.enums.PaymentMethod;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.Instant;
import java.util.List;

public record OrderResponse(@JsonProperty("_id") String id, String orderCode, List<OrderItemResponse> items,
		ShippingAddressResponse shippingAddress, long subtotal, long shippingFee, long totalAmount,
		PaymentMethod paymentMethod, PaymentResponse payment, OrderStatus status, Instant createdAt, Instant updatedAt) {
}
