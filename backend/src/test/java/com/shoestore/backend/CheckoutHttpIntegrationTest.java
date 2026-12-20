package com.shoestore.backend;

import com.mongodb.MongoWriteException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.bson.Document;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@EnabledIfSystemProperty(named = "shoestore.verifyCheckout", matches = "true")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class CheckoutHttpIntegrationTest {
	private static final IsolatedMongoTestDatabase DATABASE = new IsolatedMongoTestDatabase(true);
	private static final String ORDERS = "/orders";
	private static final String ITEMS = "/cart/items";
	private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5))
			.version(HttpClient.Version.HTTP_1_1).build();

	@Autowired private MongoTemplate mongo;
	@LocalServerPort private int port;
	private String admin;
	private String demoPassword;

	@DynamicPropertySource
	static void configure(DynamicPropertyRegistry props) {
		DATABASE.configure(props);
	}

	@BeforeAll
	void prepare() throws Exception {
		DATABASE.seed(mongo);
		demoPassword = IsolatedMongoTestDatabase.demoPassword();
		admin = response(send("POST", "/auth/login", null, null,
				new Document("email", "admin@example.com").append("password", demoPassword)), 200).getString("accessToken");
	}

	@AfterAll
	void cleanup() {
		DATABASE.drop(mongo);
	}

	@Test
	void permissionsAndOwnershipAreEnforced() throws Exception {
		var owner = customer();
		var locked = customer();
		var product = product(125_000, 8, 8);
		var request = checkout(expected(product, 0, 2));
		error(send("POST", ORDERS, null, "guest", request), 401, "UNAUTHORIZED");
		error(send("POST", ORDERS, "invalid-token", "invalid", request), 401, "UNAUTHORIZED");
		error(send("POST", ORDERS, admin, "admin", request), 403, "FORBIDDEN");
		response(send("PATCH", "/admin/users/" + locked.id + "/status", admin, null, new Document("status", "LOCKED")), 200);
		assertEquals(401, send("POST", ORDERS, locked.token, "locked", request).statusCode());

		add(owner, product, 0, 2);
		request.append("userId", locked.id.toHexString()).append("status", "COMPLETED").append("totalAmount", 1)
				.append("paymentMethod", "ONLINE").append("orderCode", "CLIENT-CODE");
		var result = response(send("POST", ORDERS, owner.token, "ownership", request), 201);
		var order = order(result);
		assertEquals(owner.id, order.getObjectId("userId"));
		assertEquals("PENDING", order.getString("status"));
		assertEquals("COD", order.getString("paymentMethod"));
		assertEquals(280_000L, order.getLong("totalAmount"));
		assertNotEquals("CLIENT-CODE", order.getString("orderCode"));
		assertEquals(0, countOrders(locked));

		var preflight = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api/orders"))
				.header("Origin", "http://localhost:5173").header("Access-Control-Request-Method", "POST")
				.header("Access-Control-Request-Headers", "authorization,content-type,idempotency-key")
				.method("OPTIONS", HttpRequest.BodyPublishers.noBody()).build();
		assertEquals(200, http.send(preflight, HttpResponse.BodyHandlers.ofString()).statusCode());
	}

	@Test
	void multiProductCheckoutStoresAnImmutableSnapshotWithExactBson() throws Exception {
		var buyer = customer();
		var shoes = product(125_000, 9, 8);
		var other = product(80_000, 5, 6);
		add(buyer, shoes, 0, 2);
		add(buyer, shoes, 1, 1);
		add(buyer, other, 0, 3);
		var result = response(place(buyer, "full", expected(shoes, 1, 1), expected(other, 0, 3), expected(shoes, 0, 2)), 201);
		assertEquals(615_000, number(result, "subtotal"));
		assertEquals(30_000, number(result, "shippingFee"));
		assertEquals(645_000, number(result, "totalAmount"));
		assertEquals("PENDING", result.getString("status"));
		assertEquals("COD", result.getString("paymentMethod"));
		assertTrue(result.getString("orderCode").matches("ORD[A-F0-9]{24}"));
		assertNotNull(Instant.parse(result.getString("createdAt")));
		assertFalse(result.containsKey("userId"));
		assertFalse(result.containsKey("requestFingerprint"));
		assertFalse(result.containsKey("idempotencyKey"));
		assertEquals(List.of(7, 7), stocks(shoes));
		assertEquals(List.of(2, 6), stocks(other));
		assertTrue(lines(cart(buyer)).isEmpty());

		Document stored = order(result);
		assertEquals(buyer.id, stored.getObjectId("userId"));
		assertEquals("full", stored.getString("idempotencyKey"));
		assertTrue(stored.getString("requestFingerprint").matches("[a-f0-9]{64}"));
		assertInstanceOf(Date.class, stored.get("createdAt"));
		for (String field : List.of("_class", "completedAt", "cancelledAt", "cancelReason")) assertFalse(stored.containsKey(field));
		Document first = lines(stored).getFirst();
		assertInstanceOf(ObjectId.class, first.get("productId"));
		assertEquals(125_000L, first.getLong("unitPrice"));
		assertEquals(250_000L, first.getLong("totalPrice"));
		assertEquals(2, first.getInteger("quantity"));
		assertEquals(39.0, first.getDouble("size"));
		assertEquals("Black", first.getString("color"));
		assertEquals("/uploads/products/nike-air-force-1.jpg", first.getString("image"));
		assertEquals("0901234567", stored.get("shippingAddress", Document.class).getString("phone"));

		setProduct(shoes, "price", 200_000L);
		setProduct(shoes, "name", "Renamed");
		mongo.getCollection("users").updateOne(new Document("_id", buyer.id),
				new Document("$set", new Document("fullName", "Changed")));
		assertEquals(stored, order(result));
		System.out.printf("COD snapshot committed: lines=%d total=%d stocks=%s/%s cartItems=%d%n",
				lines(stored).size(), number(result, "totalAmount"), stocks(shoes), stocks(other), lines(cart(buyer)).size());
	}

	@Test
	void validatesHeadersAddressAmountsAndTheWholeCart() throws Exception {
		var buyer = customer();
		var product = product(125_000, 8, 8);
		var line = expected(product, 0, 2);
		error(place(buyer, "no-cart", line), 409, "CART_EMPTY");
		add(buyer, product, 0, 2);
		var before = cart(buyer);
		error(send("POST", ORDERS, buyer.token, null, checkout(line)), 400, "VALIDATION_ERROR");
		error(send("POST", ORDERS, buyer.token, "x".repeat(129), checkout(line)), 400, "VALIDATION_ERROR");
		error(send("POST", ORDERS, buyer.token, "bad-address", checkout(line).append("shippingAddress",
				new Document("recipientName", "").append("address", "").append("phone", "123"))), 400, "VALIDATION_ERROR");
		var badPhone = checkout(line);
		badPhone.get("shippingAddress", Document.class).put("phone", "123");
		error(send("POST", ORDERS, buyer.token, "bad-phone", badPhone), 400, "VALIDATION_ERROR");
		error(place(buyer, "duplicate", line, new Document(line).append("sku", product.sku(0).toLowerCase(java.util.Locale.ROOT))),
				400, "VALIDATION_ERROR");
		error(place(buyer, "bad-id", new Document(line).append("productId", "abc")), 400, "VALIDATION_ERROR");
		for (Object quantity : List.of(-1, 0, "2", 2.0, 2_147_483_648L)) {
			error(place(buyer, "invalid-quantity", new Document(line).append("quantity", quantity)), 400, "VALIDATION_ERROR");
		}
		for (Object price : List.of(-1, 0, "125000", 125000.0)) {
			error(place(buyer, "invalid-price", new Document(line).append("unitPrice", price)), 400, "VALIDATION_ERROR");
		}
		String overflow = checkout(line).toJson().replace("125000", "9223372036854775808");
		error(http.send(request("POST", ORDERS, buyer.token, "overflow", overflow), HttpResponse.BodyHandlers.ofString()),
				400, "VALIDATION_ERROR");
		error(place(buyer, "line-changed", expected(product, 0, 1)), 409, "CART_CHANGED");
		error(place(buyer, "sku-changed", expected(product, 1, 2)), 409, "CART_CHANGED");
		add(buyer, product, 1, 1);
		error(place(buyer, "partial", line), 409, "CART_CHANGED");
		assertEquals(List.of(8, 8), stocks(product));
		assertEquals(0, countOrders(buyer));
		assertEquals(lines(before).getFirst(), lines(cart(buyer)).getFirst());
	}

	@Test
	void rechecksPriceCatalogAndStockInsideCheckout() throws Exception {
		var buyer = customer();
		var product = product(125_000, 8, 8);
		add(buyer, product, 0, 3);
		var line = expected(product, 0, 3);
		var cartBefore = cart(buyer);
		setProduct(product, "price", 130_000L);
		error(place(buyer, "price", line), 409, "PRICE_CHANGED");
		assertEquals(List.of(8, 8), stocks(product));
		setProduct(product, "price", 125_000L);
		setProduct(product, "status", false);
		error(place(buyer, "inactive", line), 409, "PRODUCT_UNAVAILABLE");
		setProduct(product, "status", true);
		mongo.getCollection("categories").updateOne(new Document("_id", product.category),
				new Document("$set", new Document("status", false)));
		error(place(buyer, "category", line), 409, "CATEGORY_INACTIVE");
		mongo.getCollection("categories").updateOne(new Document("_id", product.category),
				new Document("$set", new Document("status", true)));
		setProduct(product, "variants.0.status", false);
		error(place(buyer, "variant", line), 409, "VARIANT_UNAVAILABLE");
		setProduct(product, "variants.0.status", true);
		setProduct(product, "variants.0.sku", product.sku(0) + "-REMOVED");
		error(place(buyer, "missing-sku", line), 409, "VARIANT_UNAVAILABLE");
		setProduct(product, "variants.0.sku", product.sku(0));
		setProduct(product, "variants.0.stock", 0);
		error(place(buyer, "zero", line), 409, "INSUFFICIENT_STOCK");
		setProduct(product, "variants.0.stock", 2);
		error(place(buyer, "stock", line), 409, "INSUFFICIENT_STOCK");
		assertEquals(List.of(2, 8), stocks(product));
		var stored = productDocument(product);
		mongo.getCollection("products").deleteOne(new Document("_id", product.id));
		error(place(buyer, "missing-product", line), 409, "PRODUCT_NOT_FOUND");
		mongo.getCollection("products").insertOne(stored);
		setProduct(product, "variants.0.stock", 3);
		setProduct(product, "price", Long.MAX_VALUE);
		error(place(buyer, "overflow-total", new Document(line).append("unitPrice", Long.MAX_VALUE)), 409, "AMOUNT_OVERFLOW");
		assertEquals(cartBefore, cart(buyer));
		assertEquals(0, countOrders(buyer));
	}

	@Test
	void rejectsOrderInsertAfterStockAndCartWritesAndRollsBackBoth() throws Exception {
		var buyer = customer();
		var shoes = product(125_000, 8, 7);
		var other = product(80_000, 6, 5);
		add(buyer, shoes, 0, 2);
		add(buyer, other, 1, 3);
		var cartBefore = cart(buyer);
		var shoesBefore = productDocument(shoes);
		var otherBefore = productDocument(other);
		String key = "force-order-validator-failure";
		var command = new Document("collMod", "orders");
		mongo.getDb().runCommand(new Document(command).append("validator",
				new Document("idempotencyKey", new Document("$ne", key))));
		try {
			error(place(buyer, key, expected(shoes, 0, 2), expected(other, 1, 3)), 500, "INTERNAL_ERROR");
			assertEquals(0, countOrders(buyer));
			assertEquals(cartBefore, cart(buyer));
			assertEquals(shoesBefore, productDocument(shoes));
			assertEquals(otherBefore, productDocument(other));
			System.out.printf("Rollback after order validator rejected insert: orders=0, stock=%s/%s, cartItems=%d unchanged%n",
					stocks(shoes), stocks(other), lines(cart(buyer)).size());
		} finally {
			mongo.getDb().runCommand(command.append("validator", new Document()));
		}
		response(place(buyer, key, expected(shoes, 0, 2), expected(other, 1, 3)), 201);
		assertEquals(1, countOrders(buyer));
	}

	@Test
	void oneCustomerWinsTheLastStockAndTheOtherKeepsTheirCart() throws Exception {
		var a = customer();
		var b = customer();
		var p = product(125_000, 3, 1);
		add(a, p, 0, 2);
		add(b, p, 0, 2);
		var line = expected(p, 0, 2);
		var result = race(orderRequest(a, "same-key-different-customers", line), orderRequest(b, "same-key-different-customers", line));
		assertEquals(List.of(201, 409), statuses(result));
		Customer loser = result.getFirst().statusCode() == 409 ? a : b;
		Customer winner = loser == a ? b : a;
		error(result.get(loser == a ? 0 : 1), 409, "INSUFFICIENT_STOCK");
		assertEquals(List.of(1, 1), stocks(p));
		assertEquals(2, lines(cart(loser)).getFirst().getInteger("quantity"));
		assertTrue(lines(cart(winner)).isEmpty());
		assertEquals(0, countOrders(loser));
		assertEquals(1, countOrders(winner));
		// Once stock is replenished, the same key is available to the other customer.
		setProduct(p, "variants.0.stock", 3);
		response(place(loser, "same-key-different-customers", line), 201);
		System.out.println("Concurrent last-stock requests: 201/409, stock=1, losing cart kept.");
	}

	@Test
	void replayIsStableAcrossLineOrderAndDoesNotClearSubsequentCartChanges() throws Exception {
		var buyer = customer();
		var p = product(125_000, 9, 9);
		add(buyer, p, 0, 2);
		add(buyer, p, 1, 1);
		var first = expected(p, 0, 2);
		var second = expected(p, 1, 1);
		var result = race(orderRequest(buyer, "replay", first, second), orderRequest(buyer, "replay", second, first));
		assertEquals(List.of(200, 201), statuses(result));
		Document created = parse(result.getFirst());
		assertEquals(created, parse(result.getLast()));
		assertEquals(List.of(7, 8), stocks(p));
		assertEquals(1, countOrders(buyer));
		error(place(buyer, "new-key-empty-cart", first), 409, "CART_EMPTY");
		add(buyer, p, 0, 1);
		Document normalized = checkout(new Document(first).append("sku", p.sku(0).toLowerCase(java.util.Locale.ROOT)), second);
		normalized.get("shippingAddress", Document.class).put("phone", "090 123 4567");
		assertEquals(created, response(send("POST", ORDERS, buyer.token, "replay", normalized), 200));
		var different = checkout(first, second);
		different.get("shippingAddress", Document.class).put("note", "Different delivery instructions");
		error(send("POST", ORDERS, buyer.token, "replay", different), 409, "IDEMPOTENCY_CONFLICT");
		assertEquals(1, lines(cart(buyer)).getFirst().getInteger("quantity"));
		assertEquals(List.of(7, 8), stocks(p));
		System.out.println("Concurrent same-key requests: 200/201, same order, stock decremented once.");
	}

	@Test
	void disallowsTwoKeysForOneCartAndPreservesAConcurrentNewLine() throws Exception {
		var buyer = customer();
		var p = product(125_000, 9, 9);
		add(buyer, p, 0, 2);
		var input = expected(p, 0, 2);
		var result = race(orderRequest(buyer, "first", input), orderRequest(buyer, "second", input));
		assertEquals(List.of(201, 409), statuses(result));
		assertEquals(1, countOrders(buyer));
		assertEquals(List.of(7, 9), stocks(p));

		add(buyer, p, 0, 2);
		var updates = race(orderRequest(buyer, "cart-edit", input),
				request("POST", ITEMS, buyer.token, null, item(p, 1, 1).toJson()));
		assertEquals(200, updates.getLast().statusCode());
		var lines = lines(cart(buyer));
		assertTrue(lines.stream().anyMatch(row -> p.sku(1).equals(row.getString("sku")) && row.getInteger("quantity") == 1));
		if (updates.getFirst().statusCode() == 201) {
			assertEquals(1, lines.size());
			assertEquals(List.of(5, 9), stocks(p));
			assertEquals(2, countOrders(buyer));
		} else {
			error(updates.getFirst(), 409, "CART_CHANGED");
			assertEquals(2, lines.size());
			assertEquals(List.of(7, 9), stocks(p));
			assertEquals(1, countOrders(buyer));
		}
		System.out.printf("Concurrent cart edit preserved the new SKU: checkout=%d, cart=%d, items=%d%n",
				updates.getFirst().statusCode(), updates.getLast().statusCode(), lines.size());
	}

	@Test
	void requiresTheCheckoutIndexesAndRejectsDuplicateOrderKeys() throws Exception {
		var buyer = customer();
		var p = product(125_000, 9, 9);
		add(buyer, p, 0, 1);
		var before = cart(buyer);
		var orderCollection = mongo.getCollection("orders");
		orderCollection.dropIndex("uq_orders_user_idempotency_key");
		try {
			error(place(buyer, "missing-index", expected(p, 0, 1)), 503, "TRANSACTION_UNAVAILABLE");
			assertEquals(before, cart(buyer));
			assertEquals(List.of(9, 9), stocks(p));
			assertEquals(0, countOrders(buyer));
		} finally {
			DATABASE.installIndexes(mongo);
		}
		var pending = order(response(place(buyer, "indexed", expected(p, 0, 1)), 201));
		var newId = new ObjectId();
		var duplicateCode = new Document(pending).append("_id", newId).append("idempotencyKey", "different");
		assertEquals(11000, assertThrows(MongoWriteException.class, () -> orderCollection.insertOne(duplicateCode)).getCode());
		var duplicateKey = new Document(pending).append("_id", newId).append("orderCode", "ORD-OTHER");
		assertEquals(11000, assertThrows(MongoWriteException.class, () -> orderCollection.insertOne(duplicateKey)).getCode());
		assertEquals(1, countOrders(buyer));
	}

	private Customer customer() throws Exception {
		String email = "checkout-" + UUID.randomUUID() + "@example.test";
		var body = new Document("fullName", "Checkout Customer").append("email", email)
				.append("password", demoPassword).append("phone", "0901234567");
		var registered = response(send("POST", "/auth/register", null, null, body), 201);
		var session = response(send("POST", "/auth/login", null, null,
				new Document("email", email).append("password", demoPassword)), 200);
		return new Customer(new ObjectId(registered.getString("_id")), session.getString("accessToken"));
	}

	private ProductFixture product(long price, int a, int b) {
		ObjectId category = new ObjectId();
		ObjectId id = new ObjectId();
		mongo.getCollection("categories").insertOne(new Document("_id", category).append("name", "Section " + category)
				.append("status", true));
		ProductFixture fixture = new ProductFixture(id, category, price);
		mongo.getCollection("products").insertOne(new Document("_id", id).append("name", "Shoe " + id)
				.append("brand", "ShoeStore").append("gender", "UNISEX").append("categoryId", category)
				.append("price", price).append("status", true).append("updatedAt", new Date())
				.append("images", List.of("/uploads/products/nike-air-force-1.jpg"))
				.append("variants", List.of(variant(fixture.sku(0), 39, a), variant(fixture.sku(1), 40, b))));
		return fixture;
	}

	private Document variant(String sku, double size, int stock) {
		return new Document("sku", sku).append("size", size).append("color", "Black").append("stock", stock)
				.append("status", true);
	}

	private Document productDocument(ProductFixture p) {
		return mongo.getCollection("products").find(new Document("_id", p.id)).first();
	}

	private void setProduct(ProductFixture p, String field, Object value) {
		mongo.getCollection("products").updateOne(new Document("_id", p.id), new Document("$set", new Document(field, value)));
	}

	private List<Integer> stocks(ProductFixture p) {
		return productDocument(p).getList("variants", Document.class).stream().map(row -> row.getInteger("stock")).toList();
	}

	private Document item(ProductFixture p, int variant, int quantity) {
		return new Document("productId", p.id.toHexString()).append("sku", p.sku(variant)).append("quantity", quantity);
	}

	private Document expected(ProductFixture p, int variant, int quantity) {
		return item(p, variant, quantity).append("unitPrice", p.price);
	}

	private Document checkout(Document... items) {
		return new Document("shippingAddress", new Document("recipientName", "Checkout Receiver")
				.append("phone", "+84 901 234 567").append("address", "12 Example Street").append("province", "Đà Nẵng"))
				.append("expectedItems", List.of(items));
	}

	private Document order(Document result) {
		return mongo.getCollection("orders").find(new Document("_id", new ObjectId(result.getString("_id")))).first();
	}

	private long countOrders(Customer buyer) {
		return mongo.getCollection("orders").countDocuments(new Document("userId", buyer.id));
	}

	private Document cart(Customer buyer) {
		return mongo.getCollection("carts").find(new Document("userId", buyer.id)).first();
	}

	private List<Document> lines(Document doc) {
		return doc.getList("items", Document.class);
	}

	private long number(Document doc, String field) {
		return doc.get(field, Number.class).longValue();
	}

	private void add(Customer buyer, ProductFixture p, int variant, int quantity) throws Exception {
		response(send("POST", ITEMS, buyer.token, null, item(p, variant, quantity)), 200);
	}

	private HttpResponse<String> place(Customer buyer, String key, Document... items) throws Exception {
		return http.send(orderRequest(buyer, key, items), HttpResponse.BodyHandlers.ofString());
	}

	private HttpRequest orderRequest(Customer buyer, String key, Document... items) {
		return request("POST", ORDERS, buyer.token, key, checkout(items).toJson());
	}

	private HttpResponse<String> send(String method, String path, String token, String key, Document body) throws Exception {
		return http.send(request(method, path, token, key, body == null ? null : body.toJson()),
				HttpResponse.BodyHandlers.ofString());
	}

	private HttpRequest request(String method, String path, String token, String key, String body) {
		var req = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api" + path)).timeout(Duration.ofSeconds(20));
		if (token != null) req.header("Authorization", "Bearer " + token);
		if (key != null) req.header("Idempotency-Key", key);
		if (body != null) req.header("Content-Type", "application/json");
		return req.method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(body)).build();
	}

	private List<HttpResponse<String>> race(HttpRequest a, HttpRequest b) throws Exception {
		var ready = new CountDownLatch(2);
		var start = new CountDownLatch(1);
		var one = start(a, ready, start);
		var two = start(b, ready, start);
		assertTrue(ready.await(3, TimeUnit.SECONDS));
		start.countDown();
		return List.of(one.get(25, TimeUnit.SECONDS), two.get(25, TimeUnit.SECONDS));
	}

	private CompletableFuture<HttpResponse<String>> start(HttpRequest req, CountDownLatch ready, CountDownLatch start) {
		return CompletableFuture.supplyAsync(() -> {
			ready.countDown();
			try {
				if (!start.await(5, TimeUnit.SECONDS)) throw new IllegalStateException("Race start timed out");
				return http.send(req, HttpResponse.BodyHandlers.ofString());
			} catch (Exception ex) {
				throw new java.util.concurrent.CompletionException(ex);
			}
		});
	}

	private List<Integer> statuses(List<HttpResponse<String>> responses) {
		return responses.stream().map(HttpResponse::statusCode).sorted().toList();
	}

	private Document parse(HttpResponse<String> actual) {
		return Document.parse(actual.body());
	}

	private Document response(HttpResponse<String> actual, int expected) {
		assertEquals(expected, actual.statusCode(), () -> actual.request().uri().getPath() + " " + actual.body());
		return parse(actual);
	}

	private void error(HttpResponse<String> actual, int status, String code) {
		assertEquals(code, response(actual, status).getString("code"));
	}

	private record Customer(ObjectId id, String token) {
	}

	private record ProductFixture(ObjectId id, ObjectId category, long price) {
		String sku(int variant) { return "CHECKOUT-" + id + "-" + variant; }
	}
}
