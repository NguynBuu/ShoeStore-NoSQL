package com.shoestore.backend.service;

import com.shoestore.backend.document.Category;
import com.shoestore.backend.dto.request.CategoryRequest;
import com.shoestore.backend.dto.response.CategoryResponse;
import com.shoestore.backend.dto.response.PageResponse;
import com.shoestore.backend.enums.CatalogStatus;
import com.shoestore.backend.exception.ConflictException;
import com.shoestore.backend.exception.ResourceNotFoundException;
import com.shoestore.backend.repository.CategoryRepository;
import jakarta.validation.Validator;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.bson.Document;
import org.bson.types.ObjectId;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;

@Service
public class CategoryService {
	private final CategoryRepository categories;
	private final MongoTemplate mongo;
	private final CatalogQueries queries;
	private final Validator validator;
	private final CatalogMapper mapper;

	CategoryService(CategoryRepository categories, MongoTemplate mongo, CatalogQueries queries, Validator validator, CatalogMapper mapper) {
		this.categories = categories;
		this.mongo = mongo;
		this.queries = queries;
		this.validator = validator;
		this.mapper = mapper;
	}

	public List<CategoryResponse> listPublic() {
		return responses(activeCategories(), true);
	}

	public CategoryResponse getPublic(String id) {
		return responses(List.of(requirePublic(CatalogRules.id(id, "id"))), true).getFirst();
	}

	List<Category> activeCategories() {
		return categories.findByStatusTrue().stream().sorted(Comparator.comparing(Category::getId)).toList();
	}

	Category requirePublic(ObjectId id) {
		return categories.findById(id).filter(category -> Boolean.TRUE.equals(category.getStatus()))
				.orElseThrow(() -> new ResourceNotFoundException("Danh mục không tồn tại hoặc đã ẩn."));
	}

	Category requireCategory(ObjectId id) {
		return categories.findById(id).orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy danh mục."));
	}

	public PageResponse<CategoryResponse> listAdmin(String keyword, CatalogStatus status, Integer page, Integer size) {
		int current = CatalogRules.page(page);
		int limit = CatalogRules.size(size);
		String search = CatalogRules.search(keyword);
		Query query = new Query();
		if (status != null) query.addCriteria(Criteria.where("status").is(status.active()));
		if (!search.isEmpty()) query.addCriteria(Criteria.where("name").regex(CatalogRules.contains(search)));
		long total = mongo.count(query, Category.class);
		List<Category> rows = mongo.find(query.with(Sort.by("name", "_id")).skip((long) (current - 1) * limit).limit(limit),
				Category.class);
		return PageResponse.of(responses(rows, false), current, limit, total);
	}

	public CategoryResponse create(CategoryRequest request) {
		CatalogRules.validate(validator, request);
		String name = CatalogRules.clean(request.name());
		assertUnique(name, null);
		Category category = new Category();
		category.setName(name);
		category.setDescription(CatalogRules.clean(request.description()));
		category.setStatus(request.status() == null || request.status().active());
		category.setCreatedAt(Instant.now());
		return mapper.category(categories.insert(category), 0, null);
	}

	public CategoryResponse update(String id, CategoryRequest request) {
		CatalogRules.validate(validator, request);
		ObjectId categoryId = CatalogRules.id(id, "id");
		requireCategory(categoryId);
		String name = CatalogRules.clean(request.name());
		assertUnique(name, categoryId);
		Update change = new Update().set("name", name).set("description", CatalogRules.clean(request.description()));
		if (request.status() != null) change.set("status", request.status().active());
		return applyChange(categoryId, change);
	}

	public CategoryResponse hide(String id) {
		return applyChange(CatalogRules.id(id, "id"), Update.update("status", false));
	}

	public CategoryResponse activate(String id) {
		return applyChange(CatalogRules.id(id, "id"), Update.update("status", true));
	}

	List<CategoryResponse> responses(List<Category> rows, boolean publicView) {
		if (rows.isEmpty()) return List.of();
		List<ObjectId> ids = rows.stream().map(Category::getId).toList();
		Document filter = new Document("categoryId", new Document("$in", ids));
		if (publicView) filter.append("status", true);
		Map<ObjectId, Document> data = queries.aggregate("products", List.of(
				new Document("$match", filter),
				new Document("$sort", new Document("status", -1).append("createdAt", -1).append("_id", 1)),
				new Document("$group", new Document("_id", "$categoryId").append("count", new Document("$sum", 1))
						.append("images", new Document("$first", "$images")))), Document.class)
				.stream().collect(Collectors.toMap(row -> row.getObjectId("_id"), Function.identity()));
		return rows.stream().map(category -> {
			Document row = data.get(category.getId());
			return mapper.category(category, row == null ? 0 : CatalogQueries.number(row, "count"),
					row == null ? null : row.getList("images", String.class));
		}).toList();
	}

	private CategoryResponse applyChange(ObjectId id, Update change) {
		Category result = mongo.findAndModify(Query.query(Criteria.where("_id").is(id)), change,
				FindAndModifyOptions.options().returnNew(true), Category.class);
		if (result == null) throw new ResourceNotFoundException("Không tìm thấy danh mục.");
		return responses(List.of(result), false).getFirst();
	}

	private void assertUnique(String name, ObjectId exceptId) {
		String key = CatalogRules.key(name);
		Query query = new Query();
		if (exceptId != null) query.addCriteria(Criteria.where("_id").ne(exceptId));
		query.fields().include("name");
		if (mongo.find(query, Category.class).stream().anyMatch(row -> CatalogRules.key(row.getName()).equals(key))) {
			throw new ConflictException("DUPLICATE_NAME", "Tên danh mục đã tồn tại.");
		}
	}
}
