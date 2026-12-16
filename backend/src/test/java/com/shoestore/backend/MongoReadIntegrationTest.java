package com.shoestore.backend;

import com.shoestore.backend.document.Cart;
import com.shoestore.backend.document.Category;
import com.shoestore.backend.document.Order;
import com.shoestore.backend.document.Product;
import com.shoestore.backend.document.Review;
import com.shoestore.backend.document.User;
import com.shoestore.backend.dto.request.InventorySearchRequest;
import com.shoestore.backend.dto.request.InventorySearchRequest.Availability;
import com.shoestore.backend.enums.CatalogStatus;
import com.shoestore.backend.repository.CartRepository;
import com.shoestore.backend.repository.CategoryRepository;
import com.shoestore.backend.repository.OrderRepository;
import com.shoestore.backend.repository.ProductRepository;
import com.shoestore.backend.repository.ReviewRepository;
import com.shoestore.backend.repository.UserRepository;
import com.shoestore.backend.service.InventoryService;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import org.bson.Document;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@EnabledIfSystemProperty(named = "shoestore.verifyMongo", matches = "true")
class MongoReadIntegrationTest {

	@DynamicPropertySource
	static void security(DynamicPropertyRegistry properties) {
		TestJwtSettings.configure(properties);
	}

	@Autowired
	private MongoTemplate mongo;
	@Autowired
	private UserRepository users;
	@Autowired
	private CategoryRepository categories;
	@Autowired
	private ProductRepository products;
	@Autowired
	private CartRepository carts;
	@Autowired
	private OrderRepository orders;
	@Autowired
	private ReviewRepository reviews;
	@Autowired
	private InventoryService inventory;

	@Test
	void mapsAllDocumentsFromTheSeededDatabase() {
		assertEquals("ShoeStore", mongo.getDb().getName());
		assertAll(
				() -> verifyCollection("users", users, 14),
				() -> verifyCollection("categories", categories, 6),
				() -> verifyCollection("products", products, 24),
				() -> verifyCollection("carts", carts, 11),
				() -> verifyCollection("orders", orders, 32),
				() -> verifyCollection("reviews", reviews, 36));
	}

	private <T> void verifyCollection(String collection, MongoRepository<T, ObjectId> repository, int expected) {
		long count = repository.count();
		System.out.printf("%s: %d document(s)%n", collection, count);
		List<T> entries = repository.findAll();
		assertEquals(expected, count, collection);
		assertEquals(count, entries.size(), collection);

		Map<ObjectId, Document> rawDocuments = new HashMap<>();
		for (Document raw : mongo.getCollection(collection).find()) {
			rawDocuments.put(raw.getObjectId("_id"), raw);
		}
		for (T entry : entries) {
			Document encoded = new Document();
			mongo.getConverter().write(entry, encoded); // In-memory BSON for comparison.
			encoded.remove("_class");
			ObjectId id = encoded.getObjectId("_id");
			Document raw = rawDocuments.remove(id);
			assertNotNull(raw, () -> "Missing BSON document in " + collection + " for " + id);
			if ("orders".equals(collection)) {
				for (String key : List.of("cancelReason", "completedAt", "cancelledAt")) {
					if (raw.get(key) == null) raw.remove(key);
				}
			}
			assertEquals(raw.keySet(), encoded.keySet(), () -> "Different fields in " + collection + " for " + id);
			for (String key : raw.keySet()) {
				// Report field names only. User records contain password hashes.
				assertTrue(Objects.equals(raw.get(key), encoded.get(key)),
						() -> "Different BSON value or type for " + collection + "." + key + " in " + id);
			}
		}
		assertTrue(rawDocuments.isEmpty(), () -> "Unmapped documents in " + collection);
	}

	@Test
	void readsOutOfStockAndLowStockVariantsWithoutWriting() {
		assertEquals("ShoeStore", mongo.getDb().getName());
		var out = inventory.list(new InventorySearchRequest(null, null, null,
				null, Availability.OUT_OF_STOCK, 1, 100));
		assertTrue(out.totalElements() > 0);
		assertTrue(out.content().stream().allMatch(row -> row.stock() == 0));

		var low = inventory.list(new InventorySearchRequest(null, null, null,
				CatalogStatus.ACTIVE, Availability.LOW_STOCK, 1, 100));
		assertTrue(low.totalElements() > 0);
		assertTrue(low.content().stream().allMatch(row -> row.stock() >= 1 && row.stock() <= 5
				&& row.status() == CatalogStatus.ACTIVE));

		var sample = low.content().getFirst();
		var bySku = inventory.list(new InventorySearchRequest(sample.sku(), sample.categoryId(), sample.productId(),
				null, null, 1, 10));
		assertTrue(bySku.content().stream().anyMatch(row -> row.sku().equals(sample.sku())));
	}

	@Test
	void readsUsingDerivedQueries() {
		assertEquals("ShoeStore", mongo.getDb().getName());
		User user = users.findAll().getFirst();
		Category category = categories.findAll().stream().filter(Category::getStatus).findFirst().orElseThrow();
		Product product = products.findAll().getFirst();
		Cart cart = carts.findAll().getFirst();
		Order order = orders.findAll().getFirst();
		Review review = reviews.findAll().getFirst();

		assertAll(
				() -> assertEquals(user.getId(), users.findByEmail(user.getEmail()).orElseThrow().getId()),
				() -> assertTrue(users.existsByEmail(user.getEmail())),
				() -> assertTrue(users.findByRoleAndStatus(user.getRole(), user.getStatus()).stream()
						.anyMatch(result -> result.getId().equals(user.getId()))),
				() -> assertTrue(categories.findByName(category.getName()).stream()
						.anyMatch(result -> result.getId().equals(category.getId()))),
				() -> assertTrue(categories.existsByName(category.getName())),
				() -> assertTrue(categories.findByStatusTrue().stream()
						.anyMatch(result -> result.getId().equals(category.getId()))),
				() -> assertTrue(products.findByCategoryId(product.getCategoryId()).stream()
						.anyMatch(result -> result.getId().equals(product.getId()))),
				() -> assertTrue(products.findByStatus(product.getStatus()).stream()
						.anyMatch(result -> result.getId().equals(product.getId()))),
				() -> assertTrue(products.findByVariants_Sku(product.getVariants().getFirst().getSku()).stream()
						.anyMatch(result -> result.getId().equals(product.getId()))),
				() -> assertEquals(cart.getId(), carts.findByUserId(cart.getUserId()).orElseThrow().getId()),
				() -> assertEquals(order.getId(), orders.findByOrderCode(order.getOrderCode()).orElseThrow().getId()),
				() -> assertTrue(orders.findByUserId(order.getUserId()).stream()
						.anyMatch(result -> result.getId().equals(order.getId()))),
				() -> assertTrue(orders.findByStatus(order.getStatus()).stream()
						.anyMatch(result -> result.getId().equals(order.getId()))),
				() -> assertTrue(reviews.findByProductId(review.getProductId()).stream()
						.anyMatch(result -> result.getId().equals(review.getId()))),
				() -> assertTrue(reviews.findByUserId(review.getUserId()).stream()
						.anyMatch(result -> result.getId().equals(review.getId()))),
				() -> assertTrue(reviews.existsByUserIdAndProductIdAndOrderId(
						review.getUserId(), review.getProductId(), review.getOrderId())));
	}
}
