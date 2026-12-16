package com.shoestore.backend.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.shoestore.backend.enums.OrderStatus;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public record DashboardResponse(LocalDate from, LocalDate to, Kpis kpis, List<RevenueMonth> monthly,
		List<StatusCount> byStatus, List<TopProduct> topProducts, List<RecentOrder> recentOrders,
		List<StockVariant> lowStock, List<StockVariant> outOfStock) {

	public record Kpis(long revenue, long completedOrders, long totalOrders, long avgOrderValue,
			long totalProducts, long activeProducts, long totalCustomers, long newCustomers) {
	}

	public record RevenueMonth(String key, String label, long revenue, long orders) {
	}

	public record StatusCount(OrderStatus status, long count) {
	}

	public record TopProduct(String productId, String name, String image, long quantity, long revenue) {
	}

	public record RecentOrder(@JsonProperty("_id") String id, String orderCode, String customerName,
			Instant createdAt, long totalAmount, OrderStatus status, long itemCount) {
	}

	public record StockVariant(String productId, String productName, String image, String sku, double size,
			String color, int stock) {
	}
}
