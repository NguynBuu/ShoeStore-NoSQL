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

DTO danh mục, sản phẩm và biến thể trả ObjectId dạng chuỗi hex, Instant dạng ISO 8601 UTC và ánh xạ Boolean sang `ACTIVE/INACTIVE`. DTO tài khoản trong tương lai dùng `ACTIVE/LOCKED` và loại hash khỏi response. Xem [đối chiếu 48 ảnh seed](image-mapping.md).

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

`database/scripts/catalog-unique-indexes.json` khai báo ba unique index đã được kiểm chứng trên database kiểm thử.

| Collection | Index | Quy tắc |
| --- | --- | --- |
| `users` | `uq_users_email` | `email`, collation `en` strength 2 |
| `products` | `uq_products_variant_sku` | Multikey trên `variants.sku`, collation `en` strength 2 |
| `categories` | `uq_categories_name` | `name`, collation `en` strength 1. Service chuẩn hóa khoảng trắng trước khi lưu |

Unique multikey chặn khóa trùng giữa các sản phẩm. Service kiểm tra SKU trùng trong mảng của chính một sản phẩm. Với tên danh mục và email, script kiểm tra dữ liệu sau chuẩn hóa trước khi tạo index. Index chính thức chưa được áp dụng. [MongoDB Unique Multikey Indexes](https://www.mongodb.com/docs/manual/core/indexes/index-types/index-multikey/#unique-multikey-indexes)

Sau giai đoạn 04, SHA-256 trước và sau của BSON đã sắp theo `_id` khớp cho sáu collection trong `ShoeStore`. MongoDB chính thức vẫn có 123 document và chưa có ba index kiểm thử trên.

`create-test-indexes.js` chỉ nhận database `ShoeStore_test` hoặc `ShoeStore_test_<UUID>` theo mẫu trong script. Sau khi đã sao chép seed vào database test, có thể dùng lệnh sau từ thư mục gốc.

```powershell
mongosh 'mongodb://localhost:27017/ShoeStore_test' database/scripts/create-test-indexes.js
```

Trong giai đoạn sau, thử unique index trên database kiểm thử cho email chuẩn hóa, `carts.userId`, `orders.orderCode` và bộ `reviews(userId, productId, orderId)`. Kiểm tra trùng SKU và cặp size–màu bên trong một mảng biến thể ở Service. Khi triển khai checkout hoặc hủy đơn, cần kiểm thử cập nhật nhiều document và điều kiện tồn kho trong môi trường MongoDB hỗ trợ transaction. Aggregation doanh thu lọc COMPLETED theo `completedAt`.
