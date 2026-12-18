# ShoeStore-NoSQL

Đồ án cuối kỳ môn Cơ sở dữ liệu phi quan hệ. ShoeStore là website bán giày với cửa hàng React, khu vực quản trị và thiết kế REST API trên Spring Boot và MongoDB.

## Chạy trên Windows với PowerShell

- Frontend dùng Node.js 22.22+ (khuyến nghị 24 LTS) và npm, React 19, Vite 8 và Tailwind CSS 4. Chạy các lệnh sau từ thư mục gốc.

  ```powershell
  cd frontend
  npm install
  if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
  npm run dev
  ```

  Mở [cửa hàng](http://localhost:5173/) hoặc [trang quản trị](http://localhost:5173/admin). Frontend giai đoạn 10B đọc catalog, danh mục, đánh giá công khai và xác thực bằng REST. Màn hình đăng nhập có nút chọn email seed cấu hình qua Vite, nhập mật khẩu theo `database/seed/HUONG_DAN.txt`. JWT lưu tập trung trong trình duyệt và hồ sơ được xác minh qua `/api/users/me` khi tải lại. Dùng `npm run build` để tạo `frontend/dist/`.

- Backend dùng JDK 21, Maven Wrapper, Spring Boot 4.1.3, Spring Web MVC, Spring Data MongoDB và Spring Security OAuth2 Resource Server. Tạo khóa JWT ngẫu nhiên trong terminal PowerShell chạy Backend.

  ```powershell
  $jwtBytes = New-Object byte[] 32
  $jwtRng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  try { $jwtRng.GetBytes($jwtBytes) } finally { $jwtRng.Dispose() }
  $env:JWT_SECRET = [Convert]::ToBase64String($jwtBytes)
  $env:JWT_EXPIRATION_SECONDS = '3600'

  $env:SHOESTORE_MONGODB_URI = 'mongodb://127.0.0.1:27019/ShoeStore_demo?replicaSet=shoestore-demo-rs'
  $env:SHOESTORE_UPLOADS_DIRECTORY = (Resolve-Path uploads).Path
  cd backend
  .\mvnw.cmd -DskipTests compile
  .\mvnw.cmd spring-boot:run
  ```

  Backend lắng nghe tại cổng 8080. Ảnh sản phẩm được phục vụ công khai qua GET/HEAD tại [ví dụ ảnh Nike](http://localhost:8080/uploads/products/nike-air-force-1.jpg). Biến `SHOESTORE_UPLOADS_DIRECTORY` mặc định trỏ tới `../uploads` khi chạy từ backend. Danh mục và sản phẩm công khai, xác thực, hồ sơ, quản lý khách hàng, API quản trị catalog và giỏ hàng Customer đã có endpoint. [Hợp đồng REST API](docs/api-contract.md) · [Thiết kế bảo mật](docs/security-design.md)

- Checkout COD dùng `POST /api/orders` với JWT Customer và header `Idempotency-Key`. Chạy với replica set riêng trên `127.0.0.1:27018` và database kiểm thử có đủ index. URI mặc định tại cổng 27017 vẫn phục vụ chức năng hiện có. Checkout trên Standalone trả `503 TRANSACTION_UNAVAILABLE`. [Khởi động replica set trên Windows](docs/mongodb-replica-set.md) · [Luồng checkout](docs/checkout-transaction.md)
- Customer có thể xem lịch sử, chi tiết và hủy đơn PENDING của mình. Admin có thể tìm kiếm, xem và chuyển trạng thái đơn trong luồng COD. Hủy đơn hoàn tồn trong MongoDB transaction và cần replica set. [API quản lý đơn](docs/api-contract.md#quản-lý-đơn-hàng-đã-triển-khai)
- Khách có thể đọc đánh giá công khai. Customer có đơn COMPLETED có thể tạo, sửa hoặc xóa mềm đánh giá của mình. Admin có thể ẩn và khôi phục đánh giá. Tạo đánh giá cần unique index trên bộ khách, sản phẩm và đơn. [Quản lý đánh giá](docs/review-management.md)
- Admin có thể đọc `GET /api/admin/dashboard` để xem doanh thu COD theo ngày hoàn thành, thống kê đơn theo ngày tạo, top bán chạy và cảnh báo tồn theo SKU. Dashboard mặc định dùng 365 ngày theo giờ Việt Nam và chạy cả trên MongoDB Standalone. [Dashboard và aggregation](docs/dashboard-aggregation.md)

- MongoDB đã được chuẩn bị riêng. Mở Compass với `mongodb://localhost:27017` và chọn database `ShoeStore`. Xem [hướng dẫn database](database/README.md) để kiểm tra các collection.
- Website demo dùng URI `mongodb://127.0.0.1:27019/ShoeStore_demo?replicaSet=shoestore-demo-rs` với dữ liệu lưu ở `database/website-demo.local`. Chọn môi trường qua `SHOESTORE_MONGODB_URI` và tạo `JWT_SECRET` riêng khi khởi động Backend. Frontend dùng API thật cho xác thực, trang chủ, danh mục, danh sách và chi tiết sản phẩm. Giỏ, checkout, đơn hàng, sửa hồ sơ/mật khẩu, ghi review và các module quản trị hiện hiển thị trạng thái chưa tích hợp. [Môi trường demo, backup và restore](docs/local-development.md) · [Đối chiếu ảnh](docs/image-mapping.md)

## Phạm vi tích hợp 10B

- `VITE_API_BASE_URL` mặc định `http://localhost:8080/api`. Cấu hình trong `frontend/.env.local` từ `.env.example`; ảnh `/uploads/products/` dùng origin backend.
- Trang sản phẩm gửi bộ lọc nhiều giá trị và trang hiện tại tới backend. Trang đánh giá công khai dùng rating và phân trang từ backend.
- Đăng ký tạo Customer thật trên database được cấu hình. Kiểm thử ghi cần dùng namespace cô lập, xem [môi trường demo](docs/local-development.md).
- [Chi tiết chuyển đổi frontend và các module còn lại](docs/frontend-migration.md#tích-hợp-rest-giai-đoạn-10b).

## Thư mục

| Thư mục | Nội dung |
| --- | --- |
| `backend/` | Spring Boot, API catalog, xác thực JWT và các API quản trị đã phân quyền |
| `frontend/` | Giao diện React Guest, Customer và Admin, xác thực JWT và catalog qua REST |
| `uploads/products/` | 24 ảnh JPEG sản phẩm khớp seed, phục vụ qua Spring Boot |
| `database/` | Sáu tệp Extended JSON mẫu và vị trí dành cho script MongoDB |
| `docs/` | Yêu cầu, kiến trúc, thiết kế dữ liệu, hợp đồng API, ghi chú chuyển đổi và lộ trình |
| `postman/` | Collection API và môi trường local, với nhóm ghi dành riêng cho database kiểm thử |

Xem [yêu cầu nghiệp vụ](docs/requirements.md), [kiến trúc](docs/architecture.md), [hợp đồng API](docs/api-contract.md) và [lộ trình](docs/development-roadmap.md).
