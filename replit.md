# Hệ thống Quản lý API Key

## Tổng quan

Hệ thống quản lý API key an toàn được xây dựng bằng Node.js và Express, với giao diện **hoàn toàn bằng tiếng Việt**. Hệ thống cung cấp quản lý vòng đời key toàn diện bao gồm: tạo, xác thực, khóa, theo dõi hết hạn, giới hạn số lượt sử dụng và **giới hạn thiết bị/IP**. Bao gồm bảng điều khiển admin để quản lý key và endpoint công khai để xác thực API key.

## Sở thích người dùng

Phong cách giao tiếp ưa thích: Ngôn ngữ đơn giản, dễ hiểu, hàng ngày.

## Cập nhật gần đây (Ngày 03/11/2025)

1. **Giao diện tiếng Việt** - Toàn bộ UI đã được chuyển sang tiếng Việt
2. **Thiết kế mới** - Gradient background (tím-xanh), card-based layout
3. **Giới hạn thiết bị** - Mỗi key có thể giới hạn số IP/thiết bị được phép
4. **Theo dõi thiết bị** - Hiển thị danh sách IP đã dùng với thống kê
5. **Đặt lại thiết bị** - Tính năng xóa danh sách thiết bị đã lưu

## System Architecture

### Web Framework
- **Express.js** - Chosen for its simplicity and robust middleware ecosystem
- Server runs on port 5000 by default (configurable via PORT environment variable)
- Trust proxy enabled for deployment behind reverse proxies (Render, etc.)
- Compression middleware enabled for response optimization
- Static files served from `/public` directory

### Authentication & Security
- **Session-based authentication** for admin access using express-session
  - Sessions stored in memory (suitable for single-instance deployments)
  - 24-hour session lifetime
  - HTTP-only cookies with secure flag in production
- **bcrypt** for password hashing (admin credentials)
- **CSRF protection** via csurf middleware with cookie-based tokens
  - Applied to all authenticated routes
  - Protects against cross-site request forgery attacks
- Environment-based credentials:
  - `ADMIN_USER` (default: "nhayy")
  - `ADMIN_PASS` (default: "dz")
  - `SESSION_SECRET` for session encryption

### Database Design
- **SQLite with better-sqlite3** - Chosen for zero-configuration, file-based storage suitable for small to medium deployments
- Database file: `keys.db` in application root
- Schema includes three main tables:
  
  1. **keys table** - Core API key storage
     - Unique key strings
     - Status tracking (active/revoked)
     - Expiration dates (optional)
     - Usage limits (optional)
     - Device limits (max_devices field)
     - Owner notes for identification
  
  2. **device_ips table** - IP/device tracking
     - Links to keys via foreign key
     - Tracks unique IP addresses per key
     - Records first use, last use, and usage count
     - Enforces device limits through UNIQUE constraint
  
  3. **audit_logs table** - Activity tracking
     - Records all key operations
     - Tracks who performed actions (admin or API)
     - Stores metadata (e.g., client IP)
     - Maintains timestamp history

- Indexes created for performance:
  - keys.key (unique lookups)
  - keys.status (filtering)
  - device_ips.key_id (joins)
  - audit_logs.key_id (history queries)

### API Design

**Public Endpoint:**
- `POST /api/validate` - Public key validation endpoint
  - No authentication required
  - Accepts JSON body with "key" field
  - Returns validation status with reasons for rejection
  - Tracks usage and device IPs
  - Decrements usage counters
  - Logs validation attempts

**Protected Endpoints (Admin Dashboard):**
- `GET /` - Dashboard view (requires auth)
- `POST /login` - Admin authentication
- `POST /logout` - Session termination
- Key management endpoints (all require auth + CSRF):
  - `POST /keys/create` - Tạo key mới (hỗ trợ max_devices)
  - `POST /keys/:id/revoke` - Khóa key
  - `POST /keys/:id/reactivate` - Mở khóa key
  - `POST /keys/:id/delete` - Xóa key
  - `POST /keys/:id/reset-devices` - Đặt lại danh sách thiết bị
  - `GET /keys/export.csv` - Xuất CSV
  - Search and filter functionality

### Validation Logic
API keys are considered invalid when:
1. **not_found** - Key doesn't exist in database
2. **revoked** - Status set to 'revoked' by admin
3. **expired** - Current date exceeds expires_at timestamp
4. **exhausted** - uses_left reaches zero
5. **device_limit_exceeded** - Unique IP count exceeds max_devices

### View Layer
- **EJS templating** for server-side rendering
- Views stored in `/views` directory
- Main templates:
  - `dashboard.ejs` - Giao diện admin với danh sách key, tìm kiếm và quản lý (card layout)
  - `login.ejs` - Trang đăng nhập
  - `error.ejs` - Trang lỗi
- **Toàn bộ nội dung bằng tiếng Việt**
- Inline SVG icons (không sử dụng emoji)
- Responsive CSS với gradient backgrounds (purple-blue theme)
- Card-based design hiện đại
- Hiển thị chi tiết thiết bị đã sử dụng key

### Error Handling
- `wrapAsync` utility wrapper for async route handlers
- Centralized error handling middleware
- Production mode hides stack traces
- User-friendly error messages in Vietnamese

### Deployment Configuration
- **Render.yaml** configuration included
- Environment variables for secrets and credentials
- Build command: `npm install`
- Start command: `npm start`
- Development mode with nodemon available via `npm run dev`

## External Dependencies

### NPM Packages
- **express** (^4.18.2) - Web framework
- **express-session** (^1.17.3) - Session management
- **better-sqlite3** (^9.2.2) - SQLite database driver
- **bcrypt** (^5.1.1) - Password hashing
- **csurf** (^1.11.0) - CSRF protection
- **cookie-parser** (^1.4.6) - Cookie parsing middleware
- **ejs** (^3.1.9) - Template engine
- **compression** (^1.7.4) - Response compression
- **morgan** (^1.10.0) - HTTP request logger
- **nodemon** (^3.0.2) - Development auto-reload (dev dependency)

### Deployment Platform
- **Render** - Primary deployment target with free tier support
- Requires Git repository connection
- Auto-detects render.yaml configuration
- Environment variables configured via dashboard

### No External APIs
The system is self-contained with no external API dependencies. All validation and management operations are handled internally through the SQLite database.