package com.shoestore.backend.dto.response;

public record ShippingAddressResponse(String recipientName, String phone, String address, String province, String note) {
}
