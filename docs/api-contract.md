# Hợp đồng REST API dự kiến

Base URL local là `http://localhost:8080/api`. Các đường dẫn trong bảng dùng tiền tố tương đối với base URL này. Request và response có nội dung dùng JSON. Health check đã triển khai, còn các endpoint nghiệp vụ đang ở trạng thái thiết kế.

## Health check

`GET /health` là endpoint công khai, không có request body. Backend gửi lệnh `ping` tới MongoDB trong database được cấu hình.

| HTTP | Response |
| --- | --- |
| 200 | `{"status":"UP","database":"ShoeStore","mongodb":"CONNECTED"}` |
| 503 | `{"status":"DOWN","database":"ShoeStore","mongodb":"DISCONNECTED","message":"Không thể kết nối MongoDB."}` |

Đã xác minh HTTP 200 trên cổng 8080 với MongoDB local ở cổng 27017. Đã xác minh HTTP 503 qua tiến trình Spring Boot riêng dùng URI trỏ đến một cổng thử nghiệm không có MongoDB. Dịch vụ MongoDB local tiếp tục chạy trong cả hai lần kiểm tra.

## Quy ước

- `A` là mọi người, gồm Guest. `U` là tài khoản đã đăng nhập. `C` là Customer và `M` là Admin. Backend kiểm tra quyền và quyền sở hữu từ phiên, từ đó xác định `userId`. Cơ chế phiên, CORS cho origin `http://localhost:5173` và biện pháp CSRF nếu dùng cookie được chốt khi triển khai xác thực.
- ID trả dưới tên `_id` là chuỗi hex 24 ký tự. Tham số `{id}` là chuỗi tương ứng. Ngày là ISO 8601 UTC, trường ngày tùy chọn trong đơn trả `null` khi vắng. Tiền tính bằng VNĐ nguyên. Size chấp nhận số thập phân.
- DTO trạng thái cho UI dùng `ACTIVE/LOCKED` với user và `ACTIVE/INACTIVE` với danh mục, sản phẩm, biến thể. Adapter backend ánh xạ Boolean lưu trữ. Các thao tác ngừng bán dùng `INACTIVE` trong dự thảo này. Trạng thái đơn và đánh giá dùng các enum trong [thiết kế database](database-design.md).
- Danh sách phân trang dùng `page` bắt đầu từ 1 và `size` mặc định 10, tối đa 100. Response `Page` có `content`, `page`, `size`, `totalElements`, `totalPages`. UI có thể yêu cầu chuyển trang khi bộ lọc thay đổi.
- GET, PUT và PATCH thành công trả 200. POST tạo tài nguyên trả 201. Đăng xuất, đổi mật khẩu hoặc xóa thành công trả 204. Lỗi có dạng `{"code":"VALIDATION_ERROR","message":"Dữ liệu không hợp lệ","fieldErrors":{"email":"Email không hợp lệ"}}`, trong đó `fieldErrors` có thể vắng.

| HTTP | Mã lỗi ví dụ | Trường hợp |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | Sai field, ID, enum, số lượng, điểm hoặc độ dài |
| 401 | `UNAUTHORIZED` | Thiếu phiên, phiên hết hạn hoặc thông tin đăng nhập sai |
| 403 | `FORBIDDEN`, `ACCOUNT_LOCKED` | Sai quyền hoặc tài khoản bị khóa |
| 404 | `NOT_FOUND` | Không tìm thấy tài nguyên thuộc phạm vi được phép xem |
| 409 | `DUPLICATE_EMAIL`, `DUPLICATE_REVIEW`, `INVALID_TRANSITION`, `OUT_OF_STOCK`, `PRICE_CHANGED`, `CART_CHANGED`, `CART_EMPTY`, `CART_INVALID`, `CATEGORY_IN_USE`, `IDEMPOTENCY_CONFLICT` | Trùng dữ liệu hoặc xung đột trạng thái hiện tại |
| 500 | `INTERNAL_ERROR` | Lỗi máy chủ |

## Tài khoản

DTO `PublicUser` gồm `_id, fullName, email, phone, role, status, createdAt, updatedAt`.

| Method và endpoint | Quyền | Request | Response |
| --- | --- | --- | --- |
| POST `/auth/register` | A | `{fullName,email,phone,password}` | PublicUser vai trò CUSTOMER |
| POST `/auth/login` | A | `{email,password}` | PublicUser và phiên theo cơ chế xác thực được chọn |
| POST `/auth/logout` | U | Phiên hiện tại | 204 |
| GET `/users/me` | U | Phiên hiện tại | PublicUser |
| PUT `/users/me` | U | `{fullName,phone}` | PublicUser |
| PUT `/users/me/password` | U | `{currentPassword,newPassword}` | 204 |
| GET `/admin/users` | M | `q,status,page,size` | Page PublicUser của khách hàng với số đơn và tổng chi tiêu COMPLETED |
| GET `/admin/users/{id}` | M | ID của Customer | PublicUser, tóm tắt đơn và thống kê |
| PATCH `/admin/users/{id}/status` | M | `{status}` | PublicUser |

## Danh mục, sản phẩm và tồn kho

`Category` gồm `_id,name,description,status,createdAt`. `ProductWrite` gồm `categoryId,name,brand,description,gender,price,attributes,images,variants,status`, mỗi biến thể có `sku,size,color,stock,status`. `Product` có thêm ID, ngày tạo/cập nhật và dữ liệu hiển thị như tên danh mục, điểm đánh giá khi cần. Các bộ lọc nhiều giá trị dùng query parameter lặp.

| Method và endpoint | Quyền | Request | Response |
| --- | --- | --- | --- |
| GET `/home` | A | — | Danh mục công khai, sản phẩm mới và bán chạy |
| GET `/categories`, `/categories/{id}` | A | ID khi xem chi tiết | Danh sách hoặc Category công khai kèm số sản phẩm và ảnh đại diện nếu có |
| GET `/products` | A | `q,categoryId,categories,brands,genders,sizes,colors,minPrice,maxPrice,inStock,sort,page,size`. Sort gồm newest, price-asc, price-desc | Page thẻ sản phẩm |
| GET `/products/facets` | A | `categoryId` tùy chọn | Các giá trị lọc danh mục, hãng, giới tính, size, màu và khoảng giá |
| GET `/products/{id}`, `/products/{id}/related` | A | ID, `limit` tùy chọn cho related | Product chi tiết hoặc danh sách thẻ sản phẩm liên quan |
| GET `/admin/categories` | M | `q,status,page,size` | Page Category kèm số sản phẩm |
| POST `/admin/categories`, PUT `/admin/categories/{id}` | M | `{name,description,status}` | Category |
| PATCH `/admin/categories/{id}/status` | M | `{status}` | Category |
| DELETE `/admin/categories/{id}` | M | ID danh mục chưa có sản phẩm tham chiếu | 204 |
| GET `/admin/products`, `/admin/products/{id}` | M | `q,categoryId,brand,status,page,size` hoặc ID | Page Product kèm thống kê trạng thái hoặc Product chi tiết |
| POST `/admin/products`, PUT `/admin/products/{id}` | M | ProductWrite | Product |
| PATCH `/admin/products/{id}/status` | M | `{status}` | Product |
| GET `/admin/inventory` | M | `q,filter,categoryId,productId,page,size` | Page dòng biến thể kèm thông tin sản phẩm, đếm theo nhóm tồn và tổng số lượng |
| PATCH `/admin/products/{id}/variants/{sku}` | M | `{stock,status}` | Biến thể đã cập nhật |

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
