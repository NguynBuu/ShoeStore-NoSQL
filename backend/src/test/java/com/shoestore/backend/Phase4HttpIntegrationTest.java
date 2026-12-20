package com.shoestore.backend;

import com.mongodb.MongoWriteException;
import com.shoestore.backend.security.JwtService;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import javax.crypto.spec.SecretKeySpec;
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
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@EnabledIfSystemProperty(named = "shoestore.verifyWrites", matches = "true")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class Phase4HttpIntegrationTest {
	private static final IsolatedMongoTestDatabase TEST_DATABASE = new IsolatedMongoTestDatabase();
	private static final String ADMIN = "admin@example.com";
	private static final String CUSTOMER = "khachhang01@example.com";
	private static final String LOCKED = "khachhang12@example.com";
	private static final String ORIGIN = "http://localhost:5173";
	private static final String MISSING_ID = "ffffffffffffffffffffffff";
	private static final String PHONE = "0912345678";
	private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5))
			.version(HttpClient.Version.HTTP_1_1).build();

	@Autowired private MongoTemplate mongo;
	@Autowired private JwtEncoder encoder;
	@Autowired private PasswordEncoder passwords;
	@LocalServerPort private int port;

	private String demoPassword;

	@DynamicPropertySource
	static void isolatedMongoAndJwt(DynamicPropertyRegistry properties) {
		TEST_DATABASE.configure(properties);
	}

	@BeforeAll
	void loadSeedAndIndexes() throws Exception {
		TEST_DATABASE.seed(mongo);
		demoPassword = IsolatedMongoTestDatabase.demoPassword();
	}

	@AfterAll
	void cleanUp() {
		TEST_DATABASE.drop(mongo);
	}

	@Test
	void bcryptAndRoleAccess() throws Exception {
		int verified = 0;
		for (Document row : mongo.getCollection("users").find(new Document("email", new Document("$in",
				seedEmails()))).projection(new Document("passwordHash", 1))) {
			assertTrue(passwords.matches(demoPassword, row.getString("passwordHash")), "Seed BCrypt mismatch");
			verified++;
		}
		assertEquals(14, verified);
		var admin = login(ADMIN, demoPassword);
		var customer = login(CUSTOMER, demoPassword);
		assertEquals("ADMIN", admin.document("user").getString("role"));
		assertEquals("CUSTOMER", customer.document("user").getString("role"));
		assertEquals("INVALID_CREDENTIALS", request("POST", "/auth/login", null, credentials(CUSTOMER, "invalid-pass"), 401)
				.body().getString("code"));
		var missing = request("POST", "/auth/login", null, credentials("missing@example.com", "invalid-pass"), 401);
		var locked = request("POST", "/auth/login", null, credentials(LOCKED, demoPassword), 401);
		assertEquals(missing.body(), locked.body());
		assertEquals("UNAUTHORIZED", request("GET", "/users/me", null, null, 401).body().getString("code"));
		assertEquals("UNAUTHORIZED", request("GET", "/admin/categories", null, null, 401).body().getString("code"));
		assertEquals("FORBIDDEN", request("GET", "/admin/categories", customer.token(), null, 403).body().getString("code"));
		request("GET", "/admin/categories", admin.token(), null, 200);
		assertEquals(customer.document("user").getString("_id"),
				request("GET", "/users/me", customer.token(), null, 200).body().getString("_id"));
		request("POST", "/products", null, new Document(), 401);
		request("GET", "/private", admin.token(), null, 403);

		var preflight = HttpRequest.newBuilder(uri("/users/me")).method("OPTIONS", HttpRequest.BodyPublishers.noBody())
				.header("Origin", ORIGIN).header("Access-Control-Request-Method", "PUT")
				.header("Access-Control-Request-Headers", "authorization,content-type").build();
		var cors = http.send(preflight, HttpResponse.BodyHandlers.ofString());
		assertEquals(200, cors.statusCode());
		assertEquals(ORIGIN, cors.headers().firstValue("Access-Control-Allow-Origin").orElseThrow());
		assertTrue(cors.headers().firstValue("Access-Control-Allow-Credentials").isEmpty());
	}

	@Test
	void standaloneKeepsReadsAvailableButRejectsCheckoutBeforeWrites() throws Exception {
		var customer = login(CUSTOMER, demoPassword);
		var id = new ObjectId(customer.document("user").getString("_id"));
		var cartFilter = new Document("userId", id);
		var cart = mongo.getCollection("carts").find(cartFilter).first();
		assertNotNull(cart);
		long orders = mongo.getCollection("orders").countDocuments();
		request("GET", "/health", null, null, 200);
		request("GET", "/cart", customer.token(), null, 200);
		var address = new Document("recipientName", "Checkout Receiver").append("phone", PHONE)
				.append("address", "12 Example Street").append("province", "Đà Nẵng");
		var item = new Document("productId", "030000000000000000000001").append("sku", "SP001-M1-39")
				.append("quantity", 1).append("unitPrice", 2_500_000);
		var order = new Document("shippingAddress", address).append("expectedItems", List.of(item));
		var raw = HttpRequest.newBuilder(uri("/orders")).header("Authorization", "Bearer " + customer.token())
				.header("Content-Type", "application/json").header("Idempotency-Key", "standalone-refusal")
				.POST(HttpRequest.BodyPublishers.ofString(order.toJson())).build();
		var rejected = http.send(raw, HttpResponse.BodyHandlers.ofString());
		assertEquals(503, rejected.statusCode());
		assertEquals("TRANSACTION_UNAVAILABLE", Document.parse(rejected.body()).getString("code"));
		assertEquals(cart, mongo.getCollection("carts").find(cartFilter).first());
		assertEquals(orders, mongo.getCollection("orders").countDocuments());
	}

	@Test
	void standaloneCanReadAndConfirmOrdersButCannotCancelAnEligibleOrder() throws Exception {
		var customer = login(CUSTOMER, demoPassword);
		var admin = login(ADMIN, demoPassword);
		ObjectId owner = new ObjectId(customer.document("user").getString("_id"));
		String id = new ObjectId().toHexString();
		var collection = mongo.getCollection("orders");
		Document source = collection.find(new Document("orderCode", "ORD000001")).first();
		assertNotNull(source);
		source.put("_id", new ObjectId(id));
		source.put("orderCode", "STANDALONE-" + id);
		source.put("userId", owner);
		source.put("status", "PENDING");
		source.remove("completedAt");
		source.remove("cancelledAt");
		source.remove("cancelReason");
		collection.insertOne(source);

		request("GET", "/orders/me?q=STANDALONE-" + id, customer.token(), null, 200);
		request("GET", "/orders/me/" + id, customer.token(), null, 200);
		request("GET", "/admin/orders/" + id, admin.token(), null, 200);
		Document reason = new Document("reason", "Standalone check");
		assertEquals("TRANSACTION_UNAVAILABLE", request("POST", "/orders/me/" + id + "/cancel",
				customer.token(), reason, 503).body().getString("code"));
		assertEquals(source, collection.find(new Document("_id", new ObjectId(id))).first());
		assertEquals("CONFIRMED", request("PATCH", "/admin/orders/" + id + "/status", admin.token(),
				new Document("status", "CONFIRMED"), 200).body().getString("status"));
		assertEquals("TRANSACTION_UNAVAILABLE", request("PATCH", "/admin/orders/" + id + "/status", admin.token(),
				reason.append("status", "CANCELLED"), 503).body().getString("code"));
		assertEquals("CONFIRMED", collection.find(new Document("_id", new ObjectId(id))).first().getString("status"));
	}

	@Test
	void invalidJwtIsRejected() throws Exception {
		Response session = login(CUSTOMER, demoPassword);
		String id = session.document("user").getString("_id");
		Document user = mongo.getCollection("users").find(new Document("_id", new ObjectId(id))).first();
		assertNotNull(user);
		long revision = user.getDate("updatedAt").getTime();
		Instant now = Instant.now();
		byte[] random = new byte[32];
		new SecureRandom().nextBytes(random);
		JwtEncoder wrongKey = NimbusJwtEncoder.withSecretKey(new SecretKeySpec(random, "HmacSHA256"))
				.algorithm(MacAlgorithm.HS256).build();

		for (String token : List.of(
				signed(encoder, id, revision, now.minusSeconds(120), now.minusSeconds(30), "CUSTOMER", JwtService.AUDIENCE),
				signed(wrongKey, id, revision, now, now.plusSeconds(300), "CUSTOMER", JwtService.AUDIENCE),
				signed(encoder, id, revision, now, now.plusSeconds(300), "ADMIN", JwtService.AUDIENCE),
				signed(encoder, id, revision, now, now.plusSeconds(300), "CUSTOMER", "wrong-audience"),
				tamperSignature(session.token()), "not-a-jwt")) {
			assertEquals("UNAUTHORIZED", request("GET", "/users/me", token, null, 401).body().getString("code"));
		}
	}

	@Test
	void registrationProfileAndPassword() throws Exception {
		String email = "profile-test@example.com";
		String password = UUID.randomUUID().toString();
		String changedPassword = UUID.randomUUID().toString();
		Document body = registration(" PROFILE-test@example.com ", password).append("role", "ADMIN")
				.append("status", false).append("passwordHash", "ignored");
		Document created = request("POST", "/auth/register", null, body, 201).body();
		assertEquals(email, created.getString("email"));
		assertEquals("CUSTOMER", created.getString("role"));
		assertEquals("ACTIVE", created.getString("status"));
		assertEquals("DUPLICATE_EMAIL", request("POST", "/auth/register", null, body, 409).body().getString("code"));
		request("POST", "/auth/register", null, registration("bad-email", password), 400);
		request("POST", "/auth/register", null, registration("byte-test@example.com", "ắ".repeat(25)), 400);
		request("POST", "/auth/register", null, registration("short-password@example.com", "short"), 400);

		String firstToken = login(email, password).token();
		Document details = new Document("fullName", "  Khách   Kiểm Thử ").append("phone", "0912 345 678")
				.append("role", "ADMIN").append("status", "LOCKED").append("email", "ignored@example.com");
		request("PUT", "/users/me", firstToken, new Document("fullName", " ").append("phone", "123"), 400);
		Response updated = request("PUT", "/users/me", firstToken, details, 200);
		assertEquals("Khách Kiểm Thử", updated.body().getString("fullName"));
		assertEquals(email, updated.body().getString("email"));
		assertEquals("CUSTOMER", updated.body().getString("role"));
		assertEquals("ACTIVE", updated.body().getString("status"));
		request("GET", "/users/me", firstToken, null, 401);
		String replacement = updated.raw().headers().firstValue("Authorization").orElseThrow().substring(7);
		request("GET", "/users/me", replacement, null, 200);

		request("PUT", "/users/me/password", replacement,
				new Document("currentPassword", "bad-password").append("newPassword", changedPassword), 400);
		request("PUT", "/users/me/password", replacement,
				new Document("currentPassword", password).append("newPassword", changedPassword), 204);
		request("GET", "/users/me", replacement, null, 401);
		request("POST", "/auth/login", null, credentials(email, password), 401);
		login(email, changedPassword);
	}

	@Test
	void adminUsersAndTokenRevocation() throws Exception {
		Response admin = login(ADMIN, demoPassword);
		String password = UUID.randomUUID().toString();
		String email = "lock-test@example.com";
		String customer = request("POST", "/auth/register", null, registration(email, password), 201).body().getString("_id");
		String customerToken = login(email, password).token();
		Document listing = request("GET", "/admin/users?q=lock-test&status=ACTIVE&page=1&size=1", admin.token(), null, 200)
				.document("page");
		assertEquals(1, listing.get("totalElements", Number.class).intValue());
		Document row = listing.getList("content", Document.class).getFirst();
		assertEquals(email, row.getString("email"));
		assertEquals("CUSTOMER", row.getString("role"));
		assertNotNull(row.get("orderCount"));
		assertEquals(customer, request("GET", "/admin/users/" + customer, admin.token(), null, 200)
				.document("user").getString("_id"));
		request("PATCH", "/admin/users/" + admin.document("user").getString("_id") + "/status", admin.token(),
				new Document("status", "LOCKED"), 404);
		request("PATCH", "/admin/users/" + customer + "/status", admin.token(), new Document("status", "LOCKED"), 200);
		request("GET", "/users/me", customerToken, null, 401);
		request("POST", "/auth/login", null, credentials(email, password), 401);
		request("PATCH", "/admin/users/" + customer + "/status", admin.token(), new Document("status", "ACTIVE"), 200);
		request("GET", "/users/me", customerToken, null, 401);
		String renewed = login(email, password).token();
		request("GET", "/users/me", renewed, null, 200);

		// Simulate a role change made outside the application in this isolated fixture only.
		requireIsolatedDatabase();
		mongo.getCollection("users").updateOne(new Document("_id", new ObjectId(customer)),
				new Document("$set", new Document("role", "ADMIN")));
		request("GET", "/admin/categories", renewed, null, 401);
		mongo.getCollection("users").updateOne(new Document("_id", new ObjectId(customer)),
				new Document("$set", new Document("role", "CUSTOMER")));
	}

	@Test
	void catalogWritesAndConcurrentStockUpdates() throws Exception {
		String token = login(ADMIN, demoPassword).token();
		Document category = request("POST", "/admin/categories", token,
				new Document("name", "Giày Giai Đoạn Bốn").append("description", "Kiểm thử"), 201).body();
		String categoryId = category.getString("_id");
		request("POST", "/admin/categories", token, new Document("name", " GIAY  GIAI DOAN BON "), 409);
		request("PUT", "/admin/categories/" + categoryId, token, new Document("name", "Giày Bốn Đã Sửa"), 200);
		request("GET", "/admin/products?categoryId=" + categoryId, token, null, 200);
		request("POST", "/admin/products", token, product(categoryId, -1, "P4-BAD"), 400);
		request("POST", "/admin/products", token, product(MISSING_ID, 100000, "P4-BAD"), 404);
		Document payload = product(categoryId, 100000, "P4");
		Document created = request("POST", "/admin/products", token, payload, 201).body();
		String id = created.getString("_id");
		String path = "/admin/products/" + id;
		request("POST", "/admin/products", token, payload, 409);
		request("POST", "/admin/products", token, product(categoryId, 100000, "P4-BAD")
				.append("variants", List.of(variant("P4-BAD", 39), variant("P4-BAD", 40))), 400);
		request("POST", "/admin/products", token, product(categoryId, 100000, "P4-BAD")
				.append("variants", List.of(variant("P4-ONE", 39), variant("P4-TWO", 39))), 400);
		request("GET", "/products/" + id, null, null, 200);
		request("PATCH", "/admin/categories/" + categoryId + "/status", token, new Document("status", "INACTIVE"), 200);
		request("GET", "/products/" + id, null, null, 404);
		request("PATCH", "/admin/categories/" + categoryId + "/status", token, new Document("status", "ACTIVE"), 200);
		request("PATCH", path + "/status", token, new Document("status", "INACTIVE"), 200);
		request("GET", "/products/" + id, null, null, 404);
		request("PATCH", path + "/status", token, new Document("status", "ACTIVE"), 200);

		Document low = request("GET", "/admin/inventory?availability=LOW_STOCK&productId=" + id, token, null, 200).body();
		assertEquals(2, low.get("totalElements", Number.class).intValue());
		Document out = request("GET", "/admin/inventory?availability=OUT_OF_STOCK", token, null, 200).body();
		assertTrue(out.get("totalElements", Number.class).longValue() > 0);
		String stockPath = path + "/variants/P4-1/stock";
		request("PATCH", stockPath, token, stock(-1, 4), 400);
		request("PATCH", path + "/variants/NO-SUCH-SKU/stock", token, stock(9, 4), 404);
		request("PATCH", stockPath, token, stock(9, 3), 409);

		var first = http.sendAsync(build("PATCH", stockPath, token, stock(8, 4)), HttpResponse.BodyHandlers.ofString());
		var second = http.sendAsync(build("PATCH", stockPath, token, stock(12, 4)), HttpResponse.BodyHandlers.ofString());
		var responses = CompletableFuture.allOf(first, second).thenApply(unused -> List.of(first.join(), second.join()))
				.get(15, TimeUnit.SECONDS);
		assertEquals(List.of(200, 409), responses.stream().map(HttpResponse::statusCode).sorted().toList());
		int winner = responses.getFirst().statusCode() == 200 ? 8 : 12;
		var conflict = responses.stream().filter(response -> response.statusCode() == 409).findFirst().orElseThrow();
		assertEquals("STOCK_CHANGED", Document.parse(conflict.body()).getString("code"));
		System.out.printf("Concurrent stock requests: HTTP 200 + 409, winning stock=%d, other stock=4%n", winner);
		Document fresh = request("GET", path, token, null, 200).body();
		assertEquals(List.of(winner, 4), fresh.getList("variants", Document.class).stream()
				.map(row -> row.getInteger("stock")).toList());
		Document edit = payload.append("name", "Giày Giai Đoạn Bốn Đã Sửa").append("price", 310000L);
		Document changed = request("PUT", path, token, edit, 200).body();
		assertEquals(List.of(winner, 4), changed.getList("variants", Document.class).stream()
				.map(row -> row.getInteger("stock")).toList());
		assertEquals(310000, changed.get("price", Number.class).longValue());
	}

	@Test
	void databaseRejectsDuplicateIndexKeys() {
		requireIsolatedDatabase();
		for (var entry : Map.of("users", "uq_users_email", "products", "uq_products_variant_sku", "categories", "uq_categories_name").entrySet()) {
			assertTrue(mongo.getCollection(entry.getKey()).listIndexes().into(new ArrayList<>()).stream()
					.anyMatch(index -> entry.getValue().equals(index.getString("name")) && Boolean.TRUE.equals(index.getBoolean("unique"))));
		}
		MongoWriteException email = assertThrows(MongoWriteException.class,
				() -> mongo.getCollection("users").insertOne(new Document("email", "ADMIN@EXAMPLE.COM")));
		assertEquals(11000, email.getError().getCode());
		MongoWriteException category = assertThrows(MongoWriteException.class,
				() -> mongo.getCollection("categories").insertOne(new Document("name", "giay the thao")));
		assertEquals(11000, category.getError().getCode());
		var product = mongo.getCollection("products").find(new Document("_id", new ObjectId("030000000000000000000001"))).first();
		assertNotNull(product);
		String sku = product.getList("variants", Document.class).getFirst().getString("sku");
		MongoWriteException duplicate = assertThrows(MongoWriteException.class,
				() -> mongo.getCollection("products").insertOne(new Document("variants", List.of(new Document("sku", sku)))));
		assertEquals(11000, duplicate.getError().getCode());
	}

	@Test
	void publicCatalogRegression() throws Exception {
		assertEquals(TEST_DATABASE.name(), request("GET", "/health", null, null, 200).body().getString("database"));
		assertTrue(request("GET", "/categories", null, null, 200).raw().body().startsWith("["));
		Document home = request("GET", "/home", null, null, 200).body();
		assertTrue(home.getList("bestSellers", Document.class).stream().allMatch(row -> row.get("sold", Number.class).longValue() > 0));
		request("GET", "/products/filter-options", null, null, 200);
		var review = request("GET", "/products/030000000000000000000001", null, null, 200);
		assertEquals(5.0, review.document("rating").get("average", Number.class).doubleValue());
		assertEquals(6, review.body().get("sold", Number.class).longValue());
		assertEquals(List.of("/uploads/products/nike-air-force-1.jpg"), review.document("product").getList("images", String.class));
		var matching = request("GET", "/products?q=Converse%20Chuck%2070&sizes=38&colors=Kem", null, null, 200).body();
		assertEquals(1, matching.getList("content", Document.class).size());
		var cross = request("GET", "/products?q=Converse%20Chuck%2070&sizes=41&colors=Kem", null, null, 200).body();
		assertTrue(cross.getList("content", Document.class).isEmpty());
		var page = request("GET", "/products?page=2&size=3&sort=price-asc", null, null, 200).body();
		assertEquals(2, page.getInteger("page"));
		var rows = page.getList("content", Document.class);
		assertEquals(3, rows.size());
		assertTrue(rows.getFirst().get("price", Number.class).longValue() <= rows.getLast().get("price", Number.class).longValue());
	}

	@Test
	void productImagesArePublicReadOnlyAndConfinedToStorage() throws Exception {
		try (var files = Files.list(Path.of("../uploads/products"))) {
			var images = files.filter(Files::isRegularFile).sorted().toList();
			assertEquals(24, images.size());
			for (Path image : images) {
				var path = "/uploads/products/" + image.getFileName();
				var get = imageRequest("GET", path);
				assertEquals(200, get.statusCode(), path);
				assertEquals("image/jpeg", get.headers().firstValue("Content-Type").orElseThrow());
				assertArrayEquals(Files.readAllBytes(image), get.body());
				var head = imageRequest("HEAD", path);
				assertEquals(200, head.statusCode(), path);
				assertEquals("image/jpeg", head.headers().firstValue("Content-Type").orElseThrow());
				assertEquals(Files.size(image), head.headers().firstValueAsLong("Content-Length").orElseThrow());
				assertEquals(0, head.body().length);
			}
		}
		assertEquals(404, imageRequest("GET", "/uploads/products/missing.jpg").statusCode());
		assertEquals(404, imageRequest("HEAD", "/uploads/products/missing.jpg").statusCode());
		for (String path : List.of("/uploads/products/../../README.md", "/uploads/products/%2e%2e/README.md",
				"/uploads/products/%2e%2e%2fREADME.md", "/uploads/products/..%5cREADME.md",
				"/uploads/products/foo.txt", "/uploads/README.md")) {
			assertTrue(imageRequest("GET", path).statusCode() >= 400, path);
		}
		assertTrue(imageRequest("POST", "/uploads/products/nike-air-force-1.jpg").statusCode() >= 400);
	}

	private HttpResponse<byte[]> imageRequest(String method, String path) throws Exception {
		var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
				.timeout(Duration.ofSeconds(10)).method(method, HttpRequest.BodyPublishers.noBody()).build();
		return http.send(request, HttpResponse.BodyHandlers.ofByteArray());
	}

	private Response login(String email, String password) throws Exception {
		Response response = request("POST", "/auth/login", null, credentials(email, password), 200);
		assertEquals("Bearer", response.body().getString("tokenType"));
		assertTrue(response.token() != null && !response.token().isBlank(), "Login must return a token");
		return response;
	}

	private Response request(String method, String path, String token, Document body, int expected) throws Exception {
		HttpResponse<String> raw = http.send(build(method, path, token, body), HttpResponse.BodyHandlers.ofString());
		assertEquals(expected, raw.statusCode(), method + " " + path);
		assertFalse(raw.body().contains("\"passwordHash\""), "A response must not disclose password hashes");
		Document parsed = raw.body().startsWith("{") ? Document.parse(raw.body()) : new Document();
		return new Response(parsed, raw);
	}

	private HttpRequest build(String method, String path, String token, Document body) {
		var builder = HttpRequest.newBuilder(uri(path)).timeout(Duration.ofSeconds(12)).header("Accept", "application/json");
		if (token != null) builder.header("Authorization", "Bearer " + token);
		if (body != null) builder.header("Content-Type", "application/json");
		return builder.method(method, body == null ? HttpRequest.BodyPublishers.noBody()
				: HttpRequest.BodyPublishers.ofString(body.toJson())).build();
	}

	private URI uri(String path) {
		return URI.create("http://127.0.0.1:" + port + "/api" + path);
	}

	private void requireIsolatedDatabase() {
		TEST_DATABASE.verify(mongo);
	}

	private List<String> seedEmails() {
		List<String> result = new ArrayList<>(List.of(ADMIN));
		for (int i = 1; i <= 13; i++) result.add("khachhang%02d@example.com".formatted(i));
		return result;
	}

	private Document credentials(String email, String password) {
		return new Document("email", email).append("password", password);
	}

	private Document registration(String email, String password) {
		return credentials(email, password).append("fullName", "Khách Kiểm Thử").append("phone", PHONE);
	}

	private Document product(String category, long price, String prefix) {
		return new Document("name", "Giày Giai Đoạn Bốn").append("categoryId", category).append("brand", "Thử nghiệm")
				.append("gender", "UNISEX").append("price", price).append("status", "ACTIVE")
				.append("variants", List.of(variant(prefix + "-1", 39), variant(prefix + "-2", 40)));
	}

	private Document variant(String sku, int size) {
		return new Document("sku", sku).append("size", size).append("color", "Trắng")
				.append("stock", 4).append("status", "ACTIVE");
	}

	private Document stock(int next, int expected) {
		return new Document("stock", next).append("expectedStock", expected);
	}

	private String signed(JwtEncoder signer, String id, long revision, Instant issued, Instant expires,
			String role, String audience) {
		JwtClaimsSet claims = JwtClaimsSet.builder().issuer(JwtService.ISSUER).audience(List.of(audience))
				.subject(id).issuedAt(issued).expiresAt(expires).claim("role", role).claim("rev", revision).build();
		return signer.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();
	}

	private String tamperSignature(String token) {
		int index = token.lastIndexOf('.') + 1;
		return token.substring(0, index) + (token.charAt(index) == 'A' ? 'B' : 'A') + token.substring(index + 1);
	}

	private record Response(Document body, HttpResponse<String> raw) {
		Document document(String name) { return body.get(name, Document.class); }
		String token() { return body.getString("accessToken"); }
	}
}
