package com.shoestore.backend.service;

import com.shoestore.backend.dto.response.DashboardResponse.RecentOrder;
import com.shoestore.backend.dto.response.DashboardResponse.StockVariant;
import com.shoestore.backend.dto.response.DashboardResponse.TopProduct;
import com.shoestore.backend.enums.OrderStatus;
import com.shoestore.backend.enums.Role;
import java.util.ArrayList;
import java.util.Date;
import java.util.EnumMap;
import java.util.List;
import org.bson.Document;
import org.bson.types.Decimal128;
import org.springframework.stereotype.Component;

@Component
class DashboardQueries {
	private static final int TOP_LIMIT = 5;
	private static final int RECENT_LIMIT = 6;
	private final CatalogQueries catalog;
	private final CatalogImages images;

	DashboardQueries(CatalogQueries catalog, CatalogImages images) {
		this.catalog = catalog;
		this.images = images;
	}

	Completed completed(Document range) {
		Document filter = new Document("status", OrderStatus.COMPLETED.name()).append("completedAt", range);
		Document month = new Document("$dateTrunc", new Document("date", "$completedAt").append("unit", "month")
				.append("timezone", CatalogRules.BUSINESS_ZONE.getId()));
		List<Document> monthly = List.of(
				new Document("$group", new Document("_id", month).append("revenue", decimalSum("$totalAmount"))
						.append("orders", new Document("$sum", 1L))),
				new Document("$sort", new Document("_id", 1)));
		List<Document> top = List.of(
				new Document("$unwind", "$items"),
				new Document("$group", new Document("_id", "$items.productId")
						.append("quantity", decimalSum("$items.quantity"))
						.append("revenue", decimalSum("$items.totalPrice"))
						.append("snapshot", new Document("$top",
								new Document("sortBy", new Document("completedAt", -1).append("_id", -1).append("items.sku", 1))
										.append("output", new Document("name", "$items.productName").append("image", "$items.image"))))),
				new Document("$sort", new Document("quantity", -1).append("revenue", -1).append("_id", 1)),
				new Document("$limit", TOP_LIMIT),
				lookup("products", "_id", "product", new Document("name", 1).append("images", 1).append("status", 1)));
		Document facets = one("orders", List.of(new Document("$match", filter),
				new Document("$facet", new Document("monthly", monthly).append("top", top))));
		var months = facets.getList("monthly", Document.class, List.of()).stream()
				.map(row -> new Month(row.getDate("_id"), exactLong(row, "revenue"), exactLong(row, "orders"))).toList();
		var products = facets.getList("top", Document.class, List.of()).stream().map(this::topProduct).toList();
		return new Completed(months, products);
	}

	Created created(Document range) {
		List<Document> counts = List.of(new Document("$group",
				new Document("_id", "$status").append("count", new Document("$sum", 1L))));
		List<Document> recent = List.of(new Document("$limit", RECENT_LIMIT),
				lookup("users", "userId", "customer", new Document("fullName", 1)),
				new Document("$project", new Document("orderCode", 1).append("createdAt", 1)
						.append("status", 1).append("totalAmount", 1)
						.append("itemCount", new Document("$sum", "$items.quantity"))
						.append("customerName", new Document("$ifNull",
								List.of(new Document("$first", "$customer.fullName"), "Khách hàng")))));
		Document facets = one("orders", List.of(new Document("$match", new Document("createdAt", range)),
				new Document("$sort", new Document("createdAt", -1).append("_id", -1)),
				new Document("$facet", new Document("counts", counts).append("recent", recent))));
		var statusCounts = new EnumMap<OrderStatus, Long>(OrderStatus.class);
		for (Document row : facets.getList("counts", Document.class, List.of())) {
			statusCounts.put(OrderStatus.valueOf(row.getString("_id")), exactLong(row, "count"));
		}
		var orders = facets.getList("recent", Document.class, List.of()).stream().map(row -> new RecentOrder(
				row.getObjectId("_id").toHexString(), row.getString("orderCode"), row.getString("customerName"),
				row.getDate("createdAt").toInstant(), exactLong(row, "totalAmount"),
				OrderStatus.valueOf(row.getString("status")), exactLong(row, "itemCount"))).toList();
		return new Created(statusCounts, orders);
	}

	ProductCounts productCounts() {
		Document active = new Document("$eq", List.of("$status", true));
		Document row = one("products", List.of(new Document("$group", new Document("_id", null)
				.append("total", new Document("$sum", 1L)).append("active", conditionalCount(active)))));
		return new ProductCounts(exactLong(row, "total"), exactLong(row, "active"));
	}

	CustomerCounts customerCounts(Document range) {
		Document inPeriod = new Document("$and", List.of(
				new Document("$gte", List.of("$createdAt", range.getDate("$gte"))),
				new Document("$lt", List.of("$createdAt", range.getDate("$lt")))));
		Document row = one("users", List.of(new Document("$match", new Document("role", Role.CUSTOMER.name())),
				new Document("$group", new Document("_id", null).append("total", new Document("$sum", 1L))
						.append("inPeriod", conditionalCount(inPeriod)))));
		return new CustomerCounts(exactLong(row, "total"), exactLong(row, "inPeriod"));
	}

	List<StockVariant> stockAlerts() {
		Document stockRange = new Document("$gte", 0).append("$lte", CatalogRules.LOW_STOCK_THRESHOLD);
		Document eligibleVariant = new Document("status", true).append("stock", stockRange);
		List<Document> pipeline = List.of(
				new Document("$match", new Document("status", true)
						.append("variants", new Document("$elemMatch", eligibleVariant))),
				new Document("$lookup", new Document("from", "categories").append("localField", "categoryId")
						.append("foreignField", "_id").append("as", "activeCategory")
						.append("pipeline", List.of(new Document("$match", new Document("status", true)),
								new Document("$project", new Document("_id", 1))))),
				new Document("$match", new Document("activeCategory.0", new Document("$exists", true))),
				new Document("$unwind", "$variants"),
				new Document("$match", new Document("variants.status", true).append("variants.stock", stockRange)),
				new Document("$sort", new Document("variants.stock", 1).append("_id", 1).append("variants.sku", 1)),
				new Document("$project", new Document("name", 1).append("images", 1).append("variants", 1)));
		return catalog.aggregate("products", pipeline, Document.class).stream().map(row -> {
			Document variant = row.get("variants", Document.class);
			return new StockVariant(row.getObjectId("_id").toHexString(), row.getString("name"),
					this.images.resolve(row.getList("images", String.class)).getFirst(), variant.getString("sku"),
					variant.get("size", Number.class).doubleValue(), variant.getString("color"), variant.getInteger("stock"));
		}).toList();
	}

	private TopProduct topProduct(Document row) {
		Document snapshot = row.get("snapshot", Document.class);
		Document current = row.getList("product", Document.class).stream().findFirst().orElse(null);
		String name = snapshot.getString("name");
		var images = new ArrayList<String>();
		if (current != null && Boolean.TRUE.equals(current.getBoolean("status"))) {
			if (current.getString("name") != null) name = current.getString("name");
			images.addAll(current.getList("images", String.class, List.of()));
		}
		if (snapshot.getString("image") != null) images.add(snapshot.getString("image"));
		return new TopProduct(row.getObjectId("_id").toHexString(), name == null ? "Sản phẩm" : name,
				this.images.resolve(images).getFirst(), exactLong(row, "quantity"), exactLong(row, "revenue"));
	}

	private Document one(String collection, List<Document> pipeline) {
		return catalog.aggregate(collection, pipeline, Document.class).stream().findFirst().orElseGet(Document::new);
	}

	private Document lookup(String collection, String field, String alias, Document project) {
		return new Document("$lookup", new Document("from", collection).append("localField", field)
				.append("foreignField", "_id").append("as", alias)
				.append("pipeline", List.of(new Document("$project", project))));
	}

	private Document conditionalCount(Document condition) {
		return new Document("$sum", new Document("$cond", List.of(condition, 1L, 0L)));
	}

	private Document decimalSum(String field) {
		return new Document("$sum", new Document("$toDecimal", field));
	}

	private long exactLong(Document row, String field) {
		return switch (row.get(field)) {
			case null -> 0L;
			case Long value -> value;
			case Integer value -> value.longValue();
			case Decimal128 value -> value.bigDecimalValue().longValueExact();
			default -> throw new ArithmeticException("Unexpected dashboard numeric type");
		};
	}

	record Month(Date start, long revenue, long orders) {
	}

	record Completed(List<Month> months, List<TopProduct> topProducts) {
	}

	record Created(EnumMap<OrderStatus, Long> counts, List<RecentOrder> recentOrders) {
	}

	record ProductCounts(long total, long active) {
	}

	record CustomerCounts(long total, long inPeriod) {
	}
}
