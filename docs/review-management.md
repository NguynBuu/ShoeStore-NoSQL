# Quản lý đánh giá sản phẩm

## Điều kiện và quyền

| Vai trò | Hành động |
| --- | --- |
| Guest | Đọc đánh giá VISIBLE của sản phẩm và danh mục đang hoạt động |
| Customer | Đọc điều kiện, tạo đánh giá cho sản phẩm trong đơn COMPLETED của mình, sửa và xóa mềm đánh giá của mình |
| Admin | Xem danh sách và kiểm duyệt VISIBLE ↔ HIDDEN |

Backend lấy chủ đánh giá từ JWT. Tạo đánh giá kiểm tra ID sản phẩm, ID đơn, quyền sở hữu, trạng thái COMPLETED và sự có mặt của productId trong snapshot đơn. Nhiều SKU cùng sản phẩm vẫn tính một đánh giá. Hai đơn hoàn thành khác nhau cho phép hai đánh giá riêng. Tồn kho sau khi mua không ảnh hưởng quyền đánh giá. `rating` phải là token số nguyên JSON từ 1 đến 5. `comment` giới hạn 500 ký tự trước khi cắt khoảng trắng và cần ít nhất 10 ký tự sau khi cắt, theo form frontend demo. Khoảng trắng bên trong nội dung được giữ nguyên. [Hợp đồng REST](api-contract.md#đánh-giá-đã-triển-khai)

## Dữ liệu, khóa và ghi đồng thời

```mermaid
flowchart LR
    R["reviews"] -->|"userId"| U["users._id"]
    R -->|"productId"| P["products._id"]
    R -->|"orderId"| O["orders._id"]
    O -->|"Kiểm tra snapshot"| I["orders.items.productId"]
```

Review giữ đúng BSON đã thiết kế. `_id` và ba khóa tham chiếu là ObjectId, điểm là Int32, trạng thái là String, hai thời điểm là Date. Tạo thành công ghi VISIBLE. Unique index `uq_reviews_user_product_order` bảo vệ bộ `{userId: 1, productId: 1, orderId: 1}` kể cả sau khi review chuyển sang DELETED. Preflight tra cứu bộ khóa để trả lỗi sớm và MongoDB chặn ghi trùng giữa các request cạnh tranh. Backend ánh xạ `DuplicateKeyException` thành `409 REVIEW_ALREADY_EXISTS`. [MongoDB về unique index](https://www.mongodb.com/docs/manual/core/index-unique/)

Ứng dụng kiểm tra key pattern và thuộc tính unique, không partial hay sparse, trước khi chèn đánh giá mới. Môi trường chưa có index nhận `503 REVIEW_INDEX_UNAVAILABLE` cho tạo mới. Đọc, sửa và kiểm duyệt review hiện có tiếp tục hoạt động. Khi triển khai chính thức, kiểm tra trước ba kiểu ObjectId và bộ khóa trùng trên dữ liệu thực, sau đó tạo index theo manifest trong lần triển khai đã được chấp thuận. Application không tự áp dụng index lên `ShoeStore`. [Manifest](../database/scripts/catalog-unique-indexes.json)

Trong đợt áp dụng index đã được chấp thuận, dùng lệnh sau sau khi xác nhận database đích và chạy kiểm tra dữ liệu. Xác minh lại tên, key pattern và thuộc tính `unique` qua `db.reviews.getIndexes()` trước khi mở tạo đánh giá.

```javascript
db.reviews.createIndex(
  { userId: 1, productId: 1, orderId: 1 },
  { name: "uq_reviews_user_product_order", unique: true }
);
```

Sửa, xóa mềm và kiểm duyệt đều so khớp `_id,userId,status,updatedAt` rồi `$set` đúng các trường được phép. `updatedAt` tiến tối thiểu 1 mili giây khi ghi. Sửa nội dung giữ nguyên HIDDEN, Admin chỉ thay trạng thái giữa VISIBLE và HIDDEN. Gửi lại thao tác kiểm duyệt đã áp dụng trả trạng thái hiện tại. Xóa đặt DELETED, trả 204 lần đầu và khi gửi lại. Sửa hoặc kiểm duyệt DELETED trả 409. Khi điều kiện ghi không còn khớp, sửa và kiểm duyệt trả `409 REVIEW_CHANGED` để client đọc lại. Xóa có tối đa ba lần đối chiếu lại và trả 204 nếu đã DELETED. Các thao tác ghi review chỉ cần atomic update trên một document. [MongoDB về ghi nguyên tử](https://www.mongodb.com/docs/manual/core/write-operations-atomicity/)

## Đọc, phân trang và rating summary

- Trang công khai kiểm tra sản phẩm và danh mục theo catalog, lọc VISIBLE và dùng `$sort`, `$skip`, `$limit` trước khi join tên tác giả. Bộ điểm dùng cùng `CatalogQueries.ratings` với catalog, nhóm theo productId và số sao, dùng `$sum` cho phân phối, rồi tính trung bình làm tròn một chữ số. Rating filter và trang chỉ ảnh hưởng danh sách. Sản phẩm chưa có review VISIBLE trả trung bình và count bằng 0, đủ năm mức sao bằng 0.
- Trang Admin lọc sản phẩm, rating, ngày, trạng thái và tìm chuỗi literal trong nội dung. Khoảng ngày cùng múi giờ `Asia/Ho_Chi_Minh` với quản lý đơn. Thống kê nhóm theo trạng thái trước khi áp dụng tab trạng thái, dùng `$sum` để đếm và `$avg` của nhóm VISIBLE để hiện điểm. Phép join trên trang chỉ lấy tên tác giả, tên và ảnh sản phẩm, mã đơn. Trang công khai không chứa thông tin liên hệ hoặc ID chủ sở hữu và ID đơn.
- Context Customer lấy các đơn COMPLETED có productId và review tương ứng. Review DELETED vẫn xuất hiện dưới dạng trạng thái trong điều kiện đánh giá, nên đơn đó không quay lại danh sách đủ điều kiện. Chi tiết đơn Customer truy vấn review theo lô, trả map `reviews` theo productId, mỗi mục có `reviewId,status,rating,canReview`. Snapshot đơn giữ nguyên. Luồng bán chạy tiếp tục chỉ cộng số lượng từ đơn COMPLETED.

Các nhóm đọc được phân trang và tính thống kê bằng truy vấn riêng. Khi có ghi đồng thời, trang và bộ đếm có thể được đọc ở hai thời điểm khác nhau. [Hợp đồng API](api-contract.md#đánh-giá-đã-triển-khai)

## Tái lập kiểm thử

Khởi động replica set riêng cho regression checkout và vòng đời đơn. Test review dùng database `ShoeStore_test_<UUID>` riêng trên MongoDB Standalone, cài index từ manifest vào database thử nghiệm. Từ `backend/` chạy:

```powershell
.\mvnw.cmd -DskipTests compile
.\mvnw.cmd '-Dshoestore.verifyMongo=true' '-Dshoestore.verifyWrites=true' '-Dshoestore.verifyCheckout=true' '-Dshoestore.verifyOrderLifecycle=true' '-Dshoestore.verifyReviews=true' test
```

Maven compile thành công và 69/69 test đạt. Chín integration test mới chạy qua HTTP với MongoDB thật, hai unit test kiểm tra quy tắc bình luận. Lượt hồi quy có checkout COD, idempotency, quản lý đơn và hoàn tồn trên replica set riêng. [Kiểm thử HTTP đánh giá](../backend/src/test/java/com/shoestore/backend/ReviewHttpIntegrationTest.java)

| Thao tác | Trung bình VISIBLE | Số đánh giá |
| --- | ---: | ---: |
| Tạo review 5, 4 và 3 sao | 4,0 | 3 |
| Ẩn review 3 sao | 4,5 | 2 |
| Xóa mềm review 4 sao | 5,0 | 1 |
| Khôi phục review 3 sao | 4,0 | 2 |
| Sửa review 5 sao thành 1 sao | 2,0 | 2 |

Điểm và count đồng nhất ở danh sách sản phẩm, chi tiết, trang chủ và các danh sách nổi bật, mới, bán chạy. Lượng bán giữ theo các đơn COMPLETED. Hai POST cạnh tranh trả `201` và `409` với đúng một document được lưu. Chèn trùng trực tiếp qua MongoDB, dùng ObjectId mới và trạng thái DELETED, trả mã `11000`. Ca sửa và ẩn đồng thời quan sát thấy sửa trả `200`, kiểm duyệt trả `409 REVIEW_CHANGED` và lưu nguyên kết quả sửa đã thắng. Khi gỡ riêng index kiểm thử, tạo mới trả `503` trước khi ghi và truy vấn công khai vẫn trả kết quả.

Trong Postman, giữ `baseUrl` cho đọc chính thức và `checkoutBaseUrl` cho backend kết nối replica test đã seed và cài index. Chạy theo thứ tự Checkout, Customer Orders, Admin Orders, Public Reviews, Customer Reviews, Admin Reviews. Các nhóm đầu tạo Customer, sản phẩm và một đơn COMPLETED. Nhóm Public Reviews có một GET chỉ đọc qua `baseUrl`; các request dùng fixture luôn chạy guard `/health`. [Postman collection](../postman/ShoeStore.postman_collection.json)

Trình chạy Node.js đã thực thi 25 request và 50 assertion của ba nhóm đánh giá. Tính cả các nhóm thiết lập fixture, 71 request và 142 assertion đều đạt qua backend thật. Guard bỏ qua cả 70 request dành cho kiểm thử khi đích là database chính thức. GET công khai chỉ đọc trên database chính thức trả 200.

SHA-256 của Extended JSON chuẩn và danh sách index trên từng collection khớp trước và sau kiểm thử. Database chính thức `ShoeStore` tại cổng 27017 vẫn có 123 document trong sáu collection.
