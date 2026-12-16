# Kiến trúc

```mermaid
flowchart LR
    UI["React + Vite · 5173"] -->|Hiện tại| Mock["Service demo · localStorage"]
    UI -.->|REST JSON dự kiến| Controller["Spring Boot Controller · 8080"]
    Controller -.-> Service["Service nghiệp vụ dự kiến"]
    Service -.-> Repository["6 MongoRepository"]
    Repository --> MongoDB["MongoDB ShoeStore · 27017"]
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
├── database/{seed,scripts}/
├── docs/{diagrams,screenshots,report}/
└── postman/
```

Backend đã có sáu Document, bốn lớp nhúng và sáu `MongoRepository<…, ObjectId>` với truy vấn cơ bản theo thuộc tính. `HealthController` lấy database từ `MongoTemplate` và gửi `ping` qua MongoDB driver với thời hạn 2 giây. Test tích hợp chạy theo yêu cầu trên database đã có seed và chỉ đếm, đọc, đối chiếu dữ liệu. Xem [ánh xạ và lệnh kiểm tra](database-design.md#ánh-xạ-spring-data-mongodb).
