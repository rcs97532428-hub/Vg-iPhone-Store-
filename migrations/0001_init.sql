-- VG iPhone Store: esquema inicial para Cloudflare D1.
-- Fotos ficam no bucket R2; D1 guarda somente a chave e o tipo MIME.

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mime TEXT NOT NULL,
  object_key TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK (kind IN ('iphone','accessory')),
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  capacity TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '',
  condition TEXT NOT NULL DEFAULT 'novo',
  battery INTEGER,
  price REAL NOT NULL DEFAULT 0,
  old_price REAL,
  installments INTEGER,
  installment_price REAL,
  quantity INTEGER NOT NULL DEFAULT 1,
  sold_out_manual INTEGER NOT NULL DEFAULT 0,
  featured INTEGER NOT NULL DEFAULT 0,
  is_new INTEGER NOT NULL DEFAULT 0,
  bestseller INTEGER NOT NULL DEFAULT 0,
  sold_count INTEGER NOT NULL DEFAULT 0,
  description TEXT NOT NULL DEFAULT '',
  images TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  soldout_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_products_kind ON products(kind);
