# MongoDB replica set kiểm thử trên Windows

Môi trường đã chạy MongoDB Community **8.3.11** với một member PRIMARY `127.0.0.1:27018`, tên set `shoestore-rs`. `mongod` dùng `database/checkout-replica.local` làm dbPath, tách khỏi dịch vụ Standalone chính thức ở cổng 27017. Cổng kiểm thử chỉ bind loopback. Ứng dụng dùng URI có tham số `replicaSet=shoestore-rs` để driver nhận đúng topology. [MongoDB về transaction](https://www.mongodb.com/docs/manual/core/transactions/)

## Khởi động và seed

Website demo dùng profile `Demo` của cùng script, với set `shoestore-demo-rs`, cổng 27019, database `ShoeStore_demo` và dbPath riêng. Các lệnh trong trang này dùng profile mặc định Test. [Khởi động website demo và backup](local-development.md)

Từ thư mục gốc, dùng JDK 21, MongoDB Server đã cài và các JAR driver do Maven tải khi build backend. Chỉ định đường dẫn thực tế đến `mongod.exe` nếu lệnh chưa có trong PATH. Nếu Maven dùng repository khác, truyền `-MavenRepository` trỏ tới thư mục đó.

```powershell
.\database\scripts\checkout-replica.ps1 -Action Start -MongodPath 'D:\MongoDB\bin\mongod.exe'
.\database\scripts\checkout-replica.ps1 -Action Check
.\database\scripts\checkout-replica.ps1 -Action Seed
```

`Start` từ chối nếu cổng 27018 đã được dùng. `Check` xác nhận member, tên set và PRIMARY. `Seed` chỉ nhập sáu fixture vào database trống `ShoeStore_test` trên replica set cố định. Script Java xác nhận đích trước khi ghi rồi chạy các lệnh tạo index từ manifest. Kiểm thử Maven tự sinh database `ShoeStore_test_<UUID>` và bình thường không cần chạy `Seed`.

Nếu đã có `mongosh`, có thể dùng script có preflight để kiểm tra và tạo index trên database kiểm thử đã seed.

```powershell
mongosh 'mongodb://127.0.0.1:27018/ShoeStore_test?replicaSet=shoestore-rs' database/scripts/create-test-indexes.js
```

## Kết nối backend

Trong terminal riêng, tạo khóa JWT ngẫu nhiên rồi khởi chạy backend thử nghiệm ở cổng khác với backend thường dùng.

```powershell
$env:SHOESTORE_MONGODB_URI = 'mongodb://127.0.0.1:27018/ShoeStore_test?replicaSet=shoestore-rs'
[byte[]]$checkoutJwtBytes = New-Object byte[] 32
$checkoutRandom = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try { $checkoutRandom.GetBytes($checkoutJwtBytes) } finally { $checkoutRandom.Dispose() }
$env:JWT_SECRET = [Convert]::ToBase64String($checkoutJwtBytes)
$env:SERVER_PORT = '8081'
Set-Location backend
.\mvnw.cmd spring-boot:run
```

`GET http://127.0.0.1:8081/api/health` phải trả `status: UP` và `database: ShoeStore_test`. Trong Postman, đặt `checkoutBaseUrl` thành `http://127.0.0.1:8081/api`, giữ `baseUrl` cho backend chính thức và cung cấp tài khoản admin seed qua biến môi trường Postman. Chạy nhóm Checkout theo thứ tự. Nhóm này tạo dữ liệu riêng cho mỗi lượt chạy và chỉ cho phép đích loopback có tên database kiểm thử. [Collection Postman](../postman/ShoeStore.postman_collection.json)

## Kiểm tra và dừng

Từ thư mục gốc, có thể lưu hai lượt `OfficialSnapshot` trước và sau thử nghiệm. Chế độ này chỉ đọc dữ liệu và index trên `ShoeStore` ở cổng 27017, sắp xếp document theo `_id` và tính SHA-256 qua Extended JSON chuẩn.

```powershell
.\database\scripts\checkout-replica.ps1 -Action OfficialSnapshot
.\database\scripts\checkout-replica.ps1 -Action Stop
```

`Stop` đối chiếu PRIMARY, member và dbPath do tiến trình báo lại trước khi gửi lệnh dừng. Dữ liệu test trong `database/checkout-replica.local` có thể dùng lại ở lần khởi động sau. Cấu hình single-node phục vụ kiểm thử tính nguyên tử và concurrency ở local.
