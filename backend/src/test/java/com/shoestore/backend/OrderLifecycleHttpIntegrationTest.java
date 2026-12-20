package com.shoestore.backend;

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
@EnabledIfSystemProperty(named = "shoestore.verifyOrderLifecycle", matches = "true")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class OrderLifecycleHttpIntegrationTest {
	private static final IsolatedMongoTestDatabase DATABASE = new IsolatedMongoTestDatabase(true);
	private static final String ME = "/orders/me";
	private static final String ADMIN = "/admin/orders";
	private static final Document REASON = new Document("reason", "Không còn nhu cầu mua hàng");
	private final HttpClient http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).build();

	@Autowired private MongoTemplate mongo;
	@LocalServerPort private int port;
	private String password;
	private String admin;

	@DynamicPropertySource
	static void configure(DynamicPropertyRegistry properties) {
		DATABASE.configure(properties);
	}

	@BeforeAll
	void prepare() throws Exception {
		DATABASE.seed(mongo);
		password = IsolatedMongoTestDatabase.demoPassword();
		admin = login("admin@example.com");
	}

	@AfterAll
	void cleanUp() {
		DATABASE.drop(mongo);
	}

	@Test
	void scopesReadsAndCancellationAndReturnsOnlySnapshotAndSafeCustomerFields() throws Exception {
		var buyer = customer();
		var other = customer();
		var product = product(8, 9);
		String id = buy(buyer, line(product, 0, 2));

		error(send("GET", ME, null, null), 401, "UNAUTHORIZED");
		error(send("POST", ME + "/" + id + "/cancel", null, REASON), 401, "UNAUTHORIZED");
		error(send("GET", ADMIN + "/" + id, null, null), 401, "UNAUTHORIZED");
		error(send("GET", ADMIN, buyer.token, null), 403, "FORBIDDEN");
		error(send("PATCH", ADMIN + "/" + id + "/status", buyer.token, status("CONFIRMED")), 403, "FORBIDDEN");
		error(send("GET", ME, admin, null), 403, "FORBIDDEN");
		error(send("POST", ME + "/" + id + "/cancel", admin, REASON), 403, "FORBIDDEN");
		error(send("GET", ME + "/" + id, other.token, null), 404, "NOT_FOUND");
		error(cancel(other, id), 404, "NOT_FOUND");
		error(send("GET", ME + "/invalid", buyer.token, null), 400, "VALIDATION_ERROR");
		error(send("GET", ADMIN + "/" + new ObjectId(), admin, null), 404, "NOT_FOUND");

		var detail = response(send("GET", ME + "/" + id, buyer.token, null), 200);
		assertFalse(detail.containsKey("customer"));
		assertEquals(id, detail.getString("_id"));
		assertEquals("COD", detail.getString("paymentMethod"));
		assertEquals(280_000, number(detail, "totalAmount"));
		var row = response(send("GET", ADMIN + "/" + id, admin, null), 200);
		var customer = row.get("customer", Document.class);
		assertEquals(buyer.id.toHexString(), customer.getString("_id"));
		assertEquals(buyer.email, customer.getString("email"));
		assertEquals("0901234567", customer.getString("phone"));
		for (String field : List.of("passwordHash", "idempotencyKey", "requestFingerprint")) {
			assertFalse(row.toJson().contains(field));
			assertFalse(detail.toJson().contains(field));
		}
		setProduct(product, "name", "Changed after checkout");
		setProduct(product, "price", 999_000L);
		assertEquals(detail, response(send("GET", ME + "/" + id, buyer.token, null), 200));
		assertEquals(List.of(6, 9), stocks(product));
	}

	@Test
	void paginatesByDateAndIdCountsAllMatchingStatusesAndEscapesSearch() throws Exception {
		var buyer = customer();
		var other = customer();
		String mark = "HIST-" + new ObjectId();
		String from = "2025-04-08T17:00:00Z";
		String last = "2025-04-09T16:59:59.999Z";
		ObjectId first = orderFixture(buyer, mark + "-A", "PENDING", from, "Recipient marker");
		ObjectId middle = orderFixture(buyer, mark + "-B", "COMPLETED", last, "Recipient marker");
		ObjectId latest = orderFixture(buyer, mark + "-C", "SHIPPING", last, "Recipient marker");
		orderFixture(buyer, mark + "-BEFORE", "CONFIRMED", "2025-04-08T16:59:59.999Z", "Outside");
		orderFixture(buyer, mark + "-AFTER", "CANCELLED", "2025-04-09T17:00:00Z", "Outside");
		orderFixture(other, mark + "-OTHER", "CANCELLED", last, "Different buyer");

		Document owned = response(send("GET", ME + "?q=" + mark + "&status=COMPLETED&page=1&size=1", buyer.token, null), 200);
		assertEquals(5, number(owned, "total"));
		assertEquals(1, number(owned.get("counts", Document.class), "PENDING"));
		assertEquals(5, owned.get("counts", Document.class).size());
		assertEquals(middle.toHexString(), content(owned).getFirst().getString("_id"));
		assertEquals(1, number(owned.get("page", Document.class), "totalElements"));
		assertEquals(0, number(response(send("GET", ME + "?q=%2E%2A", buyer.token, null), 200), "total"));
		error(send("GET", ME + "?page=0", buyer.token, null), 400, "VALIDATION_ERROR");
		error(send("GET", ME + "?size=101", buyer.token, null), 400, "VALIDATION_ERROR");
		error(send("GET", ME + "?status=BOGUS", buyer.token, null), 400, "VALIDATION_ERROR");

		String filter = ADMIN + "?q=" + mark + "&from=2025-04-09&to=2025-04-09";
		Document all = response(send("GET", filter + "&page=1&size=4", admin, null), 200);
		assertEquals(4, number(all, "total"));
		List<String> ids = content(all).stream().map(row -> row.getString("_id")).toList();
		assertTrue(ids.indexOf(latest.toHexString()) < ids.indexOf(middle.toHexString()));
		assertEquals(first.toHexString(), ids.getLast());
		assertEquals(0, number(all.get("counts", Document.class), "CONFIRMED"));
		Document second = response(send("GET", filter + "&page=2&size=2", admin, null), 200);
		assertEquals(ids.subList(2, 4), content(second).stream().map(row -> row.getString("_id")).toList());
		assertEquals(2, number(second.get("page", Document.class), "totalPages"));
		Document tab = response(send("GET", filter + "&status=CANCELLED", admin, null), 200);
		assertEquals(4, number(tab, "total"));
		assertEquals(1, content(tab).size());
		assertEquals("CANCELLED", content(tab).getFirst().getString("status"));
		assertEquals(5, number(response(send("GET", ADMIN + "?q=" + buyer.email, admin, null), 200), "total"));
		assertEquals(3, number(response(send("GET", ADMIN + "?q=Recipient%20marker", admin, null), 200), "total"));
		assertEquals(0, number(response(send("GET", ADMIN + "?q=%5B%2E%2A%5D", admin, null), 200), "total"));
		error(send("GET", ADMIN + "?from=2025-04-10&to=2025-04-09", admin, null), 400, "VALIDATION_ERROR");
		error(send("GET", ADMIN + "?from=not-a-date", admin, null), 400, "VALIDATION_ERROR");
	}

	@Test
	void progressesOnlyThroughAllowedStatesAndCountsSoldOnCompletion() throws Exception {
		var buyer = customer();
		var product = product(8, 9);
		String id = buy(buyer, line(product, 0, 2));
		Document initial = order(id);
		assertEquals(0, number(response(send("GET", product.path(), null, null), 200), "sold"));
		error(transition(id, "SHIPPING"), 409, "INVALID_ORDER_TRANSITION");
		error(transition(id, "COMPLETED"), 409, "INVALID_ORDER_TRANSITION");
		error(transition(id, "UNKNOWN"), 400, "VALIDATION_ERROR");
		error(send("PATCH", ADMIN + "/" + id + "/status", admin, new Document("status", 1)), 400, "VALIDATION_ERROR");
		error(send("PATCH", ADMIN + "/" + id + "/status", admin, status("CANCELLED")), 400, "VALIDATION_ERROR");
		error(send("POST", ME + "/" + id + "/cancel", buyer.token, new Document("reason", " \u00a0 ")),
				400, "VALIDATION_ERROR");
		error(send("POST", ME + "/" + id + "/cancel", buyer.token, new Document("reason", "x".repeat(501))),
				400, "VALIDATION_ERROR");
		var confirmation = response(send("PATCH", ADMIN + "/" + id + "/status", admin,
				status("CONFIRMED").append("totalAmount", 1).append("items", List.of()).append("userId", new ObjectId())), 200);
		assertEquals("CONFIRMED", confirmation.getString("status"));
		assertEquals(280_000, number(confirmation, "totalAmount"));
		assertEquals(initial.getObjectId("userId"), order(id).getObjectId("userId"));
		assertEquals(initial.getList("items", Document.class), order(id).getList("items", Document.class));
		assertEquals(confirmation, response(transition(id, "CONFIRMED"), 200));
		error(cancel(buyer, id), 409, "INVALID_ORDER_TRANSITION");
		error(transition(id, "PENDING"), 409, "INVALID_ORDER_TRANSITION");
		var shipping = response(transition(id, "SHIPPING"), 200);
		assertEquals("SHIPPING", shipping.getString("status"));
		error(adminCancel(id), 409, "INVALID_ORDER_TRANSITION");
		assertEquals(0, number(response(send("GET", product.path(), null, null), 200), "sold"));
		var completed = response(transition(id, "COMPLETED"), 200);
		assertEquals(completed.getString("updatedAt"), completed.getString("completedAt"));
		assertTrue(Instant.parse(completed.getString("completedAt")).isAfter(Instant.parse(shipping.getString("updatedAt"))));
		assertEquals(initial.getDate("createdAt"), order(id).getDate("createdAt"));
		assertNull(order(id).get("cancelledAt"));
		assertEquals(completed, response(transition(id, "COMPLETED"), 200));
		error(adminCancel(id), 409, "INVALID_ORDER_TRANSITION");
		assertEquals(2, number(response(send("GET", product.path(), null, null), 200), "sold"));
		assertEquals(List.of(6, 9), stocks(product));
	}

	@Test
	void customerCancellationRestoresMultipleProductsAndInactiveVariantsExactlyOnce() throws Exception {
		var buyer = customer();
		var first = product(9, 8);
		var second = product(7, 6);
		String id = buy(buyer, line(first, 0, 2), line(first, 1, 3), line(second, 1, 4));
		var oldOrder = order(id);
		var oldCart = mongo.getCollection("carts").find(new Document("userId", buyer.id)).first();
		setProduct(first, "status", false);
		setProduct(first, "variants.0.status", false);
		var before = productDoc(first);
		assertEquals(List.of(7, 5), stocks(first));
		assertEquals(List.of(7, 2), stocks(second));

		var cancelled = response(cancel(buyer, id), 200);
		assertEquals("CANCELLED", cancelled.getString("status"));
		assertEquals(REASON.getString("reason"), cancelled.getString("cancelReason"));
		assertEquals(cancelled.getString("updatedAt"), cancelled.getString("cancelledAt"));
		assertTrue(order(id).getDate("cancelledAt").after(oldOrder.getDate("updatedAt")));
		assertEquals(oldOrder.getDate("createdAt"), order(id).getDate("createdAt"));
		assertEquals(oldOrder.get("items"), order(id).get("items"));
		assertNull(order(id).get("completedAt"));
		assertEquals(List.of(9, 8), stocks(first));
		assertEquals(List.of(7, 6), stocks(second));
		var after = productDoc(first);
		assertTrue(after.getDate("updatedAt").after(before.getDate("updatedAt")));
		assertFalse(after.getBoolean("status"));
		assertFalse(after.getList("variants", Document.class).getFirst().getBoolean("status"));
		assertEquals(before.get("price"), after.get("price"));
		assertEquals(before.get("images"), after.get("images"));
		assertEquals(oldCart, mongo.getCollection("carts").find(new Document("userId", buyer.id)).first());
		assertEquals(cancelled, response(send("POST", ME + "/" + id + "/cancel", buyer.token,
				new Document("reason", "Lý do gửi lại")), 200));
		error(transition(id, "SHIPPING"), 409, "INVALID_ORDER_TRANSITION");
		error(transition(id, "COMPLETED"), 409, "INVALID_ORDER_TRANSITION");
		assertEquals(List.of(9, 8), stocks(first));
		assertEquals(List.of(7, 6), stocks(second));
	}

	@Test
	void adminCanCancelPendingAndConfirmed() throws Exception {
		var buyer = customer();
		var product = product(10, 6);
		String pending = buy(buyer, line(product, 0, 2));
		String confirmed = buy(buyer, line(product, 1, 3));
		response(transition(confirmed, "CONFIRMED"), 200);
		assertEquals("CANCELLED", response(adminCancel(pending), 200).getString("status"));
		var done = response(adminCancel(confirmed), 200);
		assertEquals("CANCELLED", done.getString("status"));
		assertEquals(done, response(adminCancel(confirmed), 200));
		assertEquals(List.of(10, 6), stocks(product));
	}

	@Test
	void missingSkuMissingProductAndInt32OverflowAbortTheWholeCancellation() throws Exception {
		var buyer = customer();
		var first = product(8, 9);
		var second = product(6, 7);
		String id = buy(buyer, line(first, 0, 2), line(second, 0, 3));
		var originalOrder = order(id);
		var originalFirst = productDoc(first);
		var originalSecond = productDoc(second);
		setProduct(second, "variants.0.sku", second.sku(0) + "-REMOVED");
		rejectedRestock(buyer, id, first, second, originalOrder, originalFirst);
		mongo.getCollection("products").deleteOne(new Document("_id", second.id));
		rejectedRestock(buyer, id, first, second, originalOrder, originalFirst);
		mongo.getCollection("products").insertOne(originalSecond);
		setProduct(second, "variants.0.stock", Integer.MAX_VALUE - 2);
		rejectedRestock(buyer, id, first, second, originalOrder, originalFirst);
		setProduct(second, "variants.0.stock", Integer.MAX_VALUE - 3);
		response(cancel(buyer, id), 200);
		assertEquals(List.of(Integer.MAX_VALUE, 7), stocks(second));
	}

	@Test
	void mongoValidatorFailureAfterOneRestockRollsBackBothOrderAndProducts() throws Exception {
		var buyer = customer();
		var first = product(8, 9);
		var second = product(6, 7);
		String id = buy(buyer, line(first, 0, 2), line(second, 0, 3));
		var originalOrder = order(id);
		var previousFirst = productDoc(first);
		var previousSecond = productDoc(second);
		mongo.getDb().runCommand(new Document("collMod", "products").append("validator",
				new Document("_id", new Document("$ne", second.id))));
		try {
			error(cancel(buyer, id), 500, "INTERNAL_ERROR");
			assertEquals(originalOrder, order(id));
			assertEquals(previousFirst, productDoc(first));
			assertEquals(previousSecond, productDoc(second));
			System.out.printf("Cancellation rollback: PENDING, stock=%s/%s untouched after second write rejection%n",
					stocks(first), stocks(second));
		} finally {
			mongo.getDb().runCommand(new Document("collMod", "products").append("validator", new Document()));
		}
		response(cancel(buyer, id), 200);
		assertEquals(List.of(8, 9), stocks(first));
		assertEquals(List.of(6, 7), stocks(second));
	}

	@Test
	void confirmsReceivedWithOwnershipAndConcurrentAdminCompletion() throws Exception {
		var buyer = customer();
		var other = customer();
		var product = product(8, 9);
		String id = buy(buyer, line(product, 0, 2));
		String path = ME + "/" + id + "/confirm-received";
		error(send("POST", path, null, null), 401, "UNAUTHORIZED");
		error(send("POST", path, admin, null), 403, "FORBIDDEN");
		error(send("POST", path, other.token, null), 404, "NOT_FOUND");
		error(send("POST", path, buyer.token, null), 409, "INVALID_ORDER_TRANSITION");
		response(transition(id, "CONFIRMED"), 200);
		error(send("POST", path, buyer.token, null), 409, "INVALID_ORDER_TRANSITION");
		response(transition(id, "SHIPPING"), 200);
		var results = race(call("POST", path, buyer.token, null, null),
				call("PATCH", ADMIN + "/" + id + "/status", admin, status("COMPLETED"), null));
		assertEquals(List.of(200, 200), codes(results));
		var completed = response(results.getFirst(), 200);
		assertEquals("COMPLETED", completed.getString("status"));
		assertEquals(completed.getString("completedAt"), response(results.getLast(), 200).getString("completedAt"));
		var stored = order(id);
		assertEquals(completed.getString("completedAt"), response(send("POST", path, buyer.token, null), 200).getString("completedAt"));
		response(transition(id, "COMPLETED"), 200);
		assertEquals(stored, order(id));
		assertEquals(List.of(6, 9), stocks(product));

		String second = buy(buyer, line(product, 1, 1));
		response(transition(second, "CONFIRMED"), 200);
		response(transition(second, "SHIPPING"), 200);
		String secondPath = ME + "/" + second + "/confirm-received";
		var received = response(send("POST", secondPath, buyer.token, null), 200);
		assertEquals("COMPLETED", received.getString("status"));
		assertEquals(received.getString("completedAt"), response(transition(second, "COMPLETED"), 200).getString("completedAt"));
		assertEquals(List.of(6, 8), stocks(product));
	}

	@Test
	void concurrentCancellationsRestoreStockOnce() throws Exception {
		var buyer = customer();
		var product = product(8, 9);
		String id = buy(buyer, line(product, 0, 2));
		var results = race(call("POST", ME + "/" + id + "/cancel", buyer.token, REASON, null),
				call("POST", ME + "/" + id + "/cancel", buyer.token, new Document("reason", "Lý do khác"), null));
		assertEquals(List.of(200, 200), codes(results));
		assertEquals(result(results.getFirst()), result(results.getLast()));
		assertEquals("CANCELLED", order(id).getString("status"));
		assertEquals(List.of(8, 9), stocks(product));
		System.out.println("Concurrent cancellations: 200/200, stock 6→8, one restock.");
	}

	@Test
	void cancellationRacesWithConfirmationAndShipping() throws Exception {
		var buyer = customer();
		var product = product(16, 16);
		String pending = buy(buyer, line(product, 0, 2));
		var pendingRace = race(call("POST", ME + "/" + pending + "/cancel", buyer.token, REASON, null),
				call("PATCH", ADMIN + "/" + pending + "/status", admin, status("CONFIRMED"), null));
		assertEquals(List.of(200, 409), codes(pendingRace));
		assertRaceState(pending, pendingRace, "CONFIRMED");
		assertEquals(pendingRace.getFirst().statusCode() == 200 ? 16 : 14, stocks(product).getFirst());

		String confirmed = buy(buyer, line(product, 1, 2));
		response(transition(confirmed, "CONFIRMED"), 200);
		var confirmedRace = race(call("PATCH", ADMIN + "/" + confirmed + "/status", admin,
						status("CANCELLED").append("reason", "Admin cancellation"), null),
				call("PATCH", ADMIN + "/" + confirmed + "/status", admin, status("SHIPPING"), null));
		assertEquals(List.of(200, 409), codes(confirmedRace));
		assertRaceState(confirmed, confirmedRace, "SHIPPING");
		assertEquals(confirmedRace.getFirst().statusCode() == 200 ? 16 : 14, stocks(product).getLast());
		System.out.printf("Cancellation vs confirmation/shipping: %s/%s, results %s and %s, stock=%s%n",
				codes(pendingRace), codes(confirmedRace), order(pending).getString("status"), order(confirmed).getString("status"),
				stocks(product));
	}

	@Test
	void adminStockCheckoutAndCatalogEditsCanRaceWithRestockWithoutLostUpdates() throws Exception {
		var buyer = customer();
		var other = customer();
		var p = product(12, 12);
		String a = buy(buyer, line(p, 0, 2));
		var stockRace = race(call("POST", ME + "/" + a + "/cancel", buyer.token, REASON, null),
				call("PATCH", "/admin" + p.path() + "/variants/" + p.sku(0) + "/stock",
						admin, new Document("expectedStock", 10).append("stock", 20), null));
		assertEquals(200, stockRace.getFirst().statusCode());
		int stockResult = stockRace.getLast().statusCode();
		if (stockResult == 409) error(stockRace.getLast(), 409, "STOCK_CHANGED");
		else assertEquals(200, stockResult);
		assertEquals(stockResult == 200 ? 22 : 12, stocks(p).getFirst());

		String b = buy(buyer, line(p, 1, 2));
		var line = line(p, 1, 3);
		add(other, line);
		var checkoutRace = race(call("POST", ME + "/" + b + "/cancel", buyer.token, REASON, null),
				call("POST", "/orders", other.token, checkout(line), UUID.randomUUID().toString()));
		assertEquals(List.of(200, 201), codes(checkoutRace));
		assertEquals(9, stocks(p).getLast());
		String c = buy(buyer, line(p, 1, 2));
		var variants = List.of(variantRequest(p, 0), variantRequest(p, 1));
		var edit = new Document("name", "Edited during restock").append("brand", "Fixture")
				.append("description", "").append("categoryId", p.category.toHexString()).append("gender", "UNISEX")
				.append("price", 135_000L).append("status", "ACTIVE").append("variants", variants);
		var editRace = race(call("POST", ME + "/" + c + "/cancel", buyer.token, REASON, null),
				call("PUT", "/admin" + p.path(), admin, edit, null));
		assertEquals(200, editRace.getFirst().statusCode());
		int editCode = editRace.getLast().statusCode();
		assertTrue(editCode == 200 || editCode == 409, () -> editRace.getLast().body());
		assertEquals(9, stocks(p).getLast());
		assertEquals(editCode == 200 ? 135_000L : 125_000L, productDoc(p).getLong("price"));
		System.out.printf("Restock races: admin stock=%s, checkout=%s, catalog=%s; final stock=%s%n",
				codes(stockRace), codes(checkoutRace), codes(editRace), stocks(p));
	}

	private void rejectedRestock(Customer buyer, String id, ProductFixture first, ProductFixture second,
			Document previousOrder, Document previousFirst) throws Exception {
		Document priorSecond = productDoc(second);
		error(cancel(buyer, id), 409, "ORDER_RESTOCK_UNAVAILABLE");
		assertEquals(previousOrder, order(id));
		assertEquals(previousFirst, productDoc(first));
		assertEquals(priorSecond, productDoc(second));
	}

	private void assertRaceState(String id, List<HttpResponse<String>> pair, String next) {
		assertEquals(pair.getFirst().statusCode() == 200 ? "CANCELLED" : next, order(id).getString("status"));
		var failed = pair.stream().filter(r -> r.statusCode() == 409).findFirst().orElseThrow();
		assertTrue(List.of("ORDER_CHANGED", "INVALID_ORDER_TRANSITION").contains(result(failed).getString("code")));
	}

	private Customer customer() throws Exception {
		String email = "order-" + UUID.randomUUID() + "@example.test";
		var request = new Document("fullName", "Lifecycle Customer").append("email", email)
				.append("password", password).append("phone", "0901234567");
		String id = response(send("POST", "/auth/register", null, request), 201).getString("_id");
		return new Customer(new ObjectId(id), email, login(email));
	}

	private String login(String email) throws Exception {
		return response(send("POST", "/auth/login", null, new Document("email", email).append("password", password)), 200)
				.getString("accessToken");
	}

	private ObjectId orderFixture(Customer customer, String code, String status, String date, String recipient) {
		ObjectId id = new ObjectId();
		Date at = Date.from(Instant.parse(date));
		Document source = mongo.getCollection("orders").find(new Document("orderCode", "ORD000001")).first();
		assertNotNull(source);
		source.put("_id", id);
		source.put("userId", customer.id);
		source.put("orderCode", code);
		source.put("status", status);
		source.put("createdAt", at);
		source.put("updatedAt", at);
		source.remove("completedAt");
		source.remove("cancelledAt");
		source.remove("cancelReason");
		if (status.equals("COMPLETED")) source.put("completedAt", at);
		if (status.equals("CANCELLED")) source.append("cancelledAt", at).append("cancelReason", "Fixture");
		source.get("shippingAddress", Document.class).put("recipientName", recipient);
		mongo.getCollection("orders").insertOne(source);
		return id;
	}

	private ProductFixture product(int stockA, int stockB) {
		ObjectId category = new ObjectId();
		ObjectId id = new ObjectId();
		mongo.getCollection("categories").insertOne(new Document("_id", category).append("name", "Order Test " + category)
				.append("status", true));
		var product = new ProductFixture(id, category);
		Date now = new Date();
		mongo.getCollection("products").insertOne(new Document("_id", id).append("name", "Order Test Shoe")
				.append("description", "").append("attributes", new Document()).append("brand", "Fixture").append("gender", "UNISEX")
				.append("categoryId", category).append("price", 125_000L).append("status", true)
				.append("createdAt", now).append("updatedAt", now).append("images", List.of("/uploads/products/nike-air-force-1.jpg"))
				.append("variants", List.of(variant(product, 0, stockA), variant(product, 1, stockB))));
		return product;
	}

	private Document variant(ProductFixture p, int i, int stock) {
		return new Document("sku", p.sku(i)).append("size", 39.0 + i).append("stock", stock)
				.append("color", "Black").append("status", true);
	}

	private Document variantRequest(ProductFixture p, int i) {
		return variant(p, i, 1).append("status", "ACTIVE");
	}

	private Document productDoc(ProductFixture p) {
		return mongo.getCollection("products").find(new Document("_id", p.id)).first();
	}

	private void setProduct(ProductFixture p, String field, Object value) {
		mongo.getCollection("products").updateOne(new Document("_id", p.id), new Document("$set", new Document(field, value)));
	}

	private List<Integer> stocks(ProductFixture p) {
		return productDoc(p).getList("variants", Document.class).stream().map(row -> row.getInteger("stock")).toList();
	}

	private Document line(ProductFixture p, int variant, int quantity) {
		return new Document("productId", p.id.toHexString()).append("sku", p.sku(variant))
				.append("quantity", quantity).append("unitPrice", 125_000L);
	}

	private void add(Customer buyer, Document line) throws Exception {
		response(send("POST", "/cart/items", buyer.token, line), 200);
	}

	private String buy(Customer buyer, Document... lines) throws Exception {
		for (Document line : lines) add(buyer, line);
		var reply = http.send(call("POST", "/orders", buyer.token, checkout(lines), UUID.randomUUID().toString()),
				HttpResponse.BodyHandlers.ofString());
		return response(reply, 201).getString("_id");
	}

	private Document checkout(Document... lines) {
		return new Document("shippingAddress", new Document("recipientName", "Test Receiver").append("phone", "0901234567")
				.append("address", "12 Example Street").append("province", "Đà Nẵng")).append("expectedItems", List.of(lines));
	}

	private Document order(String id) {
		return mongo.getCollection("orders").find(new Document("_id", new ObjectId(id))).first();
	}

	private Document status(String next) {
		return new Document("status", next);
	}

	private HttpResponse<String> cancel(Customer buyer, String id) throws Exception {
		return send("POST", ME + "/" + id + "/cancel", buyer.token, REASON);
	}

	private HttpResponse<String> transition(String id, String next) throws Exception {
		return send("PATCH", ADMIN + "/" + id + "/status", admin, status(next));
	}

	private HttpResponse<String> adminCancel(String id) throws Exception {
		return send("PATCH", ADMIN + "/" + id + "/status", admin, status("CANCELLED").append("reason", "Admin cancellation"));
	}

	private HttpResponse<String> send(String method, String path, String token, Document body) throws Exception {
		return http.send(call(method, path, token, body, null), HttpResponse.BodyHandlers.ofString());
	}

	private HttpRequest call(String method, String path, String token, Document body, String key) {
		var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api" + path)).timeout(Duration.ofSeconds(20));
		if (token != null) request.header("Authorization", "Bearer " + token);
		if (key != null) request.header("Idempotency-Key", key);
		if (body != null) request.header("Content-Type", "application/json");
		return request.method(method, body == null ? HttpRequest.BodyPublishers.noBody() :
				HttpRequest.BodyPublishers.ofString(body.toJson())).build();
	}

	private List<HttpResponse<String>> race(HttpRequest first, HttpRequest second) throws Exception {
		var ready = new CountDownLatch(2);
		var go = new CountDownLatch(1);
		var left = run(first, ready, go);
		var right = run(second, ready, go);
		assertTrue(ready.await(5, TimeUnit.SECONDS));
		go.countDown();
		return List.of(left.get(25, TimeUnit.SECONDS), right.get(25, TimeUnit.SECONDS));
	}

	private CompletableFuture<HttpResponse<String>> run(HttpRequest request, CountDownLatch ready, CountDownLatch go) {
		return CompletableFuture.supplyAsync(() -> {
			ready.countDown();
			try {
				if (!go.await(5, TimeUnit.SECONDS)) throw new IllegalStateException("Race start timed out");
				return http.send(request, HttpResponse.BodyHandlers.ofString());
			} catch (Exception ex) {
				throw new java.util.concurrent.CompletionException(ex);
			}
		});
	}

	private List<Integer> codes(List<HttpResponse<String>> pair) {
		return pair.stream().map(HttpResponse::statusCode).sorted().toList();
	}

	private Document result(HttpResponse<String> reply) {
		return Document.parse(reply.body());
	}

	private Document response(HttpResponse<String> reply, int status) {
		assertEquals(status, reply.statusCode(), () -> reply.request().uri().getPath() + " " + reply.body());
		return result(reply);
	}

	private void error(HttpResponse<String> reply, int httpCode, String code) {
		assertEquals(code, response(reply, httpCode).getString("code"));
	}

	private List<Document> content(Document response) {
		return response.get("page", Document.class).getList("content", Document.class);
	}

	private long number(Document row, String key) {
		return row.get(key, Number.class).longValue();
	}

	private record Customer(ObjectId id, String email, String token) {
	}

	private record ProductFixture(ObjectId id, ObjectId category) {
		String sku(int variant) { return "LIFE-" + id + "-" + variant; }
		String path() { return "/products/" + id; }
	}
}
