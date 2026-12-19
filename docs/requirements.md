# Yêu cầu nghiệp vụ

Guest xem, tìm kiếm sản phẩm và đăng ký hoặc đăng nhập. Customer quản lý tài khoản, giỏ hàng, đơn COD và đánh giá của mình. Admin quản lý danh mục, sản phẩm, tồn kho, đơn hàng, tài khoản khách hàng, đánh giá và xem báo cáo. Hai vai trò lưu trong database là `CUSTOMER` và `ADMIN`.

| Module | Quy tắc |
| --- | --- |
| 1. Xác thực và hồ sơ | Email duy nhất, tài khoản đăng ký luôn là CUSTOMER. Backend băm mật khẩu bằng BCrypt và kiểm tra vai trò và trạng thái tài khoản cho mỗi thao tác yêu cầu xác thực. |
| 2. Danh mục | Admin quản lý thông tin và trạng thái. Cửa hàng chỉ hiển thị danh mục đang hoạt động. |
| 3. Sản phẩm và tồn kho | Sản phẩm có nhiều biến thể nhúng, chung giá bán. SKU và cặp size–màu duy nhất trong mỗi sản phẩm. Tồn kho nguyên và không âm. |
| 4. Tìm kiếm và lọc | Cửa hàng hỗ trợ tìm, lọc, sắp xếp và phân trang. Điều kiện size, màu và tồn kho phải cùng khớp một biến thể đang bán. |
| 5. Giỏ hàng | Tối đa một giỏ lưu cho mỗi Customer. Thêm vào giỏ giữ nguyên tồn kho. |
| 6. Đặt hàng COD | Kiểm tra lại giỏ, giá, trạng thái bán và tồn kho. Phí giao 30.000 VNĐ. Lưu snapshot tên, ảnh, SKU, size, màu và giá, trừ tồn khi tạo đơn thành công. |
| 7. Đơn hàng | Luồng chính PENDING → CONFIRMED → SHIPPING → COMPLETED. Customer xác nhận đã nhận hàng để chuyển đơn SHIPPING của mình sang COMPLETED và chỉ hủy đơn PENDING của mình. Admin hủy được đơn PENDING hoặc CONFIRMED. Mỗi đơn bị hủy hoàn tồn kho đúng một lần. |
| 8. Tài khoản khách hàng | Admin tra cứu, khóa và mở khóa tài khoản CUSTOMER. |
| 9. Báo cáo | Doanh thu chỉ lấy đơn COMPLETED. Xếp hạng bán chạy theo tổng số lượng trên các dòng hàng của đơn COMPLETED. |
| 10. Đánh giá | Customer chỉ đánh giá sản phẩm đã mua trong đơn COMPLETED của mình. Một đánh giá cho mỗi bộ userId, productId, orderId. Điểm nguyên 1–5 và bình luận tối đa 500 ký tự. Chỉ VISIBLE được công khai và tính trung bình. Admin có thể ẩn đánh giá, nội dung thuộc về tác giả. |

Ngoài phạm vi đồ án gồm voucher, thanh toán trực tuyến, đổi trả, hoàn tiền, nhân viên, nhà cung cấp, nhiều kho, blog, chatbot, wishlist và tích điểm.
