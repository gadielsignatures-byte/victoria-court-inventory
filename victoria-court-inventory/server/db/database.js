const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const DATA_DIR = path.join(__dirname, '..', 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new Database(path.join(DATA_DIR, 'inventory.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('admin','manager','staff')) DEFAULT 'staff',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_login TEXT
);

CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE NOT NULL,
  sort_order INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sn INTEGER,
  name TEXT NOT NULL,
  category_id INTEGER REFERENCES categories(id),
  opening_stock REAL NOT NULL DEFAULT 0,
  new_stock REAL NOT NULL DEFAULT 0,
  total_stock REAL GENERATED ALWAYS AS (opening_stock + new_stock) VIRTUAL,
  rate REAL NOT NULL DEFAULT 0,
  qty_sold REAL NOT NULL DEFAULT 0,
  amount REAL GENERATED ALWAYS AS (rate * qty_sold) VIRTUAL,
  balance REAL GENERATED ALWAYS AS (opening_stock + new_stock - qty_sold) VIRTUAL,
  low_stock_threshold REAL NOT NULL DEFAULT 5,
  active INTEGER NOT NULL DEFAULT 1,
  updated_by INTEGER REFERENCES users(id),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Snapshot history: every time a period is "closed" (e.g. end of day),
-- the current row is archived here so old records can be queried/reported on.
CREATE TABLE IF NOT EXISTS stock_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL REFERENCES items(id),
  item_name TEXT NOT NULL,
  period_label TEXT NOT NULL,
  opening_stock REAL NOT NULL,
  new_stock REAL NOT NULL,
  total_stock REAL NOT NULL,
  rate REAL NOT NULL,
  qty_sold REAL NOT NULL,
  amount REAL NOT NULL,
  balance REAL NOT NULL,
  closed_by INTEGER REFERENCES users(id),
  closed_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id),
  username TEXT,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id INTEGER,
  details TEXT,
  ip TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_items_category ON items(category_id);
CREATE INDEX IF NOT EXISTS idx_history_item ON stock_history(item_id);
CREATE INDEX IF NOT EXISTS idx_history_period ON stock_history(period_label);
CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_log(user_id);
`);

module.exports = db;
