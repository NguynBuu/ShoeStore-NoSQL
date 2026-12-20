package com.shoestore.backend.service;

import com.shoestore.backend.document.Category;
import com.shoestore.backend.document.Order;
import com.shoestore.backend.document.Product;
import com.shoestore.backend.document.embedded.ProductVariant;
import com.shoestore.backend.dto.request.CategoryRequest;
import com.shoestore.backend.dto.request.ProductRequest;
import com.shoestore.backend.dto.request.StockUpdateRequest;
import com.shoestore.backend.dto.request.VariantRequest;
import com.shoestore.backend.enums.CatalogStatus;
import com.shoestore.backend.enums.Gender;
import com.shoestore.backend.exception.BadRequestException;
import com.shoestore.backend.exception.ConflictException;
import com.shoestore.backend.exception.ResourceNotFoundException;
import com.shoestore.backend.repository.CategoryRepository;
import com.shoestore.backend.repository.ProductRepository;
import jakarta.validation.Validation;
import jakarta.validation.ValidatorFactory;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.bson.Document;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.aggregation.Aggregation;
import org.springframework.data.mongodb.core.aggregation.AggregationResults;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class CatalogServiceTest {
	private static final ValidatorFactory VALIDATION = Validation.buildDefaultValidatorFactory();
	private static final ObjectId CATEGORY_ID = new ObjectId("020000000000000000000001");
	private static final ObjectId PRODUCT_ID = new ObjectId("030000000000000000000001");

	private MongoTemplate mongo;
	private CategoryRepository categoryRepository;
	private ProductRepository productRepository;
	private CategoryService categories;
	private ProductService products;
	private InventoryService inventory;
	private Category category;

	@BeforeEach
	void setup() {
		mongo = mock(MongoTemplate.class);
		categoryRepository = mock(CategoryRepository.class);
		productRepository = mock(ProductRepository.class);
		CatalogQueries queries = new CatalogQueries(mongo);
		CatalogImages images = new CatalogImages(new ProductImageStorage("../uploads"));
		CatalogMapper mapper = new CatalogMapper(images);
		categories = new CategoryService(categoryRepository, mongo, queries, VALIDATION.getValidator(), mapper);
		products = new ProductService(productRepository, categories, mongo, queries, VALIDATION.getValidator(), mapper);
		inventory = new InventoryService(productRepository, mongo, queries, VALIDATION.getValidator(), images);
		category = new Category();
		category.setId(CATEGORY_ID);
		category.setName("Giày da");
		category.setStatus(true);
		category.setCreatedAt(Instant.EPOCH);
	}

	@AfterAll
	static void closeValidator() {
		VALIDATION.close();
	}

	@Test
	void rejectsBlankAndNormalizedDuplicateCategoryNames() {
		assertThrows(BadRequestException.class, () -> categories.create(new CategoryRequest("  ", null, null)));
		when(mongo.find(any(Query.class), eq(Category.class))).thenReturn(List.of(category));
		var duplicate = assertThrows(ConflictException.class,
				() -> categories.create(new CategoryRequest("  GIAY   DA  ", null, null)));
		assertThat(duplicate.getCode()).isEqualTo("DUPLICATE_NAME");
		verifyNoInteractions(categoryRepository);
	}

	@Test
	void normalizesNameAndDefaultsNewCategoryToActive() {
		when(categoryRepository.insert(any(Category.class))).thenAnswer(call -> {
			Category inserted = call.getArgument(0);
			inserted.setId(CATEGORY_ID);
			return inserted;
		});
		var result = categories.create(new CategoryRequest("  Giày   đi   bộ  ", null, null));
		assertThat(result.name()).isEqualTo("Giày đi bộ");
		assertThat(result.status()).isEqualTo(CatalogStatus.ACTIVE);
	}

	@Test
	void categoryUpdateExcludesItsOwnIdAndHideTouchesOnlyCategory() {
		when(categoryRepository.findById(CATEGORY_ID)).thenReturn(Optional.of(category));
		when(mongo.aggregate(any(Aggregation.class), eq("products"), eq(Document.class)))
				.thenReturn(new AggregationResults<>(List.of(
						new Document("_id", CATEGORY_ID).append("count", 2).append("images", List.of())),
						new Document()));
		var query = ArgumentCaptor.forClass(Query.class);
		when(mongo.find(query.capture(), eq(Category.class))).thenReturn(List.of());
		when(mongo.findAndModify(any(Query.class), any(Update.class), any(FindAndModifyOptions.class), eq(Category.class)))
				.thenAnswer(call -> {
					Update change = call.getArgument(1);
					Document fields = change.getUpdateObject().get("$set", Document.class);
					if (fields.containsKey("name")) category.setName(fields.getString("name"));
					if (fields.containsKey("status")) category.setStatus(fields.getBoolean("status"));
					return category;
				});
		var result = categories.update(CATEGORY_ID.toHexString(), new CategoryRequest("Giày da mới", null, null));
		assertThat(result.name()).isEqualTo("Giày da mới");
		assertThat(result.productCount()).isEqualTo(2);
		assertThat(query.getValue().getQueryObject().get("_id")).isEqualTo(new Document("$ne", CATEGORY_ID));

		clearInvocations(mongo);
		assertThat(categories.hide(CATEGORY_ID.toHexString()).status()).isEqualTo(CatalogStatus.INACTIVE);
		var change = ArgumentCaptor.forClass(Update.class);
		verify(mongo).findAndModify(any(Query.class), change.capture(), any(FindAndModifyOptions.class), eq(Category.class));
		assertThat(change.getValue().getUpdateObject()).isEqualTo(new Document("$set", new Document("status", false)));
		verify(mongo, never()).findAndModify(any(Query.class), any(Update.class), any(FindAndModifyOptions.class), eq(Product.class));
	}

	@ParameterizedTest
	@ValueSource(longs = {-1, 0})
	void rejectsNonpositivePrices(long price) {
		assertThat(assertThrows(BadRequestException.class, () -> products.create(request(price, normalVariant())))
				.getFieldErrors()).containsKey("price");
		verifyNoInteractions(mongo, productRepository);
	}

	@Test
	void rejectsMissingCategoryAndMalformedCategoryId() {
		assertThrows(ResourceNotFoundException.class, () -> products.create(request(100, normalVariant())));
		var invalid = new ProductRequest("Giày", "Mộc", "", "bad", Gender.UNISEX, 100L,
				Map.of(), List.of(), List.of(normalVariant()), CatalogStatus.ACTIVE);
		assertThat(assertThrows(BadRequestException.class, () -> products.create(invalid)).getFieldErrors())
				.containsKey("categoryId");
	}

	@Test
	void rejectsDuplicateSkuSizeColorAndNegativeStock() {
		when(categoryRepository.findById(CATEGORY_ID)).thenReturn(Optional.of(category));
		assertThat(assertThrows(BadRequestException.class, () -> products.create(
				request(100, normalVariant(), new VariantRequest(" sku-1 ", 41.0, "Đen", 3, CatalogStatus.ACTIVE))))
				.getFieldErrors()).containsKey("variants[1].sku");
		assertThat(assertThrows(BadRequestException.class, () -> products.create(
				request(100, normalVariant(), new VariantRequest("SKU-2", 40.5, "  TRẮNG ", 3, CatalogStatus.ACTIVE))))
				.getFieldErrors()).containsKey("variants[1].color");
		assertThat(assertThrows(BadRequestException.class, () -> products.create(
				request(100, new VariantRequest("SKU-2", 40.0, "Đen", -1, CatalogStatus.ACTIVE))))
				.getFieldErrors()).containsKey("variants[0].stock");
		assertThat(assertThrows(BadRequestException.class, () -> products.create(
				request(100, new VariantRequest("SKU-2", 40.0, "Đen", 0, CatalogStatus.INACTIVE))))
				.getFieldErrors()).containsKey("variants");
		verifyNoInteractions(productRepository);
	}

	@Test
	void rejectsGlobalDuplicateSkuAndSkuLinkedToAnOrder() {
		when(categoryRepository.findById(CATEGORY_ID)).thenReturn(Optional.of(category));
		when(mongo.exists(any(Query.class), eq(Product.class))).thenReturn(true);
		assertThat(assertThrows(ConflictException.class, () -> products.create(request(100, normalVariant()))).getCode())
				.isEqualTo("DUPLICATE_SKU");
		when(mongo.exists(any(Query.class), eq(Product.class))).thenReturn(false);
		when(mongo.exists(any(Query.class), eq(Order.class))).thenReturn(true);
		assertThat(assertThrows(ConflictException.class, () -> products.create(request(100, normalVariant()))).getCode())
				.isEqualTo("SKU_IN_USE");
	}

	@Test
	void productEditRetainsExistingVariantStock() {
		Product product = existingProduct();
		when(productRepository.findById(PRODUCT_ID)).thenReturn(Optional.of(product));
		when(categoryRepository.findById(CATEGORY_ID)).thenReturn(Optional.of(category));
		when(mongo.findAndModify(any(Query.class), any(Update.class), any(FindAndModifyOptions.class), eq(Product.class)))
				.thenReturn(product);
		products.update(PRODUCT_ID.toHexString(), request(150,
				new VariantRequest(" sku-1 ", 40.5, "Trắng", 99, CatalogStatus.ACTIVE),
				new VariantRequest("SKU-2", 41.0, "Trắng", 99, CatalogStatus.ACTIVE)));
		var update = ArgumentCaptor.forClass(Update.class);
		verify(mongo).findAndModify(any(Query.class), update.capture(), any(FindAndModifyOptions.class), eq(Product.class));
		var variants = update.getValue().getUpdateObject().get("$set", Document.class).getList("variants", ProductVariant.class);
		assertThat(variants).extracting(ProductVariant::getStock).containsExactly(4, 9);
	}

	@Test
	void rejectsNegativeMissingAndStaleInventoryChanges() {
		Product product = existingProduct();
		when(productRepository.findById(PRODUCT_ID)).thenReturn(Optional.of(product));
		assertThat(assertThrows(BadRequestException.class, () -> inventory.updateStock(PRODUCT_ID.toHexString(), "SKU-1",
				new StockUpdateRequest(-1, 4))).getFieldErrors()).containsKey("stock");
		assertThrows(ResourceNotFoundException.class, () -> inventory.updateStock(PRODUCT_ID.toHexString(), "SKU-missing",
				new StockUpdateRequest(5, 4)));
		assertThat(assertThrows(ConflictException.class, () -> inventory.updateStock(PRODUCT_ID.toHexString(), "SKU-1",
				new StockUpdateRequest(5, 3))).getCode()).isEqualTo("STOCK_CHANGED");
		verifyNoInteractions(mongo);
	}

	@Test
	void inventoryWritesOnlyMatchedVariantStockAndTimestampWithCompareAndSet() {
		Product before = existingProduct();
		Product after = existingProduct();
		after.getVariants().getFirst().setStock(7);
		when(productRepository.findById(PRODUCT_ID)).thenReturn(Optional.of(before));
		when(mongo.findAndModify(any(Query.class), any(Update.class), any(FindAndModifyOptions.class), eq(Product.class)))
				.thenReturn(after).thenReturn(null);
		var updated = inventory.updateStock(PRODUCT_ID.toHexString(), " sku-1 ", new StockUpdateRequest(7, 4));
		assertThat(updated.stock()).isEqualTo(7);
		var query = ArgumentCaptor.forClass(Query.class);
		var update = ArgumentCaptor.forClass(Update.class);
		verify(mongo).findAndModify(query.capture(), update.capture(), any(FindAndModifyOptions.class), eq(Product.class));
		Document filter = query.getValue().getQueryObject();
		assertThat(filter).containsEntry("_id", PRODUCT_ID).containsEntry("updatedAt", before.getUpdatedAt());
		Document element = filter.get("variants", Document.class).get("$elemMatch", Document.class);
		assertThat(element).containsEntry("sku", "SKU-1")
				.containsEntry("stock", new Document("$gte", 0).append("$eq", 4));
		assertThat(update.getValue().getUpdateObject().get("$set", Document.class)).containsOnlyKeys("variants.$.stock", "updatedAt")
				.containsEntry("variants.$.stock", 7);
		assertThat(after.getVariants().get(1).getStock()).isEqualTo(9);
		assertThat(assertThrows(ConflictException.class, () -> inventory.updateStock(PRODUCT_ID.toHexString(), "SKU-1",
				new StockUpdateRequest(7, 4))).getCode()).isEqualTo("STOCK_CHANGED");
	}

	private ProductRequest request(long price, VariantRequest... variants) {
		return new ProductRequest("Giày thử", "Mộc", "", CATEGORY_ID.toHexString(), Gender.UNISEX, price,
				Map.of("heelHeight", 3), List.of("/images/products/example.jpg"), List.of(variants), CatalogStatus.ACTIVE);
	}

	private VariantRequest normalVariant() {
		return new VariantRequest("SKU-1", 40.5, "Trắng", 4, CatalogStatus.ACTIVE);
	}

	private Product existingProduct() {
		Product product = new Product();
		product.setId(PRODUCT_ID);
		product.setCategoryId(CATEGORY_ID);
		product.setName("Giày thử");
		product.setImages(List.of());
		product.setUpdatedAt(Instant.EPOCH);
		product.setVariants(List.of(variant("SKU-1", 40.5, 4), variant("SKU-2", 41.0, 9)));
		return product;
	}

	private ProductVariant variant(String sku, double size, int stock) {
		ProductVariant variant = new ProductVariant();
		variant.setSku(sku);
		variant.setSize(size);
		variant.setColor("Trắng");
		variant.setStock(stock);
		variant.setStatus(true);
		return variant;
	}
}
