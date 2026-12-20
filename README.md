# ShoeStore-NoSQL

Đồ án cuối kỳ môn Cơ sở dữ liệu phi quan hệ. ShoeStore là website bán giày với cửa hàng React, khu vực quản trị và thiết kế REST API trên Spring Boot và MongoDB.

## Chạy trên Windows với PowerShell

Cài JDK 21, Node.js 22.22+ (khuyến nghị 24 LTS) và MongoDB Community Server. Mở PowerShell tại thư mục gốc dự án.

```powershell
.\start-demo.ps1
```

Khi kết thúc trình diễn, chạy `.\stop-demo.ps1`.

Script khởi động tự kiểm tra môi trường, chuẩn bị dependencies, mở MongoDB replica set Demo và hai cửa sổ Backend/Frontend. Lần đầu database rỗng sẽ được nạp seed. Dữ liệu demo được dùng lại khi chạy tiếp. JWT secret được tạo ngẫu nhiên trong tiến trình Backend.

- Cửa hàng [http://localhost:5173/](http://localhost:5173/), quản trị [http://localhost:5173/admin](http://localhost:5173/admin).
- Backend [health API](http://localhost:8080/api/health) và [hợp đồng REST API](docs/api-contract.md).
- Hướng dẫn cài đặt, tài khoản demo, kết nối Compass, chạy thủ công và xử lý lỗi trong [HUONG_DAN_CHAY.md](HUONG_DAN_CHAY.md).

## Chức năng và môi trường dữ liệu

- Checkout COD dùng `POST /api/orders` với JWT Customer và header `Idempotency-Key`. Website demo dùng replica set cổng 27019. Kiểm thử checkout dùng replica set riêng trên `127.0.0.1:27018` và database kiểm thử có đủ index. URI mặc định tại cổng 27017 vẫn phục vụ chức năng hiện có. Checkout trên Standalone trả `503 TRANSACTION_UNAVAILABLE`. [Khởi động replica set trên Windows](docs/mongodb-replica-set.md) · [Luồng checkout](docs/checkout-transaction.md)
- Customer có thể xem lịch sử, chi tiết và hủy đơn PENDING của mình. Admin có thể tìm kiếm, xem và chuyển trạng thái đơn trong luồng COD. Hủy đơn hoàn tồn trong MongoDB transaction và cần replica set. [API quản lý đơn](docs/api-contract.md#quản-lý-đơn-hàng-đã-triển-khai)
- Khách có thể đọc đánh giá công khai. Customer có đơn COMPLETED có thể tạo, sửa hoặc xóa mềm đánh giá của mình. Admin có thể ẩn và khôi phục đánh giá. Tạo đánh giá cần unique index trên bộ khách, sản phẩm và đơn. [Quản lý đánh giá](docs/review-management.md)
- Admin có thể đọc `GET /api/admin/dashboard` để xem doanh thu COD theo ngày hoàn thành, thống kê đơn theo ngày tạo, top bán chạy và cảnh báo tồn theo SKU. Dashboard mặc định dùng 365 ngày theo giờ Việt Nam và chạy cả trên MongoDB Standalone. [Dashboard và aggregation](docs/dashboard-aggregation.md)

- MongoDB đã được chuẩn bị riêng. Mở Compass với `mongodb://localhost:27017` và chọn database `ShoeStore`. Xem [hướng dẫn database](database/README.md) để kiểm tra các collection.
- Website demo dùng URI `mongodb://127.0.0.1:27019/ShoeStore_demo?replicaSet=shoestore-demo-rs` với dữ liệu lưu ở `database/website-demo.local`. Chọn môi trường qua `SHOESTORE_MONGODB_URI` và tạo `JWT_SECRET` riêng khi khởi động Backend. Frontend đã tích hợp REST API thật cho catalog, xác thực, giỏ hàng, checkout COD, đơn hàng, hồ sơ, đánh giá và toàn bộ module quản trị. [Môi trường demo, backup và restore](docs/local-development.md) · [Đối chiếu ảnh](docs/image-mapping.md)

## Tích hợp Frontend

- `VITE_API_BASE_URL` mặc định `http://localhost:8080/api`. Cấu hình trong `frontend/.env.local` từ `.env.example`; ảnh `/uploads/products/` dùng origin backend.
- Trang sản phẩm gửi bộ lọc nhiều giá trị và trang hiện tại tới backend. Trang đánh giá công khai dùng rating và phân trang từ backend.
- Đăng ký tạo Customer thật trên database được cấu hình. Kiểm thử ghi cần dùng namespace cô lập, xem [môi trường demo](docs/local-development.md).
- [Chi tiết chuyển đổi frontend](docs/frontend-migration.md#tích-hợp-rest-giai-đoạn-10b).

## Thư mục

| Thư mục | Nội dung |
| --- | --- |
| `backend/` | Spring Boot, API catalog, xác thực JWT và các API quản trị đã phân quyền |
| `frontend/` | Giao diện React Guest, Customer và Admin kết nối REST API |
| `uploads/products/` | 24 ảnh JPEG sản phẩm khớp seed, phục vụ qua Spring Boot |
| `database/` | Sáu tệp Extended JSON mẫu và vị trí dành cho script MongoDB |
| `docs/` | Yêu cầu, kiến trúc, thiết kế dữ liệu, hợp đồng API, ghi chú chuyển đổi và lộ trình |
| `postman/` | Collection API và môi trường local, với nhóm ghi dành riêng cho database kiểm thử |

Xem [yêu cầu nghiệp vụ](docs/requirements.md), [kiến trúc](docs/architecture.md), [hợp đồng API](docs/api-contract.md) và [lộ trình](docs/development-roadmap.md).
