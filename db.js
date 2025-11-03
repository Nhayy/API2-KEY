const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'keys.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS keys (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    key TEXT UNIQUE NOT NULL,
    status TEXT DEFAULT 'active',
    created_at TEXT NOT NULL,
    expires_at TEXT,
    uses_left INTEGER,
    max_devices INTEGER,
    owner_note TEXT
  );

  CREATE TABLE IF NOT EXISTS device_ips (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    key_id INTEGER NOT NULL,
    ip_address TEXT NOT NULL,
    first_used TEXT NOT NULL,
    last_used TEXT NOT NULL,
    use_count INTEGER DEFAULT 1,
    FOREIGN KEY(key_id) REFERENCES keys(id) ON DELETE CASCADE,
    UNIQUE(key_id, ip_address)
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    key_id INTEGER,
    action TEXT NOT NULL,
    by TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    meta TEXT,
    FOREIGN KEY(key_id) REFERENCES keys(id)
  );

  CREATE INDEX IF NOT EXISTS idx_keys_key ON keys(key);
  CREATE INDEX IF NOT EXISTS idx_keys_status ON keys(status);
  CREATE INDEX IF NOT EXISTS idx_device_ips_key_id ON device_ips(key_id);
  CREATE INDEX IF NOT EXISTS idx_audit_key_id ON audit_logs(key_id);
`);

module.exports = db;
