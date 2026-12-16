package com.shoestore.backend.document.embedded;

import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class ShippingAddress {

	private String recipientName;
	private String phone;
	private String address;
	private String province;
	private String note;
}
