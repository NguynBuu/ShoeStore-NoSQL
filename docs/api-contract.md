# Hợp đồng REST API

Base URL local là `http://localhost:8080/api`. Các đường dẫn trong bảng tương đối với base URL này. Health check, catalog công khai, xác thực, hồ sơ, quản lý khách hàng và quản trị catalog đã triển khai. Các mục giỏ hàng, đơn hàng, đánh giá và báo cáo mô tả hợp đồng dự kiến.

## Health check

`GET /health` là endpoint công khai, không có request body. Backend gửi lệnh `ping` tới MongoDB trong database được cấu hình.

| HTTP | Response |
| --- | --- |
| 200 | `{"status":"UP","database":"ShoeStore","mongodb":"CONNECTED"}` |
| 503 | `{"status":"DOWN","database":"ShoeStore","mongodb":"DISCONNECTED","message":"Không thể kết nối MongoDB."}` |

Đã xác minh HTTP 200 trên cổng 8080 với MongoDB local ở cổng 27017. Đã xác minh HTTP 503 qua tiến trình Spring Boot riêng dùng URI trỏ đến một cổng thử nghiệm không có MongoDB. Dịch vụ MongoDB local tiếp tục chạy trong cả hai lần kiểm tra.

## Quy ước

- `A` là mọi người, gồm Guest. `U` gồm Customer và Admin có Bearer token hợp lệ. `C` là Customer và `M` là Admin. Backend lấy `userId` từ `sub` đã xác minh và kiểm tra vai trò, trạng thái, phiên bản tài khoản trong MongoDB. CORS cho phép origin `http://localhost:5173`.
- ID trả dưới tên `_id` là chuỗi hex 24 ký tự. Tham số `{id}` là chuỗi tương ứng. Ngày là ISO 8601 UTC, trường ngày tùy chọn trong đơn trả `null` khi vắng. Tiền tính bằng VNĐ nguyên. Size chấp nhận số thập phân.
- DTO trạng thái cho UI dùng `ACTIVE/LOCKED` với user và `ACTIVE/INACTIVE` với danh mục, sản phẩm, biến thể. Adapter backend ánh xạ Boolean lưu trữ. Các thao tác ngừng bán dùng `INACTIVE` trong dự thảo này. Trạng thái đơn và đánh giá dùng các enum trong [thiết kế database](database-design.md).
- Danh sách phân trang dùng `page` bắt đầu từ 1 và `size` mặc định 10, tối đa 100. Response `Page` có `content`, `page`, `size`, `totalElements`, `totalPages`. Trang vượt kết quả giữ nguyên số trang yêu cầu và trả `content: []`. Khi không có kết quả, `totalPages` là 0.
- GET, PUT và PATCH thường trả 200. POST tạo tài nguyên trả 201 và đăng nhập trả 200. Đổi mật khẩu thành công trả 204. Lỗi có dạng `{"code":"VALIDATION_ERROR","message":"Dữ liệu không hợp lệ","fieldErrors":{"email":"Email không hợp lệ"}}`, trong đó `fieldErrors` có thể vắng.

| HTTP | Mã lỗi ví dụ | Trường hợp |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | Sai field, ID, enum, số lượng, điểm hoặc độ dài |
| 401 | `UNAUTHORIZED`, `INVALID_CREDENTIALS` | Thiếu Bearer token, JWT không còn hợp lệ hoặc thông tin đăng nhập sai |
| 403 | `FORBIDDEN` | Tài khoản có JWT hợp lệ nhưng thiếu quyền truy cập |
| 404 | `NOT_FOUND` | Không tìm thấy tài nguyên thuộc phạm vi được phép xem |
| 409 | `DUPLICATE_EMAIL`, `DUPLICATE_VALUE`, `DUPLICATE_NAME`, `DUPLICATE_SKU`, `SKU_IN_USE`, `STOCK_CHANGED`, `ACCOUNT_CHANGED`, `PRODUCT_CHANGED` | Trùng hoặc xung đột dữ liệu |
| 500 | `INTERNAL_ERROR` | Lỗi máy chủ |
| 503 | `DATABASE_UNAVAILABLE` | MongoDB không khả dụng khi xử lý yêu cầu danh mục hoặc sản phẩm |

## Tài khoản đã triển khai

DTO `PublicUser` gồm `_id, fullName, email, phone, role, status, createdAt, updatedAt`.

| Method và endpoint | Quyền | Request | Response |
| --- | --- | --- | --- |
| POST `/auth/register` | A | `{fullName,email,phone,password}` | PublicUser vai trò CUSTOMER |
| POST `/auth/login` | A | `{email,password}` | HTTP 200, `{accessToken,tokenType:"Bearer",expiresIn,user}` |
| GET `/users/me` | U | Phiên hiện tại | PublicUser |
| PUT `/users/me` | U | `{fullName,phone}` | PublicUser. Header `Authorization` chứa JWT thay thế |
| PUT `/users/me/password` | U | `{currentPassword,newPassword,confirmPassword?}` | HTTP 204. Đăng nhập lại để lấy JWT mới |
| GET `/admin/users` | M | `q,status,page,size` | `{page,summary}`. Dòng Customer có `orderCount,totalSpent`, summary có `total,active,locked` |
| GET `/admin/users/{id}` | M | ID của Customer | `{user,orders,stats}`, tối đa 10 đơn gần nhất |
| PATCH `/admin/users/{id}/status` | M | `{status:"ACTIVE"|"LOCKED"}` | PublicUser của Customer |

Đăng ký chuẩn hóa email, tạo vai trò CUSTOMER, mặc định ACTIVE và trả HTTP 201. Mật khẩu mới tối thiểu 8 ký tự, tối đa 72 byte UTF-8. Email và mật khẩu sai, email vắng mặt và tài khoản khóa cùng trả 401 `INVALID_CREDENTIALS`. Hồ sơ chỉ nhận họ tên và số điện thoại. Xóa token khỏi phía client để đăng xuất. Chính sách hiệu lực token và biến môi trường nằm trong [thiết kế bảo mật](security-design.md).

```http
POST /api/auth/login
Content-Type: application/json

{"email":"{{customerEmail}}","password":"{{customerPassword}}"}
```

HTTP 200 trả các trường dưới đây, với `user` theo cấu trúc `PublicUser` ở trên.

```text
accessToken = <JWT>
tokenType   = Bearer
expiresIn   = 3600
user        = <PublicUser>
```

## Danh mục và sản phẩm đã triển khai

`CategoryResponse` gồm `_id,name,description,status,createdAt,productCount,cover`. `ProductCardResponse` gồm `_id,categoryId,categoryName,name,brand,gender,price,image,status,createdAt,rating,reviewCount,sold,totalStock,inStock,lowStock,colors,sizes`. Chi tiết dùng `{product,category,rating,sold}`. `product` chứa `_id,categoryId,categoryName,name,brand,description,gender,price,attributes,images,variants,status,createdAt,updatedAt`. `rating` chứa `average,count,distribution`.

| Method và endpoint | Quyền | Request | Response |
| --- | --- | --- | --- |
| GET `/home` | A | — | `categories,newArrivals,featured,bestSellers`, tối đa 4 sản phẩm mỗi danh sách |
| GET `/categories`, `/categories/{id}` | A | ID khi xem chi tiết | Danh sách hoặc Category công khai kèm số sản phẩm và ảnh đại diện nếu có |
| GET `/products` | A | `q,categoryId,categories,brands,genders,sizes,colors,minPrice,maxPrice,inStock,sort,page,size`. Sort gồm newest, price-asc, price-desc | Page thẻ sản phẩm |
| GET `/products/filter-options`, `/products/facets` | A | `categoryId` tùy chọn | `categories,brands,genders,sizes,colors,minPrice,maxPrice`, với `brands` chứa `{name,count}` |
| GET `/products/{id}`, `/products/{id}/related` | A | ID, `limit` tùy chọn cho related | Chi tiết sản phẩm hoặc danh sách thẻ liên quan theo danh mục rồi đến giới tính |
| GET `/products/new-arrivals` | A | `limit` tùy chọn | Danh sách thẻ theo ngày tạo giảm dần |
| GET `/products/featured` | A | `limit` tùy chọn | Sản phẩm còn hàng có đánh giá VISIBLE. Xếp theo trung bình, số đánh giá rồi ID |
| GET `/products/best-sellers` | A | `limit` tùy chọn | Sản phẩm có lượng bán dương trong đơn COMPLETED. Xếp theo lượng bán rồi ID |

Các danh sách công khai chỉ chứa sản phẩm và danh mục hoạt động. `q` tìm theo tên, thương hiệu hoặc tên danh mục, không phân biệt hoa thường và tối đa 100 ký tự. Bộ lọc nhiều giá trị dùng tên query parameter lặp. `minPrice` và `maxPrice` là số nguyên không âm. `sizes` nhận số trong khoảng EU 35–46. `inStock=true` yêu cầu tồn kho dương trên cùng biến thể hoạt động khớp size và màu. `limit` mặc định 4, tối đa 24. ID sai định dạng trả 400. ID hợp lệ của tài nguyên vắng hoặc bị ẩn trả 404 ở endpoint chi tiết.

```http
GET /api/products?brands=Nike&brands=Asics&sizes=39&inStock=true&sort=price-asc&page=1&size=5
```

Với `GET /api/products?q=KhongCoSanPhamMau&size=5`, response rỗng giữ nguyên cấu trúc phân trang.

```json
{"content":[],"page":1,"size":5,"totalElements":0,"totalPages":0}
```

Chi tiết giữ biến thể hết hàng và trạng thái từng biến thể để UI có thể vô hiệu hóa lựa chọn phù hợp. Thẻ sản phẩm cộng tồn kho của biến thể ACTIVE, đánh dấu `lowStock` khi tổng từ 1 đến 10 theo thẻ demo. Chỉ VISIBLE được tính điểm và số lượng, điểm hiển thị làm tròn một chữ số thập phân. Đánh giá và lượng bán mặc định bằng 0 khi thiếu dữ liệu tương ứng. Bộ lọc trả giá tối thiểu và tối đa bằng `null` nếu phạm vi trống. Xem quy tắc ảnh tại [đối chiếu ảnh](image-mapping.md).

## Danh mục, sản phẩm và tồn kho dành cho Admin

Các đường dẫn sau đã triển khai và yêu cầu `ROLE_ADMIN`. `ProductRequest` gồm `categoryId,name,brand,description,gender,price,attributes,images,variants,status`, mỗi biến thể có `sku,size,color,stock,status`. Danh mục có tên chuẩn hóa tối đa 60 ký tự, mô tả tùy chọn và mặc định ACTIVE khi tạo. Sản phẩm yêu cầu tên, thương hiệu, danh mục tồn tại, giá nguyên dương và ít nhất một biến thể. Sản phẩm ACTIVE cần ít nhất một biến thể ACTIVE. SKU chuẩn hóa không được trùng. Cặp size–màu duy nhất trong sản phẩm. Ảnh nhận `/images/...` hoặc URL HTTP(S).

| Method và endpoint | Quyền | Request | Response |
| --- | --- | --- | --- |
| GET `/admin/categories` | M | `q,status,page,size` | Page Category kèm số sản phẩm |
| POST `/admin/categories`, PUT `/admin/categories/{id}` | M | `{name,description,status}` | Category |
| PATCH `/admin/categories/{id}/status` | M | `{status}` | Category |
| GET `/admin/products`, `/admin/products/{id}` | M | `q,categoryId,brand,status,page,size` hoặc ID | Page Product hoặc Product chi tiết |
| POST `/admin/products`, PUT `/admin/products/{id}` | M | ProductRequest | Product |
| PATCH `/admin/products/{id}/status` | M | `{status}` | Product |
| GET `/admin/inventory` | M | `q,status,availability,categoryId,productId,page,size` | Page dòng biến thể kèm thông tin sản phẩm. Bộ đếm theo nhóm tồn và tổng số lượng dành cho tích hợp Admin |
| PATCH `/admin/products/{id}/variants/{sku}/stock` | M | `{stock,expectedStock}` | Biến thể đã cập nhật. Trạng thái biến thể được quản lý trong thao tác cập nhật sản phẩm |

Cập nhật sản phẩm giữ tồn kho của SKU hiện có. Tồn kho âm trả lỗi validation. Tồn kho đã thay đổi so với `expectedStock` trả xung đột `STOCK_CHANGED`. `availability` dùng `OUT_OF_STOCK` (0), `LOW_STOCK` (1–5) và `IN_STOCK` (trên 5). Trạng thái kinh doanh của biến thể là tiêu chí riêng. Ẩn danh mục chỉ sửa trạng thái danh mục.

```http
PATCH /api/admin/products/{{testProductId}}/variants/{{testSku}}/stock
Authorization: Bearer {{testAdminToken}}
Content-Type: application/json

{"expectedStock":4,"stock":8}
```

Nếu tồn kho đã đổi, HTTP 409 trả JSON sau.

```json
{"code":"STOCK_CHANGED","message":"Tồn kho hoặc sản phẩm vừa thay đổi. Vui lòng tải lại."}
```

## Kiểm thử giai đoạn 03

- Maven compile thành công và 15 test đạt, gồm 11 unit test với mock, 3 test tích hợp chỉ đọc và 1 test khởi tạo context. Các thao tác ghi và điều kiện cập nhật tồn kho được kiểm tra bằng mock. Kiểm thử cạnh tranh cập nhật trên MongoDB thật dành cho database cô lập ở giai đoạn 04.
- Chạy Spring Boot ở cổng 8080 và kiểm tra 69 GET, gồm 23 request và assertion trong Postman Collection. Đối chiếu bộ lọc, rating và lượng bán với seed. Ca Converse Chuck Taylor size 41 và màu Kem loại sản phẩm vì size và màu nằm ở hai biến thể khác nhau. Biến thể hết hàng chỉ khớp khi bộ lọc còn hàng tắt. Biến thể ngừng bán bị loại khỏi bộ lọc.
- Để chạy lại HTTP, khởi động backend bằng `.\mvnw.cmd spring-boot:run` trong `backend/`, sau đó import [collection](../postman/ShoeStore.postman_collection.json) và [môi trường local](../postman/ShoeStore.postman_environment.json).

## Giỏ hàng và đơn COD

`CartView` gồm các dòng `productId,sku,quantity,name,image,size,color,price,stock,totalPrice,issue` và tổng tiền ước tính. Giỏ khách vãng lai có thể ở trình duyệt và hợp nhất khi đăng nhập bằng các thao tác giỏ Customer. `Order` gồm mã, trạng thái, phương thức COD, các dòng snapshot, địa chỉ nhận, tổng tiền và mốc thời gian theo cấu trúc orders. DTO Admin có thể kèm thông tin Customer.

| Method và endpoint | Quyền | Request | Response |
| --- | --- | --- | --- |
| GET `/cart` | C | — | CartView |
| POST `/cart/items` | C | `{productId,sku,quantity}` | CartView, gộp cùng cặp productId và SKU |
| PUT `/cart/items/{productId}/{sku}` | C | `{quantity}` | CartView |
| DELETE `/cart/items/{productId}/{sku}` | C | ID và SKU | 204 |
| POST `/orders` | C | Header `Idempotency-Key`, body `{shippingAddress,expectedItems:[{productId,sku,quantity,unitPrice}]}` | Order PENDING. Gửi lại cùng khóa và cùng request trả đơn đã tạo |
| GET `/orders/me`, `/orders/me/{id}` | C | `q,status,page,size` hoặc ID | Page Order và bộ đếm trạng thái, hoặc chi tiết đơn của chính mình kèm thông tin đánh giá |
| POST `/orders/me/{id}/cancel` | C | `{reason}`, áp dụng cho đơn PENDING của mình | Order CANCELLED |
| GET `/admin/orders`, `/admin/orders/{id}` | M | `q,status,from,to,page,size` hoặc ID | Page Order và bộ đếm, hoặc chi tiết Order |
| PATCH `/admin/orders/{id}/status` | M | `{status,reason?}`, lý do bắt buộc khi hủy | Order sau chuyển trạng thái |

Máy chủ kiểm tra giá hiện hành, tồn kho và phí giao trước khi tạo đơn. Phạm vi khóa gửi lặp gắn với Customer. Yêu cầu với cùng khóa nhưng nội dung khác trả 409. Bước ghi đơn, thay đổi giỏ và trừ/hoàn tồn cần nhất quán khi có yêu cầu đồng thời.

## Đánh giá và báo cáo

`Review` gồm ID, sản phẩm, đơn, điểm, bình luận, trạng thái và mốc thời gian theo quyền truy cập. DTO công khai kèm tên hiển thị của tác giả. `RatingSummary` gồm `average,count,distribution` của các đánh giá VISIBLE.

| Method và endpoint | Quyền | Request | Response |
| --- | --- | --- | --- |
| GET `/products/{id}/reviews` | A | `rating,page,size` | Page Review VISIBLE và RatingSummary |
| GET `/products/{id}/reviews/me` | C | ID sản phẩm | Đơn đủ điều kiện đánh giá và đánh giá hiện có của mình |
| POST `/reviews` | C | `{productId,orderId,rating,comment}` | Review đã tạo |
| PUT `/reviews/{id}`, DELETE `/reviews/{id}` | C | `{rating,comment}` khi sửa, chỉ tác giả | Review hoặc 204 khi xóa mềm |
| GET `/admin/reviews` | M | `productId,rating,status,from,to,page,size` | Page Review và thống kê trạng thái |
| PATCH `/admin/reviews/{id}/status` | M | `{status}` với VISIBLE hoặc HIDDEN | Review đã kiểm duyệt |
| GET `/admin/dashboard` | M | `from,to` theo ngày, múi giờ Asia/Ho_Chi_Minh | Tổng quan, chuỗi doanh thu theo tháng dựa trên `completedAt`, sản phẩm bán chạy, đếm trạng thái, đơn gần đây, biến thể tồn thấp |
