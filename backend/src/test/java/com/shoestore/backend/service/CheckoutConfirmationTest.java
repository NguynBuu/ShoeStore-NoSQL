package com.shoestore.backend.service;

import com.shoestore.backend.dto.request.CheckoutRequest;
import com.shoestore.backend.dto.request.ExpectedOrderItemRequest;
import com.shoestore.backend.dto.request.ShippingAddressRequest;
import com.shoestore.backend.exception.BadRequestException;
import java.util.List;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class CheckoutConfirmationTest {
	private static final String ID = "03000000000000000000000a";
	private static final ShippingAddressRequest ADDRESS =
			new ShippingAddressRequest("An Nguyễn", "0901234567", "12 Main", "Đà Nẵng", null);

	@Test
	void fingerprintIgnoresEquivalentRepresentationsAndItemOrder() {
		var one = item("SHOE-39", 2, 125_000);
		var two = item("SHOE-40", 1, 125_000);
		var alternateAddress = new ShippingAddressRequest(" An  Nguyễn ", " +84 901 234 567 ",
				"12 Main", "Đà Nẵng", " ");
		var alternateItem = new ExpectedOrderItemRequest("03000000000000000000000A", " shoe-39 ", 2, 125_000L);
		assertEquals(fingerprint(ADDRESS, one, two), fingerprint(alternateAddress, two, alternateItem));
	}

	@Test
	void fingerprintChangesWithBusinessInputsAndRejectsDuplicateLines() {
		var one = item("SHOE-39", 2, 125_000);
		assertNotEquals(fingerprint(ADDRESS, one), fingerprint(ADDRESS, item("SHOE-39", 2, 125_001)));
		assertNotEquals(fingerprint(ADDRESS, one), fingerprint(ADDRESS, item("SHOE-39", 1, 125_000)));
		assertNotEquals(fingerprint(ADDRESS, one), fingerprint(ADDRESS, item("SHOE-40", 2, 125_000)));
		assertNotEquals(fingerprint(ADDRESS, one), fingerprint(
				new ShippingAddressRequest("An Nguyễn", "0901234567", "12 Main", "Đà Nẵng", "Leave at door"), one));
		assertThrows(BadRequestException.class, () -> fingerprint(ADDRESS, one, item("shoe-39", 1, 125_000)));
	}

	private ExpectedOrderItemRequest item(String sku, int quantity, long price) {
		return new ExpectedOrderItemRequest(ID, sku, quantity, price);
	}

	private String fingerprint(ShippingAddressRequest address, ExpectedOrderItemRequest... items) {
		return CheckoutConfirmation.from(new CheckoutRequest(address, List.of(items))).fingerprint();
	}
}
