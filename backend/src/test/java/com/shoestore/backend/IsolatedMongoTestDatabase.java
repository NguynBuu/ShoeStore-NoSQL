package com.shoestore.backend;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;
import org.bson.BsonArray;
import org.bson.BsonDocument;
import org.bson.Document;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;

import static org.junit.jupiter.api.Assertions.*;

final class IsolatedMongoTestDatabase {
	private static final Path DATABASE = Path.of("..", "database");
	private final String name = "ShoeStore_test_" + UUID.randomUUID().toString().replace("-", "");
	private final boolean replica;
	private boolean owned;

	IsolatedMongoTestDatabase() {
		this(false);
	}

	IsolatedMongoTestDatabase(boolean replica) {
		this.replica = replica;
	}

	void configure(DynamicPropertyRegistry properties) {
		TestJwtSettings.configure(properties);
		properties.add("spring.mongodb.uri", () -> replica
				? "mongodb://127.0.0.1:27018/" + name + "?replicaSet=shoestore-rs&serverSelectionTimeoutMS=5000"
				: "mongodb://127.0.0.1:27017/" + name);
		properties.add("spring.data.mongodb.auto-index-creation", () -> false);
	}

	void seed(MongoTemplate mongo) throws IOException {
		verify(mongo);
		assertNull(mongo.getDb().listCollectionNames().first(), "Isolated test database must start empty");
		owned = true;
		for (String collection : List.of("users", "categories", "products", "carts", "orders", "reviews")) {
			BsonArray fixture = BsonArray.parse(Files.readString(DATABASE.resolve("seed").resolve(collection + ".json")));
			mongo.getDb().getCollection(collection, BsonDocument.class)
					.insertMany(fixture.stream().map(value -> value.asDocument()).toList());
		}
		installIndexes(mongo);
	}

	void installIndexes(MongoTemplate mongo) throws IOException {
		verify(mongo);
		BsonArray commands = BsonArray.parse(Files.readString(DATABASE.resolve("scripts/catalog-unique-indexes.json")));
		for (var value : commands) {
			BsonDocument command = value.asDocument();
			if (replica || !"orders".equals(command.getString("createIndexes").getValue())) {
				mongo.getDb().runCommand(command);
			}
		}
	}

	void drop(MongoTemplate mongo) {
		if (owned) {
			verify(mongo);
			mongo.getDb().drop();
			owned = false;
		}
	}

	void verify(MongoTemplate mongo) {
		assertTrue(name.matches("ShoeStore_test_[a-f0-9]{32}"));
		assertEquals(name, mongo.getDb().getName());
		if (replica) {
			var hello = mongo.getDb().runCommand(new Document("hello", 1));
			assertEquals("shoestore-rs", hello.getString("setName"));
			assertEquals("127.0.0.1:27018", hello.getString("me"));
			assertEquals(Boolean.TRUE, hello.getBoolean("isWritablePrimary"));
		}
	}

	String name() {
		return name;
	}

	static String demoPassword() throws IOException {
		String instructions = Files.readString(DATABASE.resolve("seed/HUONG_DAN.txt"));
		var match = Pattern.compile("(?m)^Mật khẩu chung:\\s*(\\S+)").matcher(instructions);
		assertTrue(match.find(), "Demo instructions must document a password");
		return match.group(1);
	}
}
