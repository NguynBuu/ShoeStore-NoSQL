# Đối chiếu ảnh sản phẩm

Đã kiểm tra 48 đường dẫn trong `database/seed/products.json` với tài sản trong `frontend/public/images/` và tên mẫu trong seed demo. Có **1 đường dẫn ánh xạ** và **47 đường dẫn thiếu ảnh tương ứng**. Ảnh mặt bên Nike Air Force 1 dùng tài sản cùng thương hiệu và dòng giày, được ghi tên Nike Air Force 1 '07 trong demo. Ảnh này minh họa sản phẩm, không gắn với từng SKU hoặc phối màu.

| Sản phẩm | Thương hiệu | Đường dẫn gốc | Đường dẫn tương ứng | Trạng thái |
| --- | --- | --- | --- | --- |
| Nike Air Force 1 | Nike | `/images/sp001-front.jpg`, `/images/sp001-side.jpg` | `/images/products/nike-air-force-1.jpg` cho ảnh mặt bên | Đã đối chiếu ảnh mặt bên. Thiếu ảnh mặt trước. |
| Adidas Samba Classic | Adidas | `/images/sp002-front.jpg`, `/images/sp002-side.jpg` | — | Thiếu cả hai ảnh. |
| Converse Chuck Taylor | Converse | `/images/sp003-front.jpg`, `/images/sp003-side.jpg` | — | Thiếu cả hai ảnh. |
| Vans Old Skool | Vans | `/images/sp004-front.jpg`, `/images/sp004-side.jpg` | — | Thiếu cả hai ảnh. |
| Nike Revolution 7 | Nike | `/images/sp005-front.jpg`, `/images/sp005-side.jpg` | — | Thiếu cả hai ảnh. |
| Adidas Runfalcon | Adidas | `/images/sp006-front.jpg`, `/images/sp006-side.jpg` | — | Thiếu cả hai ảnh. |
| Asics Gel Contend | Asics | `/images/sp007-front.jpg`, `/images/sp007-side.jpg` | — | Thiếu cả hai ảnh. |
| New Balance 520 | New Balance | `/images/sp008-front.jpg`, `/images/sp008-side.jpg` | — | Thiếu cả hai ảnh. |
| Oxford Phố Cổ | Mộc | `/images/sp009-front.jpg`, `/images/sp009-side.jpg` | — | Thiếu cả hai ảnh. |
| Derby Thanh Lịch | Mộc | `/images/sp010-front.jpg`, `/images/sp010-side.jpg` | — | Thiếu cả hai ảnh. |
| Loafer Công Sở | An Nhiên | `/images/sp011-front.jpg`, `/images/sp011-side.jpg` | — | Thiếu cả hai ảnh. |
| Oxford Cổ Điển | An Nhiên | `/images/sp012-front.jpg`, `/images/sp012-side.jpg` | — | Thiếu cả hai ảnh. |
| Cao gót Hoa Mộc | An Nhiên | `/images/sp013-front.jpg`, `/images/sp013-side.jpg` | — | Thiếu cả hai ảnh. |
| Cao gót Ánh Mai | Mộc | `/images/sp014-front.jpg`, `/images/sp014-side.jpg` | — | Thiếu cả hai ảnh. |
| Cao gót Ngọc Lan | An Nhiên | `/images/sp015-front.jpg`, `/images/sp015-side.jpg` | — | Thiếu cả hai ảnh. |
| Cao gót Dạ Tiệc | Mộc | `/images/sp016-front.jpg`, `/images/sp016-side.jpg` | — | Thiếu cả hai ảnh. |
| Búp bê Mây Trắng | An Nhiên | `/images/sp017-front.jpg`, `/images/sp017-side.jpg` | — | Thiếu cả hai ảnh. |
| Búp bê Hoa Nhài | Mộc | `/images/sp018-front.jpg`, `/images/sp018-side.jpg` | — | Thiếu cả hai ảnh. |
| Búp bê Nắng Hạ | An Nhiên | `/images/sp019-front.jpg`, `/images/sp019-side.jpg` | — | Thiếu cả hai ảnh. |
| Búp bê Thanh Xuân | Mộc | `/images/sp020-front.jpg`, `/images/sp020-side.jpg` | — | Thiếu cả hai ảnh. |
| Boots Chelsea Phố Đông | Mộc | `/images/sp021-front.jpg`, `/images/sp021-side.jpg` | — | Thiếu cả hai ảnh. |
| Boots Cổ Thấp Mùa Thu | An Nhiên | `/images/sp022-front.jpg`, `/images/sp022-side.jpg` | — | Thiếu cả hai ảnh. |
| Boots Cao Cổ Đêm Đông | Mộc | `/images/sp023-front.jpg`, `/images/sp023-side.jpg` | — | Thiếu cả hai ảnh. |
| Boots Dã Ngoại | An Nhiên | `/images/sp024-front.jpg`, `/images/sp024-side.jpg` | — | Thiếu cả hai ảnh. |

DTO công khai thay đường dẫn có ánh xạ và bỏ các đường dẫn placeholder seed còn thiếu. Khi sản phẩm không còn ảnh, DTO trả một ảnh “Ảnh đang cập nhật” dạng data URI. Đường dẫn `/images/products/nike-air-force-1.jpg` được frontend phục vụ trên cổng 5173. DTO quản trị giữ đường dẫn lưu trữ để biểu mẫu có thể quản lý ảnh. Khi có ảnh đúng mẫu và góc chụp, thêm ánh xạ vào `CatalogImages` hoặc truyền đường dẫn ảnh đã được phục vụ qua API quản trị ở giai đoạn sau.

Các tài sản như Adidas Stan Smith, Asics Gel-Kayano 31, New Balance 550 và Clarks Chelsea thuộc mẫu hoặc thương hiệu khác với các mục trong seed, nên không được dùng làm ảnh thay thế.
