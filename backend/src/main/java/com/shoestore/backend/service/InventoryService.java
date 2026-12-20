package com.shoestore.backend.service;

import com.shoestore.backend.document.Category;
import com.shoestore.backend.document.Product;
import com.shoestore.backend.document.embedded.ProductVariant;
import com.shoestore.backend.dto.request.InventorySearchRequest;
import com.shoestore.backend.dto.request.InventorySearchRequest.Availability;
import com.shoestore.backend.dto.request.StockUpdateRequest;
import com.shoestore.backend.dto.response.InventoryRowResponse;
import com.shoestore.backend.dto.response.PageResponse;
import com.shoestore.backend.dto.response.VariantResponse;
import com.shoestore.backend.enums.CatalogStatus;
import com.shoestore.backend.exception.BadRequestException;
import com.shoestore.backend.exception.ConflictException;
import com.shoestore.backend.exception.ResourceNotFoundException;
import com.shoestore.backend.repository.ProductRepository;
import jakarta.validation.Validator;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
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
public class InventoryService {
	private final ProductRepository products;
	private final MongoTemplate mongo;
	private final CatalogQueries queries;
	private final Validator validator;
	private final CatalogImages images;

	InventoryService(ProductRepository products, MongoTemplate mongo, CatalogQueries queries, Validator validator, CatalogImages images) {
		this.products = products;
		this.mongo = mongo;
		this.queries = queries;
		this.validator = validator;
		this.images = images;
	}

	public PageResponse<InventoryRowResponse> list(InventorySearchRequest request) {
		CatalogRules.validate(validator, request);
		int page = CatalogRules.page(request.page());
		int size = CatalogRules.size(request.size());
		Document productFilter = new Document();
		if (request.categoryId() != null) productFilter.append("categoryId", CatalogRules.id(request.categoryId(), "categoryId"));
		if (request.productId() != null) productFilter.append("_id", CatalogRules.id(request.productId(), "productId"));
		Document variantFilter = new Document();
		if (request.status() != null) variantFilter.append("variants.status", request.status().active());
		if (request.availability() != null) {
			variantFilter.append("variants.stock", switch (request.availability()) {
				case OUT_OF_STOCK -> 0;
				case LOW_STOCK -> new Document("$gte", 1).append("$lte", CatalogRules.LOW_STOCK_THRESHOLD);
				case IN_STOCK -> new Document("$gt", CatalogRules.LOW_STOCK_THRESHOLD);
			});
		}
		String text = CatalogRules.search(request.q());
		if (!text.isEmpty()) {
			var pattern = CatalogRules.contains(text);
			variantFilter.append("$or", List.of(new Document("name", pattern), new Document("variants.sku", pattern)));
		}
		List<Document> pipeline = new ArrayList<>();
		if (!productFilter.isEmpty()) pipeline.add(new Document("$match", productFilter));
		pipeline.add(new Document("$unwind", "$variants"));
		if (!variantFilter.isEmpty()) pipeline.add(new Document("$match", variantFilter));

		List<Document> rows = List.of(new Document("$sort", new Document("variants.stock", 1)
						.append("name", 1).append("_id", 1).append("variants.sku", 1)),
				new Document("$skip", (long) (page - 1) * size), new Document("$limit", size));
		pipeline.add(new Document("$facet", new Document("rows", rows)
				.append("total", List.of(new Document("$count", "count")))));
		Document result = queries.aggregate("products", pipeline, Document.class).getFirst();
		List<Document> matches = result.getList("rows", Document.class);
		List<Document> counts = result.getList("total", Document.class);
		Map<ObjectId, Category> categories = mongo.find(Query.query(Criteria.where("_id").in(
				matches.stream().map(row -> row.getObjectId("categoryId")).distinct().toList())), Category.class)
				.stream().collect(Collectors.toMap(Category::getId, Function.identity()));
		return PageResponse.of(matches.stream().map(row -> response(row, categories)).toList(), page, size,
				counts.isEmpty() ? 0 : CatalogQueries.number(counts.getFirst(), "count"));
	}

	public VariantResponse updateStock(String productId, String sku, StockUpdateRequest request) {
		CatalogRules.validate(validator, request);
		String normalizedSku = CatalogRules.sku(sku);
		if (normalizedSku.isEmpty()) throw new BadRequestException("sku", "Vui lòng nhập SKU.");
		Product product = products.findById(CatalogRules.id(productId, "productId"))
				.orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy sản phẩm."));
		ProductVariant selected = findVariant(product, normalizedSku);
		if (!Objects.equals(selected.getStock(), request.expectedStock())) throw stockChanged();

		Criteria variant = Criteria.where("sku").is(selected.getSku())
				.and("stock").is(request.expectedStock()).gte(0);
		Query query = CatalogQueries.revision(product).addCriteria(Criteria.where("variants").elemMatch(variant));
		Update update = Update.update("variants.$.stock", request.stock()).set("updatedAt", CatalogQueries.nextRevision(product));
		Product updated = mongo.findAndModify(query, update, FindAndModifyOptions.options().returnNew(true), Product.class);
		if (updated == null) throw stockChanged();
		return CatalogMapper.variant(findVariant(updated, normalizedSku));
	}

	private ProductVariant findVariant(Product product, String normalizedSku) {
		return product.getVariants().stream().filter(v -> CatalogRules.sku(v.getSku()).equals(normalizedSku)).findFirst()
				.orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy biến thể."));
	}

	private ConflictException stockChanged() {
		return new ConflictException("STOCK_CHANGED", "Tồn kho hoặc sản phẩm vừa thay đổi. Vui lòng tải lại.");
	}

	private InventoryRowResponse response(Document product, Map<ObjectId, Category> categories) {
		ObjectId categoryId = product.getObjectId("categoryId");
		Category category = categories.get(categoryId);
		Document variant = product.get("variants", Document.class);
		int stock = variant.getInteger("stock");
		Availability availability = stock == 0 ? Availability.OUT_OF_STOCK
				: stock <= CatalogRules.LOW_STOCK_THRESHOLD ? Availability.LOW_STOCK : Availability.IN_STOCK;
		return new InventoryRowResponse(product.getObjectId("_id").toHexString(), product.getString("name"),
				CatalogStatus.from(product.getBoolean("status")), categoryId.toHexString(),
				category == null ? null : category.getName(),
				this.images.resolve(product.getList("images", String.class)).getFirst(), variant.getString("sku"),
				variant.get("size", Number.class).doubleValue(), variant.getString("color"), stock,
				CatalogStatus.from(variant.getBoolean("status")), availability);
	}
}
