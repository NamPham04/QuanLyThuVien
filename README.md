# Web quản lý thư viện

Dự án quản lý sách, độc giả, mượn trả và tiền phạt. Backend dùng NestJS và SQL Server; giao diện chính nằm trong `frontend/`.

## Bản demo công khai

Sau khi bật GitHub Pages bằng GitHub Actions, workflow `.github/workflows/pages.yml` sẽ xuất bản giao diện tại `https://<tai-khoan>.github.io/<ten-repo>/`. Bản Pages chạy bằng dữ liệu mẫu trong trình duyệt (`localStorage`), không kết nối database hay backend.

Trong GitHub, mở **Settings → Pages** và chọn **GitHub Actions** làm nguồn. Sau đó push nhánh `main`; workflow sẽ tự triển khai lại khi có commit mới.

## Chạy giao diện trên máy

```bash
cd frontend
python3 -m http.server 5500 --bind 127.0.0.1
```

Mở `http://localhost:5500`. Để demo độc lập không cần backend, đổi `USE_MOCK: false` thành `USE_MOCK: true` trong `frontend/js/api.js`.

## Chạy đầy đủ backend

Cần Node.js 24 và SQL Server. Tạo database bằng cách chạy `database/library.sql`, sau đó `database/002_merge_additions.sql` cùng các script database còn lại theo thứ tự phụ thuộc.

```bash
cd backend
cp .env.example .env
```

Sửa `.env` với thông tin SQL Server và tự tạo `JWT_SECRET` ngẫu nhiên trước khi chạy. Không commit `.env`. Sau đó cài và khởi động backend:

```bash
npm ci
npm run start:dev
```

Backend mặc định cung cấp API tại `http://localhost:3000/api`. Khi backend hoạt động, giữ `USE_MOCK: false` ở frontend.

## Chạy cả ứng dụng bằng Docker

Cần Docker Engine và Docker Compose. Từ thư mục gốc dự án, tạo file cấu hình riêng:

```bash
cp .env.docker.example .env
```

Sửa `.env`: đặt mật khẩu SQL Server mạnh (ít nhất 8 ký tự, có chữ hoa, chữ thường, số và ký tự đặc biệt) cùng một `JWT_SECRET` ngẫu nhiên dài. Sau đó chạy:

```bash
docker compose up --build -d
```

Lần đầu Docker sẽ khởi động SQL Server, tạo schema từ các script `library.sql`, `002_merge_additions.sql`, `003_borrow_requests.sql` và `004.sql`, rồi chạy backend và giao diện. Mở **http://localhost:8080**. API chạy ở **http://localhost:3000/api**. Dữ liệu SQL Server và ảnh tải lên được lưu trong Docker volumes.

Xem log bằng `docker compose logs -f`. Dừng ứng dụng bằng `docker compose down`; lệnh này giữ dữ liệu. Để xóa hẳn database và ảnh đã tải lên cùng các volumes, chạy `docker compose down -v`.

SQL Server container của Microsoft yêu cầu máy chủ Linux x86-64. Database được tự khởi tạo khi volume trống; nếu đã có database cũ, cần sao lưu và áp dụng migration phù hợp thay vì chạy lại schema ban đầu.

## Cấu trúc

- `backend/` — API NestJS, xác thực, sách, độc giả, mượn trả, phạt và báo cáo.
- `database/` — schema, stored procedure, trigger và migration SQL Server.
- `frontend/` — ứng dụng web JavaScript.
- `frontend-react/` — thành phần React cho luồng tạo phiếu mượn.
- `.github/workflows/` — CI và triển khai GitHub Pages.

## Giấy phép

Phát hành theo MIT; xem `LICENSE`.
