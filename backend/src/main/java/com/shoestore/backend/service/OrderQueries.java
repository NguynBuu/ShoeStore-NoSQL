package com.shoestore.backend.service;

import com.mongodb.ReadConcern;
import com.mongodb.ReadPreference;
import com.shoestore.backend.document.Order;
import com.shoestore.backend.dto.request.OrderSearchRequest;
import com.shoestore.backend.dto.response.AdminOrderResponse;
import com.shoestore.backend.dto.response.OrderDetailResponse;
import com.shoestore.backend.dto.response.OrderPageResponse;
import com.shoestore.backend.dto.response.PageResponse;
import com.shoestore.backend.enums.OrderStatus;
import com.shoestore.backend.exception.ResourceNotFoundException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.EnumMap;
import java.util.List;
import java.util.function.Function;
import org.bson.Document;
import org.bson.types.ObjectId;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.aggregation.Aggregation;
import org.springframework.data.mongodb.core.aggregation.AggregationOperation;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.stereotype.Component;

@Component
class OrderQueries {
	private static final String ORDERS = "orders";
	private final MongoTemplate mongo;

	OrderQueries(MongoTemplate mongo) {
		this.mongo = mongo;
	}

	OrderPageResponse<OrderDetailResponse> forCustomer(ObjectId userId, OrderSearchRequest search) {
		return page(userId, search, row -> OrderResponses.detail(read(row)));
	}

	OrderPageResponse<AdminOrderResponse> forAdmin(OrderSearchRequest search) {
		return page(null, search, row -> OrderResponses.admin(read(row), customer(row.get("customer", Document.class))));
	}

	Order require(ObjectId id, ObjectId owner) {
		Order order = mongo.findOne(scope(id, owner), Order.class);
		if (order == null) throw new ResourceNotFoundException("Không tìm thấy đơn hàng.");
		return order;
	}

	Order findCommitted(ObjectId id, ObjectId owner) {
		Document filter = scope(id, owner).getQueryObject();
		Document row = mongo.execute(ORDERS, source -> source.withReadConcern(ReadConcern.MAJORITY)
				.withReadPreference(ReadPreference.primary()).find(filter).first());
		return row == null ? null : read(row);
	}

	AdminOrderResponse.Customer findCustomer(ObjectId id) {
		Document user = mongo.execute("users", source -> source.find(new Document("_id", id))
				.projection(new Document("fullName", 1).append("email", 1).append("phone", 1)).first());
		return customer(user);
	}

	static Query scope(ObjectId id, ObjectId owner) {
		Criteria key = Criteria.where("_id").is(id);
		if (owner != null) key.and("userId").is(owner);
		return Query.query(key);
	}

	private <T> OrderPageResponse<T> page(ObjectId owner, OrderSearchRequest search, Function<Document, T> map) {
		boolean admin = owner == null;
		int page = CatalogRules.page(search.page());
		int size = CatalogRules.size(search.size() == null ? (admin ? 8 : 5) : search.size());
		Document match = new Document();
		if (!admin) match.append("userId", owner);
		if (admin) {
			Document dates = CatalogRules.dateRange(search.from(), search.to());
			if (!dates.isEmpty()) match.append("createdAt", dates);
		}
		List<Document> base = new ArrayList<>();
		if (!match.isEmpty()) base.add(new Document("$match", match));
		String q = CatalogRules.clean(search.q());
		if (!q.isEmpty()) {
			var pattern = CatalogRules.contains(q);
			Document code = new Document("orderCode", pattern);
			if (admin) {
				joinCustomer(base);
				base.add(new Document("$match", new Document("$or", List.of(code,
						new Document("shippingAddress.recipientName", pattern), new Document("customer.fullName", pattern),
						new Document("customer.email", pattern), new Document("customer.phone", pattern)))));
			} else {
				base.add(new Document("$match", code));
			}
		}

		List<Document> countsPipeline = new ArrayList<>(base);
		countsPipeline.add(new Document("$group", new Document("_id", "$status")
				.append("count", new Document("$sum", 1L))));
		var counts = new EnumMap<OrderStatus, Long>(OrderStatus.class);
		for (OrderStatus status : OrderStatus.values()) counts.put(status, 0L);
		for (Document row : aggregate(countsPipeline)) {
			counts.put(OrderStatus.valueOf(row.getString("_id")), row.get("count", Number.class).longValue());
		}
		long total = counts.values().stream().mapToLong(Long::longValue).sum();
		long filtered = search.status() == null ? total : counts.get(search.status());

		List<Document> rows = new ArrayList<>(base);
		if (search.status() != null) rows.add(new Document("$match", new Document("status", search.status().name())));
		rows.add(new Document("$sort", new Document("createdAt", -1).append("_id", -1)));
		rows.add(new Document("$skip", (page - 1L) * size));
		rows.add(new Document("$limit", size));
		rows.add(new Document("$unset", List.of("idempotencyKey", "requestFingerprint")));
		if (admin && q.isEmpty()) joinCustomer(rows);
		var result = aggregate(rows).stream().map(map).toList();
		return new OrderPageResponse<>(PageResponse.of(result, page, size, filtered),
				Collections.unmodifiableMap(counts), total);
	}

	private void joinCustomer(List<Document> stages) {
		stages.add(new Document("$lookup", new Document("from", "users").append("localField", "userId")
				.append("foreignField", "_id").append("as", "customer")
				.append("pipeline", List.of(new Document("$project",
						new Document("fullName", 1).append("email", 1).append("phone", 1))))));
		stages.add(new Document("$set", new Document("customer", new Document("$first", "$customer"))));
	}

	private List<Document> aggregate(List<Document> pipeline) {
		List<AggregationOperation> stages = pipeline.stream().<AggregationOperation>map(stage -> context -> stage).toList();
		return mongo.aggregate(Aggregation.newAggregation(stages), ORDERS, Document.class).getMappedResults();
	}

	private Order read(Document row) {
		return mongo.getConverter().read(Order.class, row);
	}

	private AdminOrderResponse.Customer customer(Document row) {
		return row == null ? null : new AdminOrderResponse.Customer(row.getObjectId("_id").toHexString(),
				row.getString("fullName"), row.getString("email"), row.getString("phone"));
	}
}
