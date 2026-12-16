# Chuyển frontend từ Figma Make sang JavaScript

## Mã nguồn và công cụ

- Chuyển 82 tệp chạy trong `src/` gồm 63 JSX và 19 JS. Tính cả `vite.config.ts` được thay bằng `vite.config.js`, tổng cộng 83 tệp được chuyển. Hai tệp chỉ khai báo kiểu `src/types/index.ts` và `src/vite-env.d.ts` được bỏ cùng các import kiểu.
- Entry point là `src/main.jsx`. `jsconfig.json` và Vite cùng giữ alias `@`. Vite chỉ cần plugin React và Tailwind CSS cùng cổng 5173. `index.html` đặt ngôn ngữ tiếng Việt, tên ShoeStore và dùng favicon PNG có sẵn.
- `.figma/` chứa các script thiết lập, preview, định dạng, phân tích route, language server và xuất bản của nền tảng. Cấu hình local dùng script npm và metadata HTML tĩnh nên bỏ thư mục này, các plugin Vite nội bộ, biến `FIGMA_PUBLIC_URL`, `FIGMA_DEV_SERVER_HOST`, `PORT` và mặc định 8443.
- Bỏ `.mise.toml` dành cho toolchain Node/pnpm của Figma và thay `pnpm-lock.yaml` bằng `package-lock.json`. Bỏ dependency trực tiếp TypeScript và các gói kiểu dùng trong scaffold. Vite 8.1.7, React Router 8.5.4, Tailwind CSS 4.2.2, plugin React 6.0.1, Lucide 1.92.0 và oxfmt 0.76.0 dùng phiên bản từ lockfile gốc. React và React DOM dùng 19.2.7 để đạt yêu cầu peer của React Router đã khóa. Node tối thiểu 22.22.0 theo React Router.
- Build trước chuyển đổi chạy được khi npm cài theo khoảng phiên bản cũ. Vite được giải lên 8.4.4 trong lần kiểm tra này và cảnh báo `__dirname`, import JSON thiếu thuộc tính trong config cũ cùng bundle lớn hơn 500 kB.

## Dịch vụ và dữ liệu

Các service `authService`, `categoryService`, `productService`, `cartService`, `orderService`, `userService`, `reviewService` và `dashboardService` tiếp tục chạy bằng `catalog.js`, `http.js`, `db.js`, `session.js`, `security.js` và seed riêng của bản demo. Phiên và hash demo chỉ dùng để mô phỏng. Client `src/services/apiClient.js` đọc `VITE_API_BASE_URL` từ môi trường, mặc định `http://localhost:8080/api`, và trả lỗi cùng dạng `ApiError`. UI hiện gọi các mock service.

| Khác biệt | Cách tích hợp dự kiến |
| --- | --- |
| MongoDB lưu ObjectId và BSON Date, demo dùng ID hex và chuỗi ISO | DTO trả chuỗi hex và ISO 8601 UTC. Backend xác thực, chuyển đổi ID khi truy vấn. |
| `users.status` là Boolean, demo dùng ACTIVE/LOCKED | DTO ánh xạ `true → ACTIVE`, `false → LOCKED`. |
| `categories.status`, `products.status`, `variants.status` là Boolean | DTO ánh xạ `true → ACTIVE`, `false → INACTIVE`. Bản demo có DELETED và khôi phục sản phẩm. Khi tích hợp chỉ hiện thao tác phù hợp với trạng thái Boolean. |
| Đơn và đánh giá đã dùng enum chuỗi | Giữ nguyên enum. DTO đơn chuẩn hóa trường ngày hoàn thành, ngày hủy và lý do bị thiếu thành `null`. Khi hợp nhất quy tắc đánh giá, unique key vẫn áp dụng với đánh giá DELETED. |
| Tiền dùng Int64, size là Double, thuộc tính có String và số | Dùng `Long` cho tiền, số thực cho size và map giá trị linh hoạt cho thuộc tính. Công khai tiền dưới dạng số JSON nguyên trong miền JavaScript biểu diễn chính xác. Hiển thị thuộc tính số bằng formatter. |
| Giỏ lưu tham chiếu và số lượng, đơn lưu snapshot cùng địa chỉ | DTO giỏ mở rộng bằng tên, ảnh, giá, tồn, lỗi từng dòng. Đơn dùng tên, ảnh và giá lịch sử. Khi chuyển sang API, xác định dòng giỏ bằng `productId` và `sku`. |
| Demo gửi `idempotencyKey` trong payload và có thao tác nhận giá mới | Adapter checkout chuyển khóa sang header `Idempotency-Key`, thêm `productId` cho dòng dự kiến và xử lý 409 để tải lại giỏ, giá hoặc tồn kho. |
| Demo phân trang từ 1 và một số kết quả kèm bộ đếm | DTO trả `content,page,size,totalElements,totalPages`. Chuyển page ở lớp API khi backend dùng chỉ số nội bộ từ 0. Các màn quản trị nhận thêm đếm trạng thái khi cần. |
| 48 đường dẫn ở `products.images` là ảnh placeholder theo mẫu `/images/sp001-front.jpg`, khác các ảnh demo ở `/images/products/` | DTO danh mục và sản phẩm đã áp dụng [bảng ánh xạ và ảnh dự phòng](image-mapping.md). Ảnh trên đơn hàng cũ sẽ đọc từ snapshot. |
| Mock đọc đồng bộ phiên, có giỏ Guest và bộ nhớ giá trong localStorage | Gọi hồ sơ phiên qua API khi ứng dụng khởi động, giữ giỏ Guest ở trình duyệt nếu cần, hợp nhất qua API giỏ có xác thực. DTO loại `passwordHash` khỏi dữ liệu gửi cho UI. |

Các URL, dạng request, response và lỗi dự kiến nằm trong [hợp đồng API](api-contract.md).

## Điểm nối API sau giai đoạn 03

- Cửa hàng có thể dùng `GET /categories`, `/products`, `/products/{id}`, `/products/{id}/related` và `/home`. Chi tiết giữ cấu trúc `{product,category,rating,sold}`. Màn hình cần định dạng các khóa thuộc tính seed như `material` và `heelHeight` khi hiển thị.
- Chuyển mảng filter từ trạng thái UI thành query parameter lặp bằng `URLSearchParams.append`. `/products/filter-options` và `/products/facets` dùng chung response. Gửi kích thước trang cụ thể khi UI cần 9 sản phẩm. Khi server trả `totalPages: 0`, hiển thị trạng thái rỗng.
- Adapter quản trị sẽ gửi `expectedStock` khi chỉnh tồn kho và tải lại dữ liệu khi gặp 409. Form sản phẩm gửi ảnh qua đường dẫn `/images/...` hoặc URL HTTP(S). Cơ chế tải ảnh từ máy trong demo cần tích hợp riêng. Số đếm tổng hợp của màn Admin là phần thiết kế cho endpoint tương lai.
- UI hiện gọi mock services. Kết nối trình duyệt, quy tắc CORS và phiên quản trị thuộc giai đoạn tích hợp.

## Điểm nối API sau giai đoạn 04

Frontend hiện dùng mock authentication. Khi tích hợp, gửi `Authorization: Bearer <accessToken>` cho hồ sơ và các request quản trị. `POST /auth/login` trả token cùng `user`. `PUT /users/me` trả token thay thế trong response header. Đổi mật khẩu trả 204 và client chuyển người dùng về đăng nhập. Quy tắc mật khẩu mới của backend là tối thiểu 8 ký tự và tối đa 72 byte UTF-8. Màn Admin gửi `expectedStock` tới `/admin/products/{id}/variants/{sku}/stock` và tải lại dữ liệu khi nhận `STOCK_CHANGED`. [Hợp đồng API](api-contract.md) · [Thiết kế bảo mật](security-design.md)

## Điểm nối API giỏ hàng

- Giỏ Guest vẫn ở trình duyệt. Khi chuyển sang API, định danh dòng bằng `(productId, sku)` cho nút sửa và xóa. GET, POST và PUT trả `CartView`. DELETE trả 204, UI có thể đọc lại giỏ để cập nhật tổng tiền và badge.
- Ánh xạ `items[].totalPrice` sang `lineTotal` của mock. `total`, `subtotal`, `shippingFee`, `totalQuantity` và `hasIssues` dùng cùng ý nghĩa. Sử dụng `canCheckout` để khóa nút khi giỏ rỗng hoặc có issue. `stock` là tồn kho hiện tại khi biến thể còn tồn tại. Trạng thái có thể mua được xác định bởi `issue`, kể cả khi tồn kho dương.
- Backend trả giá hiện tại và giữ cả dòng không còn khả dụng. `previousPrice` và thao tác xác nhận thay đổi giá thuộc bộ nhớ UI. Dùng phiên bản giá khách đã xác nhận để gửi `expectedItems` khi triển khai checkout.
- Khi tích hợp hợp nhất giỏ Guest, gửi lần lượt từng dòng với JWT Customer, chỉ bỏ dòng Guest đã được xác nhận và giữ lại dòng lỗi để khách điều chỉnh. Sau lỗi mạng có kết quả không rõ, đọc lại giỏ trước khi gửi tiếp. POST là thao tác cộng và việc gửi lại tự động có thể cộng lần hai.

## Điểm nối API checkout COD

- Khi khách xác nhận, lấy toàn bộ `productId`, `sku`, `quantity` và `unitPrice` họ đã thấy. Tạo một `Idempotency-Key` cho lần xác nhận đó, gửi qua header và khóa nút trong lúc xử lý. Khi retry do mạng hoặc `CHECKOUT_COMMIT_UNKNOWN`, giữ nguyên khóa và nội dung đã gửi. Dùng khóa mới khi khách xác nhận một bộ dòng, giá hoặc địa chỉ đã chỉnh sửa.
- Phân biệt `CART_CHANGED`, `PRICE_CHANGED` và `INSUFFICIENT_STOCK` để tải lại giỏ và hiện thông báo phù hợp. Chuyển đến OrderSuccess từ `_id` trả về trong cả `201` và `200` replay. Màn thành công có thể dùng snapshot trả về trực tiếp hoặc gọi `GET /orders/me/{id}` sau khi tải mới trang.
- Backend dùng `totalAmount` cho tổng đơn và trả COD, PENDING cùng địa chỉ và snapshot sản phẩm. Mock frontend tiếp tục phục vụ luồng demo hiện tại. [API checkout](api-contract.md#checkout-cod-đã-triển-khai)

## Điểm nối API quản lý đơn

- Hai màn danh sách dùng `{page,counts,total}`, với `page.content` và trang bắt đầu từ 1. Bộ đếm backend áp dụng từ khóa và ngày nhưng giữ đủ các tab trạng thái. Dùng `page.totalElements` cho danh sách đã chọn tab.
- API chi tiết trả các trường đơn trực tiếp. Adapter Customer có thể bọc trong `{order}` theo nhu cầu OrderDetailPage và OrderSuccessPage. Admin nhận thêm `customer` có `fullName,email,phone`. Nếu dùng cột `customerName` của mock, ánh xạ từ `customer.fullName`. Metadata đánh giá và `pendingReviews` sẽ được bổ sung ở giai đoạn 08.
- Hiển thị hành động theo quyền và trạng thái. Khi nhận `ORDER_CHANGED` hoặc `INVALID_ORDER_TRANSITION`, tải lại đơn và cập nhật các nút. Với `ORDER_CANCEL_COMMIT_UNKNOWN`, đọc trạng thái trước khi gửi lại. Hủy thành công không yêu cầu cập nhật giỏ. [Hợp đồng API](api-contract.md#quản-lý-đơn-hàng-đã-triển-khai)

## Kiểm tra sau chuyển đổi

`npm ci` và `npm run build` thành công trên Node.js 24.15.0 và npm 11.12.1. Kiểm tra Chrome headless tại cổng 5173 đã mở danh mục và sản phẩm, tải ảnh, đăng nhập demo, kiểm tra quyền truy cập, mở giỏ, checkout, hồ sơ, lịch sử đơn hàng và các màn quản trị chính. Khi truy cập trực tiếp một số route Admin có lazy loading, React Router cảnh báo thiếu `HydrateFallback` trong console, sau đó vẫn hiển thị màn hình.
