# Hướng dẫn chạy ShoeStore-NoSQL trên Windows

ShoeStore là website đồ án bán giày, sử dụng React, Spring Boot và MongoDB. Chạy bằng hai script ở thư mục gốc dự án.

## 1. Cài môi trường lần đầu

- JDK **21** (có thể dùng Eclipse Temurin). Đảm bảo `java --version` và `javac --version` đều là phiên bản 21, đặt `JAVA_HOME` hoặc thêm thư mục `bin` của JDK vào PATH.
- Node.js **22.22 trở lên**, khuyến nghị 24 LTS, kèm npm. Kiểm tra bằng `node -v` và `npm.cmd -v`.
- MongoDB Community Server, khuyến nghị bản 8.x. Cần có tệp `mongod.exe`. MongoDB Compass là công cụ tùy chọn để xem dữ liệu.
- Kết nối Internet ở lần chạy đầu để Maven Wrapper và npm tải các thư viện còn thiếu.

Giải nén hoặc clone dự án vào một thư mục có quyền ghi. Mở PowerShell tại thư mục gốc (nơi có `start-demo.ps1`).

## 2. Khởi động và dừng

```powershell
.\start-demo.ps1
```

Nếu MongoDB được cài ở vị trí riêng, truyền đường dẫn thực tế của máy, ví dụ:

```powershell
.\start-demo.ps1 -MongodPath 'C:\Program Files\MongoDB\Server\8.0\bin\mongod.exe'
```

Script tự kiểm tra môi trường, cài thư viện thiếu, khởi động MongoDB replica set Demo trên cổng 27019, nhập dữ liệu mẫu khi database rỗng và tạo JWT secret ngẫu nhiên cho tiến trình Backend. Backend và Frontend mở trong hai cửa sổ riêng. Đợi thông báo **ShoeStore demo đã sẵn sàng** trước khi truy cập.

| Địa chỉ | Mục đích |
| --- | --- |
| http://localhost:5173/ | Cửa hàng |
| http://localhost:5173/admin | Quản trị |
| http://localhost:8080/api/health | Kiểm tra Backend, database phải là `ShoeStore_demo` |

URI kết nối Compass (chọn database `ShoeStore_demo`):

```text
mongodb://127.0.0.1:27019/ShoeStore_demo?replicaSet=shoestore-demo-rs
```

| Vai trò | Email | Mật khẩu demo |
| --- | --- | --- |
| Customer | khachhang01@example.com | `Demo123!@` |
| Admin | admin@example.com | `Demo123!@` |

Mật khẩu trên chỉ dùng cho dữ liệu mẫu. Sau khi chạy lại Backend, đăng nhập lại nếu JWT cũ hết hiệu lực.

Dừng demo từ thư mục gốc:

```powershell
.\stop-demo.ps1
```

Script chỉ dừng Backend, Frontend và MongoDB do chính script khởi động. Nếu MongoDB Demo đã được mở thủ công, tiến trình đó được giữ lại. Dữ liệu và các lần thay đổi khi trình diễn lưu trong `database/website-demo.local/data/`, được dùng tiếp ở lần chạy sau. Log Backend và trạng thái PID nằm trong `.demo-runtime.local/`. Không đưa hai thư mục này, backup hoặc file chứa secret lên Git.

Nếu PowerShell chặn script theo execution policy, dùng lệnh sau cho từng phiên chạy:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\start-demo.ps1
```

Khi dừng, dùng cùng lệnh với `-File .\stop-demo.ps1`.

## 3. Chạy thủ công khi cần

Nếu script đã mở một phần demo, chạy `stop-demo.ps1` trước để giải phóng các tiến trình do script quản lý. Sau đó thực hiện tại thư mục gốc:

**MongoDB Demo** (thay đường dẫn MongoDB cho đúng máy)

```powershell
Push-Location backend
.\mvnw.cmd -DskipTests compile
Pop-Location

.\database\scripts\checkout-replica.ps1 -Environment Demo -Action Start -MongodPath 'C:\Program Files\MongoDB\Server\8.0\bin\mongod.exe'
.\database\scripts\checkout-replica.ps1 -Environment Demo -Action Seed
```

Lệnh Seed kiểm tra dữ liệu trước khi nhập. Chỉ database demo rỗng mới được khởi tạo.

**Backend** — mở một cửa sổ PowerShell tại thư mục gốc

```powershell
$jwtBytes = New-Object byte[] 32
$jwtRng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try { $jwtRng.GetBytes($jwtBytes) } finally { $jwtRng.Dispose() }
$env:JWT_SECRET = [Convert]::ToBase64String($jwtBytes)
$env:JWT_EXPIRATION_SECONDS = '3600'
$env:SHOESTORE_MONGODB_URI = 'mongodb://127.0.0.1:27019/ShoeStore_demo?replicaSet=shoestore-demo-rs'
$env:SHOESTORE_UPLOADS_DIRECTORY = (Resolve-Path uploads).Path
Set-Location backend
.\mvnw.cmd spring-boot:run
```

**Frontend** — mở một cửa sổ PowerShell khác tại thư mục gốc

```powershell
Set-Location frontend
npm.cmd ci
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
$env:VITE_API_BASE_URL = 'http://localhost:8080/api'
npm.cmd run dev
```

Khi dừng thủ công, nhấn Ctrl+C tại cửa sổ Frontend và Backend, sau đó chạy từ thư mục gốc:

```powershell
.\database\scripts\checkout-replica.ps1 -Environment Demo -Action Stop
```

## 4. Xử lý lỗi thường gặp

| Hiện tượng | Cách xử lý |
| --- | --- |
| JWT_SECRET thiếu hoặc quá ngắn | Chạy bằng `start-demo.ps1` hoặc tạo khóa ngẫu nhiên 32 byte theo lệnh Backend ở trên. Sau khi khởi động lại, đăng xuất và đăng nhập lại. |
| MongoDB không kết nối, replica set chưa PRIMARY | Kiểm tra `mongod.exe` và chạy `.\database\scripts\checkout-replica.ps1 -Environment Demo -Action Check`. URI phải trỏ tới cổng 27019, tên set `shoestore-demo-rs` và database `ShoeStore_demo`. Xem `database/website-demo.local/data/mongod.log`. |
| Cổng 8080, 5173 hoặc 27019 bị chiếm | Chạy `netstat -ano` và xem dòng LISTENING của cổng bị chiếm. Dùng `Get-Process -Id <PID>` để nhận diện ứng dụng và đóng đúng ứng dụng đang chiếm cổng. |
| Health API hoặc Frontend chờ quá lâu | Xem cửa sổ Frontend và `.demo-runtime.local/backend.log`. Chạy stop rồi start lại với `-StartupTimeoutSeconds 600` nếu lần đầu tải dependencies lâu. |
| Maven Wrapper báo Cannot index into a null array | Dùng start-demo.ps1, script xử lý lỗi tương thích PowerShell 5.1. Nếu chạy thủ công, có thể dùng Maven 3.10.x đã cài và thay `mvnw.cmd` bằng `mvn.cmd`. |
| Maven/npm tải thư viện thất bại | Kiểm tra Internet và proxy, sau đó chạy lại. Nếu node_modules bị lỗi, chạy `npm.cmd ci` trong frontend. |

MongoDB chính thức dùng cổng 27017. Website demo dùng replica set riêng cổng 27019 để checkout COD và hoàn tồn kho trong transaction. Xem thêm [README](README.md) và [môi trường demo](docs/local-development.md).
