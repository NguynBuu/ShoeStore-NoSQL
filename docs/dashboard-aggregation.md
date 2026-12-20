# Dashboard Admin và MongoDB Aggregation

`GET /api/admin/dashboard` yêu cầu JWT Admin. Tham số `from` và `to` là cặp ngày `YYYY-MM-DD`. Mặc định lấy 365 ngày kể cả hôm nay, theo `Asia/Ho_Chi_Minh`. Khoảng tùy chọn tối đa 366 ngày, với biên `[đầu ngày from, đầu ngày sau to)`. Kết quả chỉ đọc từ MongoDB và dùng được trên Standalone. [Hợp đồng REST](api-contract.md#dashboard-admin-đã-triển-khai)

## Định nghĩa chỉ số

| Trường | Công thức và phạm vi |
| --- | --- |
| `kpis.revenue` | Tổng `orders.totalAmount` của đơn COMPLETED có `completedAt` trong kỳ. Giá trị snapshot đã gồm phí giao 30.000 VNĐ theo đơn |
| `kpis.completedOrders` | Số đơn cùng tập ghi nhận doanh thu |
| `kpis.avgOrderValue` | `revenue / completedOrders` làm tròn half-up đến đồng. Trả 0 khi chưa có đơn hoàn thành |
| `kpis.totalOrders`, `byStatus` | Đếm đơn có `createdAt` trong kỳ, theo trạng thái đang lưu. Đủ năm trạng thái kể cả bằng 0. Tổng bộ đếm bằng `totalOrders` |
| `monthly` | Doanh thu và số đơn hoàn thành được nhóm theo tháng địa phương của `completedAt`, với khóa `YYYY-MM`. Cắt đúng biên kỳ và điền 0 vào tháng trống |
| `topProducts` | Tổng số lượng và tổng `items.totalPrice` theo productId, từ cùng tập đơn COMPLETED. Nhiều SKU cùng sản phẩm được cộng chung. Xếp theo số lượng, doanh thu giảm dần và productId tăng dần, tối đa 5 |
| `recentOrders` | Tối đa 6 đơn tạo trong kỳ, sắp `createdAt` rồi `_id` giảm dần. `itemCount` cộng số lượng từng dòng |
| `totalProducts,activeProducts` | Tổng document sản phẩm và tổng sản phẩm có `status=true` ở hiện tại |
| `totalCustomers,newCustomers` | Tổng tài khoản CUSTOMER, kể cả khóa, và số CUSTOMER được tạo trong kỳ |
| `lowStock,outOfStock` | Từng SKU có tồn 1–5 và tồn 0 ở thời điểm đọc. Danh mục, sản phẩm và biến thể đều đang hoạt động. Sắp theo tồn, productId và SKU tăng dần |

Doanh thu phản ánh giá trị đơn COD hoàn thành trong hệ thống. Thành tiền theo sản phẩm lấy từ snapshot của dòng đơn và riêng biệt với phí giao. Catalog hiện tại chỉ bổ sung tên và ảnh. Nếu sản phẩm đã ngừng bán hoặc mất khỏi catalog, bảng bán chạy dùng snapshot của dòng trong đơn hoàn thành gần nhất thuộc kỳ. Snapshot đơn và quản lý tồn vẫn giữ quy tắc hiện có.

Các phép cộng tiền và lượng bán dùng `$toDecimal` trước `$sum` trong MongoDB rồi chuyển chính xác về Java `long`. Tổng các tháng được cộng có kiểm tra tràn và trung bình được chia bằng BigDecimal, rồi trả giá trị VNĐ dạng số nguyên JSON. Vượt miền Int64 trả `409 DASHBOARD_TOTAL_OUT_OF_RANGE`. Client JavaScript cần bộ đọc số lossless nếu có dữ liệu vượt `Number.MAX_SAFE_INTEGER`.

## Pipeline thực tế

- **Đơn hoàn thành.** `$match` trên `status,completedAt` trước `$facet`. Nhánh tháng dùng `$dateTrunc` với timezone Việt Nam, `$group`, `$sum`, `$sort`. Nhánh bán chạy dùng `$unwind "$items"`, `$group` theo productId, `$top` để giữ snapshot gần nhất, rồi `$sort`, `$limit` và `$lookup` catalog. Sản phẩm lịch sử vẫn được giữ khi lookup rỗng. [MongoDB về dateTrunc](https://www.mongodb.com/docs/manual/reference/operator/aggregation/dateTrunc/)
- **Đơn tạo trong kỳ.** `$match` trên `createdAt` rồi `$sort` theo `createdAt,_id`. Một nhánh facet đếm trạng thái bằng `$group`. Nhánh còn lại lấy sáu đơn đầu, join tên Customer bằng `$lookup` có projection, rồi chọn các trường trả về.
- **Hiện trạng.** `$group` đếm sản phẩm và số active. Pipeline khách hàng dùng `$match role=CUSTOMER` rồi cộng số khách và số khách mới bằng điều kiện ngày. Cảnh báo tồn lọc sớm sản phẩm và mảng biến thể bằng `$elemMatch`, join danh mục đang hoạt động, `$unwind` và lọc lại từng SKU, rồi `$sort` với khóa phụ. Backend tách kết quả thành hai mảng low stock và out of stock.

Hai tập đơn dùng hai thời điểm nghiệp vụ khác nhau. Các nhánh trong mỗi facet dùng chung tập đơn. Các nhóm đơn hoàn thành, đơn tạo, sản phẩm, khách và tồn vẫn là các truy vấn đọc riêng, nên một lượt Dashboard có thể quan sát cập nhật ở các thời điểm khác nhau khi có ghi đồng thời.

Ví dụ truy vấn theo tháng cho kỳ `2026-05-01` đến `2026-12-31`. Mốc UTC tương ứng 00:00 giờ Việt Nam ở hai biên.

```javascript
db.orders.aggregate([
  {$match: {status: "COMPLETED", completedAt: {
    $gte: ISODate("2026-04-30T17:00:00Z"),
    $lt: ISODate("2026-12-31T17:00:00Z")
  }}},
  {$group: {
    _id: {$dateTrunc: {date: "$completedAt", unit: "month", timezone: "Asia/Ho_Chi_Minh"}},
    revenue: {$sum: {$toDecimal: "$totalAmount"}},
    orders: {$sum: 1}
  }},
  {$sort: {_id: 1}}
]);
```

Chạy explain cho phần lọc và sắp xếp trong database cô lập. Hai index non-unique đề xuất nằm riêng trong manifest, tách khỏi các unique index nghiệp vụ. Test chạy `executionStats` trước khi tạo index và sau khi tạo với hint để so sánh cùng prefix. Production query để MongoDB chọn kế hoạch. [Manifest](../database/scripts/dashboard-indexes.json) · [MongoDB về explain](https://www.mongodb.com/docs/manual/reference/explain-results/)

Ở lần đo với cửa sổ một ngày, mỗi prefix trả một đơn. Kế hoạch trước khi có index là COLLSCAN với 35 document đọc. Hai prefix lần lượt dùng `ix_orders_dashboard_status_completed_at` và `ix_orders_dashboard_created_at_id`, mỗi prefix còn 1 key và 1 document được đọc. MongoDB cũng chọn đúng index tương ứng ở phép đo không có hint. Đây là số đo trên fixture nhỏ và chỉ đánh giá prefix lọc hoặc sắp xếp.

## Ví dụ response

Ví dụ rút gọn minh họa một ngày có một đơn đã hoàn thành, một sản phẩm bán và hai SKU được cảnh báo.

```json
{
  "from": "2026-06-05",
  "to": "2026-06-05",
  "kpis": {
    "revenue": 530000, "completedOrders": 1, "totalOrders": 1, "avgOrderValue": 530000,
    "totalProducts": 1, "activeProducts": 1, "totalCustomers": 1, "newCustomers": 0
  },
  "monthly": [{"key": "2026-06", "label": "T6/26", "revenue": 530000, "orders": 1}],
  "byStatus": [
    {"status": "PENDING", "count": 0}, {"status": "CONFIRMED", "count": 0},
    {"status": "SHIPPING", "count": 0}, {"status": "COMPLETED", "count": 1},
    {"status": "CANCELLED", "count": 0}
  ],
  "topProducts": [
    {"productId": "030000000000000000000001", "name": "Giày mẫu", "image": "/images/giay-mau.jpg", "quantity": 2, "revenue": 500000}
  ],
  "recentOrders": [
    {"_id": "040000000000000000000001", "orderCode": "ORD000001", "customerName": "Khách hàng", "createdAt": "2026-06-05T02:00:00Z", "totalAmount": 530000, "status": "COMPLETED", "itemCount": 2}
  ],
  "lowStock": [
    {"productId": "030000000000000000000001", "productName": "Giày mẫu", "image": "/images/giay-mau.jpg", "sku": "SAMPLE-39", "size": 39, "color": "Trắng", "stock": 2}
  ],
  "outOfStock": [
    {"productId": "030000000000000000000001", "productName": "Giày mẫu", "image": "/images/giay-mau.jpg", "sku": "SAMPLE-40", "size": 40, "color": "Trắng", "stock": 0}
  ]
}
```

## Dữ liệu đối chiếu và cách chạy

Từ `backend/`, chạy bộ test sau khi replica set kiểm thử đã là PRIMARY để các bài checkout và hoàn tồn được chạy cùng hồi quy. Test Dashboard dùng bản sao UUID trên Standalone, kiểm tra schema hiện có và chỉ thêm fixture trong database đó.

```powershell
.\mvnw.cmd -DskipTests compile
.\mvnw.cmd '-Dshoestore.verifyMongo=true' '-Dshoestore.verifyWrites=true' '-Dshoestore.verifyCheckout=true' '-Dshoestore.verifyOrderLifecycle=true' '-Dshoestore.verifyReviews=true' '-Dshoestore.verifyDashboard=true' test
```

| Fixture | Kết quả đối chiếu |
| --- | --- |
| Seed từ 01/05/2026 đến 31/12/2026 | 18 đơn hoàn thành, 32 đơn tạo. Tổng `subtotal` 119.930.000 VNĐ, tổng phí giao 540.000 VNĐ và doanh thu theo `totalAmount` 120.470.000 VNĐ. KPI trung bình 6.692.778 VNĐ |
| Seed theo tháng | Tháng 5 bằng 0. Tháng 6–12 lần lượt có 14.490.000, 24.830.000, 20.440.000, 14.900.000, 13.180.000, 10.310.000 và 22.320.000 VNĐ |
| Biên Việt Nam từ 31/01/2024 đến 01/01/2025 | Hai đơn được ghi nhận ở 17:00 UTC ngày trước biên dưới và 1 ms trước biên trên, với doanh thu 1.330.000 + 1.420.000 = 2.750.000 VNĐ. Hai tháng 1 thuộc hai năm khác nhau, 11 tháng ở giữa bằng 0. Tám đơn có ngày tạo trong kỳ |
| Bán chạy fixture biên | SKU A-38 và A-39 gộp vào A. Top có lượng `[6,4,4,2,1]`, doanh thu dòng `[600000,800000,800000,220000,170000]`. Sản phẩm ngừng bán và sản phẩm bị thiếu dùng snapshot, sản phẩm thứ sáu bị loại |
| Cảnh báo tồn | SKU test tồn 1, 1 và 5 vào `lowStock`; SKU tồn 0 vào `outOfStock`. Tồn 6 và SKU ngừng bán hoặc danh mục ẩn bị loại |
| Tiền lớn | Trả chính xác `9223372036854775807` cho đơn trong miền Int64. Trả 409 khi tổng trong tháng hoặc tổng kỳ vượt miền |

Nhóm Admin Dashboard trong Postman chỉ gồm GET qua `baseUrl`. Trình chạy Node.js thực thi 7 GET và 20 assertion qua backend thật, kèm hai request đăng nhập để lấy token Customer và Admin. Kết quả khớp số liệu seed, giới hạn trang kết quả, ngày lỗi và quyền 401/403. Toàn bộ request Dashboard trong lượt chạy này chỉ đọc `ShoeStore`. [HTTP integration test](../backend/src/test/java/com/shoestore/backend/DashboardHttpIntegrationTest.java) · [Postman collection](../postman/ShoeStore.postman_collection.json)

Maven compile thành công và 78/78 test đạt, gồm 7 ca HTTP Dashboard, 2 unit test về ngày và phép chia chính xác, cùng regression giai đoạn 02–08. Checkout và hoàn tồn chạy trên replica set thật.

SHA-256 của Extended JSON chuẩn và danh sách index khớp trước và sau kiểm thử trên cả sáu collection chính thức. `ShoeStore` tại cổng 27017 giữ đủ 123 document.

## Xuất báo cáo trên Dashboard

Admin có thể chọn khoảng ngày rồi xuất PDF A4 hoặc Excel (.xlsx). Khi xuất, React gọi lại GET /api/admin/dashboard với cùng khoảng thời gian, cập nhật Dashboard và tạo tệp từ một phản hồi API. PDF gồm wordmark ShoeStore, KPI, biểu đồ vector và các bảng, dùng font Roboto Unicode nhúng, có đầu bảng lặp và số trang. Excel có năm sheet Tổng quan, Doanh thu theo tháng, Trạng thái đơn hàng, Sản phẩm bán chạy, Tồn kho. Tiền và số lượng là dữ liệu số, ngày/tháng là kiểu ngày Excel. Tồn kho phản ánh hiện trạng tại thời điểm lấy dữ liệu để xuất. Doanh thu và bán chạy chỉ tính đơn COMPLETED.
