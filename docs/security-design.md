# Thiết kế bảo mật

## Xác thực và phân quyền

Spring Security OAuth2 Resource Server xác minh chữ ký HS256 bằng Nimbus. JWT có `iss` là `ShoeStore`, `aud` là `shoestore-api`, `sub` là ObjectId tài khoản, cùng `role`, `iat`, `exp` và `rev`. `rev` là giá trị `updatedAt` theo mili giây. Sau khi kiểm tra chữ ký, claim và thời hạn, `AccountJwtConverter` đọc tài khoản hiện tại trong MongoDB và kiểm tra trạng thái, vai trò và phiên bản. Vai trò lưu trong MongoDB chuyển thành `ROLE_CUSTOMER` hoặc `ROLE_ADMIN`. [Spring Security Resource Server JWT](https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html)

| Phạm vi | Guest | Customer | Admin |
| --- | --- | --- | --- |
| GET health và catalog công khai | Có | Có | Có |
| POST đăng ký và đăng nhập | Có | Có | Có |
| GET hoặc PUT hồ sơ và PUT mật khẩu của chính mình | 401 | Có | Có |
| GET giỏ, POST/PUT/DELETE dòng giỏ | 401 | Chỉ giỏ của mình | 403 |
| `/api/admin/**` | 401 | 403 | Có theo nghiệp vụ |
| Đường dẫn còn lại | Từ chối mặc định | Từ chối mặc định | Từ chối mặc định ngoài nhóm Admin |

Spring Security trả lỗi JSON cùng dạng `{code,message,fieldErrors?}` với Controller. Sai thông tin đăng nhập, email vắng và tài khoản khóa đều trả 401 `INVALID_CREDENTIALS`. Khi email vắng, backend vẫn chạy BCrypt với hash giả tạo riêng khi khởi động để giảm chênh lệch thời gian. Controller dùng DTO tài khoản và chỉ nhận các trường hồ sơ được phép.

## Đăng ký, hồ sơ và hiệu lực token

- Đăng ký chuẩn hóa email về chữ thường, cắt khoảng trắng, kiểm tra trùng và kiểm tra họ tên, số điện thoại Việt Nam, mật khẩu. Backend băm BCrypt với cost 10, luôn tạo trạng thái ACTIVE và role CUSTOMER. Mật khẩu mới cần ít nhất 8 ký tự và tối đa 72 byte UTF-8. [Giới hạn đầu vào BCrypt](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#input-limits-of-bcrypt)
- Trạng thái khóa lưu bằng Boolean `false`. Khóa và mở khóa cập nhật `updatedAt`, nên token cũ tiếp tục bị từ chối sau khi mở khóa. Nếu vai trò trong MongoDB đã đổi, người dùng đăng nhập lại để có token tương ứng.
- Hồ sơ chỉ sửa họ tên và điện thoại. Response `PUT /api/users/me` trả DTO hồ sơ và token thay thế trong header `Authorization`. Client thay token đang giữ bằng token mới. Đổi mật khẩu trả 204 và yêu cầu đăng nhập lại. Các thao tác ghi kiểm tra `updatedAt` để phát hiện thay đổi đồng thời.
- Đăng xuất do client xóa token. Bản sao token còn có thể dùng đến lúc hết hạn hoặc khi tài khoản đổi phiên bản hay bị khóa. Giai đoạn này dùng access token có thời hạn, chưa có refresh token hoặc danh sách thu hồi riêng.

## Cấu hình cục bộ

Chạy PowerShell theo hướng dẫn trong [README](../README.md). `JWT_SECRET` có dạng Base64 từ ít nhất 32 byte ngẫu nhiên. Thiếu khóa, khóa sai định dạng hoặc quá ngắn làm backend từ chối khởi động. `JWT_EXPIRATION_SECONDS` mặc định 3600 và hỗ trợ 1–86400. Lưu khóa ngoài source. Thay khóa làm các token ký bằng khóa cũ mất hiệu lực.

API stateless đọc Bearer token từ header `Authorization`. CSRF được tắt trong cấu hình hiện tại vì trình duyệt không tự đính kèm token như cookie. CORS chỉ cho `http://localhost:5173`, hỗ trợ GET, POST, PUT, PATCH, DELETE và OPTIONS, cho phép `Authorization`, `Content-Type`, `Accept` và expose header `Authorization` cho token thay thế. CORS dùng `allowCredentials=false`.

## Kiểm thử và giới hạn

Chạy bộ kiểm thử từ `backend/` khi MongoDB local đang hoạt động.

```powershell
.\mvnw.cmd '-Dshoestore.verifyMongo=true' '-Dshoestore.verifyWrites=true' test
```

`verifyMongo` đọc `ShoeStore`. `verifyWrites` tạo một database `ShoeStore_test_<UUID>` có 32 ký tự hex, nhập bản sao của sáu seed, tạo index từ manifest kiểm thử rồi dọn đúng database đó sau test. JWT secret test được sinh ngẫu nhiên trong tiến trình. Các ca kiểm tra bao gồm BCrypt của 14 tài khoản seed, JWT hết hạn, sai chữ ký, bị sửa, sai audience, thiếu token, 401, 403, CORS, cập nhật hồ sơ, khóa/mở khóa và hai cập nhật tồn kho đồng thời.

Maven compile thành công và 23 test đạt, gồm 7 test HTTP với database cô lập. Hai request cùng gửi `expectedStock=4` cho một biến thể. Request đặt 8 thành công với HTTP 200 và request còn lại nhận HTTP 409. Biến thể khác vẫn có tồn 4. Cả ba unique index từ manifest trả mã MongoDB 11000 trong các ca ghi trùng tương ứng.

Trong Postman, chọn môi trường local và điền các thông tin demo cục bộ cho hai request đăng nhập. `baseUrl` dùng cho nhóm đọc và xác thực. Muốn chạy nhóm ghi, chuẩn bị bản sao seed trên database kiểm thử, khởi động một backend riêng bằng `SPRING_MONGODB_URI` và `SERVER_PORT`, rồi điền `testBaseUrl`, `testEmail`, `testPassword` và `testNewPassword`. Trước từng request thử nghiệm, collection gọi `/health` và chỉ gửi khi backend xác nhận đang dùng database kiểm thử. Chạy nhóm ghi theo thứ tự để các ID và token được lưu đúng. [Postman pre-request scripts](https://learning.postman.com/docs/tests-and-scripts/write-scripts/pre-request-scripts) · [Collection](../postman/ShoeStore.postman_collection.json)

Đã chạy 51 request và assertion từ collection qua trình kiểm thử Node.js với Spring Boot thật. Nhóm đọc và đăng nhập gồm 35 request trên cổng 8080. Nhóm ghi gồm 16 request trên cổng 8081 với database test riêng. Guard của collection đã chặn request ghi khi trỏ tới `ShoeStore`.

Index duy nhất được kiểm chứng trên database kiểm thử. Các kiểm tra trùng trong Service hoạt động trên database chính thức ở giai đoạn này. Trước khi dùng nhiều writer cần áp dụng và xác minh các ràng buộc duy nhất phù hợp. Backend cục bộ chưa có giới hạn tốc độ đăng nhập hoặc quy trình thu hồi theo từng token. Khi triển khai ngoài máy local, phục vụ qua HTTPS và quản lý vòng đời khóa bên ngoài repository. [Thiết kế database và index](database-design.md)
