/* Run from the repository root with a mongosh URI that names a test database. */
const target = db.getName();
if (!/^ShoeStore_test(?:_[a-f0-9]{32})?$/.test(target)) {
  throw new Error("Chỉ chạy script trên ShoeStore_test hoặc database kiểm thử có hậu tố UUID.");
}

const commands = JSON.parse(require("node:fs").readFileSync("database/scripts/catalog-unique-indexes.json", "utf8"));
const clean = value => value.normalize("NFC").replace(/\s+/gu, " ").trim();
const normalizeName = value => clean(value).normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase().replaceAll("đ", "d");
const sources = [
  { name: "users", fields: { email: 1 }, values: row => [row.email], normalize: value => value.trim().toLowerCase() },
  { name: "products", fields: { "variants.sku": 1 }, values: row => row.variants?.map(variant => variant.sku), normalize: value => clean(value).toUpperCase() },
  { name: "categories", fields: { name: 1 }, values: row => [row.name], normalize: normalizeName },
  { name: "carts", fields: { userId: 1 }, values: row => [row.userId],
    valid: value => value?._bsontype === "ObjectId", normalize: value => value.toHexString() },
  { name: "orders", fields: { orderCode: 1 }, values: row => [row.orderCode], normalize: value => value },
  { name: "orders", fields: { userId: 1, idempotencyKey: 1 },
    values: row => Object.hasOwn(row, "idempotencyKey") ? [row] : [],
    valid: row => row.userId?._bsontype === "ObjectId" &&
      typeof row.idempotencyKey === "string" && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(row.idempotencyKey),
    normalize: row => JSON.stringify([row.userId.toHexString(), row.idempotencyKey]) },
  { name: "reviews", fields: { userId: 1, productId: 1, orderId: 1 }, values: row => [row],
    valid: row => [row.userId, row.productId, row.orderId].every(id => id?._bsontype === "ObjectId"),
    normalize: row => JSON.stringify([row.userId, row.productId, row.orderId].map(id => id.toHexString())) },
];

const installed = db.getCollectionNames();
for (const source of sources) {
  if (!installed.includes(source.name)) throw new Error("Cần chuẩn bị collection " + source.name + " trước khi tạo index.");
  const seen = new Set();
  for (const row of db.getCollection(source.name).find({}, { _id: 0, ...source.fields })) {
    const values = source.values(row);
    if (!values) throw new Error("Thiếu trường cần lập index trong " + source.name);
    for (const value of values) {
      const valid = source.valid ? source.valid(value) : typeof value === "string" && value.trim();
      if (!valid) throw new Error("Khóa index không hợp lệ trong " + source.name);
      const key = source.normalize(value);
      if (seen.has(key)) throw new Error("Phát hiện khóa trùng sau chuẩn hóa trong " + source.name);
      seen.add(key);
    }
  }
}

for (const command of commands) {
  for (const spec of command.indexes) {
    const fields = Object.keys(spec.key);
    const pipeline = [];
    if (spec.partialFilterExpression) pipeline.push({ $match: spec.partialFilterExpression });
    if (fields.includes("variants.sku")) pipeline.push({ $unwind: "$variants" });
    const key = fields.length === 1 ? "$" + fields[0] :
      Object.fromEntries(fields.map(field => [field, "$" + field]));
    pipeline.push({ $group: { _id: key, count: { $sum: 1 } } }, { $match: { count: { $gt: 1 } } }, { $limit: 1 });
    const options = spec.collation ? { collation: spec.collation } : {};
    if (db.getCollection(command.createIndexes).aggregate(pipeline, options).hasNext()) {
      throw new Error("Phát hiện khóa trùng cho " + spec.name);
    }
  }
}

for (const command of commands) {
  const result = db.runCommand(command);
  if (result.ok !== 1) throw new Error("Không tạo được index trên " + command.createIndexes);
  for (const spec of command.indexes) print("Đã tạo " + spec.name + " trên " + target);
}
