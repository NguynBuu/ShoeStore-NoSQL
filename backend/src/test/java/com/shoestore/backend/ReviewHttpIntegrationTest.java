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
@EnabledIfSystemProperty(named = "shoestore.verifyReviews", matches = "true")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class ReviewHttpIntegrationTest {
	private static final IsolatedMongoTestDatabase DATABASE = new IsolatedMongoTestDatabase();
	private static final String INDEX = "uq_reviews_user_product_order";
	private static final String ADMIN = "/admin/reviews";
	private static final String REVIEWS = "/reviews";
	private static final String COMMENT = "Sản phẩm đúng mô tả.";
	private final HttpClient http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).build();

	@Autowired private MongoTemplate mongo;
	@LocalServerPort private int port;
	private String password;
	private String admin;

	@DynamicPropertySource
	static void configure(DynamicPropertyRegistry registry) {
		DATABASE.configure(registry);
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
	void grantsPublicReadsAndRestrictsCustomerAndAdminActions() throws Exception {
		var buyer = customer();
		var other = customer();
		var p = product(4);
		String order = purchase(buyer, p, "COMPLETED", false);
		var request = input(p, order, 5, COMMENT);
		error(send("POST", REVIEWS, null, request), 401, "UNAUTHORIZED");
		error(send("POST", REVIEWS, admin, request), 403, "FORBIDDEN");
		error(send("GET", p.reviews() + "/me", null, null), 401, "UNAUTHORIZED");
		error(send("GET", p.reviews() + "/me", admin, null), 403, "FORBIDDEN");
		error(send("GET", ADMIN, buyer.token, null), 403, "FORBIDDEN");
		error(send("GET", ADMIN, null, null), 401, "UNAUTHORIZED");

		String id = response(send("POST", REVIEWS, buyer.token, request), 201).getString("_id");
		error(send("PUT", REVIEWS + "/" + id, other.token, request), 404, "NOT_FOUND");
		error(send("DELETE", REVIEWS + "/" + id, other.token, null), 404, "NOT_FOUND");
		error(send("PUT", REVIEWS + "/" + id, admin, request), 403, "FORBIDDEN");
		error(moderate(id, "HIDDEN", buyer.token), 403, "FORBIDDEN");
		Document row = page(publicReviews(p)).getFirst();
		assertEquals("Review Customer", row.getString("userName"));
		assertFalse(row.getBoolean("isMine"));
		assertTrue(page(response(send("GET", p.reviews(), buyer.token, null), 200)).getFirst().getBoolean("isMine"));
		for (String field : List.of("userId", "orderId", "email", "phone", "passwordHash", "shippingAddress")) {
			assertFalse(row.containsKey(field), field);
		}

		mongo.getCollection("products").updateOne(new Document("_id", p.id), new Document("$set", new Document("status", false)));
		error(send("GET", p.reviews(), null, null), 404, "NOT_FOUND");
		mongo.getCollection("products").updateOne(new Document("_id", p.id), new Document("$set", new Document("status", true)));
		mongo.getCollection("categories").updateOne(new Document("_id", p.category), new Document("$set", new Document("status", false)));
		error(send("GET", p.reviews(), null, null), 404, "NOT_FOUND");
		response(send("PATCH", "/admin/users/" + buyer.id + "/status", admin, new Document("status", "LOCKED")), 200);
		error(send("PUT", REVIEWS + "/" + id, buyer.token, request), 401, "UNAUTHORIZED");
	}

	@Test
	void enforcesOrderProductAndOwnershipWithoutRequiringStock() throws Exception {
		var buyer = customer();
		var other = customer();
		var p = product(0);
		var another = product(3);
		var noReviews = summary(publicReviews(p));
		assertSummary(noReviews, 0, 0, 0, 0, 0, 0, 0);
		for (String status : List.of("PENDING", "CONFIRMED", "SHIPPING", "CANCELLED")) {
			String order = purchase(buyer, p, status, false);
			error(send("POST", REVIEWS, buyer.token, input(p, order, 5, COMMENT)), 409, "REVIEW_NOT_ELIGIBLE");
		}
		String valid = purchase(buyer, p, "COMPLETED", true);
		error(send("POST", REVIEWS, other.token, input(p, valid, 5, COMMENT)), 404, "NOT_FOUND");
		error(send("POST", REVIEWS, buyer.token, input(p, new ObjectId().toHexString(), 5, COMMENT)), 404, "NOT_FOUND");
		error(send("POST", REVIEWS, buyer.token, input(another, valid, 5, COMMENT)), 409, "REVIEW_NOT_ELIGIBLE");
		error(send("POST", REVIEWS, buyer.token, input(p, valid, 5, COMMENT).append("productId", new ObjectId().toHexString())),
				404, "NOT_FOUND");
		error(send("POST", REVIEWS, buyer.token, input(p, valid, 5, COMMENT).append("orderId", "bad")), 400, "VALIDATION_ERROR");
		var context = response(send("GET", p.reviews() + "/me", buyer.token, null), 200);
		assertTrue(context.getBoolean("hasPurchased"));
		assertEquals(1, context.getList("orders", Document.class).size());
		assertEquals(valid, context.getList("eligible", Document.class).getFirst().getString("orderId"));
		assertFalse(response(send("GET", p.reviews() + "/me", other.token, null), 200).getBoolean("hasPurchased"));

		var written = response(send("POST", REVIEWS, buyer.token, input(p, valid, 1, COMMENT)
				.append("userId", other.id.toHexString()).append("status", "DELETED")), 201);
		assertEquals("VISIBLE", written.getString("status"));
		var stored = review(written.getString("_id"));
		assertEquals(buyer.id, stored.getObjectId("userId"));
		assertInstanceOf(Integer.class, stored.get("rating"));
		assertInstanceOf(Date.class, stored.get("createdAt"));
		assertFalse(stored.containsKey("_class"));
		error(send("POST", REVIEWS, buyer.token, input(p, valid, 5, COMMENT)), 409, "REVIEW_ALREADY_EXISTS");

		var orderResponse = response(send("GET", "/orders/me/" + valid, buyer.token, null), 200);
		var states = orderResponse.get("reviews", Document.class);
		assertEquals(1, states.size());
		assertEquals(2, orderResponse.getList("items", Document.class).size());
		assertEquals(written.getString("_id"), states.get(p.id.toHexString(), Document.class).getString("reviewId"));
		assertFalse(states.get(p.id.toHexString(), Document.class).getBoolean("canReview"));
		String second = purchase(buyer, p, "COMPLETED", false);
		assertTrue(response(send("GET", "/orders/me/" + second, buyer.token, null), 200).get("reviews", Document.class)
				.get(p.id.toHexString(), Document.class).getBoolean("canReview"));
		response(send("POST", REVIEWS, buyer.token, input(p, second, 5, COMMENT)), 201);
		var later = response(send("GET", p.reviews() + "/me", buyer.token, null), 200);
		assertEquals(2, later.getList("mine", Document.class).size());
		assertEquals(0, later.getList("eligible", Document.class).size());
	}

	@Test
	void validatesJsonRatingAndCommentBoundaries() throws Exception {
		var buyer = customer();
		var p = product(4);
		String order = purchase(buyer, p, "COMPLETED", false);
		for (Object invalid : List.of(0, 6, -1, 1.5, 1.0, "5", true, 2_147_483_648L)) {
			error(send("POST", REVIEWS, buyer.token, input(p, order, invalid, COMMENT)), 400, "VALIDATION_ERROR");
		}
		for (String invalid : List.of("", " \u00A0 ", "123456789", "x".repeat(501))) {
			error(send("POST", REVIEWS, buyer.token, input(p, order, 5, invalid)), 400, "VALIDATION_ERROR");
		}
		var stored = response(send("POST", REVIEWS, buyer.token, input(p, order, 1, "a".repeat(499))), 201);
		String id = stored.getString("_id");
		assertEquals(499, stored.getString("comment").length());
		var edit = response(send("PUT", REVIEWS + "/" + id, buyer.token, input(p, order, 5, "b".repeat(500))), 200);
		assertEquals(500, edit.getString("comment").length());
		error(send("PUT", REVIEWS + "/" + id, buyer.token, input(p, order, 1, "c".repeat(501))), 400, "VALIDATION_ERROR");
		error(send("GET", p.reviews() + "?rating=6", null, null), 400, "VALIDATION_ERROR");
		error(send("GET", p.reviews() + "?size=101", null, null), 400, "VALIDATION_ERROR");
	}

	@Test
	void editingHiddenReviewPreservesStatusAndSoftDeletionIsTerminal() throws Exception {
		var buyer = customer();
		var p = product(4);
		String order = purchase(buyer, p, "COMPLETED", false);
		String id = create(buyer, p, order, 4, COMMENT);
		String originalTime = review(id).getDate("createdAt").toInstant().toString();
		var hidden = response(send("PATCH", ADMIN + "/" + id + "/status", admin,
				new Document("status", "HIDDEN").append("rating", 1).append("comment", "Admin attempted edit")), 200);
		assertEquals(4, hidden.getInteger("rating"));
		assertEquals(COMMENT, hidden.getString("comment"));
		assertEquals(hidden, response(moderate(id, "HIDDEN", admin), 200));
		var edited = response(send("PUT", REVIEWS + "/" + id, buyer.token, new Document("rating", 2)
				.append("comment", "Nội dung đã sửa.").append("status", "VISIBLE").append("createdAt", "other")
				.append("orderId", new ObjectId().toHexString()).append("productId", new ObjectId().toHexString())), 200);
		assertEquals("HIDDEN", edited.getString("status"));
		assertEquals(order, edited.getString("orderId"));
		assertEquals(p.id.toHexString(), edited.getString("productId"));
		assertEquals(originalTime, edited.getString("createdAt"));
		assertEquals(0, number(summary(publicReviews(p)), "count"));
		error(moderate(id, "DELETED", admin), 400, "VALIDATION_ERROR");
		response(moderate(id, "VISIBLE", admin), 200);
		assertEquals(1, number(summary(publicReviews(p)), "count"));
		noContent(send("DELETE", REVIEWS + "/" + id, buyer.token, null));
		Document after = review(id);
		noContent(send("DELETE", REVIEWS + "/" + id, buyer.token, null));
		assertEquals(after, review(id));
		assertEquals("DELETED", after.getString("status"));
		error(send("PUT", REVIEWS + "/" + id, buyer.token, input(p, order, 5, COMMENT)), 409, "REVIEW_DELETED");
		error(moderate(id, "VISIBLE", admin), 409, "REVIEW_DELETED");
		error(send("POST", REVIEWS, buyer.token, input(p, order, 5, COMMENT)), 409, "REVIEW_ALREADY_EXISTS");
		var eligibility = response(send("GET", p.reviews() + "/me", buyer.token, null), 200);
		assertEquals("DELETED", eligibility.getList("orders", Document.class).getFirst().getString("reviewStatus"));
		assertEquals(0, eligibility.getList("eligible", Document.class).size());
		assertEquals(0, eligibility.getList("mine", Document.class).size());
		var state = response(send("GET", "/orders/me/" + order, buyer.token, null), 200)
				.get("reviews", Document.class).get(p.id.toHexString(), Document.class);
		assertEquals("DELETED", state.getString("status"));
		assertFalse(state.getBoolean("canReview"));
		assertNull(state.get("rating"));
	}

	@Test
	void aggregateScoresFollowEveryWriteAndStayConsistentAcrossCatalogEndpoints() throws Exception {
		var buyer = customer();
		var p = product(8);
		String five = create(buyer, p, purchase(buyer, p, "COMPLETED", false), 5, COMMENT);
		String four = create(buyer, p, purchase(buyer, p, "COMPLETED", false), 4, COMMENT);
		String three = create(buyer, p, purchase(buyer, p, "COMPLETED", false), 3, COMMENT);
		var initial = summary(publicReviews(p));
		assertSummary(initial, 4.0, 3, 0, 0, 1, 1, 1);
		Document filtered = response(send("GET", p.reviews() + "?rating=5&page=1&size=1", null, null), 200);
		assertEquals(five, page(filtered).getFirst().getString("_id"));
		assertEquals(initial, summary(filtered));
		long sold = number(response(send("GET", p.path(), null, null), 200), "sold");
		assertTrue(sold > 0);

		response(moderate(three, "HIDDEN", admin), 200);
		assertSummary(summary(publicReviews(p)), 4.5, 2, 0, 0, 0, 1, 1);
		assertCatalog(p, 4.5, 2, sold);
		noContent(send("DELETE", REVIEWS + "/" + four, buyer.token, null));
		assertSummary(summary(publicReviews(p)), 5.0, 1, 0, 0, 0, 0, 1);
		assertCatalog(p, 5.0, 1, sold);
		response(moderate(three, "VISIBLE", admin), 200);
		assertSummary(summary(publicReviews(p)), 4.0, 2, 0, 0, 1, 0, 1);
		response(send("PUT", REVIEWS + "/" + five, buyer.token, new Document("rating", 1).append("comment", COMMENT)), 200);
		assertSummary(summary(publicReviews(p)), 2.0, 2, 1, 0, 1, 0, 0);
		assertCatalog(p, 2.0, 2, sold);
		System.out.println("Visible ratings: 4.0/3 → hide 4.5/2 → delete 5.0/1 → restore 4.0/2 → edit 2.0/2; sold unchanged.");
	}

	@Test
	void adminFiltersDatesLiteralTextAndStatusesWithStablePagination() throws Exception {
		var buyer = customer();
		var p = product(4);
		String before = create(buyer, p, purchase(buyer, p, "COMPLETED", false), 5, "Literal .* before");
		String first = create(buyer, p, purchase(buyer, p, "COMPLETED", false), 4, "Literal .* first");
		String second = create(buyer, p, purchase(buyer, p, "COMPLETED", false), 4, "Literal .* second");
		String after = create(buyer, p, purchase(buyer, p, "COMPLETED", false), 5, "Literal .* after");
		date(before, "2025-04-08T16:59:59.999Z");
		date(first, "2025-04-08T17:00:00Z");
		date(second, "2025-04-08T17:00:00Z");
		date(after, "2025-04-09T17:00:00Z");
		response(moderate(first, "HIDDEN", admin), 200);
		String path = ADMIN + "?productId=" + p.id + "&from=2025-04-09&to=2025-04-09&rating=4&q=%2E%2A&size=1";
		var top = response(send("GET", path, admin, null), 200);
		assertEquals(second, page(top).getFirst().getString("_id"));
		assertEquals("Review Customer", page(top).getFirst().getString("customerName"));
		assertTrue(top.getList("products", Document.class).stream().anyMatch(item -> p.id.toHexString().equals(item.getString("id"))));
		assertEquals(first, page(response(send("GET", path + "&page=2", admin, null), 200)).getFirst().getString("_id"));
		var hidden = response(send("GET", path + "&status=HIDDEN", admin, null), 200);
		assertEquals(first, page(hidden).getFirst().getString("_id"));
		assertEquals(2, number(summary(hidden), "total"));
		assertEquals(1, number(summary(hidden), "visible"));
		assertEquals(1, number(summary(hidden), "hidden"));
		assertEquals(1, number(hidden.get("page", Document.class), "totalElements"));
		assertEquals(0, page(response(send("GET", ADMIN + "?productId=" + p.id + "&q=%5B%5D", admin, null), 200)).size());
		error(send("GET", ADMIN + "?from=2025-04-10&to=2025-04-09", admin, null), 400, "VALIDATION_ERROR");
	}

	@Test
	void concurrentCreateAndMongoCompoundIndexRejectDuplicates() throws Exception {
		var buyer = customer();
		var p = product(5);
		String order = purchase(buyer, p, "COMPLETED", true);
		var body = input(p, order, 5, COMMENT);
		var pair = race(request("POST", REVIEWS, buyer.token, body), request("POST", REVIEWS, buyer.token, body));
		assertEquals(List.of(201, 409), codes(pair));
		error(pair.stream().filter(reply -> reply.statusCode() == 409).findFirst().orElseThrow(), 409, "REVIEW_ALREADY_EXISTS");
		String id = result(pair.stream().filter(reply -> reply.statusCode() == 201).findFirst().orElseThrow()).getString("_id");
		Document stored = review(id);
		var filter = new Document("userId", buyer.id).append("productId", p.id).append("orderId", new ObjectId(order));
		assertEquals(1, mongo.getCollection("reviews").countDocuments(filter));
		var spec = mongo.getCollection("reviews").listIndexes().into(new java.util.ArrayList<>()).stream()
				.filter(index -> INDEX.equals(index.getString("name"))).findFirst().orElseThrow();
		assertEquals(new Document("userId", 1).append("productId", 1).append("orderId", 1), spec.get("key"));
		assertTrue(spec.getBoolean("unique"));
		var duplicate = new Document(stored).append("_id", new ObjectId()).append("status", "DELETED");
		assertEquals(11000, assertThrows(MongoWriteException.class, () -> mongo.getCollection("reviews").insertOne(duplicate)).getCode());
		System.out.println("Concurrent review creation: HTTP 201/409, persisted=1, duplicate BSON insert=11000.");
	}

	@Test
	void concurrentContentEditAndModerationDoNotOverwriteEachOther() throws Exception {
		var buyer = customer();
		var p = product(4);
		String order = purchase(buyer, p, "COMPLETED", false);
		String id = create(buyer, p, order, 5, COMMENT);
		String updated = "Nội dung mới của khách.";
		var pair = race(request("PUT", REVIEWS + "/" + id, buyer.token, new Document("rating", 2).append("comment", updated)),
				request("PATCH", ADMIN + "/" + id + "/status", admin, new Document("status", "HIDDEN")));
		var statuses = codes(pair);
		assertTrue(statuses.equals(List.of(200, 200)) || statuses.equals(List.of(200, 409)), () -> pair.toString());
		Document stored = review(id);
		int editStatus = pair.getFirst().statusCode();
		int moderationStatus = pair.getLast().statusCode();
		if (editStatus == 409) error(pair.getFirst(), 409, "REVIEW_CHANGED");
		if (moderationStatus == 409) error(pair.getLast(), 409, "REVIEW_CHANGED");
		assertEquals(editStatus == 200 ? 2 : 5, stored.getInteger("rating"));
		assertEquals(editStatus == 200 ? updated : COMMENT, stored.getString("comment"));
		assertEquals(moderationStatus == 200 ? "HIDDEN" : "VISIBLE", stored.getString("status"));
		System.out.printf("Concurrent edit/moderation: edit=%d, moderation=%d, status=%s, rating=%d%n",
				editStatus, moderationStatus, stored.getString("status"), stored.getInteger("rating"));
	}

	@Test
	void rejectsCreationWithoutUniqueIndexButContinuesToServeReads() throws Exception {
		var buyer = customer();
		var p = product(4);
		String order = purchase(buyer, p, "COMPLETED", false);
		var collection = mongo.getCollection("reviews");
		collection.dropIndex(INDEX);
		try {
			error(send("POST", REVIEWS, buyer.token, input(p, order, 5, COMMENT)), 503, "REVIEW_INDEX_UNAVAILABLE");
			assertEquals(0, collection.countDocuments(new Document("productId", p.id)));
			assertEquals(0, number(summary(publicReviews(p)), "count"));
		} finally {
			DATABASE.installIndexes(mongo);
		}
		assertNotNull(create(buyer, p, order, 5, COMMENT));
	}

	private Customer customer() throws Exception {
		String email = "review-" + UUID.randomUUID() + "@example.test";
		var body = new Document("email", email).append("password", password).append("fullName", "Review Customer")
				.append("phone", "0901234567");
		String id = response(send("POST", "/auth/register", null, body), 201).getString("_id");
		return new Customer(new ObjectId(id), login(email));
	}

	private String login(String email) throws Exception {
		return response(send("POST", "/auth/login", null, new Document("email", email).append("password", password)), 200)
				.getString("accessToken");
	}

	private ProductFixture product(int stock) {
		ObjectId category = new ObjectId();
		ObjectId id = new ObjectId();
		Date now = new Date();
		mongo.getCollection("categories").insertOne(new Document("_id", category).append("name", "Review " + category)
				.append("status", true).append("createdAt", now).append("updatedAt", now));
		var p = new ProductFixture(id, category, "Review Shoe " + id);
		mongo.getCollection("products").insertOne(new Document("_id", id).append("name", p.name).append("brand", "Fixture")
				.append("description", "").append("attributes", new Document()).append("gender", "UNISEX")
				.append("categoryId", category).append("price", 125_000L).append("status", true)
				.append("createdAt", now).append("updatedAt", now).append("images", List.of("/uploads/products/nike-air-force-1.jpg"))
				.append("variants", List.of(variant(p, 0, stock), variant(p, 1, stock))));
		return p;
	}

	private Document variant(ProductFixture p, int key, int stock) {
		return new Document("sku", p.sku(key)).append("size", 39.0 + key).append("color", "Black")
				.append("stock", stock).append("status", true);
	}

	private String purchase(Customer customer, ProductFixture p, String status, boolean multiSku) {
		ObjectId id = new ObjectId();
		Date now = new Date();
		var address = new Document("recipientName", "Review Buyer").append("phone", "0901234567")
				.append("address", "12 Example Street").append("province", "Đà Nẵng");
		var items = multiSku ? List.of(snapshot(p, 0), snapshot(p, 1)) : List.of(snapshot(p, 0));
		long subtotal = items.size() * 12_500_000L;
		var order = new Document("_id", id).append("userId", customer.id).append("orderCode", "REVIEW-" + id)
				.append("status", status).append("shippingAddress", address).append("items", items)
				.append("subtotal", subtotal).append("shippingFee", 30_000L).append("totalAmount", subtotal + 30_000L)
				.append("paymentMethod", "COD").append("createdAt", now).append("updatedAt", now);
		if (status.equals("COMPLETED")) order.append("completedAt", now);
		if (status.equals("CANCELLED")) order.append("cancelledAt", now).append("cancelReason", "Test");
		mongo.getCollection("orders").insertOne(order);
		return id.toHexString();
	}

	private Document snapshot(ProductFixture p, int key) {
		return new Document("productId", p.id).append("sku", p.sku(key)).append("size", 39.0 + key)
				.append("color", "Black").append("productName", p.name).append("image", "/uploads/products/nike-air-force-1.jpg")
				.append("unitPrice", 125_000L).append("quantity", 100).append("totalPrice", 12_500_000L);
	}

	private Document input(ProductFixture p, String order, Object rating, String comment) {
		return new Document("productId", p.id.toHexString()).append("orderId", order).append("rating", rating).append("comment", comment);
	}

	private String create(Customer buyer, ProductFixture p, String order, int rating, String comment) throws Exception {
		return response(send("POST", REVIEWS, buyer.token, input(p, order, rating, comment)), 201).getString("_id");
	}

	private Document review(String id) {
		return mongo.getCollection("reviews").find(new Document("_id", new ObjectId(id))).first();
	}

	private void date(String id, String iso) {
		Date date = Date.from(Instant.parse(iso));
		mongo.getCollection("reviews").updateOne(new Document("_id", new ObjectId(id)),
				new Document("$set", new Document("createdAt", date).append("updatedAt", date)));
	}

	private HttpResponse<String> moderate(String id, String state, String token) throws Exception {
		return send("PATCH", ADMIN + "/" + id + "/status", token, new Document("status", state));
	}

	private Document publicReviews(ProductFixture p) throws Exception {
		return response(send("GET", p.reviews(), null, null), 200);
	}

	private HttpResponse<String> send(String method, String url, String token, Document body) throws Exception {
		return http.send(request(method, url, token, body), HttpResponse.BodyHandlers.ofString());
	}

	private HttpRequest request(String method, String url, String token, Document body) {
		var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api" + url)).timeout(Duration.ofSeconds(20));
		if (token != null) request.header("Authorization", "Bearer " + token);
		if (body != null) request.header("Content-Type", "application/json");
		return request.method(method, body == null ? HttpRequest.BodyPublishers.noBody() :
				HttpRequest.BodyPublishers.ofString(body.toJson())).build();
	}

	private List<HttpResponse<String>> race(HttpRequest first, HttpRequest second) throws Exception {
		var ready = new CountDownLatch(2);
		var go = new CountDownLatch(1);
		var left = start(first, ready, go);
		var right = start(second, ready, go);
		assertTrue(ready.await(5, TimeUnit.SECONDS));
		go.countDown();
		return List.of(left.get(25, TimeUnit.SECONDS), right.get(25, TimeUnit.SECONDS));
	}

	private CompletableFuture<HttpResponse<String>> start(HttpRequest request, CountDownLatch ready, CountDownLatch go) {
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

	private void assertCatalog(ProductFixture p, double average, long count, long sold) throws Exception {
		Document detail = response(send("GET", p.path(), null, null), 200);
		assertEquals(sold, number(detail, "sold"));
		assertEquals(average, detail.get("rating", Document.class).get("average", Number.class).doubleValue());
		assertEquals(count, number(detail.get("rating", Document.class), "count"));
		Document catalogList = response(send("GET", "/products?q=" + p.id, null, null), 200);
		assertCard(catalogList.getList("content", Document.class), p, average, count);
		for (String endpoint : List.of("/products/featured", "/products/new-arrivals", "/products/best-sellers")) {
			var reply = send("GET", endpoint + "?limit=24", null, null);
			assertEquals(200, reply.statusCode(), endpoint);
			var cards = Document.parse("{\"rows\":" + reply.body() + "}").getList("rows", Document.class);
			assertCard(cards, p, average, count);
		}
		Document home = response(send("GET", "/home", null, null), 200);
		assertCard(home.getList("newArrivals", Document.class), p, average, count);
	}

	private void assertCard(List<Document> cards, ProductFixture p, double average, long count) {
		Document card = cards.stream().filter(row -> p.id.toHexString().equals(row.getString("_id"))).findFirst().orElseThrow();
		assertEquals(average, card.get("rating", Number.class).doubleValue());
		assertEquals(count, number(card, "reviewCount"));
	}

	private void assertSummary(Document summary, double average, long count, long... byStars) {
		assertEquals(average, summary.get("average", Number.class).doubleValue());
		assertEquals(count, number(summary, "count"));
		var distribution = summary.get("distribution", Document.class);
		for (int i = 1; i <= 5; i++) assertEquals(byStars[i - 1], number(distribution, Integer.toString(i)));
	}

	private List<Integer> codes(List<HttpResponse<String>> pair) {
		return pair.stream().map(HttpResponse::statusCode).sorted().toList();
	}

	private Document result(HttpResponse<String> reply) {
		return Document.parse(reply.body());
	}

	private Document response(HttpResponse<String> reply, int code) {
		assertEquals(code, reply.statusCode(), () -> reply.request().uri().getPath() + " " + reply.body());
		return result(reply);
	}

	private void noContent(HttpResponse<String> reply) {
		assertEquals(204, reply.statusCode(), reply.body());
		assertTrue(reply.body().isEmpty());
	}

	private void error(HttpResponse<String> reply, int status, String code) {
		assertEquals(code, response(reply, status).getString("code"));
	}

	private List<Document> page(Document doc) {
		return doc.get("page", Document.class).getList("content", Document.class);
	}

	private Document summary(Document document) {
		return document.get("summary", Document.class);
	}

	private long number(Document row, String field) {
		return row.get(field, Number.class).longValue();
	}

	private record Customer(ObjectId id, String token) {
	}

	private record ProductFixture(ObjectId id, ObjectId category, String name) {
		String path() { return "/products/" + id; }
		String reviews() { return path() + "/reviews"; }
		String sku(int key) { return "REVIEW-" + id + "-" + key; }
	}
}
