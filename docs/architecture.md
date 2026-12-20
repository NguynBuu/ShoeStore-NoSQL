# Kiến trúc

```mermaid
flowchart LR
    UI["React + Vite · 5173"] -->|Hiện tại| Mock["Service demo · localStorage"]
    UI -.->|Tích hợp dự kiến| Security["Spring Security · 8080"]
    Security -->|GET / HEAD công khai| Images["ProductImageController"]
    Images --> Storage["ProductImageStorage · uploads/products"]
    Security --> Controller["Controller công khai, tài khoản và quản trị"]
    Security -->|Kiểm tra tài khoản hiện tại khi có JWT| Data
    Controller --> Service["UserService, CategoryService và ProductService"]
    Service --> Data["MongoRepository và MongoTemplate"]
    Inventory["InventoryService"] --> Data
    Data --> MongoDB["MongoDB ShoeStore · 27017"]
    Health["GET /api/health"] -->|MongoTemplate · ping| MongoDB
```

Frontend hiện trình diễn các luồng bằng dữ liệu mô phỏng. Khi tích hợp, DTO và lớp service frontend sẽ chuyển đổi dữ liệu API thành dạng các màn hình cần. Controller chịu trách nhiệm HTTP và kiểm tra đầu vào, Service xử lý phân quyền và quy tắc nghiệp vụ, Repository đọc ghi bằng Spring Data MongoDB. Phản hồi HTTP sử dụng DTO riêng với trường đã chọn cho từng quyền truy cập.

```text
ShoeStore-NoSQL/
├── backend/
│   ├── .mvn/wrapper/
│   └── src/
│       ├── main/
│       │   ├── java/com/shoestore/backend/
│       │   │   ├── BackendApplication.java
│       │   │   ├── config/  controller/  repository/  service/
│       │   │   ├── document/embedded/
│       │   │   ├── dto/request/  dto/response/
│       │   │   └── enums/  security/  exception/
│       │   └── resources/application.properties
│       └── test/
├── frontend/
│   ├── public/images/
│   └── src/
│       ├── components/{admin,layout,order,product,ui}/
│       ├── constants/  context/  data/  hooks/  layouts/
│       ├── pages/{admin,customer}/
│       ├── services/  utils/
│       └── App.jsx  main.jsx  routes.jsx  index.css
├── uploads/products/
├── database/{seed,scripts}/
├── docs/{diagrams,screenshots,report}/
└── postman/
```

Backend đã có sáu Document, bốn lớp nhúng và sáu `MongoRepository<…, ObjectId>` với truy vấn cơ bản theo thuộc tính. `HealthController` lấy database từ `MongoTemplate` và gửi `ping` qua MongoDB driver với thời hạn 2 giây. Test tích hợp chạy theo yêu cầu trên database đã có seed và chỉ đếm, đọc, đối chiếu dữ liệu. Xem [ánh xạ và lệnh kiểm tra](database-design.md#ánh-xạ-spring-data-mongodb).

`CategoryController` và `ProductController` phục vụ các GET công khai. `CategoryService`, `ProductService` và `InventoryService` có thao tác quản trị nội bộ. `CatalogQueries` xây dựng truy vấn MongoDB, `CatalogMapper` chuyển Document sang DTO và `GlobalExceptionHandler` thống nhất lỗi HTTP. Các lớp trong `dto/request` và `dto/response` mô tả dữ liệu danh mục, sản phẩm, bộ lọc và tồn kho. Xem [hợp đồng REST API](api-contract.md).

`SecurityConfig` áp dụng Spring Security stateless trước Controller. `AccountJwtConverter` đọc tài khoản hiện tại từ MongoDB khi có JWT hợp lệ. `SecurityErrors` trả JSON cho lỗi xác thực và phân quyền trong filter chain. Các Controller quản trị gọi lại Service giai đoạn 03 dưới quyền `ROLE_ADMIN`. `UserService` quản lý BCrypt, hồ sơ, tìm kiếm và khóa tài khoản khách hàng. Xem [thiết kế bảo mật](security-design.md).

`CartController` nhận JWT Customer và truyền ObjectId chủ tài khoản cho `CartService`. Service dùng `CartRepository` để đọc giỏ theo chủ sở hữu, đọc catalog theo nhóm để tạo DTO và dùng `MongoTemplate` cho thao tác ghi có điều kiện theo phiên bản giỏ. `OrderPricing` tập trung phí giao để luồng đặt hàng có thể dùng cùng quy tắc. [Hợp đồng giỏ hàng](api-contract.md#giỏ-hàng-đã-triển-khai)

`OrderController` chuyển chủ tài khoản, khóa đặt hàng và nội dung khách xác nhận cho `OrderService`. `MongoTransactionManager` liên kết session với cùng `MongoDatabaseFactory` mà Spring dùng cho `CartRepository`, các repository catalog và `MongoTemplate`. `CheckoutDatabase` kiểm tra replica set và unique index trước khi ghi. Bên trong transaction, `OrderService` dùng logic kiểm tra catalog và đơn giá của giỏ, cập nhật tồn kho và giỏ có điều kiện rồi lưu snapshot đơn. [Luồng transaction và retry](checkout-transaction.md)

`OrderController` và `AdminOrderController` dùng chung `OrderManagementService` cho quản lý đơn sau checkout. `OrderQueries` áp dụng quyền sở hữu ở MongoDB, phân trang và đếm bằng aggregation, đồng thời giới hạn dữ liệu Customer lấy qua `$lookup`. `OrderTransitions` kiểm tra luật chuyển trạng thái. Các lần chuyển tiếp dùng conditional update trên một document. Hủy và hoàn tồn dùng chung transaction manager với checkout, đọc lại trạng thái và quyền trước lần ghi rồi mới cộng tồn đúng SKU. [Luồng quản lý đơn](order-lifecycle.md)

`ReviewController` và `AdminReviewController` gọi `ReviewService` để kiểm tra đơn COMPLETED, quyền sở hữu và trạng thái kiểm duyệt. `ReviewQueries` kiểm tra unique index khi tạo, dùng conditional update cho sửa, xóa mềm và kiểm duyệt, rồi giới hạn các phép `$lookup` theo DTO. API đánh giá công khai dùng lại điểm tổng hợp của catalog. Chi tiết đơn Customer tải metadata đánh giá theo lô. [Quản lý đánh giá](review-management.md)

`AdminDashboardController` dùng nhánh bảo mật `/api/admin/**` hiện có. `DashboardService` chuẩn hóa ngày nghiệp vụ, điền tháng và trạng thái trống, kiểm tra tổng Int64. `DashboardQueries` dùng chung bộ thực thi aggregation của catalog để đọc đơn, sản phẩm, danh mục và người dùng. `$facet` dùng chung tập đơn cho nhóm doanh thu theo ngày hoàn thành và cho nhóm đơn theo ngày tạo. Đây là endpoint chỉ đọc và hoạt động trên Standalone. [Kiến trúc Dashboard](dashboard-aggregation.md)

URI mặc định của Backend vẫn dùng `ShoeStore` tại 27017. Khi chạy website demo, đặt `SHOESTORE_MONGODB_URI` để toàn bộ Repository, MongoTemplate và transaction manager dùng `ShoeStore_demo` tại 27019. Replica set riêng ở 27018 phục vụ các bài kiểm thử transaction. Vite phục vụ static assets của giao diện mock. Spring Boot phục vụ ảnh sản phẩm tại /uploads/products/ qua ProductImageController. ProductImageStorage dùng thư mục được cấu hình bằng SHOESTORE_UPLOADS_DIRECTORY, kiểm tra tên và đường dẫn thực. CatalogImages dùng cùng storage để chọn ảnh dự phòng khi file thiếu. [Sơ đồ ba môi trường](local-development.md)
