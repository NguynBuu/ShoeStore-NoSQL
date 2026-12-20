package com.shoestore.backend.service;

import com.shoestore.backend.document.embedded.ShippingAddress;
import com.shoestore.backend.dto.request.CheckoutRequest;
import com.shoestore.backend.dto.request.ShippingAddressRequest;
import com.shoestore.backend.exception.BadRequestException;
import com.shoestore.backend.enums.PaymentMethod;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.Map;
import org.bson.Document;
import org.bson.types.ObjectId;

record CheckoutConfirmation(ShippingAddress address, Map<LineKey, ConfirmedLine> lines, PaymentMethod paymentMethod, String fingerprint) {
	record LineKey(ObjectId productId, String sku) {
		static LineKey of(ObjectId productId, String sku) {
			return new LineKey(productId, CatalogRules.sku(sku));
		}
	}

	record ConfirmedLine(int quantity, long unitPrice) {
	}

	static CheckoutConfirmation from(CheckoutRequest request) {
		ShippingAddress address = normalizeAddress(request.shippingAddress());
		Map<LineKey, ConfirmedLine> lines = new HashMap<>();
		for (var item : request.expectedItems()) {
			LineKey key = LineKey.of(CatalogRules.id(item.productId(), "expectedItems.productId"), item.sku());
			if (key.sku().isEmpty()) throw new BadRequestException("expectedItems.sku", "Vui lòng nhập SKU.");
			if (lines.putIfAbsent(key, new ConfirmedLine(item.quantity(), item.unitPrice())) != null) {
				throw new BadRequestException("expectedItems", "Không được xác nhận trùng sản phẩm và SKU.");
			}
		}
		return new CheckoutConfirmation(address, Map.copyOf(lines), request.paymentMethod(), fingerprint(address, lines, request.paymentMethod()));
	}

	private static ShippingAddress normalizeAddress(ShippingAddressRequest input) {
		String phone = input.phone().replaceAll("(?U)\\s+", "");
		if (!phone.matches("(?:0|\\+84)[35789][0-9]{8}")) {
			throw new BadRequestException("shippingAddress.phone", "Số điện thoại di động Việt Nam không hợp lệ.");
		}
		ShippingAddress result = new ShippingAddress();
		result.setRecipientName(required(input.recipientName(), "recipientName"));
		result.setPhone(phone.startsWith("+84") ? "0" + phone.substring(3) : phone);
		result.setAddress(required(input.address(), "address"));
		result.setProvince(required(input.province(), "province"));
		result.setNote(CatalogRules.clean(input.note()));
		return result;
	}

	private static String required(String value, String field) {
		String cleaned = CatalogRules.clean(value);
		if (cleaned.isEmpty()) throw new BadRequestException("shippingAddress." + field, "Vui lòng nhập thông tin giao hàng.");
		return cleaned;
	}

	private static String fingerprint(ShippingAddress address, Map<LineKey, ConfirmedLine> lines, PaymentMethod method) {
		Document shipping = new Document("recipientName", address.getRecipientName()).append("phone", address.getPhone())
				.append("address", address.getAddress()).append("province", address.getProvince()).append("note", address.getNote());
		var sorted = lines.entrySet().stream()
				.sorted(Map.Entry.comparingByKey(Comparator.comparing(LineKey::productId).thenComparing(LineKey::sku)))
				.map(entry -> new Document("productId", entry.getKey().productId().toHexString())
						.append("sku", entry.getKey().sku()).append("quantity", entry.getValue().quantity())
						.append("unitPrice", entry.getValue().unitPrice()))
				.toList();
		Document payload = new Document("shippingAddress", shipping).append("expectedItems", sorted);
		// Preserve the existing COD fingerprint, including retries created before this change.
		if (method != PaymentMethod.COD) payload.append("paymentMethod", method.name());
		String canonical = payload.toJson();
		try {
			return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
					.digest(canonical.getBytes(StandardCharsets.UTF_8)));
		} catch (NoSuchAlgorithmException ex) {
			throw new IllegalStateException("SHA-256 must be available", ex);
		}
	}
}
