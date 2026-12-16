# Lộ trình phát triển

1. **Chuẩn hóa workspace.** Chạy frontend demo với npm, giữ cấu trúc backend và seed, đối chiếu dữ liệu thực tế và thống nhất bản dự thảo DTO/API.
2. **Kết nối MongoDB và tầng dữ liệu.** Đã tạo sáu Document, bốn lớp nhúng, enum và sáu Repository. Đã xác minh `GET /api/health` trả 200 và 503 theo kết nối, cùng kết quả [đọc 123 document](database-design.md#kiểm-tra-mongodb-local).
3. **DTO, xác thực và API danh mục.** Thống nhất chuyển đổi ObjectId, Instant và trạng thái Boolean sang DTO, xử lý lỗi và validation. Sau đó triển khai BCrypt, cơ chế phiên và bảo vệ tài nguyên, rồi thêm hồ sơ, quản lý tài khoản, danh mục, sản phẩm, biến thể và truy vấn. Chuẩn bị index và schema validation trên database kiểm thử khi có yêu cầu.
4. **Giỏ hàng và đơn COD.** Triển khai giỏ, tính giá và tồn kho phía server, snapshot, xử lý gửi lặp, luồng đơn và hoàn tồn. Thử checkout và hủy đồng thời trước khi kết nối UI.
5. **Đánh giá và báo cáo.** Xác minh quyền đánh giá theo đơn COMPLETED, xử lý kiểm duyệt và aggregation theo thời gian.
6. **Tích hợp frontend.** Nối từng module với REST sau khi endpoint sẵn sàng, dùng adapter cho DTO, trạng thái, phiên, ảnh và phân trang. Kiểm tra luồng Guest, Customer và Admin.
7. **Kiểm thử và báo cáo.** Bổ sung test nghiệp vụ, HTTP/Postman và E2E trên dữ liệu kiểm thử riêng. Lưu sơ đồ, ảnh chụp và báo cáo trong các thư mục `docs/` tương ứng.
