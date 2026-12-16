package com.shoestore.backend.document.embedded;

import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class ProductVariant {

	private String sku;
	private Double size;
	private String color;
	private Integer stock;
	private Boolean status;
}
