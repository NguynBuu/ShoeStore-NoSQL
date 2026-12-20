# Thiết kế MongoDB ShoeStore

Kiểu dữ liệu dưới đây được đối chiếu với sáu mảng Extended JSON trong `database/seed/`. Tổng số là 123 document. Tên collection và field bám theo seed.

| Collection | Trường và kiểu BSON |
| --- | --- |
| `users` (14) | `_id` ObjectId. `fullName`, `email`, `passwordHash`, `phone` là String, với hash định dạng BCrypt. `role` String gồm CUSTOMER, ADMIN. `status` Boolean. `createdAt`, `updatedAt` Date. |
| `categories` (6) | `_id` ObjectId. `name`, `description` String. `status` Boolean. `createdAt` Date. |
| `products` (24) | `_id`, `categoryId` ObjectId. `name`, `brand`, `description` String. `gender` String gồm MALE, FEMALE, UNISEX. `price` Int64. `attributes` document linh hoạt. `images` mảng String. `variants` mảng document nhúng. `status` Boolean. `createdAt`, `updatedAt` Date. |
| `carts` (11) | `_id`, `userId` ObjectId. `items` mảng document nhúng. `updatedAt` Date. |
| `orders` (32) | `_id`, `userId` ObjectId. `orderCode` String. `items` mảng snapshot. `shippingAddress` document nhúng. `subtotal`, `shippingFee`, `totalAmount` Int64. `paymentMethod` String COD. `status` String gồm PENDING, CONFIRMED, SHIPPING, COMPLETED, CANCELLED. `createdAt`, `updatedAt` Date. `completedAt`, `cancelledAt` Date và `cancelReason` String có điều kiện. |
| `reviews` (36) | `_id`, `userId`, `productId`, `orderId` ObjectId. `rating` Int32. `comment` String. `status` String gồm VISIBLE, HIDDEN, DELETED. `createdAt`, `updatedAt` Date. |

Extended JSON biểu diễn ObjectId bằng `$oid`, Date bằng `$date`, Int64 bằng `$numberLong` và Double bằng `$numberDouble`. Các số nguyên nhỏ ở dạng số JSON thường trong seed tương ứng Int32 khi import. Giữ đầy đủ kiểu số và kiểm tra lại bằng Compass nếu cần xác nhận dữ liệu đã import.

## Nhúng và tham chiếu

- `products.variants` nhúng `sku` và `color` String, `size` Double (có size lẻ), `stock` Int32 và `status` Boolean. `attributes` chứa các khóa tùy sản phẩm, gồm String và cả số nguyên như `heelHeight` và `shaftHeight`.
- `carts.items` nhúng `productId` ObjectId, `sku` String, `quantity` Int32. Đọc sản phẩm hiện tại để lấy giá, trạng thái và tồn kho.
- `orders.items` nhúng `productId` ObjectId, `sku`, `productName`, `image`, `color` String, `size` Double, `unitPrice` và `totalPrice` Int64, `quantity` Int32. Mỗi dòng giữ thông tin tại thời điểm mua.
- `orders.shippingAddress` nhúng các String `recipientName`, `phone`, `address`, `province`, `note`. Có 18 đơn có `completedAt` và 4 đơn có `cancelledAt` cùng `cancelReason`. Các đơn còn lại thiếu trường tương ứng.
- Đơn tạo qua checkout có thêm hai trường BSON String `idempotencyKey` và `requestFingerprint`. Khóa thuộc phạm vi `userId`. Fingerprint là SHA-256 dạng hexadecimal của nội dung đã chuẩn hóa. 32 đơn seed cũ thiếu hai trường này và đọc được bằng cùng `Order` document. [Luồng checkout](checkout-transaction.md)
- `products.categoryId` tham chiếu `categories._id`. Giỏ, đơn và đánh giá tham chiếu người dùng bằng `userId`. Đánh giá tham chiếu sản phẩm và đơn bằng `productId` và `orderId`. Các dòng giỏ và đơn tham chiếu sản phẩm bằng `productId` và xác định biến thể bằng `sku`.

## Ánh xạ Spring Data MongoDB

| Collection | Document và kiểu nhúng | Repository |
| --- | --- | --- |
| `users` | `User` | `UserRepository` |
| `categories` | `Category` | `CategoryRepository` |
| `products` | `Product`, `ProductVariant` | `ProductRepository` |
| `carts` | `Cart`, `CartItem` | `CartRepository` |
| `orders` | `Order`, `OrderItem`, `ShippingAddress` | `OrderRepository` |
| `reviews` | `Review` | `ReviewRepository` |

| BSON | Java | Áp dụng |
| --- | --- | --- |
| ObjectId | `ObjectId` | `@Id` ánh xạ `id` sang `_id`. Các tham chiếu giữ ObjectId trực tiếp. |
| Date | `Instant` | Mốc tạo, cập nhật, hoàn thành và hủy. |
| Boolean | `Boolean` | Trạng thái user, danh mục, sản phẩm và biến thể. |
| Int64 | `Long` | Giá bán, đơn giá, tổng dòng, tạm tính, phí giao và tổng đơn. |
| Int32 | `Integer` | Tồn kho, số lượng và điểm đánh giá. |
| Double | `Double` | Size biến thể và size trong snapshot đơn. |
| String | `String` hoặc enum | Enum `Role`, `Gender`, `OrderStatus`, `PaymentMethod` và `ReviewStatus` dùng đúng giá trị chuỗi trong seed. |
| Array và document | `List<T>`, lớp nhúng hoặc `Map<String, Object>` | Ảnh, biến thể, dòng giỏ, dòng đơn, địa chỉ và thuộc tính linh hoạt. |
| Trường tùy chọn vắng hoặc null | `null` | `completedAt`, `cancelledAt` và `cancelReason`. |

DTO danh mục, sản phẩm và biến thể trả ObjectId dạng chuỗi hex, Instant dạng ISO 8601 UTC và ánh xạ Boolean sang `ACTIVE/INACTIVE`. DTO tài khoản trong tương lai dùng `ACTIVE/LOCKED` và loại hash khỏi response. Xem [đối chiếu 24 ảnh seed](image-mapping.md).

## Truy vấn danh mục và sản phẩm

- Truy vấn công khai dùng `products.status: true` và `categoryId: {$in: ...}` với danh sách danh mục hoạt động. Lọc giá bằng `$gte/$lte`, lọc nhóm bằng `$in`, tìm kiếm bằng regex đã escape. MongoDB thực hiện Count, Sort, Skip và Limit. Sort có `_id` làm khóa phụ.
- Ví dụ lọc size 38, màu Đen và còn hàng trên cùng biến thể.

  ```javascript
  { variants: { $elemMatch: { size: 38, color: "Đen", status: true, stock: { $gt: 0 } } } }
  ```

- Danh mục dùng `$match/$group` để đếm sản phẩm và lấy ảnh đại diện. Filter options dùng `$facet` để lấy hãng, giới tính, giá và dùng `$unwind` với biến thể ACTIVE để lấy size, màu.
- Điểm và số đánh giá được tính từ `reviews.status: "VISIBLE"` theo nhóm ID sản phẩm. Danh sách nổi bật dùng `$avg` và `$sum` để xếp hạng. Lượng bán dùng `$match` đơn COMPLETED, `$unwind: "$items"` và `$group` theo `items.productId` để cộng `quantity`.
- Đọc tồn kho dùng `$unwind` và lọc theo trạng thái kinh doanh riêng với các ngưỡng 0, 1–5 và trên 5. Service ghi tồn kho dùng positional `$set` trên `variants.$.stock`, điều kiện cùng phần tử SKU và tồn kho đã đọc. Cập nhật sản phẩm và tồn kho kiểm tra phiên bản qua `updatedAt` để báo xung đột khi có ghi đồng thời.
- Kiểm tra trùng tên danh mục, email và SKU chạy ở Service. Khi nhiều request tạo đồng thời, cần unique index tại MongoDB để bảo đảm ràng buộc giữa các document.

## Giỏ hàng

Mỗi document `carts` có `_id`, `userId`, mảng nhúng `items` và `updatedAt`. Dòng giỏ chỉ chứa `productId` ObjectId, `sku` String và `quantity` Int32. Khóa dòng là cặp `productId + sku`. Giỏ có sẵn giữ ID seed. Giỏ mới dùng `_id = userId` để các lần khởi tạo qua API cùng tranh một khóa duy nhất. Phát hiện `DuplicateKeyException` khi khởi tạo thì đọc lại giỏ và áp dụng phần cộng số lượng.

Danh mục và sản phẩm của giỏ được đọc theo nhóm bằng `$in`. Mọi cập nhật giỏ có điều kiện `_id`, `userId` và `updatedAt` đã đọc. POST dùng `$push` cho dòng mới, hoặc `$elemMatch` và `$inc` cho dòng đã có. PUT dùng `$elemMatch` và positional `$set` đúng dòng. DELETE dùng `$pull` theo cặp khóa. Cập nhật thành công nâng `updatedAt` ở độ chính xác mili giây. POST và DELETE thử tối đa năm lần khi có xung đột. PUT trả 409 khi phiên bản đổi để giữ ý nghĩa của lần đặt số lượng tuyệt đối. [MongoDB Atomicity and Transactions](https://www.mongodb.com/docs/manual/core/write-operations-atomicity/)

Các thao tác này chỉ ghi trong một document giỏ. Tồn kho có thể đổi ngay sau lần kiểm tra và giỏ không dành trước số lượng. Checkout trong giai đoạn kế tiếp phải kiểm tra lại giá, trạng thái và tồn kho trước khi ghi đơn hàng.

## Kiểm tra MongoDB local

Test `MongoReadIntegrationTest` cần MongoDB local và database `ShoeStore` đã import đủ seed. Chạy lệnh sau từ `backend/`.

```powershell
.\mvnw.cmd '-Dtest=MongoReadIntegrationTest' '-Dshoestore.verifyMongo=true' test
```

Test đếm và đọc bằng sáu Repository, so sánh các trường BSON với kết quả ánh xạ ngược trong bộ nhớ, sau đó chạy các truy vấn theo thuộc tính và đọc tồn kho. Thông báo lỗi ánh xạ chỉ nêu collection, tên trường hoặc ID.

Kết quả trên `ShoeStore` tại `localhost:27017` là 3 test tích hợp chỉ đọc đạt. Số document sau khi đếm và đọc khớp với seed.

| Collection | Số document thực tế |
| --- | ---: |
| `users` | 14 |
| `categories` | 6 |
| `products` | 24 |
| `carts` | 11 |
| `orders` | 32 |
| `reviews` | 36 |
| **Tổng** | **123** |

Tất cả document đọc được ánh xạ đúng giá trị và kiểu BSON, gồm ObjectId và các tham chiếu, các trường Boolean, enum, giá Int64, size Double, thuộc tính linh hoạt, mảng nhúng và các trường tùy chọn của đơn. Các truy vấn Repository theo thuộc tính cũng trả về đúng bản ghi mẫu.

Đã so sánh SHA-256 của BSON ở dạng Extended JSON chuẩn, sắp theo `_id`, trước và sau các bài kiểm tra giai đoạn 03. Danh sách collection, số lượng và nội dung của cả sáu collection khớp. Các bài kiểm tra ghi danh mục, sản phẩm và tồn kho dùng mock.

## Ràng buộc dự kiến

`database/scripts/catalog-unique-indexes.json` khai báo các unique index dành cho database kiểm thử.

| Collection | Index | Quy tắc |
| --- | --- | --- |
| `users` | `uq_users_email` | `email`, collation `en` strength 2 |
| `products` | `uq_products_variant_sku` | Multikey trên `variants.sku`, collation `en` strength 2 |
| `categories` | `uq_categories_name` | `name`, collation `en` strength 1. Service chuẩn hóa khoảng trắng trước khi lưu |
| `carts` | `uq_carts_user_id` | `userId` ObjectId duy nhất giữa các document |

Unique multikey chặn khóa trùng giữa các sản phẩm. Service kiểm tra SKU trùng trong mảng của chính một sản phẩm. Với tên danh mục và email, script kiểm tra dữ liệu sau chuẩn hóa trước khi tạo index. Index chính thức chưa được áp dụng. [MongoDB Unique Multikey Indexes](https://www.mongodb.com/docs/manual/core/indexes/index-types/index-multikey/#unique-multikey-indexes)

Sau giai đoạn 04, SHA-256 trước và sau của BSON đã sắp theo `_id` khớp cho sáu collection trong `ShoeStore`. MongoDB chính thức vẫn có 123 document và chưa có ba index kiểm thử trên.

`create-test-indexes.js` chỉ nhận database `ShoeStore_test` hoặc `ShoeStore_test_<UUID>` theo mẫu trong script. Sau khi đã sao chép seed vào database test, có thể dùng lệnh sau từ thư mục gốc.

```powershell
mongosh 'mongodb://localhost:27017/ShoeStore_test' database/scripts/create-test-indexes.js
```

11 giỏ seed có 11 chủ sở hữu và các cặp productId–SKU duy nhất trong từng giỏ. Trên database test, `uq_carts_user_id` chặn cả khi một writer dùng `_id` khác cho cùng `userId`. Database chính thức chưa áp dụng index này. ID xác định trước bảo vệ các lần tạo qua API, còn việc ngăn writer khác chèn giỏ với `_id` tùy ý cần unique index theo `userId`.

Giai đoạn 05 có 34 test Maven đạt. Chạy từ `backend/` với hai cờ sau để bao gồm kiểm thử HTTP trên database UUID riêng và kiểm tra chỉ đọc dữ liệu chính thức.

```powershell
.\mvnw.cmd '-Dshoestore.verifyMongo=true' '-Dshoestore.verifyWrites=true' test
```

Hai lần thêm cùng SKU với số lượng 2 và 3 cho một dòng có số lượng 5. Hai lần thêm SKU khác nhau tạo hai dòng trong một giỏ. Các ca cập nhật hoặc thêm đồng thời với xóa giữ đúng kết quả theo một thứ tự xử lý hợp lệ. Thử chèn thêm giỏ cùng `userId` nhưng `_id` khác trả mã MongoDB 11000. BSON sản phẩm khớp trước và sau chuỗi thao tác giỏ.

SHA-256 của dữ liệu BSON ở dạng Extended JSON chuẩn, sắp theo `_id`, khớp trước và sau kiểm thử giai đoạn 05 cho từng collection trong `ShoeStore`. Cả sáu collection giữ đủ 123 document và `uq_carts_user_id` chỉ được kiểm thử trên database cô lập.

## Index checkout COD

| Collection | Index | Điều kiện |
| --- | --- | --- |
| `carts` | `uq_carts_user_id` | Unique trên `{userId: 1}` cho mọi giỏ |
| `orders` | `uq_orders_order_code` | Unique trên `{orderCode: 1}` cho mọi đơn |
| `orders` | `uq_orders_user_idempotency_key` | Unique trên `{userId: 1, idempotencyKey: 1}` với `partialFilterExpression: {idempotencyKey: {$type: "string"}}` |

Index partial bỏ qua 32 đơn seed thiếu khóa. Manifest duy trì unique index trên email, tên danh mục và SKU. Script preflight đối chiếu khóa trùng theo cấu trúc và collation trước khi tạo index. Checkout kiểm tra trực tiếp key pattern và thuộc tính của ba index bắt buộc, rồi từ chối với `503 TRANSACTION_UNAVAILABLE` nếu thiếu. [Manifest](../database/scripts/catalog-unique-indexes.json) · [Môi trường replica set](mongodb-replica-set.md)

`carts.items` chỉ chứa định danh và số lượng để backend đọc lại catalog. `orders.items` và `orders.shippingAddress` giữ snapshot tại thời điểm mua. Tên, giá và dữ liệu tài khoản chỉnh sửa về sau không làm thay đổi snapshot. [Dữ liệu kiểm thử transaction](checkout-transaction.md)

## Quản lý đơn và hoàn tồn

Danh sách và bộ đếm chạy ở MongoDB với `$match`, `$group`, `$sort`, `$skip`, `$limit` và `$lookup` có projection riêng cho Admin. API quản lý đơn dùng snapshot đang lưu. Bảng trạng thái hiện tại và mốc hoàn thành/hủy dùng các trường đã có trên `orders`.

Chuyển trạng thái đối chiếu `_id`, `status` và `updatedAt`. Giới hạn thêm `userId` cho Customer. Hủy thực hiện cập nhật có điều kiện rồi dùng `$elemMatch` với đúng SKU và biên Int32 để cộng `variants.$.stock` trong cùng transaction. Phiên bản sản phẩm tiến lên cùng thao tác hoàn tồn để tương thích với Admin sửa catalog, sửa tồn kho và checkout. Giữ nguyên snapshot, giá, ảnh và trạng thái bán. [Kết quả thực nghiệm](order-lifecycle.md)

Đối chiếu seed cho thấy 32 đơn có 92 dòng dùng đúng cặp productId–SKU, không có cặp trùng trong một đơn và mọi số lượng đều là Int32 dương. Có 9 dòng tham chiếu sản phẩm hoặc biến thể ngừng bán và 6 dòng có số lượng mua cao hơn tồn hiện tại. Seed cung cấp snapshot tồn hiện tại, không có nhật ký biến động để suy ra lần trừ tồn lịch sử. Các ca ghi đặt/hủy đơn dùng đơn mới trên database test riêng với tồn trước và sau đã biết.

Aggregation doanh thu lọc COMPLETED theo `completedAt`.

## Unique index và aggregation của đánh giá

`uq_reviews_user_product_order` là compound unique index không partial trên `{userId: 1, productId: 1, orderId: 1}`. Ba trường là BSON ObjectId. DELETED giữ nguyên bộ khóa. 36 đánh giá seed có đủ ba tham chiếu hợp lệ, không có bộ khóa trùng, gồm 32 VISIBLE, 2 HIDDEN và 2 DELETED. [Manifest index](../database/scripts/catalog-unique-indexes.json)

Backend kiểm tra index trước khi tạo đánh giá. Môi trường thiếu index nhận `503 REVIEW_INDEX_UNAVAILABLE` khi tạo mới. Triển khai chính thức cần kiểm tra trùng theo bộ khóa, xem xét riêng nếu dữ liệu phát sinh trùng, rồi áp dụng lệnh tạo index trong một đợt triển khai được duyệt. Script trong repository chỉ cho phép tạo index trên database kiểm thử.

`reviews` là nguồn điểm duy nhất. Catalog và API đánh giá công khai nhóm review VISIBLE theo sản phẩm và số sao. Đánh giá quản trị dùng `$avg`, `$sum` và join có projection cho trang đã phân trang. Sửa nội dung, xóa mềm và kiểm duyệt dùng `_id,userId,status,updatedAt` làm điều kiện ghi. [Kết quả thực nghiệm](review-management.md)

## Aggregation và index đề xuất cho Dashboard

Dashboard đọc doanh thu từ `orders.totalAmount` theo `completedAt` với `status: COMPLETED`. Bán chạy nhóm theo `items.productId`, cộng `items.quantity` và `items.totalPrice`. Đơn trong kỳ và đơn gần đây dùng `createdAt`. Tồn thấp lấy từ từng `products.variants` của danh mục đang hoạt động. Doanh thu và số lượng bán được tính khi đọc.

| Index đề xuất trên `orders` | Mục đích |
| --- | --- |
| `ix_orders_dashboard_status_completed_at` với `{status:1,completedAt:1}` | Lọc bằng trạng thái và khoảng ngày hoàn thành trước các nhánh doanh thu và bán chạy |
| `ix_orders_dashboard_created_at_id` với `{createdAt:-1,_id:-1}` | Lọc khoảng ngày tạo và phục vụ thứ tự gần đây ổn định |

Đây là index truy vấn, tách khỏi manifest unique index nghiệp vụ. Chỉ kiểm tra trên database cô lập. [Manifest Dashboard](../database/scripts/dashboard-indexes.json) · [Pipeline và explain](dashboard-aggregation.md)

## Bản sao cho website demo

`ShoeStore_demo` dùng replica set và dbPath riêng tại cổng 27019. Bản sao ban đầu có BSON khớp dữ liệu gốc và đủ 123 document trong sáu collection. Áp dụng bảy unique index nghiệp vụ và hai index truy vấn Dashboard trên bản sao. Giai đoạn 10A.1 đồng bộ metadata sản phẩm và snapshot đơn mẫu theo seed ảnh mới, với backup, xác nhận và kiểm tra trường nghiệp vụ trước ghi. [Quy trình môi trường, backup và restore](local-development.md) · [Mapping ảnh](image-mapping.md)
