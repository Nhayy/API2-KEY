const express = require('express');
const session = require('express-session');
const bcrypt = require('bcrypt');
const csrf = require('csurf');
const cookieParser = require('cookie-parser');
const compression = require('compression');
const db = require('./db');
const crypto = require('crypto');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 5000;

app.set('trust proxy', 1);
app.use(compression());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(express.static('public'));
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

const SESSION_SECRET = process.env.SESSION_SECRET || 'default-secret-change-me';
const ADMIN_USER = process.env.ADMIN_USER || 'nhayy';
const ADMIN_PASS = process.env.ADMIN_PASS || 'dz';

app.use(session({
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
    maxAge: 24 * 60 * 60 * 1000
  }
}));

const csrfProtection = csrf({ cookie: true });

function requireAuth(req, res, next) {
  if (!req.session.authenticated) {
    return res.redirect('/login');
  }
  next();
}

function wrapAsync(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function getClientIp(req) {
  return req.headers['x-forwarded-for']?.split(',')[0].trim() || 
         req.headers['x-real-ip'] || 
         req.ip || 
         req.connection.remoteAddress || 
         'unknown';
}

app.get('/', (req, res) => {
  if (req.session.authenticated) {
    return res.redirect('/dashboard');
  }
  res.redirect('/login');
});

app.get('/login', csrfProtection, (req, res) => {
  if (req.session.authenticated) {
    return res.redirect('/dashboard');
  }
  res.render('login', { csrfToken: req.csrfToken(), error: null });
});

app.post('/login', csrfProtection, wrapAsync(async (req, res) => {
  const { username, password } = req.body;
  
  if (username === ADMIN_USER && password === ADMIN_PASS) {
    req.session.authenticated = true;
    req.session.username = username;
    return res.redirect('/dashboard');
  }
  
  res.render('login', { csrfToken: req.csrfToken(), error: 'Tên đăng nhập hoặc mật khẩu không đúng' });
}));

app.get('/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/login');
});

app.get('/dashboard', requireAuth, csrfProtection, wrapAsync(async (req, res) => {
  const search = req.query.q || '';
  let keys;
  
  if (search) {
    const stmt = db.prepare(`
      SELECT k.*, 
        (SELECT COUNT(DISTINCT ip_address) FROM device_ips WHERE key_id = k.id) as device_count
      FROM keys k
      WHERE k.key LIKE ? OR k.owner_note LIKE ?
      ORDER BY k.created_at DESC
    `);
    keys = stmt.all(`%${search}%`, `%${search}%`);
  } else {
    const stmt = db.prepare(`
      SELECT k.*, 
        (SELECT COUNT(DISTINCT ip_address) FROM device_ips WHERE key_id = k.id) as device_count
      FROM keys k
      ORDER BY k.created_at DESC
    `);
    keys = stmt.all();
  }
  
  const keysWithDevices = keys.map(key => {
    const deviceStmt = db.prepare('SELECT * FROM device_ips WHERE key_id = ? ORDER BY last_used DESC');
    const devices = deviceStmt.all(key.id);
    return { ...key, devices };
  });
  
  res.render('dashboard', { 
    csrfToken: req.csrfToken(), 
    keys: keysWithDevices,
    search,
    username: req.session.username
  });
}));

app.post('/keys/create', requireAuth, csrfProtection, wrapAsync(async (req, res) => {
  const { expires_at, uses_left, max_devices, owner_note } = req.body;
  
  const key = crypto.randomBytes(24).toString('base64url');
  const created_at = new Date().toISOString();
  
  const stmt = db.prepare(`
    INSERT INTO keys (key, status, created_at, expires_at, uses_left, max_devices, owner_note)
    VALUES (?, 'active', ?, ?, ?, ?, ?)
  `);
  
  const info = stmt.run(
    key,
    created_at,
    expires_at || null,
    uses_left ? parseInt(uses_left) : null,
    max_devices ? parseInt(max_devices) : null,
    owner_note || null
  );
  
  const auditStmt = db.prepare(`
    INSERT INTO audit_logs (key_id, action, by, timestamp, meta)
    VALUES (?, 'created', 'admin', ?, ?)
  `);
  auditStmt.run(info.lastInsertRowid, created_at, JSON.stringify({ username: req.session.username }));
  
  res.redirect('/dashboard');
}));

app.post('/keys/:id/revoke', requireAuth, csrfProtection, wrapAsync(async (req, res) => {
  const { id } = req.params;
  
  const stmt = db.prepare('UPDATE keys SET status = ? WHERE id = ?');
  stmt.run('revoked', id);
  
  const auditStmt = db.prepare(`
    INSERT INTO audit_logs (key_id, action, by, timestamp, meta)
    VALUES (?, 'revoked', 'admin', ?, ?)
  `);
  auditStmt.run(id, new Date().toISOString(), JSON.stringify({ username: req.session.username }));
  
  res.redirect('/dashboard');
}));

app.post('/keys/:id/reactivate', requireAuth, csrfProtection, wrapAsync(async (req, res) => {
  const { id } = req.params;
  
  const stmt = db.prepare('UPDATE keys SET status = ? WHERE id = ?');
  stmt.run('active', id);
  
  const auditStmt = db.prepare(`
    INSERT INTO audit_logs (key_id, action, by, timestamp, meta)
    VALUES (?, 'reactivated', 'admin', ?, ?)
  `);
  auditStmt.run(id, new Date().toISOString(), JSON.stringify({ username: req.session.username }));
  
  res.redirect('/dashboard');
}));

app.post('/keys/:id/delete', requireAuth, csrfProtection, wrapAsync(async (req, res) => {
  const { id } = req.params;
  
  const auditStmt = db.prepare(`
    INSERT INTO audit_logs (key_id, action, by, timestamp, meta)
    VALUES (?, 'deleted', 'admin', ?, ?)
  `);
  auditStmt.run(id, new Date().toISOString(), JSON.stringify({ username: req.session.username }));
  
  db.prepare('DELETE FROM device_ips WHERE key_id = ?').run(id);
  db.prepare('DELETE FROM keys WHERE id = ?').run(id);
  
  res.redirect('/dashboard');
}));

app.post('/keys/:id/reset-devices', requireAuth, csrfProtection, wrapAsync(async (req, res) => {
  const { id } = req.params;
  
  db.prepare('DELETE FROM device_ips WHERE key_id = ?').run(id);
  
  const auditStmt = db.prepare(`
    INSERT INTO audit_logs (key_id, action, by, timestamp, meta)
    VALUES (?, 'devices_reset', 'admin', ?, ?)
  `);
  auditStmt.run(id, new Date().toISOString(), JSON.stringify({ username: req.session.username }));
  
  res.redirect('/dashboard');
}));

app.get('/keys/export.csv', requireAuth, wrapAsync(async (req, res) => {
  const stmt = db.prepare('SELECT * FROM keys ORDER BY created_at DESC');
  const keys = stmt.all();
  
  let csv = 'ID,Key,Trạng thái,Ngày tạo,Hết hạn,Lượt dùng còn,Giới hạn thiết bị,Ghi chú\n';
  
  for (const key of keys) {
    csv += `${key.id},"${key.key}",${key.status},${key.created_at},${key.expires_at || ''},${key.uses_left || ''},${key.max_devices || ''},"${(key.owner_note || '').replace(/"/g, '""')}"\n`;
  }
  
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename=keys-export.csv');
  res.send('\uFEFF' + csv);
}));

app.post('/api/validate', wrapAsync(async (req, res) => {
  const { key } = req.body;
  const clientIp = getClientIp(req);
  
  if (!key) {
    return res.json({ ok: true, valid: false, reason: 'not_found' });
  }
  
  const stmt = db.prepare('SELECT * FROM keys WHERE key = ?');
  const keyData = stmt.get(key);
  
  if (!keyData) {
    return res.json({ ok: true, valid: false, reason: 'not_found' });
  }
  
  if (keyData.status === 'revoked') {
    return res.json({ ok: true, valid: false, reason: 'revoked' });
  }
  
  if (keyData.expires_at) {
    const expiresAt = new Date(keyData.expires_at);
    if (expiresAt < new Date()) {
      return res.json({ ok: true, valid: false, reason: 'expired' });
    }
  }
  
  if (keyData.uses_left !== null && keyData.uses_left <= 0) {
    return res.json({ ok: true, valid: false, reason: 'exhausted' });
  }
  
  if (keyData.max_devices !== null) {
    const deviceCheckStmt = db.prepare('SELECT * FROM device_ips WHERE key_id = ? AND ip_address = ?');
    const existingDevice = deviceCheckStmt.get(keyData.id, clientIp);
    
    if (!existingDevice) {
      const deviceCountStmt = db.prepare('SELECT COUNT(*) as count FROM device_ips WHERE key_id = ?');
      const { count } = deviceCountStmt.get(keyData.id);
      
      if (count >= keyData.max_devices) {
        return res.json({ ok: true, valid: false, reason: 'device_limit_exceeded' });
      }
      
      const insertDeviceStmt = db.prepare(`
        INSERT INTO device_ips (key_id, ip_address, first_used, last_used, use_count)
        VALUES (?, ?, ?, ?, 1)
      `);
      const now = new Date().toISOString();
      insertDeviceStmt.run(keyData.id, clientIp, now, now);
    } else {
      const updateDeviceStmt = db.prepare(`
        UPDATE device_ips 
        SET last_used = ?, use_count = use_count + 1
        WHERE key_id = ? AND ip_address = ?
      `);
      updateDeviceStmt.run(new Date().toISOString(), keyData.id, clientIp);
    }
  }
  
  if (keyData.uses_left !== null && keyData.uses_left > 0) {
    const updateStmt = db.prepare('UPDATE keys SET uses_left = uses_left - 1 WHERE id = ?');
    updateStmt.run(keyData.id);
  }
  
  const auditStmt = db.prepare(`
    INSERT INTO audit_logs (key_id, action, by, timestamp, meta)
    VALUES (?, 'validated', 'api', ?, ?)
  `);
  auditStmt.run(
    keyData.id,
    new Date().toISOString(),
    JSON.stringify({ ip: clientIp })
  );
  
  const deviceCountStmt = db.prepare('SELECT COUNT(*) as count FROM device_ips WHERE key_id = ?');
  const { count: deviceCount } = deviceCountStmt.get(keyData.id);
  
  let timeRemaining = null;
  if (keyData.expires_at) {
    const expiresAt = new Date(keyData.expires_at);
    const now = new Date();
    const diffMs = expiresAt - now;
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    const diffHours = Math.floor((diffMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    timeRemaining = `${diffDays} ngày ${diffHours} giờ`;
  } else {
    timeRemaining = 'Vĩnh viễn';
  }
  
  res.json({ 
    ok: true, 
    valid: true,
    info: {
      key: keyData.key,
      expires_at: keyData.expires_at,
      time_remaining: timeRemaining,
      uses_left: keyData.uses_left,
      max_devices: keyData.max_devices,
      device_count: deviceCount,
      client_ip: clientIp,
      owner_note: keyData.owner_note
    }
  });
}));

app.use((err, req, res, next) => {
  console.error(err.stack);
  
  if (err.code === 'EBADCSRFTOKEN') {
    return res.status(403).render('error', { 
      message: 'Mã CSRF không hợp lệ',
      status: 403
    });
  }
  
  res.status(500).render('error', { 
    message: process.env.NODE_ENV === 'production' ? 'Lỗi máy chủ nội bộ' : err.message,
    status: 500
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Hệ thống quản lý Key đang chạy trên cổng ${PORT}`);
});
