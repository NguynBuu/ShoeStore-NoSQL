# MongoDB ShoeStore

Trong Compass, kết nối `mongodb://localhost:27017` rồi mở database `ShoeStore`. Khi kiểm tra database mới chuẩn bị, đối chiếu số lượng với bảng dưới đây.

| Collection | Tệp seed | Số document |
| --- | --- | ---: |
| users | `seed/users.json` | 14 |
| categories | `seed/categories.json` | 6 |
| products | `seed/products.json` | 24 |
| carts | `seed/carts.json` | 11 |
| orders | `seed/orders.json` | 32 |
| reviews | `seed/reviews.json` | 36 |
| **Tổng** | | **123** |

Các seed là mảng MongoDB Extended JSON UTF-8. Compass nhận các trường `$oid`, `$date`, `$numberLong` và `$numberDouble` theo kiểu BSON tương ứng. Tệp hướng dẫn đi kèm bộ seed còn dùng tên cũ `shoe_store`. Tên chính thức trong ứng dụng là `ShoeStore`. Khi thiết lập một database trống mới, import lần lượt theo bảng trên. Với database đã có dữ liệu, kiểm tra trực tiếp trong Compass và bỏ qua bước import.

`scripts/` dành cho index, schema validation và aggregation ở giai đoạn sau. Xem [cấu trúc và kiểu dữ liệu](../docs/database-design.md).
