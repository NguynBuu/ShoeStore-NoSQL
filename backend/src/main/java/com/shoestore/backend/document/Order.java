package com.shoestore.backend.document;

import com.shoestore.backend.document.embedded.OrderItem;
import com.shoestore.backend.document.embedded.Payment;
import com.shoestore.backend.document.embedded.ShippingAddress;
import com.shoestore.backend.enums.OrderStatus;
import com.shoestore.backend.enums.PaymentMethod;
import java.time.Instant;
import java.util.List;
import lombok.Getter;
import lombok.Setter;
import org.bson.types.ObjectId;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "orders")
@Getter
@Setter
public class Order {

	@Id
	private ObjectId id;

	private String orderCode;
	private ObjectId userId;
	private String idempotencyKey;
	private String requestFingerprint;
	private List<OrderItem> items;
	private ShippingAddress shippingAddress;
	private Long subtotal;
	private Long shippingFee;
	private Long totalAmount;
	private PaymentMethod paymentMethod;
	private Payment payment;
	private OrderStatus status;
	private String cancelReason;
	private Instant createdAt;
	private Instant updatedAt;
	private Instant completedAt;
	private Instant cancelledAt;
}
