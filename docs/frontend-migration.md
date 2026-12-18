# Chuyển frontend từ Figma Make sang JavaScript

## Mã nguồn và công cụ

- Chuyển 82 tệp chạy trong `src/` gồm 63 JSX và 19 JS. Tính cả `vite.config.ts` được thay bằng `vite.config.js`, tổng cộng 83 tệp được chuyển. Hai tệp chỉ khai báo kiểu `src/types/index.ts` và `src/vite-env.d.ts` được bỏ cùng các import kiểu.
- Entry point là `src/main.jsx`. `jsconfig.json` và Vite cùng giữ alias `@`. Vite chỉ cần plugin React và Tailwind CSS cùng cổng 5173. `index.html` đặt ngôn ngữ tiếng Việt, tên ShoeStore và dùng favicon PNG có sẵn.
- `.figma/` chứa các script thiết lập, preview, định dạng, phân tích route, language server và xuất bản của nền tảng. Cấu hình local dùng script npm và metadata HTML tĩnh nên bỏ thư mục này, các plugin Vite nội bộ, biến `FIGMA_PUBLIC_URL`, `FIGMA_DEV_SERVER_HOST`, `PORT` và mặc định 8443.
- Bỏ `.mise.toml` dành cho toolchain Node/pnpm của Figma và thay `pnpm-lock.yaml` bằng `package-lock.json`. Bỏ dependency trực tiếp TypeScript và các gói kiểu dùng trong scaffold. Vite 8.1.7, React Router 8.5.4, Tailwind CSS 4.2.2, plugin React 6.0.1, Lucide 1.92.0 và oxfmt 0.76.0 dùng phiên bản từ lockfile gốc. React và React DOM dùng 19.2.7 để đạt yêu cầu peer của React Router đã khóa. Node tối thiểu 22.22.0 theo React Router.
- Build trước chuyển đổi chạy được khi npm cài theo khoảng phiên bản cũ. Vite được giải lên 8.4.4 trong lần kiểm tra này và cảnh báo `__dirname`, import JSON thiếu thuộc tính trong config cũ cùng bundle lớn hơn 500 kB.

## Dịch vụ và dữ liệu

Từ 10B, `authService`, `categoryService`, `productService` và hàm đọc công khai của `reviewService` gọi `apiClient.js`. Các service mô phỏng dành cho module chưa tích hợp được lưu trong mã nguồn (tiền tố/tệp mock) để tham chiếu khi nối nghiệp vụ tiếp theo. Route đang hoạt động không import seed mock, mock hash hoặc cơ chế xác thực bằng ID giả. Các ghi chú bên dưới ghi nhận đối chiếu từ giai đoạn chuyển đổi trước và hướng tích hợp các module tiếp theo.

| Khác biệt | Cách tích hợp dự kiến |
| --- | --- |
| MongoDB lưu ObjectId và BSON Date, demo dùng ID hex và chuỗi ISO | DTO trả chuỗi hex và ISO 8601 UTC. Backend xác thực, chuyển đổi ID khi truy vấn. |
| `users.status` là Boolean, demo dùng ACTIVE/LOCKED | DTO ánh xạ `true → ACTIVE`, `false → LOCKED`. |
| `categories.status`, `products.status`, `variants.status` là Boolean | DTO ánh xạ `true → ACTIVE`, `false → INACTIVE`. Bản demo có DELETED và khôi phục sản phẩm. Khi tích hợp chỉ hiện thao tác phù hợp với trạng thái Boolean. |
| Đơn và đánh giá đã dùng enum chuỗi | Giữ nguyên enum. DTO đơn chuẩn hóa trường ngày hoàn thành, ngày hủy và lý do bị thiếu thành `null`. Khi hợp nhất quy tắc đánh giá, unique key vẫn áp dụng với đánh giá DELETED. |
| Tiền dùng Int64, size là Double, thuộc tính có String và số | Dùng `Long` cho tiền, số thực cho size và map giá trị linh hoạt cho thuộc tính. Công khai tiền dưới dạng số JSON nguyên trong miền JavaScript biểu diễn chính xác. Hiển thị thuộc tính số bằng formatter. |
| Giỏ lưu tham chiếu và số lượng, đơn lưu snapshot cùng địa chỉ | DTO giỏ mở rộng bằng tên, ảnh, giá, tồn, lỗi từng dòng. Đơn dùng tên, ảnh và giá lịch sử. Khi chuyển sang API, xác định dòng giỏ bằng `productId` và `sku`. |
| Demo gửi `idempotencyKey` trong payload và có thao tác nhận giá mới | Adapter checkout chuyển khóa sang header `Idempotency-Key`, thêm `productId` cho dòng dự kiến và xử lý 409 để tải lại giỏ, giá hoặc tồn kho. |
| Demo phân trang từ 1 và một số kết quả kèm bộ đếm | DTO trả `content,page,size,totalElements,totalPages`. Chuyển page ở lớp API khi backend dùng chỉ số nội bộ từ 0. Các màn quản trị nhận thêm đếm trạng thái khi cần. |
| 24 đường dẫn ở `products.images` dùng `/uploads/products/<filename>` từ 10A.1 | Backend phục vụ GET/HEAD qua Spring Boot. `resolveImage` ghép đường dẫn với backend, giữ ảnh tĩnh Vite và hỗ trợ placeholder. Snapshot đơn mẫu đã khớp ảnh mới, snapshot phát sinh giữ nội dung lịch sử. [Bảng ánh xạ](image-mapping.md) |
| Mock đọc đồng bộ phiên, có giỏ Guest và bộ nhớ giá trong localStorage | Gọi hồ sơ phiên qua API khi ứng dụng khởi động, giữ giỏ Guest ở trình duyệt nếu cần, hợp nhất qua API giỏ có xác thực. DTO loại `passwordHash` khỏi dữ liệu gửi cho UI. |

Các URL, dạng request, response và lỗi dự kiến nằm trong [hợp đồng API](api-contract.md).

## Điểm nối API sau giai đoạn 03

- Cửa hàng có thể dùng `GET /categories`, `/products`, `/products/{id}`, `/products/{id}/related` và `/home`. Chi tiết giữ cấu trúc `{product,category,rating,sold}`. Màn hình cần định dạng các khóa thuộc tính seed như `material` và `heelHeight` khi hiển thị.
- Chuyển mảng filter từ trạng thái UI thành query parameter lặp bằng `URLSearchParams.append`. `/products/filter-options` và `/products/facets` dùng chung response. Gửi kích thước trang cụ thể khi UI cần 9 sản phẩm. Khi server trả `totalPages: 0`, hiển thị trạng thái rỗng.
- Adapter quản trị sẽ gửi `expectedStock` khi chỉnh tồn kho và tải lại dữ liệu khi gặp 409. Form sản phẩm gửi ảnh qua đường dẫn `/images/...` hoặc URL HTTP(S). Cơ chế tải ảnh từ máy trong demo cần tích hợp riêng. Số đếm tổng hợp của màn Admin là phần thiết kế cho endpoint tương lai.
- Tại giai đoạn 03, UI gọi mock services. Kết nối trình duyệt và xác minh phiên được thực hiện trong 10B.

## Điểm nối API sau giai đoạn 04

Tại giai đoạn 04, frontend còn dùng mock authentication. Giai đoạn 10B gửi `Authorization: Bearer <accessToken>` cho hồ sơ. `POST /auth/login` trả token cùng `user`. Khi nối chức năng sửa hồ sơ, `PUT /users/me` trả token thay thế trong response header. Đổi mật khẩu trả 204 và client chuyển người dùng về đăng nhập. Quy tắc mật khẩu mới của backend là tối thiểu 8 ký tự và tối đa 72 byte UTF-8. Khi nối màn tồn kho Admin, gửi `expectedStock` tới `/admin/products/{id}/variants/{sku}/stock` và tải lại dữ liệu khi nhận `STOCK_CHANGED`. [Hợp đồng API](api-contract.md) · [Thiết kế bảo mật](security-design.md)

## Điểm nối API giỏ hàng

- Giỏ Guest vẫn ở trình duyệt. Khi chuyển sang API, định danh dòng bằng `(productId, sku)` cho nút sửa và xóa. GET, POST và PUT trả `CartView`. DELETE trả 204, UI có thể đọc lại giỏ để cập nhật tổng tiền và badge.
- Ánh xạ `items[].totalPrice` sang `lineTotal` của mock. `total`, `subtotal`, `shippingFee`, `totalQuantity` và `hasIssues` dùng cùng ý nghĩa. Sử dụng `canCheckout` để khóa nút khi giỏ rỗng hoặc có issue. `stock` là tồn kho hiện tại khi biến thể còn tồn tại. Trạng thái có thể mua được xác định bởi `issue`, kể cả khi tồn kho dương.
- Backend trả giá hiện tại và giữ cả dòng không còn khả dụng. `previousPrice` và thao tác xác nhận thay đổi giá thuộc bộ nhớ UI. Dùng phiên bản giá khách đã xác nhận để gửi `expectedItems` khi triển khai checkout.
- Khi tích hợp hợp nhất giỏ Guest, gửi lần lượt từng dòng với JWT Customer, chỉ bỏ dòng Guest đã được xác nhận và giữ lại dòng lỗi để khách điều chỉnh. Sau lỗi mạng có kết quả không rõ, đọc lại giỏ trước khi gửi tiếp. POST là thao tác cộng và việc gửi lại tự động có thể cộng lần hai.

## Điểm nối API checkout COD

- Khi khách xác nhận, lấy toàn bộ `productId`, `sku`, `quantity` và `unitPrice` họ đã thấy. Tạo một `Idempotency-Key` cho lần xác nhận đó, gửi qua header và khóa nút trong lúc xử lý. Khi retry do mạng hoặc `CHECKOUT_COMMIT_UNKNOWN`, giữ nguyên khóa và nội dung đã gửi. Dùng khóa mới khi khách xác nhận một bộ dòng, giá hoặc địa chỉ đã chỉnh sửa.
- Phân biệt `CART_CHANGED`, `PRICE_CHANGED` và `INSUFFICIENT_STOCK` để tải lại giỏ và hiện thông báo phù hợp. Chuyển đến OrderSuccess từ `_id` trả về trong cả `201` và `200` replay. Màn thành công có thể dùng snapshot trả về trực tiếp hoặc gọi `GET /orders/me/{id}` sau khi tải mới trang.
- Backend dùng `totalAmount` cho tổng đơn và trả COD, PENDING cùng địa chỉ và snapshot sản phẩm. Mã giao diện checkout trước đây được lưu để nối API ở giai đoạn tiếp theo. [API checkout](api-contract.md#checkout-cod-đã-triển-khai)

## Điểm nối API quản lý đơn

- Hai màn danh sách dùng `{page,counts,total}`, với `page.content` và trang bắt đầu từ 1. Bộ đếm backend áp dụng từ khóa và ngày nhưng giữ đủ các tab trạng thái. Dùng `page.totalElements` cho danh sách đã chọn tab.
- API chi tiết trả các trường đơn trực tiếp. Adapter Customer có thể bọc thành `{order,reviews}` theo nhu cầu OrderDetailPage. Admin nhận thêm `customer` có `fullName,email,phone`. Nếu dùng cột `customerName` của mock, ánh xạ từ `customer.fullName`. Chi tiết Customer có metadata đánh giá theo productId. Danh sách đơn chưa trả `pendingReviews`.
- Hiển thị hành động theo quyền và trạng thái. Khi nhận `ORDER_CHANGED` hoặc `INVALID_ORDER_TRANSITION`, tải lại đơn và cập nhật các nút. Với `ORDER_CANCEL_COMMIT_UNKNOWN`, đọc trạng thái trước khi gửi lại. Hủy thành công không yêu cầu cập nhật giỏ. [Hợp đồng API](api-contract.md#quản-lý-đơn-hàng-đã-triển-khai)

## Điểm nối API đánh giá

- Danh sách công khai trả tên hiển thị, `isMine`, trang và rating summary. Khi chọn lọc số sao, sử dụng `page.totalElements` cho phân trang và giữ `summary` cho điểm toàn sản phẩm.
- `GET /products/{id}/reviews/me` trả danh sách đơn và review của Customer. Có thể ghép `mine[].orderId` với `orders[].orderId` để hiển thị mã đơn. Dùng `canReview` trong chi tiết đơn để quyết định nút đánh giá cho mọi SKU cùng sản phẩm. Backend vẫn giữ khóa đánh giá của dòng DELETED. Khi tích hợp cần bỏ thao tác tạo lại sau xóa vốn có trong mock.
- Trang Admin nhận tên, ảnh sản phẩm, tên tác giả và mã đơn. Phần hiển thị email trong dialog mock cần bỏ khi nối API đánh giá. Reload dữ liệu nếu nhận `REVIEW_CHANGED`. [API đánh giá](api-contract.md#đánh-giá-đã-triển-khai)

## Điểm nối API Dashboard Admin

- Adapter Dashboard gửi JWT Admin tới `GET /admin/dashboard`, với đủ cặp `from,to` ở chế độ khoảng ngày. Bỏ cả hai tham số để dùng mặc định 365 ngày theo giờ Việt Nam. Khi nối preset `Toàn thời gian` của mock, UI cần hiển thị khoảng ngày được hỗ trợ vì API giới hạn 366 ngày.
- Các nhóm `kpis,monthly,byStatus,topProducts,recentOrders,lowStock,outOfStock` tương ứng các nhóm dữ liệu đang hiển thị. `monthly[].key` phân biệt tháng theo năm. `outOfStock[].stock` luôn bằng 0. Dùng `from,to` trong response để hiển thị kỳ thực tế, và dùng giới hạn Int64 của API khi lựa chọn cách đọc số tiền lớn ở frontend.
- Dashboard lọc doanh thu và bán chạy theo `completedAt`. Biểu đồ trạng thái và đơn gần đây theo `createdAt`. Thẻ khách hàng, thẻ sản phẩm và cảnh báo tồn có thêm chỉ số hiện trạng. [Hợp đồng Dashboard](api-contract.md#dashboard-admin-đã-triển-khai)

## Tích hợp REST giai đoạn 10B

### Cấu hình và phiên

- Dùng `SHOESTORE_MONGODB_URI=mongodb://127.0.0.1:27019/ShoeStore_demo?replicaSet=shoestore-demo-rs` với Spring Boot port 8080. Từ frontend, sao chép `.env.example` sang `.env.local` nếu chưa có. `VITE_API_BASE_URL` mặc định `http://localhost:8080/api`. Các biến `VITE_DEMO_CUSTOMER_EMAIL`, `VITE_DEMO_ADMIN_EMAIL`, `VITE_DEMO_LOCKED_EMAIL` cấu hình nút điền email seed. Mật khẩu được nhập theo hướng dẫn seed.
- `apiClient.js` tạo query bằng URLSearchParams (mảng lặp key), timeout 12 giây, nhận AbortSignal từ useAsync và trả ApiError có code, status, message, fieldErrors. 401 với JWT đang gửi sẽ xóa đúng phiên đó; 403, 404, 409 và lỗi kết nối có trạng thái tiếng Việt. Token được gắn cho request cần xác thực hoặc đánh giá công khai khi có phiên. JWT lưu tại `shoestore.auth.v2`, dùng exp để hết hạn phía UI, GET /users/me xác minh tài khoản khi tải lại, đồng bộ thay đổi phiên qua storage event. Quyền chính thức do Spring Security kiểm tra.
- `useAsync` hủy yêu cầu cũ khi từ khóa/filter/page đổi, chỉ công bố dữ liệu thuộc dependency hiện tại. Lỗi API có trạng thái lỗi/thử lại, không chuyển sang dữ liệu seed mock. Ảnh dùng resolveImage và handleImageError từ 10A.1.

### API đã nối với giao diện

| API (tương đối /api) | Màn hình |
| --- | --- |
| POST /auth/register, POST /auth/login, GET /users/me | Đăng ký, đăng nhập, phục hồi phiên, hồ sơ chỉ đọc và guard Customer/Admin |
| GET /home | Hero tĩnh, danh mục, ba nhóm sản phẩm trang chủ |
| GET /categories, GET /categories/{id} | Menu, footer, danh mục và chi tiết danh mục |
| GET /products | Tìm kiếm, bộ lọc, sắp xếp, phân trang 9 sản phẩm và tìm nhanh Header |
| GET /products/filter-options, GET /products/facets | Lựa chọn filter chung và theo danh mục |
| GET /products/new-arrivals, /products/featured, /products/best-sellers | Các danh sách chuyên đề từ liên kết trang chủ, giới hạn 24 do server trả |
| GET /products/{id}, GET /products/{id}/related | Chi tiết, thuộc tính seed, biến thể SKU và sản phẩm liên quan |
| GET /products/{id}/reviews | Review VISIBLE, điểm tổng hợp, lọc số sao và phân trang |

Trạng thái URL của catalog giữ từ khóa, filter, thứ tự và trang. Server thực hiện lọc và phân trang. Danh sách chuyên đề là endpoint limit riêng, liên kết về catalog đầy đủ để lọc. Chi tiết chỉ hiển thị và phóng to ảnh thật trong DTO; lựa chọn SKU không khả dụng hoặc hết hàng được vô hiệu hóa.

### Module chờ tích hợp

Giỏ hàng, checkout COD, lịch sử/hủy đơn, sửa hồ sơ, đổi mật khẩu, ghi đánh giá và nghiệp vụ Admin nằm ngoài 10B. Route vẫn giữ điều hướng và guard phù hợp. Màn hồ sơ dùng thông tin thật chỉ đọc; các thao tác ghi và thanh toán bị vô hiệu hóa, route nghiệp vụ còn lại hiển thị trạng thái đang được tích hợp. Mã giao diện và mock trước đây được giữ ở các tệp chưa kích hoạt để tái sử dụng sau. Header giữ biểu tượng giỏ hàng và không hiển thị số lượng giả. Các module này sẽ được nối API ở giai đoạn sau.

### Kiểm thử và môi trường

Dùng database demo trên 27019 cho các request đọc và đăng nhập. Đăng ký và các kiểm thử ghi dùng database UUID kiểm thử riêng tại 27018, có seed và index, dọn database của phép kiểm thử sau khi hoàn thành. [Cấu hình local](local-development.md).

- Maven Wrapper chạy đủ 80 test hồi quy, 0 failure/error/skip. `npm run build` thành công. Test client kiểm tra query nhiều giá trị, Bearer, 401/403/404/409, lỗi kết nối, timeout và hủy request.
- Chrome headless kết nối React tại `localhost:5173` và Spring Boot tại `localhost:8080`. 16 nhóm kiểm thử đầu cuối đạt, gồm trang chủ, catalog và phân trang, tìm kiếm và lọc, ba danh sách chuyên đề, chi tiết SKU/ảnh/tồn, đánh giá, lỗi 404, desktop/mobile, đăng nhập và guard hai vai trò, reload, đăng xuất, tài khoản khóa và backend ngừng kết nối rồi khôi phục. Network ghi nhận 103 HTTP 200, một 201, hai 401, một 403, hai 404, một 409 và bốn lỗi kết nối chủ đích. Không có JavaScript exception hoặc cảnh báo console trong các nhóm kiểm thử.
- Trong database riêng, tạo tài khoản qua giao diện trả 201, email trùng trả 409, đúng một CUSTOMER với BCrypt được lưu. Kiểm thử phân trang đánh giá dùng thêm các fixture đơn hoàn thành và review trong database riêng. JWT kiểm thử hiệu lực 15 giây hết hạn, UI xóa token và chuyển về đăng nhập, backend xác nhận token cũ trả 401. Database UUID đã được dọn sau khi kiểm thử.

## Kiểm tra bản chuyển đổi JavaScript ban đầu (trước 10B)

`npm ci` và `npm run build` thành công trên Node.js 24.15.0 và npm 11.12.1. Kiểm tra Chrome headless tại cổng 5173 đã mở danh mục và sản phẩm, tải ảnh, đăng nhập demo, kiểm tra quyền truy cập, mở giỏ, checkout, hồ sơ, lịch sử đơn hàng và các màn quản trị chính. Khi truy cập trực tiếp một số route Admin có lazy loading, React Router cảnh báo thiếu `HydrateFallback` trong console, sau đó vẫn hiển thị màn hình.
