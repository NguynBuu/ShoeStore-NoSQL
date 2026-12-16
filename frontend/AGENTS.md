# Hướng dẫn làm việc với frontend

Áp dụng [quy tắc dự án](../AGENTS.md). Frontend chạy độc lập trong `frontend/` với `npm install`, `npm run dev` và `npm run build`.

- `src/main.jsx` nạp `src/index.css`, khởi động ứng dụng trong `App.jsx`. Khai báo route và lazy loading của Admin ở `src/routes.jsx`. Alias `@` trỏ đến `src/`.
- Giữ Tailwind CSS 4, Be Vietnam Pro, Playfair Display, token màu, khoảng cách và ảnh thiết kế. Đặt kiểu mặc định của phần tử trong `@layer base` để utility class tiếp tục ghi đè được.
- `src/data/seed.js` và các service dùng `db.js` là dữ liệu và hành vi demo. `src/services/apiClient.js` đọc `VITE_API_BASE_URL` và dành cho tích hợp REST sau khi endpoint tương ứng sẵn sàng.
- Duy trì ES module và JS/JSX. Kiểm tra bản build, route và thao tác mock của cả hai vai trò sau khi sửa luồng giao diện.
