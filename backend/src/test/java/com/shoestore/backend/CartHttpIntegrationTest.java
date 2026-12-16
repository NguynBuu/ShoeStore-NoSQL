package com.shoestore.backend;

import com.mongodb.MongoWriteException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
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
@EnabledIfSystemProperty(named = "shoestore.verifyWrites", matches = "true")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class CartHttpIntegrationTest {
	private static final IsolatedMongoTestDatabase DATABASE = new IsolatedMongoTestDatabase();
	private static final String CART = "/cart";
	private static final String ITEMS = "/cart/items";
	private static final String MISSING_ID = "ffffffffffffffffffffffff";
	private static final String ADMIN = "admin@example.com";
	private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5))
			.version(HttpClient.Version.HTTP_1_1).build();

	@Autowired private MongoTemplate mongo;
	@LocalServerPort private int port;
	private String adminToken;

	@DynamicPropertySource
	static void isolatedMongoAndJwt(DynamicPropertyRegistry properties) {
		DATABASE.configure(properties);
	}

	@BeforeAll
	void prepare() throws Exception {
		DATABASE.seed(mongo);
		adminToken = login(ADMIN, IsolatedMongoTestDatabase.demoPassword());
	}

	@AfterAll
	void cleanup() {
		DATABASE.drop(mongo);
	}

	@Test
	void customerOwnsEveryOperationAndLockedAccountsAreRejected() throws Exception {
		Customer owner = customer();
		Customer other = customer();
		ProductFixture product = product(125_000L, 12);
		String line = product.path(0);

		assertError(request("GET", CART, null, null, 401), "UNAUTHORIZED");
		request("POST", ITEMS, null, add(product, 0, 1), 401);
		request("PUT", line, null, quantity(2), 401);
		request("DELETE", line, null, null, 401);
		assertError(request("GET", CART, adminToken, null, 403), "FORBIDDEN");
		request("POST", ITEMS, adminToken, add(product, 0, 1), 403);
		request("PUT", line, adminToken, quantity(2), 403);
		request("DELETE", line, adminToken, null, 403);
		assertEquals(DATABASE.name(), request("GET", "/health", null, null, 200).getString("database"));

		request("POST", ITEMS, owner.token(), add(product, 0, 2), 200);
		assertEmpty(request("GET", CART + "?userId=" + owner.id().toHexString(), other.token(), null, 200));
		request("PUT", line, other.token(), quantity(1).append("userId", owner.id().toHexString()), 404);
		request("DELETE", line + "?userId=" + owner.id().toHexString(), other.token(), null, 204);

		Document spoofed = add(product, 0, 1).append("userId", owner.id().toHexString())
				.append("price", 1).append("stock", 9999).append("size", 99).append("color", "Giá giả");
		Document ownCart = request("POST", ITEMS, other.token(), spoofed, 200);
		Document added = lines(ownCart).getFirst();
		assertEquals(125_000L, number(added, "price"));
		assertEquals(12, number(added, "stock"));
		assertEquals(40.5, added.get("size", Number.class).doubleValue());
		assertEquals("Trắng", added.getString("color"));
		assertEquals(2, number(lines(request("GET", CART, owner.token(), null, 200)).getFirst(), "quantity"));
		assertEquals(2, mongo.getCollection("carts").countDocuments(new Document("userId",
				new Document("$in", List.of(owner.id(), other.id())))));

		request("PATCH", "/admin/users/" + other.id().toHexString() + "/status", adminToken,
				new Document("status", "LOCKED"), 200);
		request("GET", CART, other.token(), null, 401);
		request("POST", ITEMS, other.token(), add(product, 0, 1), 401);
		request("PUT", line, other.token(), quantity(1), 401);
		request("DELETE", line, other.token(), null, 401);

		HttpRequest cors = HttpRequest.newBuilder(uri(line)).method("OPTIONS", HttpRequest.BodyPublishers.noBody())
				.header("Origin", "http://localhost:5173").header("Access-Control-Request-Method", "DELETE")
				.header("Access-Control-Request-Headers", "authorization").build();
		var preflight = http.send(cors, HttpResponse.BodyHandlers.ofString());
		assertEquals(200, preflight.statusCode());
		assertTrue(preflight.headers().firstValue("Access-Control-Allow-Methods").orElseThrow().contains("DELETE"));
	}

	@Test
	void totalsAndCartOperationsLeaveAllProductFieldsUntouched() throws Exception {
		Customer customer = customer();
		ProductFixture a = product(125_000L, 12);
		ProductFixture b = product(200_000L, 6);
		Document snapshotA = storedProduct(a);
		Document snapshotB = storedProduct(b);

		assertEmpty(request("GET", CART, customer.token(), null, 200));
		assertNull(storedCart(customer));
		Document first = request("POST", ITEMS, customer.token(), add(a, 0, 2), 200);
		assertTotals(first, 250_000, 30_000, 280_000, 2, false);
		Document merged = request("POST", ITEMS, customer.token(), add(a, 0, 2)
				.append("sku", " " + a.sku(0).toLowerCase(java.util.Locale.ROOT) + " "), 200);
		assertEquals(1, lines(merged).size());
		assertEquals(4, number(lines(merged).getFirst(), "quantity"));

		request("POST", ITEMS, customer.token(), add(a, 1, 3), 200);
		Document multiple = request("POST", ITEMS, customer.token(), add(b, 0, 2), 200);
		assertTotals(multiple, 1_275_000, 30_000, 1_305_000, 9, false);
		assertEquals(3, lines(multiple).size());
		assertTrue(lines(multiple).stream().allMatch(row -> row.containsKey("issue") && row.get("issue") == null));
		assertEquals(500_000, number(lines(multiple).getFirst(), "totalPrice"));

		Document persisted = storedCart(customer);
		assertNotNull(persisted);
		assertEquals(customer.id(), persisted.getObjectId("_id"));
		assertEquals(Set.of("_id", "userId", "items", "updatedAt"), persisted.keySet());
		assertTrue(persisted.getList("items", Document.class).stream()
				.allMatch(row -> row.keySet().equals(Set.of("productId", "sku", "quantity"))));

		Document raised = request("PUT", a.path(0), customer.token(), quantity(5), 200);
		assertEquals(5, number(lines(raised).getFirst(), "quantity"));
		Document lowered = request("PUT", a.path(0), customer.token(), quantity(1), 200);
		assertEquals(1, number(lines(lowered).getFirst(), "quantity"));
		request("DELETE", a.path(0), customer.token(), null, 204);
		request("DELETE", a.path(0), customer.token(), null, 204);
		assertEquals(2, lines(request("GET", CART, customer.token(), null, 200)).size());
		request("DELETE", a.path(1), customer.token(), null, 204);
		request("DELETE", b.path(0), customer.token(), null, 204);
		assertEmpty(request("GET", CART, customer.token(), null, 200));
		assertTrue(storedCart(customer).getList("items", Document.class).isEmpty());
		assertEquals(snapshotA, storedProduct(a));
		assertEquals(snapshotB, storedProduct(b));
	}

	@Test
	void validatesJsonQuantityAndCatalogMembershipBeforeWriting() throws Exception {
		Customer customer = customer();
		ProductFixture a = product(125_000L, 4);
		ProductFixture b = product(80_000L, 4);
		assertError(request("POST", ITEMS, customer.token(), add(a, 0, 1)
				.append("productId", "bad"), 400), "VALIDATION_ERROR");
		assertError(request("POST", ITEMS, customer.token(), add(a, 0, 1)
				.append("productId", MISSING_ID), 404), "NOT_FOUND");
		assertError(request("POST", ITEMS, customer.token(), add(a, 0, 1)
				.append("sku", b.sku(0)), 409), "VARIANT_UNAVAILABLE");
		assertError(request("POST", ITEMS, customer.token(), add(a, 0, 1)
				.append("sku", "SKU-MISSING"), 409), "VARIANT_UNAVAILABLE");
		request("POST", ITEMS, customer.token(), add(a, 0, 1).append("sku", " ".repeat(2)), 400);
		request("POST", ITEMS, customer.token(), add(a, 0, 1).append("sku", "S".repeat(81)), 400);
		request("POST", ITEMS, customer.token(), add(a, 0, 1).append("sku", 123), 400);
		request("POST", ITEMS, customer.token(), add(a, 0, 1).append("productId", 123), 400);

		for (String invalid : List.of("0", "-1", "1.5", "2.0", "2147483648", "\"2\"", "null", "{}")) {
			String raw = "{\"productId\":\"" + a.id().toHexString() + "\",\"sku\":\"" + a.sku(0)
					+ "\",\"quantity\":" + invalid + "}";
			assertError(send("POST", ITEMS, customer.token(), raw, 400), "VALIDATION_ERROR");
		}
		assertNull(storedCart(customer));

		setProduct(a, "status", false);
		assertError(request("POST", ITEMS, customer.token(), add(a, 0, 1), 409), "PRODUCT_INACTIVE");
		setProduct(a, "status", true);
		setCategory(a, false);
		assertError(request("POST", ITEMS, customer.token(), add(a, 0, 1), 409), "CATEGORY_INACTIVE");
		setCategory(a, true);
		setProduct(a, "variants.0.status", false);
		assertError(request("POST", ITEMS, customer.token(), add(a, 0, 1), 409), "VARIANT_UNAVAILABLE");
		setProduct(a, "variants.0.status", true);
		setProduct(a, "variants.0.stock", 0);
		assertError(request("POST", ITEMS, customer.token(), add(a, 0, 1), 409), "INSUFFICIENT_STOCK");
		assertNull(storedCart(customer));

		setProduct(a, "variants.0.stock", 4);
		assertError(request("POST", ITEMS, customer.token(), add(a, 0, 5), 409), "INSUFFICIENT_STOCK");
		assertNull(storedCart(customer));
		request("POST", ITEMS, customer.token(), add(a, 0, 4), 200);
		Document before = storedCart(customer);
		assertError(request("POST", ITEMS, customer.token(), add(a, 0, Integer.MAX_VALUE), 409), "INSUFFICIENT_STOCK");
		assertError(request("POST", ITEMS, customer.token(), add(a, 0, 1), 409), "INSUFFICIENT_STOCK");
		assertError(request("PUT", a.path(0), customer.token(), quantity(5), 409), "INSUFFICIENT_STOCK");
		request("PUT", a.path(1), customer.token(), quantity(1), 404);
		for (String invalid : List.of("0", "-1", "1.1", "2147483648")) {
			assertError(send("PUT", a.path(0), customer.token(), "{\"quantity\":" + invalid + "}", 400),
					"VALIDATION_ERROR");
		}
		assertEquals(before, storedCart(customer));
	}

	@Test
	void showsCurrentPricesAndIssuesWithoutDiscardingOldLines() throws Exception {
		Customer customer = customer();
		ProductFixture a = product(125_000L, 12);
		ProductFixture b = product(80_000L, 5);
		request("POST", ITEMS, customer.token(), add(a, 0, 5), 200);
		request("POST", ITEMS, customer.token(), add(b, 0, 1), 200);
		Document before = storedCart(customer);

		setProduct(a, "price", 140_000L);
		Document repriced = request("GET", CART, customer.token(), null, 200);
		assertEquals(140_000, number(lines(repriced).getFirst(), "price"));
		assertTotals(repriced, 780_000, 30_000, 810_000, 6, false);
		assertEquals(before, storedCart(customer));

		setProduct(a, "variants.0.stock", 2);
		Document insufficient = request("GET", CART, customer.token(), null, 200);
		assertIssue(insufficient, "INSUFFICIENT_STOCK");
		assertTotals(insufficient, 80_000, 30_000, 110_000, 6, true);
		assertIssue(request("PUT", a.path(0), customer.token(), quantity(3), 200), "INSUFFICIENT_STOCK");
		assertTotals(request("PUT", a.path(0), customer.token(), quantity(2), 200), 360_000, 30_000, 390_000, 3, false);
		setProduct(a, "variants.0.stock", 0);
		assertIssue(request("GET", CART, customer.token(), null, 200), "OUT_OF_STOCK");
		setProduct(a, "variants.0.status", false);
		assertIssue(request("PUT", a.path(0), customer.token(), quantity(1), 200), "VARIANT_UNAVAILABLE");

		setProduct(a, "status", false);
		assertIssue(request("GET", CART, customer.token(), null, 200), "PRODUCT_INACTIVE");
		request("DELETE", a.path(0), customer.token(), null, 204);
		setCategory(b, false);
		Document hidden = request("GET", CART, customer.token(), null, 200);
		assertIssue(hidden, "CATEGORY_INACTIVE");
		assertTotals(hidden, 0, 0, 0, 1, true);

		DATABASE.verify(mongo);
		mongo.getCollection("products").deleteOne(new Document("_id", b.id()));
		assertIssue(request("GET", CART, customer.token(), null, 200), "PRODUCT_NOT_FOUND");
		assertEquals(1, storedCart(customer).getList("items", Document.class).size());
		request("DELETE", b.path(0), customer.token(), null, 204);
		assertEmpty(request("GET", CART, customer.token(), null, 200));
	}

	@Test
	void overflowIsReportedAndDoesNotWrapTotals() throws Exception {
		Customer customer = customer();
		ProductFixture huge = product(Long.MAX_VALUE, 2);
		ProductFixture b = product(10_000L, 4);
		Document over = request("POST", ITEMS, customer.token(), add(huge, 0, 2), 200);
		assertIssue(over, "AMOUNT_OVERFLOW");
		assertNull(lines(over).getFirst().get("totalPrice"));
		assertTotals(over, 0, 0, 0, 2, true);
		Document withValid = request("POST", ITEMS, customer.token(), add(b, 0, 1), 200);
		assertTotals(withValid, 10_000, 30_000, 40_000, 3, true);
		Document reduced = request("PUT", huge.path(0), customer.token(), quantity(1), 200);
		assertIssue(reduced, "AMOUNT_OVERFLOW");
		assertEquals(Long.MAX_VALUE, number(lines(reduced).getFirst(), "totalPrice"));
		assertTotals(reduced, 10_000, 30_000, 40_000, 2, true);
	}

	@Test
	void concurrentFirstAddsMergeSameVariantAndPreserveDifferentVariants() throws Exception {
		ProductFixture fixture = product(125_000L, 20);
		Customer same = customer();
		var responses = race(build("POST", ITEMS, same.token(), add(fixture, 0, 2).toJson()),
				build("POST", ITEMS, same.token(), add(fixture, 0, 3).toJson()));
		assertEquals(List.of(200, 200), statuses(responses));
		Document merged = request("GET", CART, same.token(), null, 200);
		assertEquals(1, lines(merged).size());
		assertEquals(5, number(lines(merged).getFirst(), "quantity"));
		assertEquals(1, mongo.getCollection("carts").countDocuments(new Document("userId", same.id())));

		Customer different = customer();
		responses = race(build("POST", ITEMS, different.token(), add(fixture, 0, 4).toJson()),
				build("POST", ITEMS, different.token(), add(fixture, 1, 3).toJson()));
		assertEquals(List.of(200, 200), statuses(responses));
		Document separate = request("GET", CART, different.token(), null, 200);
		assertEquals(2, lines(separate).size());
		assertEquals(List.of(3L, 4L), lines(separate).stream().map(row -> number(row, "quantity")).sorted().toList());
		assertEquals(1, mongo.getCollection("carts").countDocuments(new Document("userId", different.id())));
		System.out.println("Cart concurrent first adds: same SKU 2+3=5, different SKUs preserved, one cart per customer.");
	}

	@Test
	void concurrentSetAndRemoveCannotResurrectOrOverwriteAnotherLine() throws Exception {
		Customer customer = customer();
		ProductFixture fixture = product(125_000L, 20);
		String line = fixture.path(0);
		request("POST", ITEMS, customer.token(), add(fixture, 0, 2), 200);
		request("POST", ITEMS, customer.token(), add(fixture, 1, 9), 200);

		var updates = race(build("PUT", line, customer.token(), quantity(4).toJson()),
				build("PUT", line, customer.token(), quantity(7).toJson()));
		List<Integer> codes = statuses(updates);
		assertTrue(codes.equals(List.of(200, 200)) || codes.equals(List.of(200, 409)));
		Document afterSet = request("GET", CART, customer.token(), null, 200);
		long selected = number(lines(afterSet).getFirst(), "quantity");
		assertTrue(selected == 4 || selected == 7);
		if (codes.contains(409)) {
			assertEquals(updates.getFirst().statusCode() == 200 ? 4 : 7, selected);
			assertError(Document.parse(updates.stream().filter(r -> r.statusCode() == 409).findFirst().orElseThrow().body()),
					"CART_CHANGED");
		}

		var updateDelete = race(build("PUT", line, customer.token(), quantity(3).toJson()),
				build("DELETE", line, customer.token(), null));
		assertTrue(List.of(200, 404, 409).contains(updateDelete.getFirst().statusCode()));
		assertEquals(204, updateDelete.getLast().statusCode());
		assertOnlyUntouchedVariant(customer, fixture);

		request("POST", ITEMS, customer.token(), add(fixture, 0, 2), 200);
		var addDelete = race(build("POST", ITEMS, customer.token(), add(fixture, 0, 3).toJson()),
				build("DELETE", line, customer.token(), null));
		assertEquals(List.of(200, 204), statuses(addDelete));
		var afterAddDelete = lines(request("GET", CART, customer.token(), null, 200));
		assertEquals(1, afterAddDelete.stream().filter(row -> fixture.sku(1).equals(row.getString("sku"))
				&& number(row, "quantity") == 9).count());
		var remaining = afterAddDelete.stream().filter(row -> fixture.sku(0).equals(row.getString("sku"))).toList();
		assertTrue(remaining.size() <= 1);
		if (!remaining.isEmpty()) assertEquals(3, number(remaining.getFirst(), "quantity"));
		System.out.println("Cart concurrent set/remove and add/remove: final rows match a valid operation order.");
	}

	@Test
	void cartsUserIdUniqueIndexRejectsAnotherIdForTheSameCustomer() throws Exception {
		DATABASE.verify(mongo);
		Customer customer = customer();
		ProductFixture fixture = product(15_000L, 8);
		request("POST", ITEMS, customer.token(), add(fixture, 0, 1), 200);
		boolean unique = false;
		for (Document index : mongo.getCollection("carts").listIndexes()) {
			if ("uq_carts_user_id".equals(index.getString("name"))) {
				unique = Boolean.TRUE.equals(index.getBoolean("unique"))
						&& index.get("key", Document.class).equals(new Document("userId", 1));
			}
		}
		assertTrue(unique);
		var conflict = assertThrows(MongoWriteException.class, () -> mongo.getCollection("carts").insertOne(
				new Document("_id", new ObjectId()).append("userId", customer.id()).append("items", List.of())));
		assertEquals(11000, conflict.getError().getCode());
	}

	private void assertOnlyUntouchedVariant(Customer customer, ProductFixture fixture) throws Exception {
		var items = lines(request("GET", CART, customer.token(), null, 200));
		assertEquals(1, items.size());
		assertEquals(fixture.sku(1), items.getFirst().getString("sku"));
		assertEquals(9, number(items.getFirst(), "quantity"));
	}

	private ProductFixture product(long price, int stock) {
		DATABASE.verify(mongo);
		ObjectId id = new ObjectId();
		ObjectId categoryId = new ObjectId();
		String sku = "CART-" + id.toHexString();
		mongo.getCollection("categories").insertOne(new Document("_id", categoryId)
				.append("name", "Nhóm " + categoryId.toHexString()).append("status", true));
		List<Document> variants = List.of(variant(sku + "-0", stock, 40.5, "Trắng"),
				variant(sku + "-1", stock, 41.0, "Đen"));
		mongo.getCollection("products").insertOne(new Document("_id", id).append("categoryId", categoryId)
				.append("name", "Giày kiểm thử").append("brand", "ShoeStore").append("price", price)
				.append("gender", "UNISEX").append("description", "")
				.append("images", List.of()).append("attributes", new Document())
				.append("status", true).append("variants", variants));
		return new ProductFixture(id, categoryId, sku);
	}

	private Document variant(String sku, int stock, double size, String color) {
		return new Document("sku", sku).append("size", size).append("color", color)
				.append("stock", stock).append("status", true);
	}

	private void setProduct(ProductFixture product, String field, Object value) {
		DATABASE.verify(mongo);
		mongo.getCollection("products").updateOne(new Document("_id", product.id()),
				new Document("$set", new Document(field, value)));
	}

	private void setCategory(ProductFixture product, boolean active) {
		DATABASE.verify(mongo);
		mongo.getCollection("categories").updateOne(new Document("_id", product.categoryId()),
				new Document("$set", new Document("status", active)));
	}

	private Document storedProduct(ProductFixture product) {
		return mongo.getCollection("products").find(new Document("_id", product.id())).first();
	}

	private Document storedCart(Customer customer) {
		return mongo.getCollection("carts").find(new Document("userId", customer.id())).first();
	}

	private Customer customer() throws Exception {
		String email = UUID.randomUUID() + "@example.com";
		String password = UUID.randomUUID().toString();
		Document body = new Document("email", email).append("password", password)
				.append("fullName", "Khách kiểm thử").append("phone", "0912345678");
		String id = request("POST", "/auth/register", null, body, 201).getString("_id");
		return new Customer(new ObjectId(id), login(email, password));
	}

	private String login(String email, String password) throws Exception {
		return request("POST", "/auth/login", null, new Document("email", email).append("password", password), 200)
				.getString("accessToken");
	}

	private Document add(ProductFixture product, int variant, int quantity) {
		return new Document("productId", product.id().toHexString()).append("sku", product.sku(variant)).append("quantity", quantity);
	}

	private Document quantity(int quantity) {
		return new Document("quantity", quantity);
	}

	private List<Document> lines(Document view) {
		return view.getList("items", Document.class);
	}

	private long number(Document document, String field) {
		return document.get(field, Number.class).longValue();
	}

	private void assertEmpty(Document cart) {
		assertTrue(lines(cart).isEmpty());
		assertTotals(cart, 0, 0, 0, 0, false);
	}

	private void assertTotals(Document cart, long subtotal, long fee, long total, long quantity, boolean hasIssues) {
		assertEquals(subtotal, number(cart, "subtotal"));
		assertEquals(fee, number(cart, "shippingFee"));
		assertEquals(total, number(cart, "total"));
		assertEquals(quantity, number(cart, "totalQuantity"));
		assertEquals(hasIssues, cart.getBoolean("hasIssues"));
		assertEquals(!hasIssues && !lines(cart).isEmpty(), cart.getBoolean("canCheckout"));
	}

	private void assertIssue(Document cart, String type) {
		assertEquals(type, lines(cart).getFirst().get("issue", Document.class).getString("type"));
		assertTrue(cart.getBoolean("hasIssues"));
		assertFalse(cart.getBoolean("canCheckout"));
	}

	private void assertError(Document problem, String code) {
		assertEquals(code, problem.getString("code"));
		assertNotNull(problem.getString("message"));
	}

	private List<HttpResponse<String>> race(HttpRequest one, HttpRequest two) throws Exception {
		var left = http.sendAsync(one, HttpResponse.BodyHandlers.ofString());
		var right = http.sendAsync(two, HttpResponse.BodyHandlers.ofString());
		return CompletableFuture.allOf(left, right).thenApply(unused -> List.of(left.join(), right.join()))
				.get(20, TimeUnit.SECONDS);
	}

	private List<Integer> statuses(List<HttpResponse<String>> responses) {
		return responses.stream().map(HttpResponse::statusCode).sorted().toList();
	}

	private Document request(String method, String path, String token, Document body, int status) throws Exception {
		return send(method, path, token, body == null ? null : body.toJson(), status);
	}

	private Document send(String method, String path, String token, String body, int status) throws Exception {
		var response = http.send(build(method, path, token, body), HttpResponse.BodyHandlers.ofString());
		assertEquals(status, response.statusCode(), method + " " + path);
		return response.body().isEmpty() ? new Document() : Document.parse(response.body());
	}

	private HttpRequest build(String method, String path, String token, String body) {
		var builder = HttpRequest.newBuilder(uri(path)).timeout(Duration.ofSeconds(14)).header("Accept", "application/json");
		if (token != null) builder.header("Authorization", "Bearer " + token);
		if (body != null) builder.header("Content-Type", "application/json");
		return builder.method(method, body == null ? HttpRequest.BodyPublishers.noBody()
				: HttpRequest.BodyPublishers.ofString(body)).build();
	}

	private URI uri(String path) {
		return URI.create("http://127.0.0.1:" + port + "/api" + path);
	}

	private record Customer(ObjectId id, String token) {
	}

	private record ProductFixture(ObjectId id, ObjectId categoryId, String skuPrefix) {
		String sku(int variant) { return skuPrefix + "-" + variant; }
		String path(int variant) { return ITEMS + "/" + id.toHexString() + "/" + sku(variant); }
	}

}
