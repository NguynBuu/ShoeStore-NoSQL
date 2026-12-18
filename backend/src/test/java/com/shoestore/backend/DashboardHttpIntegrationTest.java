package com.shoestore.backend;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Date;
import java.util.HexFormat;
import java.util.List;
import org.bson.BsonArray;
import org.bson.BsonDocument;
import org.bson.Document;
import org.bson.json.JsonMode;
import org.bson.json.JsonWriterSettings;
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
@EnabledIfSystemProperty(named = "shoestore.verifyDashboard", matches = "true")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class DashboardHttpIntegrationTest {
	private static final IsolatedMongoTestDatabase DATABASE = new IsolatedMongoTestDatabase();
	private static final String ENDPOINT = "/admin/dashboard";
	private static final String STATUS_INDEX = "ix_orders_dashboard_status_completed_at";
	private static final String CREATED_INDEX = "ix_orders_dashboard_created_at_id";
	private static final String LOWER = "2024-01-30T17:00:00Z";
	private static final String LOWER_BEFORE = "2024-01-30T16:59:59.999Z";
	private static final String UPPER = "2025-01-01T17:00:00Z";
	private static final String UPPER_BEFORE = "2025-01-01T16:59:59.999Z";
	private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5))
			.version(HttpClient.Version.HTTP_1_1).build();
	@Autowired private MongoTemplate mongo;
	@LocalServerPort private int port;
	private String admin;
	private String customer;

	@DynamicPropertySource
	static void configure(DynamicPropertyRegistry props) {
		DATABASE.configure(props);
	}

	@BeforeAll
	void seed() throws Exception {
		DATABASE.seed(mongo);
		String password = IsolatedMongoTestDatabase.demoPassword();
		admin = login("admin@example.com", password);
		customer = login("khachhang01@example.com", password);
	}

	@AfterAll
	void cleanUp() {
		DATABASE.drop(mongo);
	}

	@Test
	void dashboardRequiresAnActiveAdminAndDefaultsTo365BusinessDays() throws Exception {
		error(get("", null), 401, "UNAUTHORIZED");
		error(get("", "invalid-jwt"), 401, "UNAUTHORIZED");
		error(get("", customer), 403, "FORBIDDEN");
		Document value = response(get("", admin), 200);
		LocalDate today = LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh"));
		assertEquals(today.toString(), value.getString("to"));
		assertEquals(today.minusDays(364).toString(), value.getString("from"));
		assertEquals(5, list(value, "byStatus").size());
		var months = list(value, "monthly");
		assertEquals(today.minusDays(364).toString().substring(0, 7), months.getFirst().getString("key"));
		assertEquals(today.toString().substring(0, 7), months.getLast().getString("key"));
	}

	@Test
	void rejectsInvalidMissingAndOversizedDateRanges() throws Exception {
		for (String input : List.of("?from=2026-06-01", "?to=2026-06-01",
				"?from=2026-06-32&to=2026-07-02", "?from=2026-2-01&to=2026-07-02",
				"?from=2026-05-02&to=2026-05-01", "?from=2024-01-01&to=2025-01-01",
				"?from=&to=2026-02-02", "?from=0000-01-01&to=0000-01-02")) {
			error(get(input, admin), 400, "VALIDATION_ERROR");
		}
		response(get("?from=2026-01-01&to=2027-01-01", admin), 200);
	}

	@Test
	void matchesIndependentlyCalculatedSeedRevenueAndSalesWithoutChangingDocuments() throws Exception {
		String before = checksum();
		Document dashboard = response(get("?from=2026-05-01&to=2026-12-31", admin), 200);
		Document kpis = dashboard.get("kpis", Document.class);
		assertEquals(120_470_000L, number(kpis, "revenue"));
		assertEquals(18, number(kpis, "completedOrders"));
		assertEquals(32, number(kpis, "totalOrders"));
		assertEquals(6_692_778L, number(kpis, "avgOrderValue"));
		assertEquals(13, number(kpis, "newCustomers"));
		assertEquals(mongo.getCollection("products").countDocuments(), number(kpis, "totalProducts"));
		assertEquals(mongo.getCollection("products").countDocuments(new Document("status", true)), number(kpis, "activeProducts"));
		assertEquals(mongo.getCollection("users").countDocuments(new Document("role", "CUSTOMER")), number(kpis, "totalCustomers"));
		assertEquals(List.of(4L, 3L, 3L, 18L, 4L), counts(dashboard));
		assertEquals(List.of(0L, 14_490_000L, 24_830_000L, 20_440_000L, 14_900_000L, 13_180_000L,
				10_310_000L, 22_320_000L), list(dashboard, "monthly").stream().map(row -> number(row, "revenue")).toList());
		assertEquals(List.of(0L, 3L, 3L, 3L, 3L, 2L, 2L, 2L),
				list(dashboard, "monthly").stream().map(row -> number(row, "orders")).toList());
		assertEquals(List.of(8L, 8L, 7L, 7L, 6L),
				list(dashboard, "topProducts").stream().map(row -> number(row, "quantity")).toList());
		assertEquals(List.of(11_600_000L, 9_520_000L, 15_400_000L, 3_850_000L, 15_000_000L),
				list(dashboard, "topProducts").stream().map(row -> number(row, "revenue")).toList());
		assertEquals("030000000000000000000003", list(dashboard, "topProducts").getFirst().getString("productId"));
		assertEquals(6, list(dashboard, "recentOrders").size());
		assertEquals(before, checksum());
		System.out.println("Seed dashboard 2026-05-01 to 2026-12-31: revenue=120470000, completed=18, created=32, top quantity=8.");
	}

	@Test
	void separatesOrderDatesAndMonthYearsWithVietnamBoundariesAndStableHistoricalTopFive() throws Exception {
		ObjectId activeCategory = category(true);
		ObjectId a = product(activeCategory, true, "Changed catalog name", List.of(variant("A-38", 9, true)));
		ObjectId b = product(activeCategory, false, "Renamed inactive product", List.of(variant("B-1", 9, true)));
		ObjectId missing = new ObjectId();
		ObjectId d = new ObjectId();
		ObjectId e = new ObjectId();
		ObjectId f = new ObjectId();
		ObjectId buyer = user("CUSTOMER", false, LOWER, "Dashboard Buyer");
		user("CUSTOMER", true, UPPER_BEFORE, "New Customer");
		user("CUSTOMER", true, UPPER, "Outside Customer");
		user("ADMIN", true, LOWER, "Another Admin");
		order("BOUND-RECOGNIZED", buyer, "COMPLETED", LOWER_BEFORE, LOWER,
				item(a, "A-38", "Old name A", 2, 100_000), item(a, "A-39", "Old name A", 3, 100_000),
				item(b, "B-1", "Inactive snapshot B", 4, 200_000));
		String tied = "2025-01-01T16:59:58Z";
		ObjectId inBoth = order("BOUND-IN", buyer, "COMPLETED", tied, UPPER_BEFORE,
				item(a, "A-38", "Old name A", 1, 100_000), item(missing, "C-1", "Missing snapshot C", 4, 200_000),
				item(d, "D-1", "D", 2, 110_000), item(e, "E-1", "E", 1, 170_000), item(f, "F-1", "F", 1, 100_000));
		ObjectId recognitionOutside = order("BOUND-END", buyer, "COMPLETED", tied, UPPER, item(a, "A-38", "A", 500, 1));
		order("BOUND-BEFORE", buyer, "COMPLETED", LOWER_BEFORE, LOWER_BEFORE, item(a, "A-38", "A", 600, 1));
		order("BOUND-PENDING-1", buyer, "PENDING", LOWER, null, item(a, "A-38", "A", 700, 1));
		order("BOUND-PENDING-2", buyer, "PENDING", LOWER, null, item(a, "A-38", "A", 700, 1));
		ObjectId lastLower = order("BOUND-PENDING-3", buyer, "PENDING", LOWER, null, item(a, "A-38", "A", 700, 1));
		ObjectId confirmed = order("BOUND-CONFIRMED", buyer, "CONFIRMED", "2024-01-30T17:00:01Z", null, item(a, "A-38", "A", 700, 1));
		ObjectId shipped = order("BOUND-SHIPPING", buyer, "SHIPPING", UPPER_BEFORE, null, item(a, "A-38", "A", 700, 1));
		ObjectId cancelled = order("BOUND-CANCELLED", buyer, "CANCELLED", "2024-05-01T00:00:00Z", LOWER,
				item(a, "A-38", "A", 700, 1));
		order("BOUND-OUT", buyer, "PENDING", UPPER, null, item(a, "A-38", "A", 700, 1));

		String period = "?from=2024-01-31&to=2025-01-01";
		Document dashboard = response(get(period, admin), 200);
		Document kpis = dashboard.get("kpis", Document.class);
		assertEquals(2_750_000, number(kpis, "revenue"));
		assertEquals(2, number(kpis, "completedOrders"));
		assertEquals(8, number(kpis, "totalOrders"));
		assertEquals(1_375_000, number(kpis, "avgOrderValue"));
		assertEquals(2, number(kpis, "newCustomers"));
		assertEquals(List.of(3L, 1L, 1L, 2L, 1L), counts(dashboard));
		List<Document> months = list(dashboard, "monthly");
		assertEquals(13, months.size());
		assertEquals("2024-01", months.getFirst().getString("key"));
		assertEquals(1_330_000, number(months.getFirst(), "revenue"));
		assertEquals("2025-01", months.getLast().getString("key"));
		assertEquals(1_420_000, number(months.getLast(), "revenue"));
		assertTrue(months.subList(1, 12).stream().allMatch(month -> number(month, "revenue") == 0 && number(month, "orders") == 0));

		var tops = list(dashboard, "topProducts");
		assertEquals(List.of(a, b, missing, d, e).stream().map(ObjectId::toHexString).toList(),
				tops.stream().map(row -> row.getString("productId")).toList());
		assertEquals(List.of(6L, 4L, 4L, 2L, 1L), tops.stream().map(row -> number(row, "quantity")).toList());
		assertEquals(List.of(600_000L, 800_000L, 800_000L, 220_000L, 170_000L),
				tops.stream().map(row -> number(row, "revenue")).toList());
		assertEquals("Inactive snapshot B", tops.get(1).getString("name"));
		assertEquals("Missing snapshot C", tops.get(2).getString("name"));
		assertEquals("/uploads/products/nike-air-force-1.jpg", tops.get(2).getString("image"));
		assertEquals("Changed catalog name", tops.getFirst().getString("name"));

		var recent = list(dashboard, "recentOrders");
		assertEquals(List.of(shipped, recognitionOutside, inBoth, cancelled, confirmed, lastLower).stream().map(ObjectId::toHexString).toList(),
				recent.stream().map(row -> row.getString("_id")).toList());
		assertEquals("Dashboard Buyer", recent.getFirst().getString("customerName"));
		assertEquals(Instant.parse(UPPER_BEFORE), Instant.parse(recent.getFirst().getString("createdAt")));
		assertEquals(9, number(recent.get(2), "itemCount"));
		for (String field : List.of("passwordHash", "idempotencyKey", "requestFingerprint", "email", "shippingAddress")) {
			assertFalse(dashboard.toJson().contains(field));
		}
		mongo.getCollection("products").updateOne(new Document("_id", a),
				new Document("$set", new Document("price", 99_000_000L)));
		assertEquals(dashboard, response(get(period, admin), 200));
		System.out.println("Boundary dashboard: revenue=2750000, completed=2, created=8, months=13, top quantities=[6, 4, 4, 2, 1].");
	}

	@Test
	void emptyPeriodPreservesCurrentCatalogAndSeparatesStockByActiveSku() throws Exception {
		ObjectId live = category(true);
		ObjectId hidden = category(false);
		ObjectId visible = product(live, true, "Alert product", List.of(
				variant("DASH-STOCK-0", 0, true), variant("DASH-STOCK-1", 1, true),
				variant("DASH-STOCK-5", 5, true), variant("DASH-STOCK-6", 6, true),
				variant("DASH-STOCK-INACTIVE", 2, false), variant("DASH-STOCK-OUT-INACTIVE", 0, false),
				variant("DASH-STOCK-1-B", 1, true)));
		product(live, false, "Inactive alert product", List.of(variant("DASH-STOCK-PROD", 1, true)));
		product(hidden, true, "Inactive category product", List.of(variant("DASH-STOCK-CAT", 0, true)));
		product(new ObjectId(), true, "Missing category product", List.of(variant("DASH-STOCK-UNKNOWN", 1, true)));
		String before = checksum();
		Document dashboard = response(get("?from=2030-02-03&to=2030-04-05", admin), 200);
		Document kpis = dashboard.get("kpis", Document.class);
		for (String metric : List.of("revenue", "completedOrders", "totalOrders", "avgOrderValue", "newCustomers")) {
			assertEquals(0, number(kpis, metric));
		}
		assertTrue(number(kpis, "totalProducts") >= 24);
		assertTrue(number(kpis, "totalCustomers") >= 13);
		assertEquals(List.of(0L, 0L, 0L, 0L, 0L), counts(dashboard));
		assertEquals(List.of("2030-02", "2030-03", "2030-04"), list(dashboard, "monthly").stream().map(m -> m.getString("key")).toList());
		assertTrue(list(dashboard, "monthly").stream().allMatch(m -> number(m, "revenue") == 0 && number(m, "orders") == 0));
		assertTrue(list(dashboard, "recentOrders").isEmpty());
		assertTrue(list(dashboard, "topProducts").isEmpty());
		var low = list(dashboard, "lowStock").stream().filter(row -> row.getString("sku").startsWith("DASH-STOCK-")).toList();
		var out = list(dashboard, "outOfStock").stream().filter(row -> row.getString("sku").startsWith("DASH-STOCK-")).toList();
		assertEquals(List.of("DASH-STOCK-1", "DASH-STOCK-1-B", "DASH-STOCK-5"), low.stream().map(v -> v.getString("sku")).toList());
		assertEquals(List.of("DASH-STOCK-0"), out.stream().map(v -> v.getString("sku")).toList());
		assertEquals(List.of(1L, 1L, 5L), low.stream().map(v -> number(v, "stock")).toList());
		assertEquals(0, number(out.getFirst(), "stock"));
		for (Document alert : low) assertEquals(visible.toHexString(), alert.getString("productId"));
		assertEquals(before, checksum());
		System.out.println("Current stock fixture: low=[1, 1, 5], out=[0], inactive variants/products/categories excluded.");
	}

	@Test
	void preservesLongMoneyAndRejectsSumsBeyondLong() throws Exception {
		ObjectId a = new ObjectId();
		ObjectId b = new ObjectId();
		ObjectId buyer = new ObjectId();
		order("EXACT-MAX", buyer, "COMPLETED", "2040-01-01T13:00:00Z", "2040-01-01T13:00:00Z",
				item(a, "LARGE", "Exact", 1, Long.MAX_VALUE - 30_000));
		var exact = response(get("?from=2040-01-01&to=2040-01-01", admin), 200);
		assertEquals(Long.MAX_VALUE, number(exact.get("kpis", Document.class), "revenue"));
		assertEquals(Long.MAX_VALUE, number(exact.get("kpis", Document.class), "avgOrderValue"));
		assertEquals(Long.MAX_VALUE - 30_000, number(list(exact, "topProducts").getFirst(), "revenue"));
		order("OVERFLOW-SUM", buyer, "COMPLETED", "2040-02-01T13:00:00Z", "2040-02-01T13:00:00Z",
				item(b, "SMALL", "Second month", 1, 1));
		error(get("?from=2040-01-01&to=2040-02-01", admin), 409, "DASHBOARD_TOTAL_OUT_OF_RANGE");
		order("OVERFLOW-MONTH", buyer, "COMPLETED", "2040-01-01T14:00:00Z", "2040-01-01T14:00:00Z",
				item(b, "SMALL", "Same month", 1, 1));
		error(get("?from=2040-01-01&to=2040-01-01", admin), 409, "DASHBOARD_TOTAL_OUT_OF_RANGE");
	}

	@Test
	void explainsOrderDatePrefixesWithAndWithoutCandidateIndexes() throws Exception {
		DATABASE.verify(mongo);
		var completionBoundary = new Document("$gte", date("2026-06-05T00:00:00Z")).append("$lt", date("2026-06-06T00:00:00Z"));
		var orderBoundary = new Document("$gte", date("2026-06-02T00:00:00Z")).append("$lt", date("2026-06-03T00:00:00Z"));
		var completed = List.of(new Document("$match", new Document("status", "COMPLETED").append("completedAt", completionBoundary)));
		var created = List.of(new Document("$match", new Document("createdAt", orderBoundary)),
				new Document("$sort", new Document("createdAt", -1).append("_id", -1)), new Document("$limit", 6));
		Document beforeCompleted = explain(completed, null);
		Document beforeCreated = explain(created, null);
		assertTrue(winning(beforeCompleted).contains("COLLSCAN"));
		assertTrue(winning(beforeCreated).contains("COLLSCAN"));
		var manifest = BsonArray.parse(Files.readString(Path.of("..", "database", "scripts", "dashboard-indexes.json")));
		for (var command : manifest) mongo.getDb().runCommand(command.asDocument());
		try {
			assertIndexed(completed, STATUS_INDEX, beforeCompleted);
			assertIndexed(created, CREATED_INDEX, beforeCreated);
		} finally {
			mongo.getCollection("orders").dropIndex(STATUS_INDEX);
			mongo.getCollection("orders").dropIndex(CREATED_INDEX);
		}
	}

	private void assertIndexed(List<Document> prefix, String name, Document before) {
		Document after = explain(prefix, name);
		String plan = winning(after);
		assertTrue(plan.contains("IXSCAN") && plan.contains(name), plan);
		long original = number(execution(before), "totalDocsExamined");
		long optimized = number(execution(after), "totalDocsExamined");
		assertTrue(optimized < original);
		assertEquals(number(execution(before), "nReturned"), number(execution(after), "nReturned"));
		System.out.printf("Dashboard explain %s: %d → %d docs; keys=%d; unhinted selected candidate=%s%n", name,
				original, optimized, number(execution(after), "totalKeysExamined"), winning(explain(prefix, null)).contains(name));
	}

	private Document explain(List<Document> pipeline, String name) {
		Document query = new Document("aggregate", "orders").append("pipeline", pipeline).append("cursor", new Document());
		if (name != null) query.append("hint", name);
		return mongo.getDb().runCommand(new Document("explain", query).append("verbosity", "executionStats"));
	}

	private String winning(Document explain) {
		return cursor(explain).get("queryPlanner", Document.class).get("winningPlan", Document.class).toJson();
	}

	private Document execution(Document explain) {
		return cursor(explain).get("executionStats", Document.class);
	}

	private Document cursor(Document explain) {
		if (explain.containsKey("queryPlanner")) return explain;
		return explain.getList("stages", Document.class).stream().filter(stage -> stage.containsKey("$cursor"))
				.findFirst().orElseThrow().get("$cursor", Document.class);
	}

	private ObjectId category(boolean active) {
		var id = new ObjectId();
		mongo.getCollection("categories").insertOne(new Document("_id", id).append("name", "Dashboard " + id)
				.append("status", active));
		return id;
	}

	private ObjectId product(ObjectId category, boolean active, String name, List<Document> variants) {
		var id = new ObjectId();
		mongo.getCollection("products").insertOne(new Document("_id", id).append("name", name)
				.append("status", active).append("categoryId", category).append("price", 125_000L)
				.append("images", List.of("/uploads/products/nike-air-force-1.jpg")).append("variants", variants));
		return id;
	}

	private Document variant(String sku, int stock, boolean active) {
		return new Document("sku", sku).append("stock", stock).append("status", active).append("size", 39.0).append("color", "Black");
	}

	private ObjectId user(String role, boolean active, String createdAt, String name) {
		var id = new ObjectId();
		mongo.getCollection("users").insertOne(new Document("_id", id).append("email", id + "@example.test")
				.append("fullName", name).append("role", role).append("status", active).append("createdAt", date(createdAt)));
		return id;
	}

	private ObjectId order(String code, ObjectId buyer, String status, String createdAt, String completedAt, Document... items) {
		var id = new ObjectId();
		long subtotal = List.of(items).stream().mapToLong(row -> row.getLong("totalPrice")).reduce(0L, Math::addExact);
		var order = new Document("_id", id).append("orderCode", code).append("userId", buyer).append("status", status)
				.append("createdAt", date(createdAt)).append("items", List.of(items)).append("subtotal", subtotal)
				.append("shippingFee", 30_000L).append("totalAmount", Math.addExact(subtotal, 30_000L))
				.append("paymentMethod", "COD").append("requestFingerprint", "fixture-not-for-dashboard");
		if (completedAt != null) order.append("completedAt", date(completedAt));
		mongo.getCollection("orders").insertOne(order);
		return id;
	}

	private Document item(ObjectId id, String sku, String name, int quantity, long unitPrice) {
		return new Document("productId", id).append("sku", sku).append("productName", name)
				.append("image", "/uploads/products/nike-air-force-1.jpg").append("quantity", quantity)
				.append("unitPrice", unitPrice).append("totalPrice", Math.multiplyExact(unitPrice, quantity));
	}

	private Date date(String value) {
		return Date.from(Instant.parse(value));
	}

	private List<Long> counts(Document value) {
		return list(value, "byStatus").stream().map(row -> number(row, "count")).toList();
	}

	private List<Document> list(Document document, String label) {
		return document.getList(label, Document.class);
	}

	private long number(Document value, String field) {
		return value.get(field, Number.class).longValue();
	}

	private String checksum() throws Exception {
		var settings = JsonWriterSettings.builder().outputMode(JsonMode.EXTENDED).build();
		var digest = MessageDigest.getInstance("SHA-256");
		for (String collection : List.of("users", "categories", "products", "carts", "orders", "reviews")) {
			digest.update(collection.getBytes(StandardCharsets.UTF_8));
			for (var row : mongo.getDb().getCollection(collection, BsonDocument.class).find().sort(new Document("_id", 1))) {
				digest.update(row.toJson(settings).getBytes(StandardCharsets.UTF_8));
			}
		}
		return HexFormat.of().formatHex(digest.digest());
	}

	private String login(String email, String password) throws Exception {
		var request = HttpRequest.newBuilder(uri("/auth/login")).timeout(Duration.ofSeconds(15))
				.header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(
						new Document("email", email).append("password", password).toJson())).build();
		return response(http.send(request, HttpResponse.BodyHandlers.ofString()), 200).getString("accessToken");
	}

	private HttpResponse<String> get(String query, String token) throws Exception {
		var request = HttpRequest.newBuilder(uri(ENDPOINT + query)).timeout(Duration.ofSeconds(20)).GET();
		if (token != null) request.header("Authorization", "Bearer " + token);
		return http.send(request.build(), HttpResponse.BodyHandlers.ofString());
	}

	private URI uri(String path) {
		return URI.create("http://127.0.0.1:" + port + "/api" + path);
	}

	private Document response(HttpResponse<String> reply, int expected) {
		assertEquals(expected, reply.statusCode(), () -> reply.request().uri().getPath() + " " + reply.body());
		return Document.parse(reply.body());
	}

	private void error(HttpResponse<String> reply, int status, String code) {
		assertEquals(code, response(reply, status).getString("code"));
	}
}
