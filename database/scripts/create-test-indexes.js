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
];

const installed = db.getCollectionNames();
for (const source of sources) {
  if (!installed.includes(source.name)) throw new Error("Cần chuẩn bị collection " + source.name + " trước khi tạo index.");
  const seen = new Set();
  for (const row of db.getCollection(source.name).find({}, { _id: 0, ...source.fields })) {
    const values = source.values(row);
    if (!values) throw new Error("Thiếu trường cần lập index trong " + source.name);
    for (const value of values) {
      if (typeof value !== "string" || !value.trim()) throw new Error("Khóa index không hợp lệ trong " + source.name);
      const key = source.normalize(value);
      if (seen.has(key)) throw new Error("Phát hiện khóa trùng sau chuẩn hóa trong " + source.name);
      seen.add(key);
    }
  }
}

for (const command of commands) {
  const [spec] = command.indexes;
  const field = Object.keys(spec.key)[0];
  const pipeline = [];
  if (field === "variants.sku") pipeline.push({ $unwind: "$variants" });
  pipeline.push({ $group: { _id: "$" + field, count: { $sum: 1 } } }, { $match: { count: { $gt: 1 } } }, { $limit: 1 });
  if (db.getCollection(command.createIndexes).aggregate(pipeline, { collation: spec.collation }).hasNext()) {
    throw new Error("Phát hiện khóa trùng theo collation trong " + command.createIndexes);
  }
}

for (const command of commands) {
  const result = db.runCommand(command);
  if (result.ok !== 1) throw new Error("Không tạo được index trên " + command.createIndexes);
  print("Đã tạo " + command.indexes[0].name + " trên " + target);
}
