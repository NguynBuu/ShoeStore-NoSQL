# Lộ trình phát triển

1. **Chuẩn hóa workspace.** Chạy frontend demo với npm, giữ cấu trúc backend và seed, đối chiếu dữ liệu thực tế và thống nhất bản dự thảo DTO/API.
2. **Kết nối MongoDB và tầng dữ liệu.** Đã tạo sáu Document, bốn lớp nhúng, enum và sáu Repository. Đã xác minh `GET /api/health` trả 200 và 503 theo kết nối, cùng kết quả [đọc 123 document](database-design.md#kiểm-tra-mongodb-local).
3. **Danh mục, sản phẩm và tồn kho.** Đã triển khai DTO, validation, xử lý lỗi, API đọc công khai và các Service quản trị nội bộ. Bộ lọc, phân trang, đánh giá tổng hợp và bán chạy lấy dữ liệu từ MongoDB. Xem [API thực tế và Postman](api-contract.md#danh-mục-và-sản-phẩm-đã-triển-khai).
4. **Xác thực và API quản trị.** Đã triển khai Spring Security, JWT, BCrypt, đăng ký, hồ sơ, đổi mật khẩu, khóa/mở khóa khách hàng và API quản trị danh mục, sản phẩm, tồn kho. Đã kiểm chứng cập nhật tồn kho đồng thời và ba unique index trên database kiểm thử cô lập. [Thiết kế bảo mật](security-design.md)
5. **Giỏ hàng và đơn COD.** Triển khai giỏ, tính giá và tồn kho phía server, snapshot, xử lý gửi lặp, luồng đơn và hoàn tồn. Thử checkout và hủy đồng thời trước khi kết nối UI.
6. **Đánh giá và báo cáo.** Xác minh quyền đánh giá theo đơn COMPLETED, xử lý kiểm duyệt và aggregation theo thời gian.
7. **Tích hợp frontend.** Nối từng module với REST sau khi endpoint sẵn sàng, dùng adapter cho DTO, trạng thái, phiên, ảnh và phân trang. Kiểm tra luồng Guest, Customer và Admin.
8. **Kiểm thử và báo cáo.** Bổ sung test nghiệp vụ, HTTP/Postman và E2E trên dữ liệu kiểm thử riêng. Lưu sơ đồ, ảnh chụp và báo cáo trong các thư mục `docs/` tương ứng.
