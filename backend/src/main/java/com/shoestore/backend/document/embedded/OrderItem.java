package com.shoestore.backend.document.embedded;

import lombok.Getter;
import lombok.Setter;
import org.bson.types.ObjectId;

@Getter
@Setter
public class OrderItem {

	private ObjectId productId;
	private String sku;
	private String productName;
	private String image;
	private Double size;
	private String color;
	private Long unitPrice;
	private Integer quantity;
	private Long totalPrice;
}
