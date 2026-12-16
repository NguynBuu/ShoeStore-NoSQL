# Hướng dẫn phát triển ShoeStore-NoSQL

- Ưu tiên yêu cầu nghiệp vụ đã xác nhận, sáu seed trong `database/seed/`, cấu hình Spring Boot hiện tại, sau đó đến giao diện Figma Make. Dùng mock để trình diễn giao diện.
- Backend dùng Java 21, Spring Boot 4.1.3, Maven Wrapper và Spring Data MongoDB. Package gốc `com.shoestore.backend`. Tổ chức luồng xử lý Controller → Service → Repository → MongoDB. Phần lưu trữ của dự án dùng MongoDB.
- Frontend dùng React, Vite, JS/JSX, npm và Tailwind CSS 4. Duy trì bố cục responsive, token màu, font, ảnh và các tương tác đã có. Dùng alias `@` cho `src/`.
- Guest là khách vãng lai. Tài khoản lưu hai vai trò `CUSTOMER` và `ADMIN`. Phạm vi gồm 10 module trong [yêu cầu](docs/requirements.md), dùng COD và một mức phí giao hàng 30.000 VNĐ.
- Database chính thức `ShoeStore` trên cổng 27017. Dùng đúng `users`, `categories`, `products`, `carts`, `orders`, `reviews`. Giữ seed, ObjectId, tên và kiểu BSON theo [thiết kế database](docs/database-design.md).
- Backend cổng 8080, frontend cổng 5173. Dùng DTO cho REST API, kiểm tra quyền ở backend và xử lý mật khẩu bằng BCrypt khi triển khai xác thực. Loại `passwordHash` khỏi mọi response gửi tới frontend.
- Mốc hiện tại là chuẩn hóa cấu trúc và giao diện demo. Bắt đầu triển khai API, bảo mật và script MongoDB khi có yêu cầu cho giai đoạn tương ứng. Trước khi đưa tính năng vào báo cáo, kiểm tra qua đúng entry point và ghi rõ trạng thái mock hoặc tích hợp.
