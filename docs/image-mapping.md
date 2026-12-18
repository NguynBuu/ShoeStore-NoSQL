# Đối chiếu và phục vụ ảnh sản phẩm

Giai đoạn 10A.1 dùng 24 ảnh JPEG đại diện do dự án chuẩn bị trong `uploads/products/`. Seed sản phẩm chứa một đường dẫn cho mỗi sản phẩm. 92 dòng snapshot đơn mẫu dùng tên, ảnh, size và màu khớp SKU hiện tại. Hình minh họa đại diện cho mẫu giày, mỗi biến thể vẫn có màu và size riêng.

| productId | Sản phẩm | Đường dẫn MongoDB và HTTP |
| --- | --- | --- |
| `030000000000000000000001` | Nike Air Force 1 '07 | `/uploads/products/nike-air-force-1.jpg` |
| `030000000000000000000002` | Adidas Stan Smith | `/uploads/products/adidas-stan-smith.jpg` |
| `030000000000000000000003` | Converse Chuck 70 High Top | `/uploads/products/converse-chuck-70.jpg` |
| `030000000000000000000004` | New Balance 550 | `/uploads/products/new-balance-550.jpg` |
| `030000000000000000000005` | Nike Pegasus 41 | `/uploads/products/nike-pegasus-41.jpg` |
| `030000000000000000000006` | Adidas Ultraboost Light Nữ | `/uploads/products/adidas-ultraboost-light.jpg` |
| `030000000000000000000007` | ASICS Gel-Kayano 31 | `/uploads/products/asics-gel-kayano-31.jpg` |
| `030000000000000000000008` | Biti's Hunter X Lite | `/uploads/products/bitis-hunter-x.jpg` |
| `030000000000000000000009` | Clarks Craftmaster Oxford | `/uploads/products/clarks-oxford.jpg` |
| `03000000000000000000000a` | Pedro Derby Da Trơn | `/uploads/products/pedro-derby.jpg` |
| `03000000000000000000000b` | Ecco Penny Loafer Classic | `/uploads/products/ecco-penny-loafer.jpg` |
| `03000000000000000000000c` | Vascara Loafer Khóa Horsebit | `/uploads/products/vascara-horsebit-loafer.jpg` |
| `03000000000000000000000d` | Charles & Keith Slingback Gót Vuông | `/uploads/products/ck-slingback.jpg` |
| `03000000000000000000000e` | Juno Pump Mũi Nhọn 7cm | `/uploads/products/juno-pointed-pump.jpg` |
| `03000000000000000000000f` | Sam Edelman Mary Jane Gót Thô | `/uploads/products/sam-edelman-mary-jane.jpg` |
| `030000000000000000000010` | Vascara Sandal Quai Mảnh 9cm | `/uploads/products/vascara-strappy-sandal.jpg` |
| `030000000000000000000011` | Charles & Keith Mary Jane Đế Bệt | `/uploads/products/ck-mary-jane-flat.jpg` |
| `030000000000000000000012` | Juno Búp Bê Nơ Satin | `/uploads/products/juno-satin-ballet.jpg` |
| `030000000000000000000013` | Repetto Cendrillon Ballerina | `/uploads/products/repetto-cendrillon.jpg` |
| `030000000000000000000014` | Vascara Búp Bê Mũi Vuông | `/uploads/products/vascara-square-flat.jpg` |
| `030000000000000000000015` | Clarks Chelsea Da Lộn | `/uploads/products/clarks-chelsea.jpg` |
| `030000000000000000000016` | Juno Boot Cổ Lửng Gót Vuông | `/uploads/products/juno-ankle-boot.jpg` |
| `030000000000000000000017` | Dr. Martens 1460 Smooth | `/uploads/products/dr-martens-1460.jpg` |
| `030000000000000000000018` | Timberland 6-Inch Premium | `/uploads/products/timberland-6inch.jpg` |

## Phục vụ ảnh qua Spring Boot

Từ thư mục `backend/`, cấu hình mặc định `shoestore.uploads.directory=../uploads`. Đặt biến môi trường `SHOESTORE_UPLOADS_DIRECTORY` để đổi thư mục gốc lưu trữ khi triển khai ở nơi khác. Backend phục vụ GET và HEAD công khai tại [ảnh Nike](http://localhost:8080/uploads/products/nike-air-force-1.jpg), với Content-Type theo đuôi jpg, jpeg, png hoặc webp. Controller kiểm tra tên file, đường dẫn thực, phạm vi thư mục products và file đọc được. Đường dẫn thiếu trả 404. Các yêu cầu ghi và đường dẫn ngoài phạm vi bị từ chối.

`CatalogImages` dùng cùng cơ chế tra file để trả placeholder SVG khi ảnh uploads bị thiếu hoặc mảng ảnh trống. Đường dẫn static /images/ và URL HTTP(S) vẫn được hỗ trợ. DTO Admin giữ ảnh đã lưu để quản lý dữ liệu. `resolveImage` trong frontend ghép /uploads/products/ với base URL backend, ghép ảnh tĩnh với Vite BASE_URL, trả placeholder cho ảnh trống và đường dẫn seed cũ. `handleImageError` sẵn sàng dùng với onError của thẻ img trong giai đoạn tích hợp. Giữ nguyên ảnh mock, hero và banner tại frontend/public.

## Đồng bộ demo

Manifest [demo-image-mapping.json](../database/scripts/demo-image-mapping.json) khai báo productId và assetPath khớp seed. Script kiểm tra 24 đường dẫn tồn tại, không trùng, khớp sản phẩm và snapshot đơn. `Seed` với demo trống nhập seed mới theo transaction và tạo đủ index. Với demo đang có dữ liệu, `SyncImages` mặc định xem trước, yêu cầu archive baseline khớp từng document khác seed. Lần ghi cần xác nhận `-ConfirmSync ShoeStore_demo`, tạo backup mới, khôi phục thử, kiểm tra lại kế hoạch và ghi transaction. Thao tác đổi metadata catalog (tên, thương hiệu, mô tả, giới tính, thuộc tính, ảnh, màu theo SKU) và metadata snapshot đơn mẫu (tên, ảnh, màu). Giá, ID, SKU, size, stock, trạng thái, số lượng, số tiền và các trường nghiệp vụ khác phải giữ nguyên. Document mẫu đã phát sinh thay đổi nghiệp vụ khiến kế hoạch bị chặn, đơn mới nằm ngoài tập ID seed được giữ nguyên. So sánh products bỏ qua updatedAt vì đây là mốc thay đổi catalog. Chạy lại khi đã khớp trả 0 thay đổi. Xem [lệnh vận hành](local-development.md).
