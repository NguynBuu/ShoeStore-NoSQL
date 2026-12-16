package com.shoestore.backend.document.embedded;

import lombok.Getter;
import lombok.Setter;
import org.bson.types.ObjectId;

@Getter
@Setter
public class CartItem {

	private ObjectId productId;
	private String sku;
	private Integer quantity;
}
