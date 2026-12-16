package com.shoestore.backend.service;

import com.mongodb.ReadConcern;
import com.mongodb.ReadPreference;
import com.mongodb.client.model.Collation;
import com.shoestore.backend.document.Order;
import com.shoestore.backend.exception.CheckoutUnavailableException;
import java.util.List;
import java.util.Objects;
import org.bson.Document;
import org.bson.types.ObjectId;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.stereotype.Component;

@Component
class CheckoutDatabase {
	private static final String ORDERS = "orders";
	private static final Collation SIMPLE = Collation.builder().locale("simple").build();
	private final MongoTemplate mongo;

	CheckoutDatabase(MongoTemplate mongo) {
		this.mongo = mongo;
	}

	void requireAvailable() {
		Document hello = mongo.executeCommand(new Document("hello", 1), ReadPreference.primary());
		if (hello.getString("setName") == null || !Boolean.TRUE.equals(hello.getBoolean("isWritablePrimary"))) {
			throw new CheckoutUnavailableException("TRANSACTION_UNAVAILABLE",
					"Đặt hàng cần MongoDB replica set có nút PRIMARY.");
		}
		if (!hasUniqueIndex("carts", new Document("userId", 1), null)
				|| !hasUniqueIndex(ORDERS, new Document("orderCode", 1), null)
				|| !hasUniqueIndex(ORDERS, new Document("userId", 1).append("idempotencyKey", 1),
						new Document("idempotencyKey", new Document("$type", "string")))) {
			throw new CheckoutUnavailableException("TRANSACTION_UNAVAILABLE",
					"MongoDB chưa có đủ unique index để đặt hàng an toàn.");
		}
	}

	private boolean hasUniqueIndex(String collection, Document key, Document partial) {
		return Boolean.TRUE.equals(mongo.execute(collection, source -> {
			for (Document index : source.listIndexes()) {
				Document collation = index.get("collation", Document.class);
				Document actualKey = index.get("key", Document.class);
				if (Boolean.TRUE.equals(index.getBoolean("unique")) && key.equals(actualKey)
						&& List.copyOf(key.keySet()).equals(List.copyOf(actualKey.keySet()))
						&& (collation == null || "simple".equals(collation.getString("locale")))
						&& !Boolean.TRUE.equals(index.getBoolean("sparse"))
						&& Objects.equals(partial, index.get("partialFilterExpression", Document.class))) {
					return true;
				}
			}
			return false;
		}));
	}

	Order findInTransaction(ObjectId userId, String key) {
		Query query = Query.query(Criteria.where("userId").is(userId).and("idempotencyKey").is(key));
		return mongo.findOne(query.collation(org.springframework.data.mongodb.core.query.Collation.simple()), Order.class);
	}

	Order findCommitted(ObjectId userId, String key) {
		Document filter = new Document("userId", userId).append("idempotencyKey", key);
		Document row = mongo.execute(ORDERS, source -> source.withReadPreference(ReadPreference.primary())
				.withReadConcern(ReadConcern.MAJORITY).find(filter).collation(SIMPLE).first());
		return row == null ? null : mongo.getConverter().read(Order.class, row);
	}

	void insert(Order order) {
		Document row = new Document();
		mongo.getConverter().write(order, row);
		row.remove("_class");
		mongo.execute(ORDERS, source -> source.insertOne(row));
	}
}
