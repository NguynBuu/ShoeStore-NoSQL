package com.shoestore.backend.service;

public final class OrderPricing {
	public static final long SHIPPING_FEE = 30_000L;

	static long lineTotal(long unitPrice, int quantity) {
		return Math.multiplyExact(unitPrice, quantity);
	}

	private OrderPricing() {
	}
}
