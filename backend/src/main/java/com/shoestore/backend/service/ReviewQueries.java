package com.shoestore.backend.service;

import com.shoestore.backend.document.Order;
import com.shoestore.backend.document.Review;
import com.shoestore.backend.dto.request.ReviewSearchRequest;
import com.shoestore.backend.dto.response.AdminReviewsResponse;
import com.shoestore.backend.dto.response.AdminReviewsResponse.AdminReview;
import com.shoestore.backend.dto.response.AdminReviewsResponse.ProductOption;
import com.shoestore.backend.dto.response.AdminReviewsResponse.Summary;
import com.shoestore.backend.dto.response.PageResponse;
import com.shoestore.backend.dto.response.ProductReviewsResponse;
import com.shoestore.backend.dto.response.ProductReviewsResponse.PublicReview;
import com.shoestore.backend.dto.response.ReviewResponse;
import com.shoestore.backend.enums.OrderStatus;
import com.shoestore.backend.enums.ReviewStatus;
import com.shoestore.backend.exception.BadRequestException;
import com.shoestore.backend.exception.ReviewIndexUnavailableException;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collection;
import java.util.EnumMap;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import org.bson.Document;
import org.bson.types.ObjectId;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Component;

@Component
class ReviewQueries {
	private static final String REVIEWS = "reviews";
	private static final Document UNIQUE_KEY = new Document("userId", 1).append("productId", 1).append("orderId", 1);
	private static final String CUSTOMER_FALLBACK = "Khách hàng";
	private static final String PRODUCT_FALLBACK = "Sản phẩm đã xóa";
	private final MongoTemplate mongo;
	private final CatalogQueries catalog;
	private final CatalogImages images;

	ReviewQueries(MongoTemplate mongo, CatalogQueries catalog, CatalogImages images) {
		this.mongo = mongo;
		this.catalog = catalog;
		this.images = images;
	}

	void requireCreationIndex() {
		boolean ready = Boolean.TRUE.equals(mongo.execute(Review.class, collection -> {
			for (Document spec : collection.listIndexes()) {
				Document key = spec.get("key", Document.class);
				if (Boolean.TRUE.equals(spec.getBoolean("unique")) && UNIQUE_KEY.equals(key)
						&& List.copyOf(UNIQUE_KEY.keySet()).equals(List.copyOf(key.keySet()))
						&& !spec.containsKey("partialFilterExpression") && !Boolean.TRUE.equals(spec.getBoolean("sparse"))) {
					return true;
				}
			}
			return false;
		}));
		if (!ready) throw new ReviewIndexUnavailableException();
	}

	void insert(Review review) {
		Document row = new Document();
		mongo.getConverter().write(review, row);
		row.remove("_class");
		mongo.execute(Review.class, collection -> collection.insertOne(row));
	}

	Review update(Review current, Update change) {
		Query revision = Query.query(Criteria.where("_id").is(current.getId()).and("userId").is(current.getUserId())
				.and("status").is(current.getStatus()).and("updatedAt").is(current.getUpdatedAt()));
		Instant now = Instant.now().truncatedTo(ChronoUnit.MILLIS);
		Instant previous = current.getUpdatedAt();
		if (previous != null && !now.isAfter(previous)) now = previous.plusMillis(1);
		return mongo.findAndModify(revision, change.set("updatedAt", now),
				FindAndModifyOptions.options().returnNew(true), Review.class);
	}

	ProductReviewsResponse publicPage(ObjectId productId, ObjectId viewer, Integer rating, Integer requestedPage,
			Integer requestedSize) {
		checkRating(rating);
		int page = CatalogRules.page(requestedPage);
		int size = CatalogRules.size(requestedSize == null ? 4 : requestedSize);
		Criteria visible = Criteria.where("productId").is(productId).and("status").is(ReviewStatus.VISIBLE.name());
		if (rating != null) visible.and("rating").is(rating);
		long count = mongo.count(Query.query(visible), Review.class);
		List<Document> stages = pageStages(visible.getCriteriaObject(), page, size);
		joinAuthor(stages);
		var rows = aggregate(stages).stream().map(row -> {
			Review review = read(row);
			return new PublicReview(review.getId().toHexString(), review.getRating(), review.getComment(),
					name(row.get("author", Document.class), "fullName", CUSTOMER_FALLBACK),
					review.getUserId().equals(viewer), review.getCreatedAt(), review.getUpdatedAt());
		}).toList();
		var summary = catalog.ratings(List.of(productId)).getOrDefault(productId, CatalogMapper.NO_RATINGS);
		return new ProductReviewsResponse(PageResponse.of(rows, page, size, count), summary);
	}

	AdminReviewsResponse adminPage(ReviewSearchRequest search) {
		checkRating(search.rating());
		int page = CatalogRules.page(search.page());
		int size = CatalogRules.size(search.size() == null ? 8 : search.size());
		Document filters = new Document();
		if (search.productId() != null && !search.productId().isBlank()) {
			filters.append("productId", CatalogRules.id(search.productId(), "productId"));
		}
		if (search.rating() != null) filters.append("rating", search.rating());
		String text = CatalogRules.clean(search.q());
		if (!text.isEmpty()) filters.append("comment", CatalogRules.contains(text));
		Document dates = CatalogRules.dateRange(search.from(), search.to());
		if (!dates.isEmpty()) filters.append("createdAt", dates);

		Summary summary = summary(filters);
		long count = search.status() == null ? summary.total() : switch (search.status()) {
			case VISIBLE -> summary.visible();
			case HIDDEN -> summary.hidden();
			case DELETED -> summary.deleted();
		};
		Document pageFilter = new Document(filters);
		if (search.status() != null) pageFilter.append("status", search.status().name());
		List<Document> stages = pageStages(pageFilter, page, size);
		joinAuthor(stages);
		joinOne(stages, "products", "productId", "product", new Document("name", 1).append("images", 1));
		joinOne(stages, "orders", "orderId", "purchase", new Document("orderCode", 1));
		var rows = aggregate(stages).stream().map(this::adminRow).toList();
		return new AdminReviewsResponse(PageResponse.of(rows, page, size, count), summary, reviewedProducts());
	}

	List<Order> completedOrders(ObjectId customer, ObjectId productId) {
		Query query = Query.query(purchase(customer, productId).and("status").is(OrderStatus.COMPLETED))
				.with(Sort.by(Sort.Order.desc("completedAt"), Sort.Order.desc("_id")));
		query.fields().include("orderCode").include("completedAt");
		return mongo.find(query, Order.class);
	}

	boolean hasPurchased(ObjectId customer, ObjectId productId) {
		return mongo.exists(Query.query(purchase(customer, productId)), Order.class);
	}

	Set<ObjectId> existingProducts(Collection<ObjectId> ids) {
		if (ids.isEmpty()) return Set.of();
		Query query = Query.query(Criteria.where("_id").in(ids));
		return Set.copyOf(mongo.findDistinct(query, "_id", "products", ObjectId.class));
	}

	static ReviewResponse response(Review review) {
		return new ReviewResponse(review.getId().toHexString(), review.getProductId().toHexString(),
				review.getOrderId().toHexString(), review.getRating(), review.getComment(), review.getStatus(),
				review.getCreatedAt(), review.getUpdatedAt());
	}

	private void checkRating(Integer rating) {
		if (rating != null && (rating < 1 || rating > 5)) {
			throw new BadRequestException("rating", "Điểm đánh giá phải từ 1 đến 5.");
		}
	}

	private Criteria purchase(ObjectId customer, ObjectId productId) {
		return Criteria.where("userId").is(customer).and("items.productId").is(productId);
	}

	private List<Document> pageStages(Document filter, int page, int size) {
		return new ArrayList<>(List.of(new Document("$match", filter),
				new Document("$sort", new Document("createdAt", -1).append("_id", -1)),
				new Document("$skip", (page - 1L) * size), new Document("$limit", size)));
	}

	private Summary summary(Document filters) {
		var groups = aggregate(List.of(new Document("$match", filters),
				new Document("$group", new Document("_id", "$status").append("count", new Document("$sum", 1L))
						.append("average", new Document("$avg", "$rating")))));
		var counts = new EnumMap<ReviewStatus, Long>(ReviewStatus.class);
		double average = 0;
		for (Document row : groups) {
			var status = ReviewStatus.valueOf(row.getString("_id"));
			counts.put(status, CatalogQueries.number(row, "count"));
			if (status == ReviewStatus.VISIBLE) {
				average = Math.round(row.get("average", Number.class).doubleValue() * 10) / 10.0;
			}
		}
		long visible = counts.getOrDefault(ReviewStatus.VISIBLE, 0L);
		long hidden = counts.getOrDefault(ReviewStatus.HIDDEN, 0L);
		long deleted = counts.getOrDefault(ReviewStatus.DELETED, 0L);
		return new Summary(visible + hidden + deleted, visible, hidden, deleted, average);
	}

	private List<ProductOption> reviewedProducts() {
		List<Document> stages = new ArrayList<>();
		stages.add(new Document("$group", new Document("_id", "$productId")));
		joinOne(stages, "products", "_id", "product", new Document("name", 1));
		stages.add(new Document("$set", new Document("name",
				new Document("$ifNull", List.of("$product.name", PRODUCT_FALLBACK)))));
		stages.add(new Document("$sort", new Document("name", 1).append("_id", 1)));
		return aggregate(stages).stream().map(row -> new ProductOption(row.getObjectId("_id").toHexString(),
				row.getString("name"))).toList();
	}

	private void joinAuthor(List<Document> stages) {
		joinOne(stages, "users", "userId", "author", new Document("fullName", 1));
	}

	private void joinOne(List<Document> stages, String collection, String ref, String alias, Document fields) {
		stages.add(new Document("$lookup", new Document("from", collection).append("localField", ref)
				.append("foreignField", "_id").append("as", alias)
				.append("pipeline", List.of(new Document("$project", fields)))));
		stages.add(new Document("$set", new Document(alias, new Document("$first", "$" + alias))));
	}

	private AdminReview adminRow(Document row) {
		Document product = row.get("product", Document.class);
		String image = this.images.resolve(product == null ? null : product.getList("images", String.class)).getFirst();
		return new AdminReview(response(read(row)), name(product, "name", PRODUCT_FALLBACK), image,
				name(row.get("author", Document.class), "fullName", CUSTOMER_FALLBACK),
				name(row.get("purchase", Document.class), "orderCode", ""));
	}

	private Review read(Document row) {
		return mongo.getConverter().read(Review.class, row);
	}

	private List<Document> aggregate(List<Document> stages) {
		return catalog.aggregate(REVIEWS, stages, Document.class);
	}

	private String name(Document document, String field, String fallback) {
		return document == null ? fallback : Objects.requireNonNullElse(document.getString(field), fallback);
	}
}
