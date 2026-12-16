# Lộ trình phát triển

1. **Chuẩn hóa workspace.** Chạy frontend demo với npm, giữ cấu trúc backend và seed, đối chiếu dữ liệu thực tế và thống nhất bản dự thảo DTO/API.
2. **Kết nối MongoDB và tầng dữ liệu.** Đã tạo sáu Document, bốn lớp nhúng, enum và sáu Repository. Đã xác minh `GET /api/health` trả 200 và 503 theo kết nối, cùng kết quả [đọc 123 document](database-design.md#kiểm-tra-mongodb-local).
3. **Danh mục, sản phẩm và tồn kho.** Đã triển khai DTO, validation, xử lý lỗi, API đọc công khai và các Service quản trị nội bộ. Bộ lọc, phân trang, đánh giá tổng hợp và bán chạy lấy dữ liệu từ MongoDB. Xem [API thực tế và Postman](api-contract.md#danh-mục-và-sản-phẩm-đã-triển-khai).
4. **Xác thực và API quản trị.** Đã triển khai Spring Security, JWT, BCrypt, đăng ký, hồ sơ, đổi mật khẩu, khóa/mở khóa khách hàng và API quản trị danh mục, sản phẩm, tồn kho. Đã kiểm chứng cập nhật tồn kho đồng thời và ba unique index trên database kiểm thử cô lập. [Thiết kế bảo mật](security-design.md)
5. **Giỏ hàng Customer.** Xem, thêm, sửa và xóa dòng theo cặp productId–SKU. Đọc giá và tồn kho hiện tại, giữ dòng có issue và kiểm tra phiên bản giỏ khi ghi. [Hợp đồng giỏ hàng](api-contract.md#giỏ-hàng-đã-triển-khai)
6. **Checkout và đơn COD.** Đã triển khai đặt toàn bộ giỏ, xác nhận lại giá và tồn, ghi snapshot PENDING, trừ tồn và làm trống giỏ trong một transaction. Xử lý gửi lại qua `Idempotency-Key` và kiểm thử rollback, cạnh tranh tồn kho và thay đổi giỏ trên replica set riêng. [Luồng checkout](checkout-transaction.md)
7. **Quản lý đơn hàng.** Đã triển khai lịch sử và chi tiết theo quyền sở hữu, bộ lọc và bộ đếm, chuyển trạng thái và hủy đơn. Kiểm thử hoàn tồn, rollback và ghi đồng thời trên replica set riêng. [Luồng quản lý đơn](order-lifecycle.md)
8. **Đánh giá và kiểm duyệt.** Xác minh quyền đánh giá theo đơn COMPLETED, chống đánh giá trùng theo Customer, sản phẩm và đơn. Chuẩn bị metadata đánh giá cho chi tiết đơn và cập nhật kết quả tổng hợp danh mục khi trạng thái kiểm duyệt đổi.
9. **Tích hợp frontend.** Nối từng module với REST sau khi endpoint sẵn sàng, dùng adapter cho DTO, trạng thái, phiên, ảnh và phân trang. Kiểm tra luồng Guest, Customer và Admin.
10. **Kiểm thử và báo cáo.** Bổ sung test nghiệp vụ, HTTP/Postman và E2E trên dữ liệu kiểm thử riêng. Lưu sơ đồ, ảnh chụp và báo cáo trong các thư mục `docs/` tương ứng.
