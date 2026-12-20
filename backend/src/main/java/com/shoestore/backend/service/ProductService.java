package com.shoestore.backend.service;

import com.shoestore.backend.document.Cart;
import com.shoestore.backend.document.Category;
import com.shoestore.backend.document.Order;
import com.shoestore.backend.document.Product;
import com.shoestore.backend.document.embedded.ProductVariant;
import com.shoestore.backend.dto.request.ProductRequest;
import com.shoestore.backend.dto.request.ProductSearchRequest;
import com.shoestore.backend.dto.request.VariantRequest;
import com.shoestore.backend.dto.response.*;
import com.shoestore.backend.dto.response.FilterOptionsResponse.BrandCount;
import com.shoestore.backend.dto.response.ProductDetailResponse.ProductData;
import com.shoestore.backend.enums.CatalogStatus;
import com.shoestore.backend.enums.Gender;
import com.shoestore.backend.exception.BadRequestException;
import com.shoestore.backend.exception.ConflictException;
import com.shoestore.backend.exception.ResourceNotFoundException;
import com.shoestore.backend.repository.ProductRepository;
import jakarta.validation.Validator;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.bson.Document;
import org.bson.types.ObjectId;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;

@Service
public class ProductService {
	private final ProductRepository products;
	private final CategoryService categories;
	private final MongoTemplate mongo;
	private final CatalogQueries queries;
	private final Validator validator;
	private final CatalogMapper mapper;

	ProductService(ProductRepository products, CategoryService categories, MongoTemplate mongo,
			CatalogQueries queries, Validator validator, CatalogMapper mapper) {
		this.products = products;
		this.categories = categories;
		this.mongo = mongo;
		this.queries = queries;
		this.validator = validator;
		this.mapper = mapper;
	}

	public PageResponse<ProductCardResponse> listPublic(ProductSearchRequest request) {
		CatalogRules.validate(validator, request);
		List<Category> active = categories.activeCategories();
		Query query = Query.query(CatalogQueries.filtered(request, active));
		int page = CatalogRules.page(request.page());
		int size = CatalogRules.size(request.size());
		var sort = CatalogQueries.sort(request.sort());
		long total = mongo.count(query, Product.class);
		List<Product> rows = mongo.find(query.with(sort).skip((long) (page - 1) * size).limit(size), Product.class);
		return PageResponse.of(cards(rows, active), page, size, total);
	}

	public ProductDetailResponse detail(String id) {
		Product product = requireVisibleProduct(id);
		Category category = categories.requirePublic(product.getCategoryId());
		List<ObjectId> ids = List.of(product.getId());
		return new ProductDetailResponse(mapper.product(product, category, true),
				categories.responses(List.of(category), true).getFirst(),
				queries.ratings(ids).getOrDefault(product.getId(), CatalogMapper.NO_RATINGS),
				queries.sold(ids, null).getOrDefault(product.getId(), 0L));
	}

	public List<ProductCardResponse> related(String id, Integer limit) {
		int size = CatalogRules.limit(limit);
		Product product = requireVisibleProduct(id);
		List<Category> active = categories.activeCategories();
		List<ObjectId> ids = categoryIds(active);
		Criteria sameCategory = CatalogQueries.visible(ids).and("_id").ne(product.getId());
		List<Product> result = new ArrayList<>(mongo.find(Query.query(
				new Criteria().andOperator(sameCategory, Criteria.where("categoryId").is(product.getCategoryId())))
				.with(CatalogQueries.NEWEST).limit(size), Product.class));
		if (result.size() < size) {
			Criteria sameGender = CatalogQueries.visible(ids).and("gender").is(product.getGender().name());
			result.addAll(mongo.find(Query.query(new Criteria().andOperator(sameGender,
					Criteria.where("categoryId").ne(product.getCategoryId())))
					.with(CatalogQueries.NEWEST).limit(size - result.size()), Product.class));
		}
		return cards(result, active);
	}

	public HomeResponse home() {
		List<Category> active = categories.activeCategories();
		return new HomeResponse(categories.responses(active, true), newArrivals(active, 4),
				featured(active, 4), bestSellers(active, 4));
	}

	public List<ProductCardResponse> newArrivals(Integer limit) {
		return newArrivals(categories.activeCategories(), CatalogRules.limit(limit));
	}

	public List<ProductCardResponse> featured(Integer limit) {
		return featured(categories.activeCategories(), CatalogRules.limit(limit));
	}

	public List<ProductCardResponse> bestSellers(Integer limit) {
		return bestSellers(categories.activeCategories(), CatalogRules.limit(limit));
	}

	public FilterOptionsResponse filterOptions(String categoryId) {
		List<Category> active = categories.activeCategories();
		if (categoryId != null) {
			ObjectId id = CatalogRules.id(categoryId, "categoryId");
			active = active.stream().filter(category -> category.getId().equals(id)).toList();
		}

		Document facets = new Document("brands", List.of(
				new Document("$group", new Document("_id", "$brand").append("count", new Document("$sum", 1))),
				new Document("$sort", new Document("_id", 1))))
				.append("genders", distinctFacet("gender"))
				.append("colors", variantFacet("color"))
				.append("sizes", variantFacet("size"))
				.append("prices", List.of(new Document("$group", new Document("_id", null)
						.append("min", new Document("$min", "$price")).append("max", new Document("$max", "$price")))));
		Document result = queries.aggregate("products", List.of(
				new Document("$match", CatalogQueries.visible(categoryIds(active)).getCriteriaObject()),
				new Document("$facet", facets)), Document.class).getFirst();
		List<BrandCount> brands = result.getList("brands", Document.class).stream()
				.map(row -> new BrandCount(row.getString("_id"), CatalogQueries.number(row, "count"))).toList();
		List<Gender> genders = result.getList("genders", Document.class).stream()
				.map(row -> Gender.valueOf(row.getString("_id"))).toList();
		List<Double> sizes = result.getList("sizes", Document.class).stream()
				.map(row -> row.get("_id", Number.class).doubleValue()).toList();
		List<String> colors = result.getList("colors", Document.class).stream().map(row -> row.getString("_id")).toList();
		List<Document> prices = result.getList("prices", Document.class);
		return new FilterOptionsResponse(categories.responses(active, true), brands, genders, sizes, colors,
				prices.isEmpty() ? null : CatalogQueries.number(prices.getFirst(), "min"),
				prices.isEmpty() ? null : CatalogQueries.number(prices.getFirst(), "max"));
	}

	public PageResponse<ProductData> listAdmin(String keyword, String categoryId, String brand,
			CatalogStatus status, Integer page, Integer size) {
		int current = CatalogRules.page(page);
		int limit = CatalogRules.size(size);
		String text = CatalogRules.search(keyword);
		Query query = new Query();
		if (categoryId != null) query.addCriteria(Criteria.where("categoryId").is(CatalogRules.id(categoryId, "categoryId")));
		if (status != null) query.addCriteria(Criteria.where("status").is(status.active()));
		if (brand != null) query.addCriteria(Criteria.where("brand").regex(CatalogRules.exact(CatalogRules.clean(brand))));
		if (!text.isEmpty()) {
			Pattern pattern = CatalogRules.contains(text);
			query.addCriteria(new Criteria().orOperator(Criteria.where("name").regex(pattern),
					Criteria.where("variants.sku").regex(pattern)));
		}
		long total = mongo.count(query, Product.class);
		List<Product> rows = mongo.find(query.with(CatalogQueries.NEWEST).skip((long) (current - 1) * limit)
				.limit(limit), Product.class);
		List<ObjectId> categoryIds = rows.stream().map(Product::getCategoryId).distinct().toList();
		Map<ObjectId, Category> byId = mongo.find(Query.query(Criteria.where("_id").in(categoryIds)), Category.class)
				.stream().collect(Collectors.toMap(Category::getId, Function.identity()));
		return PageResponse.of(rows.stream().map(product -> mapper.product(product, byId.get(product.getCategoryId()), false))
				.toList(), current, limit, total);
	}

	public ProductData getAdmin(String id) {
		Product product = requireProduct(id);
		return mapper.product(product, categories.requireCategory(product.getCategoryId()), false);
	}

	public ProductData create(ProductRequest request) {
		CatalogRules.validate(validator, request);
		Category category = categories.requireCategory(CatalogRules.id(request.categoryId(), "categoryId"));
		Product product = prepare(request, category, null);
		product.setCreatedAt(Instant.now().truncatedTo(ChronoUnit.MILLIS));
		product.setUpdatedAt(product.getCreatedAt());
		return mapper.product(products.insert(product), category, false);
	}

	public ProductData update(String id, ProductRequest request) {
		CatalogRules.validate(validator, request);
		Product current = requireProduct(id);
		Category category = categories.requireCategory(CatalogRules.id(request.categoryId(), "categoryId"));
		Product next = prepare(request, category, current);
		Update change = new Update().set("name", next.getName()).set("brand", next.getBrand())
				.set("description", next.getDescription()).set("categoryId", next.getCategoryId())
				.set("gender", next.getGender()).set("price", next.getPrice()).set("attributes", next.getAttributes())
				.set("images", next.getImages()).set("variants", next.getVariants()).set("status", next.getStatus());
		return mapper.product(applyChange(current, change), category, false);
	}

	public ProductData discontinue(String id) {
		return changeStatus(id, false);
	}

	public ProductData activate(String id) {
		return changeStatus(id, true);
	}

	private ProductData changeStatus(String id, boolean active) {
		Product product = requireProduct(id);
		Category category = categories.requireCategory(product.getCategoryId());
		requireActiveVariant(active, product.getVariants());
		return mapper.product(applyChange(product, Update.update("status", active)), category, false);
	}

	private Product prepare(ProductRequest request, Category category, Product current) {
		Product result = new Product();
		result.setName(CatalogRules.clean(request.name()));
		result.setBrand(CatalogRules.clean(request.brand()));
		result.setDescription(CatalogRules.clean(request.description()));
		result.setCategoryId(category.getId());
		result.setGender(request.gender());
		result.setPrice(request.price());
		result.setAttributes(request.attributes() == null ? Map.of() : request.attributes());
		List<String> images = request.images() == null ? List.of() : request.images().stream().map(String::strip).distinct().toList();
		if (!images.stream().allMatch(CatalogImages::validPath)) {
			throw new BadRequestException("images", "Ảnh phải dùng đường dẫn /uploads/products/, /images/ hoặc URL HTTP(S) hợp lệ.");
		}
		result.setImages(images);
		result.setStatus(request.status() != null ? request.status().active() : current == null || Boolean.TRUE.equals(current.getStatus()));
		result.setVariants(variants(request.variants(), current));
		requireActiveVariant(result.getStatus(), result.getVariants());
		return result;
	}

	private List<ProductVariant> variants(List<VariantRequest> inputs, Product current) {
		Map<String, ProductVariant> existing = new LinkedHashMap<>();
		if (current != null) current.getVariants().forEach(v -> existing.put(CatalogRules.sku(v.getSku()), v));

		Map<String, ProductVariant> requested = new LinkedHashMap<>();
		Set<SizeColor> combinations = new HashSet<>();
		for (int i = 0; i < inputs.size(); i++) {
			VariantRequest input = inputs.get(i);
			String sku = CatalogRules.sku(input.sku());
			String color = CatalogRules.clean(input.color());
			String field = "variants[" + i + "]";
			if (requested.containsKey(sku)) throw new BadRequestException(field + ".sku", "SKU bị trùng trong sản phẩm.");
			if (!Double.isFinite(input.size())) throw new BadRequestException(field + ".size", "Size phải là số hữu hạn.");
			if (!combinations.add(new SizeColor(input.size(), CatalogRules.key(color)))) {
				throw new BadRequestException(field + ".color", "Tổ hợp size và màu đã tồn tại.");
			}
			ProductVariant previous = existing.get(sku);
			ProductVariant variant = new ProductVariant();
			variant.setSku(previous == null ? sku : previous.getSku());
			variant.setSize(input.size());
			variant.setColor(color);
			variant.setStock(previous == null ? input.stock() : previous.getStock());
			variant.setStatus(input.status().active());
			requested.put(sku, variant);
		}

		List<Pattern> skus = requested.keySet().stream().map(CatalogRules::exact).toList();
		Criteria other = Criteria.where("variants.sku").in(skus);
		if (current != null) other = other.and("_id").ne(current.getId());
		if (mongo.exists(Query.query(other), Product.class)) {
			throw new ConflictException("DUPLICATE_SKU", "SKU đã được sử dụng ở sản phẩm khác.");
		}

		List<String> changed = existing.keySet().stream().filter(sku -> {
			ProductVariant before = existing.get(sku);
			ProductVariant after = requested.get(sku);
			return after == null || !before.getSize().equals(after.getSize())
					|| !CatalogRules.clean(before.getColor()).equalsIgnoreCase(after.getColor());
		}).toList();
		List<String> newSkus = requested.keySet().stream().filter(sku -> !existing.containsKey(sku)).toList();
		if ((!changed.isEmpty() && referencedSkus(changed, current.getId()))
				|| (!newSkus.isEmpty() && referencedSkus(newSkus, null))) {
			throw new ConflictException("SKU_IN_USE", "SKU đang được tham chiếu trong giỏ hàng hoặc lịch sử đơn hàng.");
		}
		return List.copyOf(requested.values());
	}

	private boolean referencedSkus(List<String> skus, ObjectId productId) {
		Criteria item = Criteria.where("sku").in(skus.stream().map(CatalogRules::exact).toList());
		if (productId != null) item = item.and("productId").is(productId);
		Query query = Query.query(Criteria.where("items").elemMatch(item));
		return mongo.exists(query, Order.class) || mongo.exists(query, Cart.class);
	}

	private void requireActiveVariant(boolean active, List<ProductVariant> variants) {
		if (active && variants.stream().noneMatch(v -> Boolean.TRUE.equals(v.getStatus()))) {
			throw new BadRequestException("variants", "Sản phẩm đang bán cần ít nhất một biến thể hoạt động.");
		}
	}

	private Product applyChange(Product current, Update change) {
		Product result = mongo.findAndModify(CatalogQueries.revision(current),
				change.set("updatedAt", CatalogQueries.nextRevision(current)),
				FindAndModifyOptions.options().returnNew(true), Product.class);
		if (result == null) throw new ConflictException("PRODUCT_CHANGED", "Sản phẩm vừa thay đổi. Vui lòng tải lại.");
		return result;
	}

	private Product requireProduct(String id) {
		return products.findById(CatalogRules.id(id, "id"))
				.orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy sản phẩm."));
	}

	Product requireVisibleProduct(String id) {
		Product product = requireProduct(id);
		if (!Boolean.TRUE.equals(product.getStatus())) {
			throw new ResourceNotFoundException("Sản phẩm không tồn tại hoặc đã ngừng bán.");
		}
		categories.requirePublic(product.getCategoryId());
		return product;
	}

	private List<ProductCardResponse> newArrivals(List<Category> active, int limit) {
		Query query = Query.query(CatalogQueries.visible(categoryIds(active))).with(CatalogQueries.NEWEST).limit(limit);
		return cards(mongo.find(query, Product.class), active);
	}

	private List<ProductCardResponse> featured(List<Category> active, int limit) {
		Criteria available = CatalogQueries.visible(categoryIds(active)).and("variants")
				.elemMatch(Criteria.where("status").is(true).and("stock").gt(0));
		List<ObjectId> ids = mongo.findDistinct(Query.query(available), "_id", Product.class, ObjectId.class);
		return cards(rankedProducts(queries.featured(ids, limit), active), active);
	}

	private List<ProductCardResponse> bestSellers(List<Category> active, int limit) {
		List<ObjectId> ids = mongo.findDistinct(Query.query(CatalogQueries.visible(categoryIds(active))),
				"_id", Product.class, ObjectId.class);
		List<ObjectId> ranked = List.copyOf(queries.sold(ids, limit).keySet());
		return cards(rankedProducts(ranked, active), active);
	}

	private List<Product> rankedProducts(List<ObjectId> ranked, List<Category> active) {
		if (ranked.isEmpty()) return List.of();
		Query query = Query.query(CatalogQueries.visible(categoryIds(active)).and("_id").in(ranked));
		Map<ObjectId, Product> byId = mongo.find(query, Product.class).stream()
				.collect(Collectors.toMap(Product::getId, Function.identity()));
		return ranked.stream().map(byId::get).filter(Objects::nonNull).toList();
	}

	private List<ProductCardResponse> cards(List<Product> rows, List<Category> scope) {
		List<ObjectId> ids = rows.stream().map(Product::getId).toList();
		Map<ObjectId, Category> byId = scope.stream().collect(Collectors.toMap(Category::getId, Function.identity()));
		var ratings = queries.ratings(ids);
		var sold = queries.sold(ids, null);
		return rows.stream().map(product -> mapper.card(product, byId.get(product.getCategoryId()),
				ratings.getOrDefault(product.getId(), CatalogMapper.NO_RATINGS),
				sold.getOrDefault(product.getId(), 0L))).toList();
	}

	private List<ObjectId> categoryIds(List<Category> rows) {
		return rows.stream().map(Category::getId).toList();
	}

	private List<Document> distinctFacet(String field) {
		return List.of(new Document("$group", new Document("_id", "$" + field)), new Document("$sort", new Document("_id", 1)));
	}

	private List<Document> variantFacet(String field) {
		List<Document> stages = new ArrayList<>(List.of(new Document("$unwind", "$variants"),
				new Document("$match", new Document("variants.status", true))));
		stages.addAll(distinctFacet("variants." + field));
		return stages;
	}

	private record SizeColor(Double size, String color) {
	}
}
