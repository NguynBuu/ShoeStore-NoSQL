# Hợp đồng REST API

Base URL local là `http://localhost:8080/api`. Các đường dẫn trong bảng tương đối với base URL này. Health check, catalog công khai, xác thực, hồ sơ, quản lý khách hàng, quản trị catalog, giỏ hàng, checkout, quản lý đơn, đánh giá và Dashboard Admin đã triển khai.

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

Các đường dẫn sau đã triển khai và yêu cầu `ROLE_ADMIN`. `ProductRequest` gồm `categoryId,name,brand,description,gender,price,attributes,images,variants,status`, mỗi biến thể có `sku,size,color,stock,status`. Danh mục có tên chuẩn hóa tối đa 60 ký tự, mô tả tùy chọn và mặc định ACTIVE khi tạo. Sản phẩm yêu cầu tên, thương hiệu, danh mục tồn tại, giá nguyên dương và ít nhất một biến thể. Sản phẩm ACTIVE cần ít nhất một biến thể ACTIVE. SKU chuẩn hóa không được trùng. Cặp size–màu duy nhất trong sản phẩm. Ảnh nhận `/uploads/products/<filename>`, `/images/...` hoặc URL HTTP(S). Ảnh uploads phục vụ GET/HEAD công khai từ Backend, file thiếu trả 404.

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

## Giỏ hàng đã triển khai

`CartView` có `items,subtotal,shippingFee,total,totalQuantity,hasIssues,canCheckout`. Mỗi dòng có `productId,sku,quantity,name,brand,image,size,color,price,stock,totalPrice,issue`. API chỉ dành cho `ROLE_CUSTOMER` và xác định chủ sở hữu từ JWT. Backend trả 401 khi JWT thiếu hoặc không hợp lệ và 403 khi Admin dùng JWT hợp lệ.

| Method và endpoint | Quyền | Request | Response |
| --- | --- | --- | --- |
| GET `/cart` | C | — | HTTP 200. Giỏ chưa tồn tại trả giỏ rỗng và không tạo document |
| POST `/cart/items` | C | `{productId,sku,quantity}` | HTTP 200, CartView. Cộng số lượng nếu cùng cặp productId và SKU |
| PUT `/cart/items/{productId}/{sku}` | C | `{quantity}` | HTTP 200, CartView. Quantity là số lượng mới |
| DELETE `/cart/items/{productId}/{sku}` | C | ID và SKU | HTTP 204, kể cả khi dòng đã vắng |

`productId` là chuỗi hex 24 ký tự. SKU tối đa 80 ký tự, chuẩn hóa khoảng trắng và chữ hoa như catalog. `quantity` là số nguyên JSON dương trong phạm vi Int32. Kiểu chuỗi, số thập phân và số vượt phạm vi trả 400. Giá, tồn kho, đặc điểm biến thể và chủ giỏ được lấy từ dữ liệu backend.

```http
POST /api/cart/items
Authorization: Bearer {{customerToken}}
Content-Type: application/json

{"productId":"{{productId}}","sku":"{{sku}}","quantity":2}
```

Giỏ chứa một dòng hợp lệ giá 125.000 VNĐ với số lượng 2 có `subtotal: 250000`, `shippingFee: 30000`, `total: 280000`, `totalQuantity: 2`, `hasIssues: false` và `canCheckout: true`. Giỏ rỗng có các giá trị sau.

```json
{"items":[],"subtotal":0,"shippingFee":0,"total":0,"totalQuantity":0,"hasIssues":false,"canCheckout":false}
```

- Dòng hợp lệ có `issue: null`. Dòng lỗi có `issue: {type,message}` với các type `PRODUCT_NOT_FOUND`, `PRODUCT_INACTIVE`, `CATEGORY_INACTIVE`, `VARIANT_UNAVAILABLE`, `OUT_OF_STOCK`, `INSUFFICIENT_STOCK` và `AMOUNT_OVERFLOW`. Dòng được giữ để khách có thể giảm số lượng hoặc xóa.
- `totalPrice = price × quantity`. `subtotal` chỉ cộng dòng hợp lệ. Có dòng hợp lệ thì phí giao là 30.000 VNĐ, còn lại bằng 0. `total` cộng phí giao với tạm tính. `totalQuantity` đếm mọi dòng. Tràn Int64 làm dòng có issue. `totalPrice` là `null` nếu riêng phép nhân vượt Int64.
- Thêm hoặc tăng số lượng kiểm tra lại sản phẩm, danh mục, biến thể và tồn kho. Thiếu hàng trả 409 `INSUFFICIENT_STOCK`, gồm cả khi stock bằng 0. Thao tác giảm có thể giữ issue nếu dòng vẫn thiếu tồn kho hoặc đã ngừng bán. Xóa vẫn dùng được khi sản phẩm hoặc biến thể đã vắng.
- POST với sản phẩm vắng và PUT với dòng vắng trả 404. Xung đột phiên bản giỏ khi cập nhật trả 409 `CART_CHANGED`. Client tải lại giỏ trước khi quyết định có thực hiện lại thao tác hay không.
- Giá đọc từ `products.price` tại thời điểm trả giỏ. Frontend có thể giữ giá đã quan sát để hiển thị thay đổi. `canCheckout` phản ánh ảnh chụp dữ liệu hiện tại. Việc chốt giá và tồn kho thuộc luồng đặt hàng. [Thiết kế database](database-design.md)

Đã chạy 64 request và assertion từ Postman qua backend thật bằng trình kiểm thử Node.js. Nhóm đọc và xác thực gồm 38 request. Nhóm cô lập gồm 26 request, có các thao tác thêm, gộp, sửa và xóa giỏ, sai số lượng và thiếu tồn kho. Guard gọi `/health` và đã bỏ qua request ghi khi đích là `ShoeStore`. [Postman collection](../postman/ShoeStore.postman_collection.json)

## Checkout COD đã triển khai

`POST /api/orders` chỉ dành cho Customer có JWT hợp lệ, với header `Idempotency-Key` gồm 1–128 ký tự ASCII theo mẫu `[A-Za-z0-9][A-Za-z0-9._:-]{0,127}`. Hai Customer có thể dùng cùng một khóa. Backend kiểm tra toàn bộ giỏ và giá hiện tại. Ví dụ body với một dòng đã xác nhận.

```json
{
  "shippingAddress": {
    "recipientName": "Nguyễn Văn An",
    "phone": "0901234567",
    "address": "12 Đường Mẫu",
    "province": "Đà Nẵng"
  },
  "expectedItems": [
    {"productId":"030000000000000000000001","sku":"SP001-M1-39","quantity":2,"unitPrice":2500000}
  ]
}
```

Lần tạo trả `201 Created`. Replay cùng khóa và nội dung chuẩn hóa trả `200 OK` với cùng `_id` và `orderCode`. Phản hồi gồm `_id,orderCode,items,shippingAddress,subtotal,shippingFee,totalAmount,paymentMethod,status,createdAt,updatedAt`. `items[]` giữ snapshot với `productId,sku,productName,image,size,color,unitPrice,quantity,totalPrice`. `paymentMethod` là COD và trạng thái ban đầu là PENDING. Ngày trả dạng ISO-8601. Tổng tiền của ví dụ là 5.030.000 VNĐ, gồm 30.000 VNĐ phí giao.

| HTTP | Mã và điều kiện |
| --- | --- |
| 400 | `VALIDATION_ERROR` khi sai địa chỉ, ObjectId, SKU, khóa, kiểu số hoặc có dòng trùng |
| 401 / 403 | `UNAUTHORIZED` khi phiên không hợp lệ. `FORBIDDEN` với Admin có JWT hợp lệ |
| 409 | `CART_EMPTY`, `CART_CHANGED`, `PRICE_CHANGED`, `PRODUCT_NOT_FOUND`, `PRODUCT_UNAVAILABLE`, `CATEGORY_INACTIVE`, `VARIANT_UNAVAILABLE`, `INSUFFICIENT_STOCK`, `AMOUNT_OVERFLOW` hoặc `IDEMPOTENCY_CONFLICT` |
| 503 | `TRANSACTION_UNAVAILABLE` khi đích chưa hỗ trợ checkout. `TRANSACTION_RETRY_REQUIRED` hoặc `CHECKOUT_COMMIT_UNKNOWN` khi cần retry cùng khóa và nội dung. `DATABASE_UNAVAILABLE` khi không kết nối được MongoDB |

Tồn kho bằng 0 khi checkout cũng trả `INSUFFICIENT_STOCK`. Dữ liệu tổng tiền, chủ tài khoản, mã đơn và trạng thái do backend quyết định. Giá hoặc giỏ thay đổi yêu cầu khách xác nhận lại. [Điều kiện transaction và retry](checkout-transaction.md)

## Quản lý đơn hàng đã triển khai

Các endpoint trả snapshot đã lưu trong đơn, gồm `_id,orderCode,items,shippingAddress,subtotal,shippingFee,totalAmount,paymentMethod,status,createdAt,updatedAt,completedAt,cancelledAt,cancelReason`. Admin nhận thêm `customer` với `_id,fullName,email,phone` nếu tìm thấy tài khoản. Dữ liệu dùng để kiểm tra gửi lặp của checkout được giữ nội bộ. `POST /orders` tiếp tục trả cấu trúc checkout giai đoạn 06.

| Method và endpoint | Quyền | Request | Response |
| --- | --- | --- | --- |
| GET `/orders/me` | C | `q,status,page,size` | `200` với `{page,counts,total}` |
| GET `/orders/me/{id}` | C | ObjectId của đơn của mình | `200` với Order |
| POST `/orders/me/{id}/confirm-received` | C | JWT, ObjectId của đơn sở hữu ở SHIPPING, không cần body | `200` với Order COMPLETED và metadata đánh giá. Gửi lại khi COMPLETED trả đơn hiện tại. Trạng thái khác trả `409 INVALID_ORDER_TRANSITION`, đơn không thuộc mình trả 404. |
| POST `/orders/me/{id}/cancel` | C | `{reason}`, áp dụng cho đơn PENDING của mình | `200` với Order CANCELLED |
| GET `/admin/orders` | M | `q,status,from,to,page,size` | `200` với `{page,counts,total}` |
| GET `/admin/orders/{id}` | M | ObjectId của đơn | `200` với Order và `customer` |
| PATCH `/admin/orders/{id}/status` | M | `{status,reason?}`, lý do bắt buộc khi hủy | `200` với Order và `customer` |

- `q` dài tối đa 128 ký tự, tìm theo chuỗi con dạng literal, không phân biệt hoa thường. Customer tìm theo mã đơn. Admin còn tìm theo người nhận và tên, email hoặc điện thoại của Customer. `from` và `to` là ngày `YYYY-MM-DD` theo `Asia/Ho_Chi_Minh`. Mỗi biên nhận riêng. `from` bao gồm đầu ngày, `to` bao gồm cả ngày bằng điều kiện nhỏ hơn đầu ngày kế tiếp.
- `page` bắt đầu từ 1, mặc định `size` là 5 cho Customer và 8 cho Admin, tối đa 100. Sắp xếp theo `createdAt` giảm dần rồi `_id` giảm dần. `counts` luôn có đủ năm trạng thái và `total` là tổng của các bộ đếm. Cả hai áp dụng phạm vi quyền, từ khóa và ngày, rồi bỏ qua tab `status` và phân trang. Riêng `page.totalElements` áp dụng cả `status`.
- Khi hủy, `reason` phải có nội dung và tối đa 500 ký tự. Yêu cầu hủy lại đơn đã CANCELLED trả `200` với lý do và mốc hủy ban đầu. Admin gửi chính trạng thái đang lưu cũng nhận `200` nếu yêu cầu hợp lệ.
- Lỗi đầu vào trả `400 VALIDATION_ERROR`, chưa xác thực trả `401`, sai vai trò trả `403`. Đơn không tồn tại hoặc thuộc Customer khác trả `404 NOT_FOUND`.
- Trạng thái đích không hợp lệ trả `409 INVALID_ORDER_TRANSITION`. Phiên bản đổi ngay trước lúc ghi ngoài transaction trả `409 ORDER_CHANGED`. Biến thể thiếu hoặc không thể hoàn tồn trả `409 ORDER_RESTOCK_UNAVAILABLE`.
- Lệnh hủy mới trên Standalone trả `503 TRANSACTION_UNAVAILABLE`. `503 TRANSACTION_RETRY_REQUIRED` hoặc `ORDER_CANCEL_COMMIT_UNKNOWN` yêu cầu đọc lại đơn rồi gửi lại nếu còn cần. Chi tiết đơn Customer trả thêm `reviews`, map theo productId với `reviewId,status,rating,canReview`. Các SKU cùng sản phẩm dùng chung một mục. [Luồng quản lý đơn và hoàn tồn](order-lifecycle.md)

## Đánh giá đã triển khai

`ReviewResponse` gồm `_id,productId,orderId,rating,comment,status,createdAt,updatedAt`. Trang công khai chỉ trả `_id,rating,comment,userName,isMine,createdAt,updatedAt` và điểm tổng hợp. `isMine` được tính từ JWT nếu có.

| Method và endpoint | Quyền | Request | Response |
| --- | --- | --- | --- |
| GET `/products/{id}/reviews` | A | `rating,page,size` | `200 {page,summary}`. Summary tính trên mọi đánh giá VISIBLE của sản phẩm |
| GET `/products/{id}/reviews/me` | C | ID sản phẩm | `200 {hasPurchased,orders,eligible,mine}` |
| POST `/reviews` | C | `{productId,orderId,rating,comment}` | `201 ReviewResponse`, trạng thái VISIBLE |
| PUT `/reviews/{id}` | C | `{rating,comment}`, chỉ tác giả | `200 ReviewResponse`, giữ trạng thái kiểm duyệt |
| DELETE `/reviews/{id}` | C | Chỉ tác giả | `204` khi xóa mềm hoặc gửi lại lệnh xóa |
| GET `/admin/reviews` | M | `productId,rating,status,from,to,q,page,size` | `200 {page,summary,products}` |
| PATCH `/admin/reviews/{id}/status` | M | `{status}` với VISIBLE hoặc HIDDEN | `200 ReviewResponse` |

- `rating` ghi qua body là số nguyên JSON từ 1 đến 5. `comment` tối đa 500 ký tự trước khi cắt khoảng trắng và ít nhất 10 ký tự sau khi cắt.
- `summary` công khai gồm `average,count,distribution` từ 1 đến 5 sao. Điểm làm tròn một chữ số như catalog. Bộ lọc `rating` chỉ thay đổi trang đánh giá. Sản phẩm hoặc danh mục ngừng bán trả `404` ở endpoint công khai.
- `orders` gồm các đơn COMPLETED của Customer có sản phẩm này, kèm `reviewId,reviewStatus,canReview`. `eligible` là các đơn còn tạo được đánh giá. `mine` gồm review VISIBLE và HIDDEN của Customer. `hasPurchased` cho biết có đơn chứa sản phẩm ở bất kỳ trạng thái nào.
- Admin nhận thêm `productName,productImage,customerName,orderCode` trong từng dòng danh sách. `summary` gồm `total,visible,hidden,deleted,average`, áp dụng sản phẩm, rating, ngày và `q` trước bộ lọc trạng thái. `average` chỉ tính VISIBLE. `q` tìm nội dung bình luận theo chuỗi con literal, tối đa 128 ký tự. `products` là danh sách lựa chọn sản phẩm có đánh giá. Ngày theo `Asia/Ho_Chi_Minh` với biên cuối bao gồm cả ngày như đơn hàng. Mặc định trang đầu, size 4 công khai hoặc 8 Admin, tối đa 100. Sắp xếp `createdAt` giảm dần rồi `_id` giảm dần.
- Lỗi điều kiện mua hàng trả `409 REVIEW_NOT_ELIGIBLE`. Trùng khóa, kể cả khi review đã DELETED, trả `409 REVIEW_ALREADY_EXISTS`. Sửa hoặc kiểm duyệt review đã xóa trả `409 REVIEW_DELETED`. Xung đột khi cập nhật cùng phiên bản trả `409 REVIEW_CHANGED`. Thiếu unique index bắt buộc trả `503 REVIEW_INDEX_UNAVAILABLE` khi tạo mới. [Quản lý đánh giá](review-management.md)

## Dashboard Admin đã triển khai

| Method và endpoint | Quyền | Request | Response |
| --- | --- | --- | --- |
| GET `/admin/dashboard` | M | `from,to` theo ngày, múi giờ Asia/Ho_Chi_Minh | `200 DashboardResponse` |

Tham số `from` và `to` phải đi cùng nhau theo `YYYY-MM-DD`, tối đa 366 ngày tính cả hai biên. Nếu bỏ cả hai, API dùng 365 ngày tính đến hôm nay theo giờ Việt Nam. Biên truy vấn là `[đầu ngày from, đầu ngày sau to)`. Sai định dạng, thiếu một biên, khoảng đảo hoặc quá dài trả `400 VALIDATION_ERROR`. Guest hoặc JWT không hợp lệ nhận `401`. Customer nhận `403`. Tổng vượt Int64 trả `409 DASHBOARD_TOTAL_OUT_OF_RANGE`.

| Nhóm dữ liệu | Định nghĩa |
| --- | --- |
| `from,to` | Khoảng ngày hiệu lực |
| `kpis` | `revenue,completedOrders,avgOrderValue` theo `completedAt` của đơn COMPLETED. `totalOrders` theo `createdAt` của mọi đơn. `newCustomers` theo `users.createdAt` của CUSTOMER. `totalProducts,activeProducts,totalCustomers` đếm hiện trạng |
| `monthly` | Mỗi tháng có `key,label,revenue,orders`. Tháng trống có 0. Tổng cộng `totalAmount` snapshot, gồm phí giao |
| `byStatus` | Năm dòng `status,count` theo `createdAt` trong kỳ và trạng thái đang lưu. Tổng bằng `kpis.totalOrders` |
| `topProducts` | Tối đa 5 dòng `productId,name,image,quantity,revenue`. Cộng theo productId của đơn COMPLETED trong kỳ, dùng thành tiền dòng snapshot. Sắp theo lượng giảm dần, doanh thu giảm dần, productId tăng dần |
| `recentOrders` | Tối đa 6 dòng `_id,orderCode,customerName,createdAt,totalAmount,status,itemCount`. Lọc theo ngày tạo. Sắp theo `createdAt,_id` giảm dần |
| `lowStock,outOfStock` | Dòng `productId,productName,image,sku,size,color,stock` của biến thể đang bán trong sản phẩm và danh mục đang hoạt động. `lowStock` có 1–5, `outOfStock` có 0. Tồn hiện tại không lọc theo ngày |

Tiền trả về theo VNĐ dưới dạng số nguyên JSON. Doanh thu là giá trị đơn COD hoàn thành theo snapshot và `avgOrderValue` làm tròn đến đồng. ID trả String và `recentOrders[].createdAt` trả ISO-8601. [Pipeline và kết quả thực nghiệm](dashboard-aggregation.md)
