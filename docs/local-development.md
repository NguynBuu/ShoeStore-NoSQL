# Môi trường website demo trên Windows

```mermaid
flowchart LR
    Original["ShoeStore · 27017 · Standalone"] -->|"Backup chỉ đọc"| Archive["Canonical Extended JSON"]
    Archive -->|"Khởi tạo"| Demo["ShoeStore_demo · 27019 · shoestore-demo-rs"]
    Archive -->|"Kiểm thử restore rồi dọn"| Restore["ShoeStore_demo_restore_UUID"]
    Test["ShoeStore_test và DB UUID kiểm thử"] --- TestSet["27018 · shoestore-rs"]
    Backend["Spring Boot local"] --> Demo
    Vite["React/Vite · mock"] --> Assets["/images/products/…"]
```

| Môi trường | Địa chỉ và thư mục | Mục đích |
| --- | --- | --- |
| `ShoeStore` | `localhost:27017`, MongoDB Standalone đang có | Dữ liệu gốc, chỉ đọc và backup trong 10A |
| `ShoeStore_test` / UUID kiểm thử | `127.0.0.1:27018`, `shoestore-rs`, `database/checkout-replica.local`. Các bài test Standalone cũ dùng DB UUID riêng | Checkout COD, hủy, hoàn tồn, đánh giá và rollback |
| `ShoeStore_demo` | `127.0.0.1:27019`, `shoestore-demo-rs`, `database/website-demo.local/data` | Dữ liệu bền vững dành cho website demo |

Máy đã kiểm chứng dùng `D:\MongoDB\bin\mongod.exe` và MongoDB Community 8.3.11. Hai replica set single-node bind loopback. Script đối chiếu port, tên set, member PRIMARY và dbPath. Profile Test giữ mặc định cổng 27018. Dữ liệu demo, log và backup nằm dưới `database/website-demo.local/`, được bỏ qua theo quy tắc Git `*.local`. [MongoDB về replica set](https://www.mongodb.com/docs/manual/replication/)

## Khởi tạo demo

Chạy PowerShell từ thư mục gốc sau khi build backend để có MongoDB Java Driver trong Maven cache. Chỉ định `-MavenRepository` nếu dùng cache ở đường dẫn khác.

```powershell
$ErrorActionPreference = 'Stop'
.\database\scripts\checkout-replica.ps1 -Environment Demo -Action Start -MongodPath 'D:\MongoDB\bin\mongod.exe'

$archiveName = .\database\scripts\checkout-replica.ps1 -Environment Demo -Action BackupOriginal |
    Where-Object { $_ -like 'Backup archive: *' } |
    ForEach-Object { $_.Substring('Backup archive: '.Length) }

.\database\scripts\checkout-replica.ps1 -Environment Demo -Action RestoreCheck -ArchiveName $archiveName
.\database\scripts\checkout-replica.ps1 -Environment Demo -Action Seed -ArchiveName $archiveName
.\database\scripts\checkout-replica.ps1 -Environment Demo -Action SyncImages
.\database\scripts\checkout-replica.ps1 -Environment Demo -Action DemoSnapshot
```

Bỏ `-ArchiveName` ở lệnh `Seed` để nhập sáu file seed. Lệnh nạp dữ liệu trong một transaction sau khi chuẩn bị collection. Nếu demo đã chứa document, lệnh chạy lại giữ dữ liệu hiện tại. Nếu cần hoàn tất phần index sau khi khởi tạo gián đoạn, chạy `-Environment Demo -Action ApplyIndexes`. Công cụ kiểm tra khóa trùng theo collation và partial filter trước khi áp dụng bảy unique index và hai index Dashboard, rồi đối chiếu định nghĩa thực tế. [Unique indexes](../database/scripts/catalog-unique-indexes.json) · [Dashboard indexes](../database/scripts/dashboard-indexes.json)

## Backup, restore và reset chủ đích

Máy kiểm thử chưa có `mongodump` hoặc `mongorestore`. Driver xuất từng collection thành NDJSON Canonical Extended JSON, ghi số document, SHA-256 và metadata index. Cách này giữ ObjectId, Date, Int32, Int64, Double, Boolean và giá trị tham chiếu. Archive Standalone được đối chiếu với lần đọc ngay sau khi xuất. Backup demo dùng snapshot session cho sáu collection. Đây là backup logic cho database demo, giới hạn ở dữ liệu và metadata index. Khôi phục tạo lại index theo manifest repository. [MongoDB Extended JSON](https://www.mongodb.com/docs/manual/reference/mongodb-extended-json/)

```powershell
.\database\scripts\checkout-replica.ps1 -Environment Demo -Action BackupDemo
```

Lấy tên in sau `Backup archive:` để chạy `RestoreCheck -ArchiveName <tên-archive>`. Công cụ kiểm tra checksum, khôi phục vào `ShoeStore_demo_restore_<UUID>`, so sánh BSON, kiểm chứng index và dọn đúng database tạm. Archive nằm trong `database/website-demo.local/backups/` và chứa dữ liệu tài khoản fixture, gồm bcrypt hash.

Reset cần dừng các tiến trình ghi vào demo rồi chủ động gọi lệnh sau. Công cụ xác thực replica và dbPath, kiểm tra tên xác nhận, lưu backup mới và chỉ drop `ShoeStore_demo`. Sau đó có thể chạy `Seed` rồi `SyncImages`. Quy trình 10A không thực hiện reset demo.

```powershell
.\database\scripts\checkout-replica.ps1 -Environment Demo -Action ResetDemo -ConfirmReset ShoeStore_demo
```

## Chạy và dừng ứng dụng

Từ thư mục gốc, mở terminal riêng cho Backend. Tạo khóa JWT ngẫu nhiên chỉ trong tiến trình đang dùng. URI mặc định của ứng dụng vẫn trỏ tới Standalone.

```powershell
$env:SHOESTORE_MONGODB_URI = 'mongodb://127.0.0.1:27019/ShoeStore_demo?replicaSet=shoestore-demo-rs'
$env:JWT_EXPIRATION_SECONDS = '3600'
$demoJwtBytes = New-Object byte[] 32
$demoRng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try { $demoRng.GetBytes($demoJwtBytes) } finally { $demoRng.Dispose() }
$env:JWT_SECRET = [Convert]::ToBase64String($demoJwtBytes)
Set-Location backend
.\mvnw.cmd spring-boot:run
```

`GET http://localhost:8080/api/health` trả `status: UP` và `database: ShoeStore_demo`. Tài khoản backend seed là `khachhang01@example.com` và `admin@example.com`, với mật khẩu trong `database/seed/HUONG_DAN.txt`. Frontend mock dùng tập tài khoản riêng.

Từ terminal khác, chạy `Set-Location frontend` rồi `npm.cmd run dev` để mở giao diện mock và phục vụ ảnh static. Dùng Ctrl+C trong terminal đã chạy để dừng Backend hoặc Vite. Từ thư mục gốc, dùng `Check` để kiểm tra PRIMARY và `Stop` để dừng đúng MongoDB demo. Lần chạy `Start` kế tiếp dùng lại dbPath.

```powershell
.\database\scripts\checkout-replica.ps1 -Environment Demo -Action Check
.\database\scripts\checkout-replica.ps1 -Environment Demo -Action Stop
```

Dùng profile Test cho các request ghi thử nghiệm. Guard Postman hiện có vẫn chỉ chấp nhận database kiểm thử. [Môi trường test](mongodb-replica-set.md) · [Đối chiếu ảnh](image-mapping.md)

## Kết quả xác minh giai đoạn 10A

| Collection | Document trong demo |
| --- | ---: |
| `users` | 14 |
| `categories` | 6 |
| `products` | 24 |
| `carts` | 11 |
| `orders` | 32 |
| `reviews` | 36 |
| **Tổng** | **123** |

- Khôi phục thử cả archive gốc và archive demo sau đồng bộ ảnh. Mỗi lần đối chiếu 123 document theo BSON và đủ chín index từ manifest, rồi dọn database restore riêng. Bản sao demo trước đồng bộ có cùng SHA-256 dữ liệu với nguồn. Sau đồng bộ, năm collection còn lại giữ checksum. Đối chiếu products chỉ thấy thay đổi ở mảng ảnh và mốc `updatedAt`, các tham chiếu vẫn hợp lệ.
- `Seed` chạy lại trên demo đã có dữ liệu giữ nguyên document. `SyncImages` chạy lần đầu cập nhật 24 sản phẩm, lần hai cập nhật 0. Profile Test từ chối dùng `SyncImages` và ResetDemo từ chối tên xác nhận sai trước khi truy cập database.
- HTTP xác nhận health trên đúng demo, đăng nhập hai vai trò, hồ sơ Customer, Dashboard và catalog. 18 sản phẩm công khai trả một ảnh tĩnh hợp lệ hoặc 17 placeholder. Kiểm tra riêng 24 bản ghi ảnh quản trị và 28 file static phục vụ qua Vite. Các lượt kiểm tra demo dùng đọc và đăng nhập.
- Maven compile và 78/78 test hồi quy đạt, gồm checkout, hủy/hoàn tồn, review và rollback trên các database kiểm thử. `npm run build` thành công. [Chi tiết ảnh](image-mapping.md)
- Khởi động lại riêng tiến trình demo và xác nhận set đạt PRIMARY. SHA-256 của BSON và danh sách index demo khớp với các giá trị trước dừng. Dữ liệu gốc và danh sách index trên cả sáu collection của `ShoeStore` cũng khớp trước và sau 10A.
