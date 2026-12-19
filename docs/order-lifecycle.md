# Quản lý đơn COD và hoàn tồn kho

## Quyền và trạng thái

```mermaid
stateDiagram-v2
    [*] --> PENDING: Checkout COD
    PENDING --> CONFIRMED: Admin
    CONFIRMED --> SHIPPING: Admin
    SHIPPING --> COMPLETED: Admin hoặc Customer sở hữu
    PENDING --> CANCELLED: Customer sở hữu hoặc Admin
    CONFIRMED --> CANCELLED: Admin
```

| Hành động | Customer | Admin |
| --- | --- | --- |
| Danh sách và chi tiết | Chỉ đơn của mình | Toàn bộ đơn |
| Chuyển tiếp | SHIPPING → COMPLETED khi xác nhận đã nhận hàng | PENDING → CONFIRMED → SHIPPING → COMPLETED |
| Hủy | Đơn PENDING của mình | Đơn PENDING hoặc CONFIRMED |
| Gửi lại lệnh hủy | Nhận đơn CANCELLED của mình | Nhận đơn CANCELLED |

Hai trạng thái kết thúc không chuyển tiếp. Lặp một yêu cầu hợp lệ tới trạng thái hiện tại trả bản ghi đang lưu. Nếu hai yêu cầu bắt đầu từ cùng phiên bản, thao tác ghi sai phiên bản trả xung đột. Riêng xác nhận hoàn thành đồng thời, bên còn lại đọc lại và trả đơn COMPLETED hiện tại, giữ nguyên completedAt và updatedAt. Customer gọi ID đơn của người khác nhận `404 NOT_FOUND` như tài nguyên không tồn tại. [Hợp đồng API](api-contract.md#quản-lý-đơn-hàng-đã-triển-khai)

## Đọc đơn và chuyển trạng thái

Danh sách lấy snapshot từ `orders`. Tìm kiếm bằng regex đã escape. Admin tra thông tin Customer hiện hành bằng `$lookup` và chỉ lấy tên, email, số điện thoại. Nếu chưa có từ khóa, join Customer sau khi đã phân trang. Pipeline đếm áp dụng phạm vi quyền, từ khóa và ngày rồi dùng `$group` theo trạng thái. Pipeline trang áp dụng thêm tab `status`, sắp xếp giảm dần theo `createdAt` và `_id`, rồi `$skip` và `$limit`. Hai pipeline có thể quan sát hai thời điểm khác nhau khi có ghi đồng thời.

Chuyển tiếp dùng `findAndModify` với `_id`, `status` và `updatedAt`. Hoàn thành ghi `completedAt` cùng mốc `updatedAt` mới đúng một lần. Customer gọi POST /api/orders/me/{id}/confirm-received từ lịch sử hoặc chi tiết đơn sau khi xác nhận hộp thoại. Cả hai giao diện tải lại đơn sau thao tác. Thao tác này giữ snapshot và tổng tiền, hoạt động trên cả Standalone. Aggregation bán chạy và doanh thu tiếp tục dựa vào COMPLETED. [MongoDB về sắp xếp](https://www.mongodb.com/docs/manual/reference/operator/aggregation/sort/)

## Hủy và hoàn tồn

1. Kiểm tra quyền, lý do, trạng thái và khả năng ghi transaction. Khi đã CANCELLED, trả trạng thái và lý do ban đầu.
2. Bắt đầu transaction bằng `MongoTransactionManager` của checkout, với read concern `snapshot`, write concern `majority` và read preference `primary`. Đọc lại đơn theo ID và theo `userId` nếu là Customer. Xác nhận lại quyền và trạng thái trong transaction.
3. Dùng conditional update đổi sang CANCELLED và ghi `cancelledAt`, `cancelReason` cùng `updatedAt`. `createdAt`, snapshot và tổng đơn COD giữ nguyên.
4. Đọc các sản phẩm liên quan qua truy vấn theo lô. Với mỗi dòng snapshot, khớp `productId`, phiên bản sản phẩm và đúng SKU trong `$elemMatch`. Lọc stock hiện tại kiểu BSON Int32 và trong khoảng `[0, 2147483647 - quantity]`, rồi `$inc` qua `variants.$.stock`. Cập nhật `products.updatedAt` cùng thao tác để Admin sửa catalog hoặc tồn kho không ghi đè kết quả từ phiên bản cũ.
5. Match đúng SKU trên cả biến thể đã ngừng bán và giữ nguyên trạng thái bán. Thiếu sản phẩm, thiếu SKU, SKU không xác định duy nhất hoặc vượt giới hạn Int32 làm hủy transaction. Đơn, tồn kho và giỏ giữ nhất quán sau rollback.

Các thao tác đều dùng session của cùng `MongoDatabaseFactory`. Việc đổi trạng thái đơn chỉ commit khi toàn bộ lượt hoàn tồn thành công. Hủy không đưa dòng sản phẩm về giỏ. Môi trường Standalone xử lý đọc đơn và chuyển tiếp bằng thao tác một document, từ chối lệnh hủy mới với `503 TRANSACTION_UNAVAILABLE`. [MongoDB về transaction](https://www.mongodb.com/docs/manual/core/transactions/) · [Thiết lập replica set Windows](mongodb-replica-set.md)

Khi có `TransientTransactionError`, bắt đầu lại tối đa năm lần thử và đọc lại trạng thái. Khi có `UnknownTransactionCommitResult`, manager chỉ retry commit trong session hiện tại, tối đa ba lần gọi. Nếu vẫn chưa rõ, backend đọc đơn trên PRIMARY với read concern `majority`. Quan sát thấy CANCELLED thì trả đơn, nếu chưa xác nhận được thì trả `503 ORDER_CANCEL_COMMIT_UNKNOWN`. Client có thể đọc lại đơn rồi gửi lại yêu cầu. Nếu thấy CANCELLED, việc hoàn tồn đã nằm trong cùng commit. [MongoDB về retry transaction](https://www.mongodb.com/docs/manual/core/transactions-in-applications/)

## Tái lập thực nghiệm

Khởi động replica set thử nghiệm ở `127.0.0.1:27018`. Từ `backend/` chạy các lệnh sau. Bộ test tạo database có hậu tố UUID và kiểm tra member, tên replica set và database trước khi seed hoặc dọn dẹp.

```powershell
.\mvnw.cmd -DskipTests compile
.\mvnw.cmd '-Dshoestore.verifyMongo=true' '-Dshoestore.verifyWrites=true' '-Dshoestore.verifyCheckout=true' '-Dshoestore.verifyOrderLifecycle=true' test
```

Các ca ghi tạo đơn bằng checkout trên biến thể test mới. Bài kiểm thử phân trang bổ sung bản ghi mẫu dùng riêng cho đọc danh sách. Bài rollback cấu hình validator trên collection products của database test để từ chối cập nhật sản phẩm thứ hai sau khi đã cập nhật đơn và hoàn tồn sản phẩm thứ nhất. Sau bài test, validator được gỡ. [HTTP integration test](../backend/src/test/java/com/shoestore/backend/OrderLifecycleHttpIntegrationTest.java)

Để tái lập Postman, trỏ `checkoutBaseUrl` tới backend chạy với replica set và database test đã seed. Chạy lần lượt Checkout, Customer Orders và Admin Orders. Group Checkout tạo fixture và token để hai group còn lại dùng chung. Guard kiểm tra `/health` trước mỗi request. [Postman collection](../postman/ShoeStore.postman_collection.json)

## Kết quả kiểm thử

Maven compile thành công và 58/58 test đạt, gồm 10 ca HTTP của module quản lý đơn trên MongoDB 8.3.11, một ca Standalone và một unit test kiểm tra toàn bộ cặp trạng thái cho hai vai trò. Regression gồm checkout COD, gửi lặp, rollback khi tạo đơn, giỏ, catalog, aggregation và xác thực.

| Tình huống trên `shoestore-rs` | Kết quả quan sát |
| --- | --- |
| Hoàn tồn đơn có nhiều sản phẩm, nhiều SKU và biến thể ngừng bán | Stock của hai sản phẩm từ `[7, 5]`, `[7, 2]` về `[9, 8]`, `[7, 6]`. Đơn lưu CANCELLED và giỏ giữ nguyên. |
| Validator từ chối sản phẩm thứ hai | API trả 500 do lỗi ghi được chủ động tạo trong test. Đơn vẫn PENDING, tồn khớp `[6, 9]` và `[3, 7]`, toàn bộ BSON của đơn và hai sản phẩm khớp trước/sau. |
| Hai request hủy cùng đơn | Hai phản hồi `200` cùng kết quả, một trạng thái CANCELLED và tồn SKU chỉ tăng từ 6 lên 8. |
| Customer hủy cạnh tranh với Admin xác nhận | Một `200`, một `409`. Lượt chạy cuối giữ CONFIRMED và tồn SKU 14 sau checkout. |
| Admin hủy cạnh tranh với Admin giao hàng | Một `200`, một `409`. Lượt chạy cuối giữ SHIPPING và tồn SKU 14 sau checkout. |
| Sửa tồn, checkout và sửa catalog cạnh tranh với hoàn tồn | Lần lượt `200/200`, `200/201`, `200/200`. Giá trị cuối theo thứ tự ghi, hai SKU còn 22 và 9. |

Trình chạy Node.js thực thi 26 request và 52 assertion từ hai group Postman mới. Tính cả group thiết lập Checkout, 46 request và 92 assertion đạt trên backend thật. Khi trỏ vào backend dùng database chính thức, guard bỏ qua cả 46 request. Đường xử lý commit chưa rõ đã được cài đặt theo nhãn MongoDB. Ca ngắt kết nối đúng lúc commit chưa được ép trong bộ test.

SHA-256 của Extended JSON chuẩn và danh sách index trên từng collection khớp trước và sau kiểm thử. Database chính thức `ShoeStore` trên cổng 27017 vẫn có đủ 123 document trong sáu collection.
