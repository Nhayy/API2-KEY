# Tài liệu API

## Xác thực

Tất cả endpoints của dashboard yêu cầu xác thực admin qua session cookies. Chỉ có endpoint `/api/validate` là công khai và không yêu cầu xác thực.

## Endpoints

### POST /api/validate

Xác thực một API key và theo dõi việc sử dụng.

**URL:** `/api/validate`

**Method:** `POST`

**Xác thực:** Không yêu cầu

**Request Body:**
```json
{
  "key": "string (bắt buộc) - API key cần xác thực"
}
```

**Response thành công:**

Khi key hợp lệ:
```json
{
  "ok": true,
  "valid": true
}
```

Khi key không hợp lệ:
```json
{
  "ok": true,
  "valid": false,
  "reason": "revoked|expired|exhausted|not_found|device_limit_exceeded"
}
```

**Các mã lỗi:**
- `not_found` - Key không tồn tại trong database
- `revoked` - Key đã bị khóa bởi admin
- `expired` - Key đã quá hạn sử dụng
- `exhausted` - Key đã hết số lượt sử dụng
- `device_limit_exceeded` - Đã vượt quá giới hạn thiết bị cho phép

**Hành vi:**
- Nếu key có `uses_left` được thiết lập và hợp lệ, số lượt sẽ giảm đi 1
- Nếu key có `max_devices` được thiết lập, hệ thống sẽ kiểm tra và lưu IP
  - IP đầu tiên sử dụng key sẽ được ghi nhận
  - Các IP tiếp theo sẽ bị từ chối nếu đã đạt giới hạn
  - Mỗi IP được theo dõi số lần sử dụng và thời gian
- Mỗi lần xác thực được ghi vào bảng audit_logs
- Địa chỉ IP của client được ghi trong metadata

**Ví dụ Request (cURL):**
```bash
curl -X POST http://localhost:5000/api/validate \
  -H "Content-Type: application/json" \
  -d '{"key":"your-api-key-here"}'
```

**Ví dụ Request (Node.js):**
```javascript
const response = await fetch('http://localhost:5000/api/validate', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    key: 'your-api-key-here'
  })
});

const result = await response.json();
console.log(result);
```

**Ví dụ Request (Python):**
```python
import requests

response = requests.post('http://localhost:5000/api/validate', json={
  'key': 'your-api-key-here'
})

result = response.json()
print(result)
```

**Kiểm tra với script test:**
```bash
node test-api.js your-api-key-here
```

## Endpoints Dashboard Admin

Tất cả các endpoints này yêu cầu xác thực và bao gồm bảo vệ CSRF.

### GET /login
Hiển thị form đăng nhập

### POST /login
Xác thực người dùng admin

### GET /logout
Kết thúc phiên đăng nhập

### GET /dashboard
Hiển thị dashboard quản lý API keys

### POST /keys/create
Tạo một API key mới

**Form Parameters:**
- `expires_at` (tùy chọn) - Chuỗi datetime ISO
- `uses_left` (tùy chọn) - Số nguyên
- `max_devices` (tùy chọn) - Số nguyên (giới hạn thiết bị)
- `owner_note` (tùy chọn) - Chuỗi

### POST /keys/:id/revoke
Khóa một key đang hoạt động

### POST /keys/:id/reactivate
Mở khóa một key đã bị khóa

### POST /keys/:id/delete
Xóa vĩnh viễn một key

### POST /keys/:id/reset-devices
Đặt lại danh sách thiết bị đã sử dụng key

### GET /keys/export.csv
Xuất tất cả keys ra định dạng CSV

## Giới hạn tốc độ (Rate Limiting)

Hiện tại, chưa có giới hạn tốc độ được triển khai. Trong môi trường production, bạn nên triển khai rate limiting trên endpoint `/api/validate` để tránh lạm dụng.

## Cân nhắc bảo mật

1. **HTTPS:** Luôn sử dụng HTTPS trong production để bảo vệ API keys khi truyền
2. **API Keys:** Lưu trữ API keys an toàn và không bao giờ commit vào version control
3. **Biến môi trường:** Sử dụng biến môi trường cho cấu hình nhạy cảm
4. **Session Secret:** Sử dụng session secret mạnh, ngẫu nhiên trong production
5. **Thông tin đăng nhập Admin:** Thay đổi thông tin mặc định ngay lập tức
6. **Rate Limiting:** Triển khai rate limiting cho endpoint validation
7. **Giám sát:** Theo dõi audit logs để phát hiện hoạt động đáng ngờ
8. **Giới hạn thiết bị:** Sử dụng tính năng giới hạn thiết bị để tăng cường bảo mật
