package com.shoestore.backend.service;

import com.shoestore.backend.document.Category;
import com.shoestore.backend.document.Product;
import com.shoestore.backend.dto.request.ProductSearchRequest;
import com.shoestore.backend.dto.response.ProductDetailResponse.RatingSummary;
import com.shoestore.backend.exception.BadRequestException;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.bson.Document;
import org.bson.types.ObjectId;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.aggregation.Aggregation;
import org.springframework.data.mongodb.core.aggregation.AggregationOperation;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.stereotype.Component;

@Component
class CatalogQueries {
	static final Sort NEWEST = Sort.by(Sort.Order.desc("createdAt"), Sort.Order.asc("_id"));
	private final MongoTemplate mongo;

	CatalogQueries(MongoTemplate mongo) {
		this.mongo = mongo;
	}

	static Criteria visible(List<ObjectId> categoryIds) {
		return Criteria.where("status").is(true).and("categoryId").in(categoryIds);
	}

	static Criteria filtered(ProductSearchRequest request, List<Category> activeCategories) {
		ObjectId scoped = request.categoryId() == null ? null : CatalogRules.id(request.categoryId(), "categoryId");
		List<ObjectId> selected = hasValues(request.categories()) ? request.categories().stream()
				.map(value -> CatalogRules.id(value, "categories")).toList() : null;
		List<ObjectId> ids = activeCategories.stream().map(Category::getId)
				.filter(id -> scoped == null || id.equals(scoped))
				.filter(id -> selected == null || selected.contains(id)).toList();
		Criteria result = visible(ids);

		String keyword = CatalogRules.search(request.q());
		if (!keyword.isEmpty()) {
			var pattern = CatalogRules.contains(keyword);
			String lowerKeyword = keyword.toLowerCase(Locale.ROOT);
			result.orOperator(Criteria.where("name").regex(pattern), Criteria.where("brand").regex(pattern),
					Criteria.where("categoryId").in(activeCategories.stream()
							.filter(category -> category.getName().toLowerCase(Locale.ROOT).contains(lowerKeyword))
							.map(Category::getId).toList()));
		}
		if (hasValues(request.brands())) result = result.and("brand").in(request.brands().stream()
				.map(CatalogRules::clean).map(CatalogRules::exact).toList());
		if (hasValues(request.genders())) result = result.and("gender").in(request.genders().stream().map(Enum::name).toList());

		Long min = request.minPrice();
		Long max = request.maxPrice();
		if (min != null && max != null && min > max) {
			throw new BadRequestException("maxPrice", "Giá tối đa phải lớn hơn hoặc bằng giá tối thiểu.");
		}
		if (min != null || max != null) {
			Criteria price = result.and("price");
			if (min != null) price.gte(min);
			if (max != null) price.lte(max);
			result = price;
		}

		if (hasValues(request.sizes()) || hasValues(request.colors()) || Boolean.TRUE.equals(request.inStock())) {
			Criteria variant = Criteria.where("status").is(true);
			if (hasValues(request.sizes())) variant = variant.and("size").in(request.sizes());
			if (hasValues(request.colors())) variant = variant.and("color").in(request.colors().stream()
					.map(CatalogRules::clean).map(CatalogRules::exact).toList());
			if (Boolean.TRUE.equals(request.inStock())) variant = variant.and("stock").gt(0);
			result = result.and("variants").elemMatch(variant);
		}
		return result;
	}

	static Sort sort(String sort) {
		return switch (sort == null ? "newest" : sort) {
			case "newest" -> NEWEST;
			case "price-asc" -> Sort.by(Sort.Order.asc("price"), Sort.Order.asc("_id"));
			case "price-desc" -> Sort.by(Sort.Order.desc("price"), Sort.Order.asc("_id"));
			default -> throw new BadRequestException("sort", "Sắp xếp phải là newest, price-asc hoặc price-desc.");
		};
	}

	static Query revision(Product product) {
		return Query.query(Criteria.where("_id").is(product.getId()).and("updatedAt").is(product.getUpdatedAt()));
	}

	static Instant nextRevision(Product product) {
		Instant now = Instant.now().truncatedTo(ChronoUnit.MILLIS);
		Instant previous = product.getUpdatedAt();
		return previous == null || now.isAfter(previous) ? now : previous.plusMillis(1);
	}

	<T> List<T> aggregate(String collection, List<Document> pipeline, Class<T> resultType) {
		List<AggregationOperation> stages = pipeline.stream().<AggregationOperation>map(stage -> context -> stage).toList();
		return mongo.aggregate(Aggregation.newAggregation(stages), collection, resultType).getMappedResults();
	}

	Map<ObjectId, RatingSummary> ratings(List<ObjectId> ids) {
		if (ids.isEmpty()) return Map.of();
		List<Document> rows = aggregate("reviews", List.of(
				new Document("$match", new Document("status", "VISIBLE").append("productId", new Document("$in", ids))),
				new Document("$group", new Document("_id", new Document("productId", "$productId").append("score", "$rating"))
						.append("count", new Document("$sum", 1)))), Document.class);
		Map<ObjectId, Map<Integer, Long>> distribution = new LinkedHashMap<>();
		for (Document row : rows) {
			Document key = row.get("_id", Document.class);
			distribution.computeIfAbsent(key.getObjectId("productId"), id -> new LinkedHashMap<>(CatalogMapper.NO_RATINGS.distribution()))
					.put(key.getInteger("score"), number(row, "count"));
		}
		Map<ObjectId, RatingSummary> result = new LinkedHashMap<>();
		distribution.forEach((id, counts) -> {
			long count = counts.values().stream().mapToLong(Long::longValue).sum();
			long sum = counts.entrySet().stream().mapToLong(entry -> entry.getKey() * entry.getValue()).sum();
			result.put(id, new RatingSummary(Math.round(10.0 * sum / count) / 10.0, count, counts));
		});
		return result;
	}

	Map<ObjectId, Long> sold(List<ObjectId> ids, Integer limit) {
		if (ids.isEmpty()) return Map.of();
		Document products = new Document("$in", ids);
		List<Document> pipeline = new ArrayList<>(List.of(
				new Document("$match", new Document("status", "COMPLETED").append("items.productId", products)),
				new Document("$unwind", "$items"),
				new Document("$match", new Document("items.productId", products)),
				new Document("$group", new Document("_id", "$items.productId").append("sold", new Document("$sum", "$items.quantity")))));
		if (limit != null) {
			pipeline.add(new Document("$sort", new Document("sold", -1).append("_id", 1)));
			pipeline.add(new Document("$limit", limit));
		}
		Map<ObjectId, Long> result = new LinkedHashMap<>();
		aggregate("orders", pipeline, Document.class).forEach(row -> result.put(row.getObjectId("_id"), number(row, "sold")));
		return result;
	}

	List<ObjectId> featured(List<ObjectId> availableIds, int limit) {
		if (availableIds.isEmpty()) return List.of();
		return aggregate("reviews", List.of(
				new Document("$match", new Document("status", "VISIBLE")
						.append("productId", new Document("$in", availableIds))),
				new Document("$group", new Document("_id", "$productId").append("average", new Document("$avg", "$rating"))
						.append("count", new Document("$sum", 1))),
				new Document("$sort", new Document("average", -1).append("count", -1).append("_id", 1)),
				new Document("$limit", limit)), Document.class).stream().map(row -> row.getObjectId("_id")).toList();
	}

	static long number(Document row, String key) {
		return row.get(key, Number.class).longValue();
	}

	private static boolean hasValues(List<?> values) {
		return values != null && !values.isEmpty();
	}
}
