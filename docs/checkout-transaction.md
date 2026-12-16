# Checkout COD trên MongoDB

`POST /api/orders` đặt toàn bộ giỏ của Customer hiện tại. Trước khi mở transaction, backend kiểm tra replica set có PRIMARY và các unique index của giỏ, mã đơn và khóa gửi lặp. Backend mặc định vẫn dùng Standalone và chỉ từ chối checkout với `503 TRANSACTION_UNAVAILABLE`. [Khởi động replica set](mongodb-replica-set.md) · [Hợp đồng API](api-contract.md#checkout-cod-đã-triển-khai)

## Luồng ghi

1. Chuẩn hóa phần xác nhận, địa chỉ, điện thoại và SKU để tạo fingerprint. Kiểm tra trùng cặp `productId` và `sku` trước khi mở transaction.
2. `TransactionTemplate` dùng `MongoTransactionManager` với read concern `snapshot`, write concern `majority` và read preference `primary`. Repository và `MongoTemplate` dùng chung `MongoDatabaseFactory`, nên toàn bộ đọc và ghi trong callback đi qua cùng session.
3. Tra cứu `orders` theo `{userId, idempotencyKey}` trước khi đọc giỏ. Cùng fingerprint trả đơn đã lưu. Khác fingerprint trả `409 IDEMPOTENCY_CONFLICT`.
4. Đối chiếu toàn bộ số dòng, khóa và số lượng trong giỏ. Đọc sản phẩm và danh mục theo lô với `$in`, kiểm tra trạng thái, danh mục, biến thể và tồn. So sánh đơn giá MongoDB với đơn giá khách xác nhận. Lấy chính giá MongoDB để tính thành tiền Int64 có kiểm tra tràn.
5. Tạo snapshot đơn COD, PENDING. Mã đơn dùng tiền tố `ORD` như seed, theo sau là 24 ký tự hexadecimal viết hoa của ObjectId mới. ObjectId và unique index bảo vệ tính duy nhất khi ghi đồng thời.
6. Trừ tồn từng biến thể với `$elemMatch` gồm SKU, trạng thái active và `stock: {$gte: quantity}`, rồi `$inc` qua `variants.$.stock`. Query còn kiểm tra trạng thái, giá và `updatedAt` của sản phẩm. `$set` cập nhật `products.updatedAt` để tương thích với luồng sửa sản phẩm và tồn kho ở Admin. Mỗi lần ghi phải sửa đúng một document.
7. Làm trống giỏ bằng `$set` nếu khớp `_id`, `userId`, `updatedAt` và mảng `items` đã xác nhận. Cập nhật `updatedAt` tối thiểu tiến thêm 1 mili giây so với giá trị cũ. Cơ chế này dùng chung quy tắc với API giỏ.
8. Chèn đơn rồi commit. Bất kỳ bước nào thất bại sẽ abort cùng transaction. Response chỉ được gửi sau khi transaction trả kết quả.

Snapshot đơn chứa tên, ảnh, size, màu, giá, số lượng và thành tiền tại thời điểm mua. Địa chỉ trong đơn được giữ từ lần checkout. Tồn kho và giỏ là document được ghi trong transaction, vì vậy cập nhật cạnh tranh có thể gây write conflict. Danh mục chỉ được đọc theo snapshot và có thể bị ẩn sau thời điểm snapshot của checkout. [Spring Data MongoDB về session](https://docs.spring.io/spring-data/mongodb/reference/mongodb/client-session-transactions.html)

## Retry và yêu cầu gửi lặp

Fingerprint SHA-256 băm địa chỉ và toàn bộ dòng xác nhận đã chuẩn hóa. Dòng được sắp theo ObjectId và SKU, các trường được ghi theo thứ tự cố định. Backend chuẩn hóa điện thoại Việt Nam về dạng đầu `0`, khoảng trắng và Unicode NFC trong địa chỉ, cùng SKU theo quy tắc catalog. Nội dung nghiệp vụ đổi thì fingerprint đổi. Hai Customer dùng cùng khóa vẫn có đơn riêng do index giới hạn theo `userId`. Sau checkout, quản lý trạng thái và hủy dùng ID của đơn, kiểm tra phiên bản riêng và dùng chung transaction manager. [Quản lý đơn và hoàn tồn](order-lifecycle.md)

- `TransientTransactionError` cho phép chạy lại từ đầu, tối đa 5 lần thử. Mỗi lần bắt đầu bằng tra cứu đơn theo khóa và xác nhận lại giỏ, giá, tồn kho. Lỗi nghiệp vụ trả trực tiếp.
- `UnknownTransactionCommitResult` chỉ retry commit trên cùng transaction, tối đa 3 lần gọi commit ở tầng ứng dụng. Nếu kết quả vẫn chưa rõ, backend đọc đơn bằng primary và majority bên ngoài transaction. Nếu chưa xác định được kết quả, trả `503 CHECKOUT_COMMIT_UNKNOWN` để client gửi lại cùng khóa và nội dung.
- `DuplicateKeyException` được đối chiếu bằng thao tác đọc majority sau khi transaction thất bại. Nếu tìm thấy đơn của khóa, áp dụng quy tắc replay. Nếu chưa thấy, thử lại trong giới hạn với ObjectId và mã đơn mới. Ràng buộc unique vẫn áp dụng ở lần ghi kế tiếp.
- Replay trả `200` từ snapshot đã lưu, kể cả khi giỏ đã rỗng hoặc đã có dòng mới. Gửi lại cùng khóa sau một lần thất bại đã rollback có thể tạo đơn. Khi hết số lần thử sau lỗi tạm thời, backend trả `503 TRANSACTION_RETRY_REQUIRED`. [Hướng dẫn retry của MongoDB](https://www.mongodb.com/docs/manual/core/transactions-in-applications/)

## Thực nghiệm trên replica set

Chạy từ `backend/` sau khi replica set đã là PRIMARY.

```powershell
.\mvnw.cmd -DskipTests compile
.\mvnw.cmd '-Dshoestore.verifyMongo=true' '-Dshoestore.verifyWrites=true' '-Dshoestore.verifyCheckout=true' test
```

Maven compile thành công và 46/46 test đạt, không có test bị bỏ qua. Chín test checkout chạy qua HTTP thật trên replica set. Hai test chuẩn hóa fingerprint chạy độc lập, và bộ hồi quy có ca xác nhận Standalone từ chối checkout trong khi health, hồ sơ và giỏ vẫn có thể đọc.

| Ca kiểm thử | Kết quả quan sát |
| --- | --- |
| Đơn COD 3 dòng, gồm 2 SKU cùng sản phẩm | `201`, tổng 645.000 VNĐ, tồn sau checkout `[7, 7]` và `[2, 6]`, giỏ rỗng. Snapshot BSON giữ nguyên khi đổi tên, giá và thông tin Customer. |
| Rollback sau khi MongoDB từ chối chèn đơn | Validator của collection riêng từ chối lệnh insert sau các lệnh cập nhật tồn và giỏ. Số đơn mới bằng 0, tồn khớp `[8, 7]` và `[6, 5]`, hai dòng giỏ và toàn bộ BSON liên quan giữ nguyên. Gỡ validator rồi dùng lại khóa tạo đúng một đơn. |
| Hai Customer mua cùng SKU còn 3, mỗi khách mua 2 | `201` và `409 INSUFFICIENT_STOCK`. Còn 1, giỏ của khách thất bại giữ 2. |
| Hai request cùng Customer và cùng khóa | `201` và `200`, cùng đơn. Tồn chỉ giảm một lần. Gửi khác nội dung nhận `409 IDEMPOTENCY_CONFLICT`. |
| Hai khóa khác nhau trên một phiên bản giỏ | `201` và `409`. MongoDB lưu một đơn. |
| Thêm dòng giỏ đồng thời với checkout | Lượt kiểm chứng trả checkout `409 CART_CHANGED` và thêm giỏ `200`. Giỏ giữ đủ hai dòng. Test cũng kiểm tra nhánh checkout commit trước khi thêm dòng. |
| Unique index | Bỏ index ghép làm API trả `503` trước khi ghi. Chèn trùng mã đơn hoặc cặp chủ sở hữu và khóa nhận mã MongoDB `11000`. |

Ca rollback được tạo bằng validator MongoDB trong integration test. Đường retry commit không rõ kết quả được triển khai theo nhãn driver. Bộ test hiện tại tạo write conflict và lỗi validator thật. Ca ngắt mạng đúng lúc commit chưa được kiểm thử. [Kiểm thử HTTP](../backend/src/test/java/com/shoestore/backend/CheckoutHttpIntegrationTest.java)

Nhóm Checkout trong collection đã chạy 20 request và 40 assertion qua backend thật bằng trình chạy Node.js. Guard đã bỏ qua cả 20 request khi trỏ vào backend dùng database chính thức. SHA-256 của Extended JSON chuẩn và danh sách index khớp trước và sau trên cả sáu collection chính thức với 123 document. [Postman collection](../postman/ShoeStore.postman_collection.json) · [Script kiểm chứng](mongodb-replica-set.md#kiểm-tra-và-dừng)
