import com.mongodb.MongoCommandException;
import com.mongodb.MongoSocketException;
import com.mongodb.MongoSocketReadException;
import com.mongodb.MongoTimeoutException;
import com.mongodb.ReadConcern;
import com.mongodb.ReadPreference;
import com.mongodb.TransactionOptions;
import com.mongodb.WriteConcern;
import com.mongodb.client.ClientSession;
import com.mongodb.client.MongoClient;
import com.mongodb.client.MongoClients;
import com.mongodb.client.MongoCollection;
import com.mongodb.client.MongoDatabase;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.bson.BsonArray;
import org.bson.BsonDateTime;
import org.bson.BsonDocument;
import org.bson.BsonInt32;
import org.bson.BsonObjectId;
import org.bson.BsonString;
import org.bson.Document;
import org.bson.json.JsonMode;
import org.bson.json.JsonWriterSettings;
import org.bson.types.ObjectId;

/** Local MongoDB operations. Mutable targets are fixed to isolated loopback profiles. */
class CheckoutReplicaTool {
    private static final String OPTIONS = "?directConnection=true&serverSelectionTimeoutMS=3000&connectTimeoutMS=1500";
    private static final String OFFICIAL = "ShoeStore";
    private static final String DEMO = "ShoeStore_demo";
    private static final String FORMAT = "shoestore-canonical-ejson-lines-v1";
    private static final String RESTORE_PREFIX = "ShoeStore_demo_restore_";
    private static final List<String> COLLECTIONS = List.of("carts", "categories", "orders", "products", "reviews", "users");
    private static final JsonWriterSettings EXTENDED = JsonWriterSettings.builder().outputMode(JsonMode.EXTENDED).build();
    private static final TransactionOptions SNAPSHOT = TransactionOptions.builder().readConcern(ReadConcern.SNAPSHOT)
            .writeConcern(WriteConcern.MAJORITY).readPreference(ReadPreference.primary()).build();
    private static final BsonDocument BY_ID = new BsonDocument("_id", new BsonInt32(1));

    private enum Profile {
        TEST(27018, "shoestore-rs", "ShoeStore_test", "checkout-replica.local"),
        DEMO(27019, "shoestore-demo-rs", CheckoutReplicaTool.DEMO, "website-demo.local/data");

        final int port;
        final String set;
        final String database;
        final String directory;

        Profile(int port, String set, String database, String directory) {
            this.port = port;
            this.set = set;
            this.database = database;
            this.directory = directory;
        }

        String member() {
            return "127.0.0.1:" + port;
        }
    }

    public static void main(String[] args) throws Exception {
        String action = args[0].toLowerCase(Locale.ROOT);
        Profile profile = Profile.valueOf(args[1].toUpperCase(Locale.ROOT));
        Path root = Path.of(args[2]).toRealPath();
        String archiveName = args.length > 3 ? args[3] : "-";
        String confirmation = args.length > 4 ? args[4] : "-";
        String syncConfirmation = args.length > 5 ? args[5] : "-";
        if ("officialsnapshot".equals(action) || "backuporiginal".equals(action)) {
            try (var client = MongoClients.create("mongodb://127.0.0.1:27017" + OPTIONS)) {
                var database = client.getDatabase(OFFICIAL);
                if ("officialsnapshot".equals(action)) {
                    printSnapshot(database);
                } else {
                    requireDemo(profile);
                    exportArchive(root, client, database, false);
                }
            }
            return;
        }

        try (var client = MongoClients.create("mongodb://" + profile.member() + OPTIONS)) {
            MongoDatabase admin = client.getDatabase("admin");
            Path expectedPath = root.resolve(profile.directory);
            if ("init".equals(action)) {
                awaitServerPath(admin, profile, expectedPath);
                initiate(admin, profile);
            } else {
                verifyServerPath(admin, profile, expectedPath);
            }
            requirePrimary(admin, profile, "init".equals(action));
            MongoDatabase database = client.getDatabase(profile.database);
            switch (action) {
                case "init", "check" -> { }
                case "stop" -> stop(admin, profile);
                case "seed" -> seed(root, client, database, profile, archiveName);
                default -> {
                    requireDemo(profile);
                    switch (action) {
                        case "backupdemo" -> exportArchive(root, client, database, true);
                        case "restorecheck" -> restoreCheck(root, client, archiveName);
                        case "applyindexes" -> installIndexes(root, database, true);
                        case "syncimages" -> syncImages(root, client, database, archiveName, syncConfirmation);
                        case "verifyseed" -> {
                            var rows = seedRows(root);
                            validateImageMapping(root, rows);
                            verifySeed(root, client, rows);
                        }
                        case "verifysyncimages" -> verifySyncImages(root, client, archiveName);
                        case "demosnapshot" -> {
                            printSnapshot(database);
                            verifyIndexes(indexCommands(root, true), database);
                        }
                        case "resetdemo" -> {
                            if (!DEMO.equals(confirmation) || !DEMO.equals(database.getName())) {
                                throw new IllegalArgumentException("Reset requires explicit ShoeStore_demo confirmation");
                            }
                            exportArchive(root, client, database, true);
                            database.drop();
                            System.out.println("Demo reset complete. Run Seed to initialize it again.");
                        }
                        default -> throw new IllegalArgumentException("Unknown action");
                    }
                }
            }
        }
    }

    private static void requireDemo(Profile profile) {
        if (profile != Profile.DEMO) throw new IllegalArgumentException("Action requires the Demo profile");
    }

    private static void awaitServerPath(MongoDatabase admin, Profile profile, Path expectedPath) throws Exception {
        Instant deadline = Instant.now().plus(Duration.ofSeconds(25));
        while (true) {
            try {
                verifyServerPath(admin, profile, expectedPath);
                return;
            } catch (MongoTimeoutException | MongoSocketException ex) {
                if (Instant.now().isAfter(deadline)) throw ex;
                Thread.sleep(500);
            }
        }
    }

    private static void verifyServerPath(MongoDatabase admin, Profile profile, Path expectedPath) throws Exception {
        var parsed = admin.runCommand(new Document("getCmdLineOpts", 1), ReadPreference.primaryPreferred())
                .get("parsed", Document.class);
        var net = parsed.get("net", Document.class);
        var replication = parsed.get("replication", Document.class);
        var storage = parsed.get("storage", Document.class);
        if (net == null || !Objects.equals(net.getInteger("port"), profile.port)
                || !"127.0.0.1".equals(net.getString("bindIp")) || replication == null
                || !profile.set.equals(replication.getOrDefault("replSetName", replication.get("replSet")))
                || storage == null || storage.getString("dbPath") == null
                || !Files.isSameFile(expectedPath, Path.of(storage.getString("dbPath")))) {
            throw new IllegalStateException("Refusing to use an unexpected MongoDB port, bind address, replica set or dbPath");
        }
    }

    private static void initiate(MongoDatabase admin, Profile profile) {
        var config = new Document("_id", profile.set)
                .append("members", List.of(new Document("_id", 0).append("host", profile.member())));
        try {
            admin.runCommand(new Document("replSetInitiate", config), ReadPreference.primaryPreferred());
        } catch (MongoCommandException ex) {
            if (ex.getErrorCode() != 23) throw ex;
        }
    }

    private static void requirePrimary(MongoDatabase admin, Profile profile, boolean wait) throws Exception {
        Instant deadline = Instant.now().plus(Duration.ofSeconds(30));
        do {
            var hello = admin.runCommand(new Document("hello", 1), ReadPreference.primaryPreferred());
            if (Boolean.TRUE.equals(hello.getBoolean("isWritablePrimary"))) {
                if (!profile.set.equals(hello.getString("setName"))
                        || !List.of(profile.member()).equals(hello.getList("hosts", String.class))
                        || !profile.member().equals(hello.getString("me"))) {
                    throw new IllegalStateException("Unexpected replica set or advertised member");
                }
                System.out.printf("PRIMARY %s %s, MongoDB %s%n", profile.set, profile.member(),
                        admin.runCommand(new Document("buildInfo", 1)).getString("version"));
                return;
            }
            if (wait) Thread.sleep(500);
        } while (wait && Instant.now().isBefore(deadline));
        throw new IllegalStateException("Replica set is not PRIMARY");
    }

    private static void stop(MongoDatabase admin, Profile profile) {
        try {
            admin.runCommand(new Document("shutdown", 1).append("force", true));
        } catch (MongoSocketReadException ex) {
            // The server closes the connection after accepting shutdown.
        }
        System.out.println("Shutdown requested for " + profile.set + " at " + profile.member());
    }

    private static void seed(Path root, MongoClient client, MongoDatabase db, Profile profile, String archiveName) throws Exception {
        var names = collectionNames(db);
        if (!COLLECTIONS.containsAll(names)) throw new IllegalStateException("Unexpected collections in " + db.getName());
        if (names.stream().anyMatch(name -> db.getCollection(name).estimatedDocumentCount() > 0)) {
            if (profile == Profile.TEST) throw new IllegalStateException("ShoeStore_test must be empty");
            System.out.println("Demo already contains data; no documents changed.");
            return;
        }
        var rows = "-".equals(archiveName) ? seedRows(root) : archiveRows(root, archiveName);
        if ("-".equals(archiveName)) validateImageMapping(root, rows);
        hydrate(client, db, rows);
        installIndexes(root, db, profile == Profile.DEMO);
        System.out.printf("%s initialized, documents=%d%n", db.getName(), rows.values().stream().mapToInt(List::size).sum());
    }

    private static Map<String, List<BsonDocument>> seedRows(Path root) throws Exception {
        var result = new LinkedHashMap<String, List<BsonDocument>>();
        for (String name : COLLECTIONS) {
            var rows = BsonArray.parse(Files.readString(root.resolve("seed").resolve(name + ".json")));
            result.put(name, rows.stream().map(value -> value.asDocument()).toList());
        }
        return result;
    }

    private static void hydrate(MongoClient client, MongoDatabase db, Map<String, List<BsonDocument>> rows) {
        var names = collectionNames(db);
        for (String name : COLLECTIONS) {
            if (!names.contains(name)) {
                try {
                    db.createCollection(name);
                } catch (MongoCommandException ex) {
                    if (ex.getErrorCode() != 48) throw ex;
                }
            }
        }
        try (ClientSession session = client.startSession()) {
            session.startTransaction(SNAPSHOT);
            for (String name : COLLECTIONS) {
                if (collection(db, name).find(session).projection(BY_ID).first() != null) {
                    throw new IllegalStateException("Target acquired data during initialization");
                }
            }
            for (String name : COLLECTIONS) {
                var batch = rows.get(name);
                if (!batch.isEmpty()) collection(db, name).insertMany(session, batch);
            }
            session.commitTransaction();
        }
    }

    private static void restoreCheck(Path root, MongoClient client, String archiveName) throws Exception {
        verifySeed(root, client, archiveRows(root, archiveName));
    }

    private static void verifySeed(Path root, MongoClient client, Map<String, List<BsonDocument>> rows) throws Exception {
        String name = RESTORE_PREFIX + newId();
        var sandbox = client.getDatabase(name);
        if (sandbox.listCollectionNames().first() != null) throw new IllegalStateException("Restore target exists");
        try {
            hydrate(client, sandbox, rows);
            installIndexes(root, sandbox, true);
            for (String item : COLLECTIONS) {
                var actual = collection(sandbox, item).find().sort(BY_ID).into(new ArrayList<>());
                var expected = rows.get(item).stream().sorted(java.util.Comparator.comparing(row -> row.getObjectId("_id").getValue())).toList();
                if (!expected.equals(actual)) throw new IllegalStateException("Restore BSON mismatch: " + item);
            }
            System.out.printf("Restore verified on %s: %d documents, BSON and required indexes verified.%n",
                    name, rows.values().stream().mapToInt(List::size).sum());
        } finally {
            sandbox.drop();
        }
    }

    private static String exportArchive(Path root, MongoClient client, MongoDatabase db, boolean replica) throws Exception {
        requireCollections(db);
        Path folder = Files.createDirectory(backupRoot(root).resolve(db.getName() + "-" + newId()));
        Document meta = new Document();
        try (ClientSession session = replica ? client.startSession() : null) {
            if (session != null) session.startTransaction(SNAPSHOT);
            for (String name : COLLECTIONS) {
                var source = collection(db, name);
                MessageDigest digest = sha();
                long count = 0;
                var view = session == null ? source.find() : source.find(session);
                try (var cursor = view.sort(BY_ID).iterator(); var writer = Files.newBufferedWriter(folder.resolve(name + ".ndjson"))) {
                    while (cursor.hasNext()) {
                        String line = cursor.next().toJson(EXTENDED) + "\n";
                        writer.write(line);
                        digest.update(line.getBytes(StandardCharsets.UTF_8));
                        count++;
                    }
                }
                meta.put(name, new Document("count", count).append("sha256", hex(digest))
                        .append("indexes", source.listIndexes(BsonDocument.class).into(new ArrayList<>())));
            }
            if (session != null) session.commitTransaction();
        }
        if (!replica) {
            for (String name : COLLECTIONS) {
                var row = meta.get(name, Document.class);
                Fingerprint observed = fingerprint(collection(db, name));
                if (observed.count() != row.getLong("count") || !observed.hash().equals(row.getString("sha256"))) {
                    throw new IllegalStateException("Official source changed during backup; archive was not finalized");
                }
            }
        }
        Files.writeString(folder.resolve("manifest.json"), new Document("format", FORMAT).append("source", db.getName())
                .append("createdAt", Instant.now().toString()).append("collections", meta).toJson(EXTENDED));
        System.out.println("Backup archive: " + folder.getFileName());
        return folder.getFileName().toString();
    }

    private static Map<String, List<BsonDocument>> archiveRows(Path root, String name) throws Exception {
        if (!name.matches("ShoeStore(?:_demo)?-[0-9a-f]{32}")) throw new IllegalArgumentException("Invalid archive name");
        Path backups = backupRoot(root);
        Path folder = backups.resolve(name).toRealPath();
        if (!backups.equals(folder.getParent())) throw new IllegalArgumentException("Archive is outside the backup directory");
        Document manifest = Document.parse(Files.readString(folder.resolve("manifest.json")));
        if (!FORMAT.equals(manifest.getString("format"))) throw new IllegalStateException("Invalid archive format");
        var meta = manifest.get("collections", Document.class);
        if (!meta.keySet().equals(new java.util.HashSet<>(COLLECTIONS))) throw new IllegalStateException("Invalid archive collections");
        var result = new LinkedHashMap<String, List<BsonDocument>>();
        for (String collection : COLLECTIONS) {
            Path file = folder.resolve(collection + ".ndjson");
            var metadata = meta.get(collection, Document.class);
            var expected = metadata.getString("sha256");
            var digest = sha();
            digest.update(Files.readAllBytes(file));
            if (!hex(digest).equals(expected)) throw new IllegalStateException("Archive checksum mismatch: " + collection);
            try (var lines = Files.lines(file)) {
                var docs = lines.map(BsonDocument::parse).toList();
                if (docs.size() != metadata.get("count", Number.class).longValue()) {
                    throw new IllegalStateException("Archive count mismatch: " + collection);
                }
                result.put(collection, docs);
            }
        }
        return result;
    }

    private static Path backupRoot(Path root) throws Exception {
        Path home = Files.createDirectories(root.resolve("website-demo.local/backups")).toRealPath();
        if (!home.startsWith(root)) throw new IllegalStateException("Backup directory is outside the workspace");
        return home;
    }

    private static void installIndexes(Path root, MongoDatabase db, boolean dashboard) throws Exception {
        requireCollections(db);
        var commands = indexCommands(root, dashboard);
        for (var command : commands) {
            for (var spec : command.getList("indexes", Document.class)) {
                if (Boolean.TRUE.equals(spec.getBoolean("unique"))) preflight(db, command.getString("createIndexes"), spec);
            }
        }
        for (var command : commands) db.runCommand(command);
        verifyIndexes(commands, db);
    }

    private static List<Document> indexCommands(Path root, boolean dashboard) throws Exception {
        var commands = new ArrayList<Document>();
        var names = dashboard ? List.of("catalog-unique-indexes.json", "dashboard-indexes.json")
                : List.of("catalog-unique-indexes.json");
        for (String name : names) {
            var array = BsonArray.parse(Files.readString(root.resolve("scripts").resolve(name)));
            for (var value : array) commands.add(Document.parse(value.asDocument().toJson(EXTENDED)));
        }
        return commands;
    }

    private static void preflight(MongoDatabase db, String name, Document spec) {
        var key = new Document();
        var fields = spec.get("key", Document.class).keySet();
        var pipeline = new ArrayList<Document>();
        if (spec.containsKey("partialFilterExpression")) {
            pipeline.add(new Document("$match", spec.get("partialFilterExpression")));
        }
        if (fields.contains("variants.sku")) pipeline.add(new Document("$unwind", "$variants"));
        for (String field : fields) key.append("field" + key.size(), "$" + field);
        pipeline.add(new Document("$group", new Document("_id", key).append("count", new Document("$sum", 1))));
        pipeline.add(new Document("$match", new Document("count", new Document("$gt", 1))));
        pipeline.add(new Document("$limit", 1));
        var command = new Document("aggregate", name).append("pipeline", pipeline).append("cursor", new Document());
        if (spec.containsKey("collation")) command.append("collation", spec.get("collation"));
        var cursor = db.runCommand(command).get("cursor", Document.class);
        if (!cursor.getList("firstBatch", Document.class).isEmpty()) {
            throw new IllegalStateException("Duplicate keys before creating " + spec.getString("name"));
        }
    }

    private static void verifyIndexes(List<Document> commands, MongoDatabase db) {
        for (var command : commands) {
            String name = command.getString("createIndexes");
            var current = db.getCollection(name).listIndexes().into(new ArrayList<>());
            for (var expected : command.getList("indexes", Document.class)) {
                var spec = current.stream().filter(index -> expected.getString("name").equals(index.getString("name")))
                        .findFirst().orElseThrow(() -> new IllegalStateException("Missing index: " + expected.getString("name")));
                var key = spec.get("key", Document.class);
                var plannedKey = expected.get("key", Document.class);
                var locale = expected.get("collation", Document.class);
                var actualLocale = spec.get("collation", Document.class);
                boolean collationMatches = locale == null
                        ? actualLocale == null || "simple".equals(actualLocale.getString("locale"))
                        : actualLocale != null && locale.entrySet().stream()
                                .allMatch(field -> Objects.equals(field.getValue(), actualLocale.get(field.getKey())));
                if (!plannedKey.equals(key) || !List.copyOf(plannedKey.keySet()).equals(List.copyOf(key.keySet()))
                        || !Objects.equals(expected.getBoolean("unique", false), spec.getBoolean("unique", false))
                        || !Objects.equals(expected.get("partialFilterExpression"), spec.get("partialFilterExpression"))
                        || spec.getBoolean("sparse", false) || !collationMatches) {
                    throw new IllegalStateException("Unexpected index definition: " + expected.getString("name"));
                }
                System.out.println("Verified " + db.getName() + "." + name + " " + spec.getString("name"));
            }
        }
    }

    private static void validateImageMapping(Path root, Map<String, List<BsonDocument>> rows) throws Exception {
        var mappings = BsonArray.parse(Files.readString(root.resolve("scripts/demo-image-mapping.json")));
        Path uploads = root.getParent().resolve("uploads/products").toRealPath();
        var assets = new LinkedHashMap<BsonObjectId, BsonString>();
        var used = new java.util.HashSet<String>();
        for (var value : mappings) {
            var entry = value.asDocument();
            var id = new BsonObjectId(new ObjectId(entry.getString("productId").getValue()));
            String asset = entry.getString("assetPath").getValue();
            if (!asset.matches("/uploads/products/[a-z0-9-]+\\.(?:jpg|jpeg|png|webp)") || !used.add(asset)
                    || assets.putIfAbsent(id, new BsonString(asset)) != null) {
                throw new IllegalStateException("Invalid or duplicate image mapping: " + id);
            }
            Path file = uploads.resolve(asset.substring("/uploads/products/".length())).toRealPath();
            if (!file.getParent().equals(uploads) || !Files.isRegularFile(file)
                    || !file.getFileName().toString().equals(Path.of(asset.substring(1)).getFileName().toString())) {
                throw new IllegalStateException("Unexpected product image path");
            }
        }
        var products = new LinkedHashMap<BsonObjectId, BsonDocument>();
        for (var row : rows.get("products")) {
            var id = row.getObjectId("_id");
            if (!row.getArray("images").equals(new BsonArray(List.of(Objects.requireNonNull(assets.get(id)))))) {
                throw new IllegalStateException("Seed image differs from manifest: " + id);
            }
            products.put(id, row);
        }
        if (!products.keySet().equals(assets.keySet())) throw new IllegalStateException("Unexpected manifest product IDs");
        for (var row : rows.get("orders")) {
            for (var itemValue : row.getArray("items")) {
                var item = itemValue.asDocument();
                var product = products.get(item.getObjectId("productId"));
                boolean valid = product != null && product.getArray("images").contains(item.get("image"))
                        && product.get("name").equals(item.get("productName"))
                        && product.getArray("variants").stream().map(value -> value.asDocument())
                                .anyMatch(v -> v.get("sku").equals(item.get("sku")) && v.get("size").equals(item.get("size"))
                                        && v.get("color").equals(item.get("color")));
                if (!valid) throw new IllegalStateException("Invalid seed order snapshot: " + row.getObjectId("_id"));
            }
        }
        System.out.printf("Verified %d product image mappings and seed order snapshots.%n", assets.size());
    }

    private static final List<String> PRODUCT_METADATA = List.of("name", "brand", "description", "gender", "attributes", "images");
    private static final List<String> ITEM_METADATA = List.of("productName", "color", "image");

    private static BsonDocument withoutMetadata(String collection, BsonDocument row) {
        BsonDocument copy = BsonDocument.parse(row.toJson(EXTENDED));
        if ("products".equals(collection)) {
            PRODUCT_METADATA.forEach(copy::remove);
            copy.remove("updatedAt");
            copy.getArray("variants").forEach(value -> value.asDocument().remove("color"));
        } else {
            copy.getArray("items").forEach(value -> ITEM_METADATA.forEach(value.asDocument()::remove));
        }
        return copy;
    }

    private static boolean matchesSeed(String name, BsonDocument current, BsonDocument desired) {
        if (current == null) return false;
        if (!"products".equals(name)) return current.equals(desired);
        var copy = current.clone();
        copy.remove("updatedAt");
        var expected = desired.clone();
        expected.remove("updatedAt");
        return copy.equals(expected);
    }

    private record ImageChange(String collection, BsonDocument before, BsonDocument desired) { }

    private static List<ImageChange> imagePlan(MongoDatabase db, Map<String, List<BsonDocument>> desired,
            Map<String, List<BsonDocument>> baseline) {
        var changes = new ArrayList<ImageChange>();
        int conflicts = 0;
        for (String name : List.of("products", "orders")) {
            int unchanged = 0;
            int eligible = 0;
            int blocked = 0;
            var oldById = new LinkedHashMap<BsonObjectId, BsonDocument>();
            if (baseline != null) baseline.get(name).forEach(row -> oldById.put(row.getObjectId("_id"), row));
            var target = collection(db, name);
            for (var row : desired.get(name)) {
                var id = row.getObjectId("_id");
                var filter = new BsonDocument("_id", id);
                var current = target.find(filter).first();
                var previous = oldById.get(id);
                if (matchesSeed(name, current, row)) {
                    unchanged++;
                } else if (current != null && current.equals(previous)
                        && withoutMetadata(name, current).equals(withoutMetadata(name, row))) {
                    changes.add(new ImageChange(name, current, row));
                    eligible++;
                } else {
                    blocked++;
                    System.out.printf("Preserved %s %s (missing, altered or no verified baseline)%n", name, id.getValue());
                }
            }
            conflicts += blocked;
            System.out.printf("%s: matched=%d eligible=%d preserved=%d%n", name, unchanged, eligible, blocked);
        }
        if (conflicts != 0) throw new IllegalStateException("Sync requires a matching baseline for every differing seed document; no writes performed");
        return changes;
    }

    private static void applyImageChanges(MongoClient client, MongoDatabase db, List<ImageChange> plan) {
        try (var session = client.startSession()) {
            session.startTransaction(SNAPSHOT);
            for (var change : plan) {
                var target = collection(db, change.collection());
                var filter = new BsonDocument("_id", change.before().getObjectId("_id"));
                if (!change.before().equals(target.find(session, filter).first())) {
                    throw new IllegalStateException("Seed document changed since preview; transaction aborted");
                }
                var fields = new BsonDocument();
                if ("products".equals(change.collection())) {
                    PRODUCT_METADATA.forEach(key -> fields.put(key, change.desired().get(key)));
                    fields.put("variants", change.desired().getArray("variants"));
                    long previous = change.before().getDateTime("updatedAt").getValue();
                    fields.put("updatedAt", new BsonDateTime(Math.max(Instant.now().toEpochMilli(), previous + 1)));
                } else {
                    fields.put("items", change.desired().getArray("items"));
                }
                if (target.updateOne(session, filter, new BsonDocument("$set", fields)).getModifiedCount() != 1) {
                    throw new IllegalStateException("Seed document was not updated; transaction aborted");
                }
            }
            session.commitTransaction();
        }
    }

    private static void syncImages(Path root, MongoClient client, MongoDatabase database, String archiveName,
            String confirmation) throws Exception {
        if (!DEMO.equals(database.getName())) throw new IllegalStateException("Images can only be synchronized in the demo");
        var desired = seedRows(root);
        validateImageMapping(root, desired);
        verifyIndexes(indexCommands(root, true), database);
        var baseline = "-".equals(archiveName) ? null : archiveRows(root, archiveName);
        var changes = imagePlan(database, desired, baseline);
        if (changes.isEmpty()) {
            System.out.println("Seed images and metadata already match; no writes or backup needed.");
            return;
        }
        if (!DEMO.equals(confirmation)) {
            System.out.printf("Preview only: %d seed documents eligible. Confirm with -ConfirmSync ShoeStore_demo.%n", changes.size());
            return;
        }
        String backup = exportArchive(root, client, database, true);
        restoreCheck(root, client, backup);
        // Confirm that the preview still describes the backed-up and live state.
        var backedUp = archiveRows(root, backup);
        if (!changes.equals(imagePlan(database, desired, backedUp))) {
            throw new IllegalStateException("State changed between preview and backup; no sync performed");
        }
        applyImageChanges(client, database, changes);
        if (!imagePlan(database, desired, null).isEmpty()) throw new IllegalStateException("Unexpected post-sync differences");
        verifyIndexes(indexCommands(root, true), database);
        System.out.printf("Synchronized %d seed documents in one transaction.%n", changes.size());
    }

    private static void verifySyncImages(Path root, MongoClient client, String archiveName) throws Exception {
        var desired = seedRows(root);
        validateImageMapping(root, desired);
        var baseline = archiveRows(root, archiveName);
        var db = client.getDatabase(RESTORE_PREFIX + newId());
        if (db.listCollectionNames().first() != null) throw new IllegalStateException("Sync verification target exists");
        try {
            hydrate(client, db, baseline);
            installIndexes(root, db, true);
            var plan = imagePlan(db, desired, baseline);
            // Simulate an order created outside the seed and a concurrent modification to a seed document.
            var orders = collection(db, "orders");
            var extra = baseline.get("orders").getFirst().clone();
            var extraId = new BsonObjectId(new ObjectId());
            extra.put("_id", extraId);
            extra.put("orderCode", new BsonString("SYNC-VERIFY-" + newId()));
            extra.remove("idempotencyKey");
            orders.insertOne(extra);
            if (!plan.isEmpty()) {
                var last = plan.getLast();
                var target = collection(db, last.collection());
                var filter = new BsonDocument("_id", last.before().getObjectId("_id"));
                target.updateOne(filter, new BsonDocument("$set", new BsonDocument("syncVerification", new BsonInt32(1))));
                boolean rejected = false;
                try {
                    applyImageChanges(client, db, plan);
                } catch (IllegalStateException ex) {
                    rejected = true;
                }
                if (!rejected) throw new IllegalStateException("Concurrent change was not rejected");
                target.replaceOne(filter, last.before());
                if (!plan.equals(imagePlan(db, desired, baseline))) {
                    throw new IllegalStateException("Concurrent sync did not roll back all changes");
                }
                System.out.println("Verified concurrent-change rejection and rollback of the entire sync transaction.");
            }
            applyImageChanges(client, db, plan);
            if (!imagePlan(db, desired, null).isEmpty()) throw new IllegalStateException("Sync replay not idempotent");
            if (!extra.equals(orders.find(new BsonDocument("_id", extraId)).first())) {
                throw new IllegalStateException("Order outside the seed was modified");
            }
            for (String name : COLLECTIONS) {
                if (List.of("products", "orders").contains(name)) continue;
                var actual = collection(db, name).find().sort(BY_ID).into(new ArrayList<>());
                if (!baseline.get(name).equals(actual)) throw new IllegalStateException("Unexpected changes in " + name);
            }
            verifyIndexes(indexCommands(root, true), db);
            System.out.printf("Verified isolated sync: %d patched seed documents, replay unchanged, other collections and indexes preserved.%n", plan.size());
        } finally {
            db.drop();
        }
    }

    private static void printSnapshot(MongoDatabase db) throws Exception {
        requireCollections(db);
        for (String name : COLLECTIONS) {
            var rows = collection(db, name);
            var value = fingerprint(rows);
            var indexes = rows.listIndexes(BsonDocument.class).map(index -> index.toJson(EXTENDED)).into(new ArrayList<>());
            indexes.sort(String::compareTo);
            var indexHash = sha();
            indexHash.update(String.join("\n", indexes).getBytes(StandardCharsets.UTF_8));
            System.out.printf("%s %d %s indexes %s%n", name, value.count(), value.hash(), hex(indexHash));
        }
    }

    private static Fingerprint fingerprint(MongoCollection<BsonDocument> rows) throws Exception {
        var digest = sha();
        long count = 0;
        for (var row : rows.find().sort(BY_ID)) {
            digest.update((row.toJson(EXTENDED) + "\n").getBytes(StandardCharsets.UTF_8));
            count++;
        }
        return new Fingerprint(count, hex(digest));
    }

    private static void requireCollections(MongoDatabase db) {
        if (!COLLECTIONS.equals(collectionNames(db))) throw new IllegalStateException("Unexpected collections in " + db.getName());
    }

    private static List<String> collectionNames(MongoDatabase db) {
        var names = db.listCollectionNames().into(new ArrayList<>());
        names.sort(String::compareTo);
        return names;
    }

    private static MongoCollection<BsonDocument> collection(MongoDatabase db, String name) {
        return db.getCollection(name, BsonDocument.class);
    }

    private static String newId() {
        return UUID.randomUUID().toString().replace("-", "");
    }

    private static MessageDigest sha() throws Exception {
        return MessageDigest.getInstance("SHA-256");
    }

    private static String hex(MessageDigest digest) {
        return HexFormat.of().formatHex(digest.digest());
    }

    private record Fingerprint(long count, String hash) {
    }
}
