import com.mongodb.MongoCommandException;
import com.mongodb.MongoSocketReadException;
import com.mongodb.client.MongoClients;
import com.mongodb.client.MongoDatabase;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import org.bson.BsonArray;
import org.bson.BsonDocument;
import org.bson.Document;
import org.bson.json.JsonMode;
import org.bson.json.JsonWriterSettings;

/** Local operations for the isolated Windows replica and the read-only official baseline. */
class CheckoutReplicaTool {
    private static final String MEMBER = "127.0.0.1:27018";
    private static final String SET = "shoestore-rs";
    private static final List<String> COLLECTIONS = List.of("carts", "categories", "orders", "products", "reviews", "users");

    public static void main(String[] args) throws Exception {
        if (args.length == 0) throw new IllegalArgumentException("init, check, seed, stop or official-snapshot required");
        String options = "?directConnection=true&serverSelectionTimeoutMS=3000&connectTimeoutMS=1500";
        if ("official-snapshot".equals(args[0])) {
            try (var client = MongoClients.create("mongodb://127.0.0.1:27017" + options)) {
                var database = client.getDatabase("ShoeStore");
                var names = database.listCollectionNames().into(new java.util.ArrayList<>());
                names.sort(String::compareTo);
                if (!names.equals(COLLECTIONS)) throw new IllegalStateException("Unexpected official collections");
                for (String name : names) {
                    var collection = database.getCollection(name, BsonDocument.class);
                    var settings = JsonWriterSettings.builder().outputMode(JsonMode.EXTENDED).build();
                    var sha = MessageDigest.getInstance("SHA-256");
                    int count = 0;
                    for (var row : collection.find().sort(new BsonDocument("_id", new org.bson.BsonInt32(1)))) {
                        sha.update((row.toJson(settings) + "\n").getBytes(StandardCharsets.UTF_8));
                        count++;
                    }
                    var indexes = collection.listIndexes().map(index -> index.toJson(settings)).into(new java.util.ArrayList<>());
                    indexes.sort(String::compareTo);
                    var indexHash = MessageDigest.getInstance("SHA-256").digest(String.join("\n", indexes).getBytes(StandardCharsets.UTF_8));
                    System.out.printf("%s %d %s indexes %s%n", name, count, HexFormat.of().formatHex(sha.digest()),
                            HexFormat.of().formatHex(indexHash));
                }
            }
            return;
        }
        boolean init = "init".equals(args[0]);
        if (!List.of("init", "check", "seed", "stop").contains(args[0])) {
            throw new IllegalArgumentException("Unknown command");
        }
        try (var client = MongoClients.create("mongodb://" + MEMBER + options)) {
            var admin = client.getDatabase("admin");
            if (init) {
                var config = new Document("_id", SET).append("members",
                        List.of(new Document("_id", 0).append("host", MEMBER)));
                try {
                    admin.runCommand(new Document("replSetInitiate", config), com.mongodb.ReadPreference.primaryPreferred());
                } catch (MongoCommandException ex) {
                    if (ex.getErrorCode() != 23) throw ex;
                }
            }
            Instant deadline = Instant.now().plus(Duration.ofSeconds(30));
            do {
                var hello = admin.runCommand(new Document("hello", 1), com.mongodb.ReadPreference.primaryPreferred());
                if (Boolean.TRUE.equals(hello.getBoolean("isWritablePrimary"))) {
                    if (!SET.equals(hello.getString("setName")) || !List.of(MEMBER).equals(hello.getList("hosts", String.class))) {
                        throw new IllegalStateException("Unexpected replica set or advertised member");
                    }
                    System.out.printf("PRIMARY %s %s, MongoDB %s%n", SET, MEMBER,
                            admin.runCommand(new Document("buildInfo", 1)).getString("version"));
                    if ("seed".equals(args[0])) seed(client.getDatabase("ShoeStore_test"), Path.of(args[1]));
                    if ("stop".equals(args[0])) stop(admin, Path.of(args[1]));
                    return;
                }
                if (!init) throw new IllegalStateException("Replica set is not PRIMARY");
                Thread.sleep(500);
            } while (Instant.now().isBefore(deadline));
            throw new IllegalStateException("Replica set did not elect a PRIMARY");
        }
    }

    private static void seed(MongoDatabase database, Path directory) throws Exception {
        if (database.listCollectionNames().first() != null) {
            throw new IllegalStateException("ShoeStore_test must be empty. Existing data was left in place.");
        }
        for (String collection : COLLECTIONS) {
            var rows = BsonArray.parse(Files.readString(directory.resolve("seed").resolve(collection + ".json")));
            database.getCollection(collection, BsonDocument.class)
                    .insertMany(rows.stream().map(value -> value.asDocument()).toList());
        }
        var indexes = BsonArray.parse(Files.readString(directory.resolve("scripts/catalog-unique-indexes.json")));
        for (var value : indexes) database.runCommand(value.asDocument());
        System.out.println("ShoeStore_test seeded with the six fixture collections and unique indexes.");
    }

    private static void stop(MongoDatabase admin, Path expectedPath) throws Exception {
        Document parsed = admin.runCommand(new Document("getCmdLineOpts", 1)).get("parsed", Document.class);
        String dbPath = parsed.get("storage", Document.class).getString("dbPath");
        if (!Files.isSameFile(expectedPath, Path.of(dbPath))) {
            throw new IllegalStateException("Replica dbPath does not match the isolated workspace path");
        }
        try {
            admin.runCommand(new Document("shutdown", 1).append("force", true));
        } catch (MongoSocketReadException ex) {
            // The server closes the connection after accepting shutdown.
        }
        System.out.println("Shutdown requested for " + SET + " at " + MEMBER);
    }
}
