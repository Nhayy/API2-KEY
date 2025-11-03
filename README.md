# Hệ thống Quản lý API Key

Hệ thống quản lý API key an toàn được xây dựng bằng Node.js, Express và SQLite với giao diện tiếng Việt.

## Tính năng

- Xác thực quản trị viên an toàn
- Tạo và quản lý API keys
- Khóa, mở khóa và xóa keys
- Đặt ngày hết hạn và giới hạn số lượt sử dụng
- **Giới hạn thiết bị** - Mỗi key chỉ có thể sử dụng từ số lượng IP/thiết bị nhất định
- Theo dõi thiết bị đã sử dụng key
- Tìm kiếm và lọc keys
- Xuất keys ra file CSV
- API validation endpoint
- Ghi nhận lịch sử cho mọi thao tác
- Bảo vệ CSRF
- Giao diện đẹp với icon SVG (không có emoji)

## Cài đặt

```bash
npm install
```

## Chạy ứng dụng

```bash
npm start
```

Ứng dụng sẽ chạy trên cổng 5000 (hoặc biến môi trường PORT nếu được thiết lập).

## Chế độ phát triển

```bash
npm run dev
```

## Biến môi trường

Các biến môi trường có thể cấu hình:

- `SESSION_SECRET` - Khóa bí mật session (mặc định: "default-secret-change-me")
- `ADMIN_USER` - Tên đăng nhập admin (mặc định: "nhayy")
- `ADMIN_PASS` - Mật khẩu admin (mặc định: "dz")
- `NODE_ENV` - Chế độ môi trường (đặt "production" cho production)
- `PORT` - Cổng server (mặc định: 5000)

## Thông tin đăng nhập mặc định

- Tên đăng nhập: `nhayy`
- Mật khẩu: `dz`

**Quan trọng:** Thay đổi thông tin đăng nhập này khi triển khai production bằng cách thiết lập biến môi trường `ADMIN_USER` và `ADMIN_PASS`.

## Tính năng giới hạn thiết bị

Khi tạo key, bạn có thể thiết lập **Giới hạn thiết bị** (ví dụ: 1, 2, 3...). 

- Nếu đặt giới hạn = 1: Key chỉ có thể sử dụng từ 1 địa chỉ IP duy nhất
- Nếu đặt giới hạn = 3: Key có thể sử dụng từ tối đa 3 địa chỉ IP khác nhau
- Nếu không đặt: Không giới hạn thiết bị

Hệ thống sẽ:
- Tự động lưu IP đầu tiên sử dụng key
- Từ chối các IP mới khi đã đạt giới hạn
- Hiển thị danh sách thiết bị đã sử dụng với số lần sử dụng và thời gian
- Cho phép đặt lại danh sách thiết bị nếu cần

## API Validation Endpoint

### POST /api/validate

Xác thực một API key.

**Request:**
```json
{
  "key": "your-api-key-here"
}
```

**Response (Key hợp lệ):**
```json
{
  "ok": true,
  "valid": true
}
```

**Response (Key không hợp lệ):**
```json
{
  "ok": true,
  "valid": false,
  "reason": "revoked|expired|exhausted|not_found|device_limit_exceeded"
}
```

**Các mã lỗi:**
- `not_found` - Key không tồn tại
- `revoked` - Key đã bị khóa
- `expired` - Key đã hết hạn
- `exhausted` - Key đã hết lượt sử dụng
- `device_limit_exceeded` - Vượt quá giới hạn thiết bị

## Cơ sở dữ liệu

Ứng dụng sử dụng SQLite với các bảng sau:

### keys
- `id` - Khóa chính
- `key` - API key duy nhất
- `status` - active hoặc revoked
- `created_at` - Thời gian tạo
- `expires_at` - Thời gian hết hạn (tùy chọn)
- `uses_left` - Số lượt sử dụng còn lại (tùy chọn)
- `max_devices` - Số thiết bị tối đa (tùy chọn)
- `owner_note` - Ghi chú (tùy chọn)

### device_ips
- `id` - Khóa chính
- `key_id` - Khóa ngoại đến bảng keys
- `ip_address` - Địa chỉ IP của thiết bị
- `first_used` - Lần sử dụng đầu tiên
- `last_used` - Lần sử dụng cuối cùng
- `use_count` - Số lần sử dụng

### audit_logs
- `id` - Khóa chính
- `key_id` - Khóa ngoại đến bảng keys
- `action` - Hành động (created, revoked, reactivated, deleted, validated, devices_reset)
- `by` - Người thực hiện (admin hoặc api)
- `timestamp` - Thời gian thực hiện
- `meta` - Metadata bổ sung (JSON)

## Triển khai trên Render

Project bao gồm file cấu hình `render.yaml` để triển khai dễ dàng trên Render.

1. Đẩy code lên Git repository
2. Kết nối repository với Render
3. Thiết lập các biến môi trường:
   - `SESSION_SECRET` - Một chuỗi ngẫu nhiên an toàn
   - `ADMIN_USER` - Tên đăng nhập admin của bạn
   - `ADMIN_PASS` - Mật khẩu admin của bạn
4. Deploy!

## Tính năng bảo mật

- Bảo vệ CSRF trên tất cả forms
- Xác thực dựa trên session
- Cookie an toàn trong production
- Bảo vệ SQL injection qua prepared statements
- Không lộ dữ liệu nhạy cảm trong thông báo lỗi (chế độ production)
- Trust proxy được bật để ghi log IP chính xác

## Cấu trúc project

```
.
├── server.js           # Server chính
├── db.js              # Khởi tạo database và schema
├── package.json       # Dependencies và scripts
├── render.yaml        # Cấu hình triển khai Render
├── views/             # Templates EJS
│   ├── login.ejs      # Trang đăng nhập
│   ├── dashboard.ejs  # Bảng điều khiển chính
│   └── error.ejs      # Trang lỗi
└── public/            # Static assets
    └── styles.css     # Styles ứng dụng
```

## Giấy phép

ISC
