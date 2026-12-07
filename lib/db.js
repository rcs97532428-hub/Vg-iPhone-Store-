'use strict';
// Banco de dados SQLite (embutido no Node 22+). Tudo da loja fica em UM arquivo: data/loja.db
// Produtos, estoque, fotos, configurações e senha. Fazer backup = copiar esse arquivo.

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mime TEXT NOT NULL,
  data BLOB NOT NULL,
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
`;

// Valores iniciais. São apenas campos em branco/exemplos para o dono preencher no painel.
const DEFAULTS = {
  storeName: 'VG iPhone Store',
  tagline: 'Confira os iPhones disponíveis e fale direto com a gente.',
  heroTitle: 'iPhones selecionados para você.',
  heroSubtitle: 'Estoque atualizado em tempo real, preços claros e atendimento direto pelo WhatsApp.',
  logo: null,
  heroImage: null,
  instagram: '',
  facebook: '',
  tiktok: '',
  youtube: '',
  whatsapp: '',
  phone: '',
  email: '',
  street: '',
  number: '',
  complement: '',
  neighborhood: '',
  city: '',
  state: '',
  zip: '',
  hours: [
    { closed: true, open: '09:00', close: '13:00' }, // domingo
    { closed: false, open: '09:00', close: '18:00' },
    { closed: false, open: '09:00', close: '18:00' },
    { closed: false, open: '09:00', close: '18:00' },
    { closed: false, open: '09:00', close: '18:00' },
    { closed: false, open: '09:00', close: '18:00' },
    { closed: false, open: '09:00', close: '13:00' }, // sábado
  ],
  timezone: 'America/Sao_Paulo',
  accent: '#ffd60a',
  theme: 'dark',
  announcementEnabled: false,
  announcementText: '',
  soldoutMode: 'show',
  defaultInstallments: 12,
  cardFeePercent: 0,
  newDays: 7,
  highlights: [],
  notifyEnabled: true,
  siteUrl: '',
  seoTitle: '',
  seoDescription: '',
};

class Store {
  constructor(dataDir) {
    this.dataDir = dataDir;
    fs.mkdirSync(dataDir, { recursive: true });
    this.file = path.join(dataDir, 'loja.db');
    this.open();
  }

  open() {
    this.db = new DatabaseSync(this.file);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA synchronous = NORMAL;');
    this.db.exec(SCHEMA);
    this._settings = null;
  }

  close() {
    try {
      this.db.close();
    } catch {}
  }

  q(sql) {
    return this.db.prepare(sql);
  }

  tx(fn) {
    this.db.exec('BEGIN');
    try {
      const r = fn();
      this.db.exec('COMMIT');
      return r;
    } catch (e) {
      try {
        this.db.exec('ROLLBACK');
      } catch {}
      throw e;
    }
  }

  // ---------- configurações ----------
  getSettings() {
    if (!this._settings) {
      const o = { ...DEFAULTS };
      for (const r of this.q('SELECT key, value FROM settings').all()) {
        if (r.key in DEFAULTS) {
          try {
            o[r.key] = JSON.parse(r.value);
          } catch {}
        }
      }
      this._settings = o;
    }
    return this._settings;
  }

  setSettings(patch) {
    this.tx(() => {
      const st = this.q('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
      for (const [k, v] of Object.entries(patch)) {
        if (k in DEFAULTS) st.run(k, JSON.stringify(v));
      }
    });
    this._settings = null;
  }

  // valores internos (senha, chave da sessão): nunca expostos
  getSecret(key) {
    const r = this.q('SELECT value FROM settings WHERE key = ?').get('_' + key);
    return r ? r.value : null;
  }
  setSecret(key, value) {
    this.q('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run('_' + key, value);
  }

  // ---------- imagens ----------
  addImage(mime, buf) {
    const r = this.q('INSERT INTO images(mime,data,created_at) VALUES(?,?,?)').run(mime, buf, Date.now());
    return Number(r.lastInsertRowid);
  }
  getImage(id) {
    return this.q('SELECT mime, data FROM images WHERE id = ?').get(id);
  }
  imageExists(id) {
    return !!this.q('SELECT 1 AS x FROM images WHERE id = ?').get(id);
  }
  // Apaga fotos que não são mais usadas por ninguém (com 1h de folga para uploads em andamento).
  gcImages() {
    const used = new Set();
    for (const r of this.q('SELECT images FROM products').all()) {
      try {
        JSON.parse(r.images).forEach((i) => used.add(i));
      } catch {}
    }
    const s = this.getSettings();
    if (s.logo) used.add(s.logo);
    if (s.heroImage) used.add(s.heroImage);
    const cutoff = Date.now() - 60 * 60 * 1000;
    const del = this.q('DELETE FROM images WHERE id = ?');
    for (const r of this.q('SELECT id FROM images WHERE created_at < ?').all(cutoff)) {
      if (!used.has(r.id)) del.run(r.id);
    }
  }

  // ---------- produtos ----------
  listProducts(kind) {
    const rows = kind
      ? this.q('SELECT * FROM products WHERE kind = ? ORDER BY created_at DESC, id DESC').all(kind)
      : this.q('SELECT * FROM products ORDER BY created_at DESC, id DESC').all();
    return rows;
  }
  getProduct(id) {
    return this.q('SELECT * FROM products WHERE id = ?').get(id);
  }
  createProduct(kind, f) {
    const now = Date.now();
    const soldOut = f.quantity <= 0 || f.sold_out_manual;
    const r = this.q(
      `INSERT INTO products (kind,name,category,capacity,color,condition,battery,price,old_price,installments,installment_price,
        quantity,sold_out_manual,featured,is_new,bestseller,description,images,created_at,updated_at,soldout_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    ).run(
      kind, f.name, f.category, f.capacity, f.color, f.condition, f.battery, f.price, f.old_price, f.installments,
      f.installment_price, f.quantity, f.sold_out_manual, f.featured, f.is_new, f.bestseller, f.description, f.images,
      now, now, soldOut ? now : null
    );
    return Number(r.lastInsertRowid);
  }
  updateProduct(id, f) {
    const cur = this.getProduct(id);
    if (!cur) return false;
    const wasSold = cur.quantity <= 0 || cur.sold_out_manual;
    const isSold = f.quantity <= 0 || f.sold_out_manual;
    const soldoutAt = isSold ? (wasSold && cur.soldout_at ? cur.soldout_at : Date.now()) : null;
    this.q(
      `UPDATE products SET name=?,category=?,capacity=?,color=?,condition=?,battery=?,price=?,old_price=?,installments=?,
        installment_price=?,quantity=?,sold_out_manual=?,featured=?,is_new=?,bestseller=?,description=?,images=?,
        updated_at=?,soldout_at=? WHERE id=?`
    ).run(
      f.name, f.category, f.capacity, f.color, f.condition, f.battery, f.price, f.old_price, f.installments,
      f.installment_price, f.quantity, f.sold_out_manual, f.featured, f.is_new, f.bestseller, f.description, f.images,
      Date.now(), soldoutAt, id
    );
    return true;
  }
  deleteProduct(id) {
    return this.q('DELETE FROM products WHERE id = ?').run(id).changes > 0;
  }
  // Vendeu uma unidade: baixa o estoque e conta a venda. Chegou a zero → ESGOTADO automaticamente.
  sellOne(id) {
    return this.tx(() => {
      const p = this.getProduct(id);
      if (!p) return null;
      if (p.quantity <= 0) return p;
      const qty = p.quantity - 1;
      this.q('UPDATE products SET quantity=?, sold_count=sold_count+1, updated_at=?, soldout_at=? WHERE id=?').run(
        qty, Date.now(), qty <= 0 ? Date.now() : p.soldout_at, id
      );
      return this.getProduct(id);
    });
  }
  // Ajusta estoque (+/-). Repor estoque tira a marca manual de esgotado.
  adjust(id, delta) {
    return this.tx(() => {
      const p = this.getProduct(id);
      if (!p) return null;
      const qty = Math.max(0, Math.min(9999, p.quantity + delta));
      const manual = delta > 0 ? 0 : p.sold_out_manual;
      const sold = qty <= 0 || manual;
      this.q('UPDATE products SET quantity=?, sold_out_manual=?, updated_at=?, soldout_at=? WHERE id=?').run(
        qty, manual, Date.now(), sold ? p.soldout_at || Date.now() : null, id
      );
      return this.getProduct(id);
    });
  }
  setSoldOut(id, soldOut) {
    const p = this.getProduct(id);
    if (!p) return null;
    const sold = soldOut || p.quantity <= 0;
    this.q('UPDATE products SET sold_out_manual=?, updated_at=?, soldout_at=? WHERE id=?').run(
      soldOut ? 1 : 0, Date.now(), sold ? p.soldout_at || Date.now() : null, id
    );
    return this.getProduct(id);
  }
  duplicate(id) {
    const p = this.getProduct(id);
    if (!p) return null;
    const now = Date.now();
    const r = this.q(
      `INSERT INTO products (kind,name,category,capacity,color,condition,battery,price,old_price,installments,installment_price,
        quantity,sold_out_manual,featured,is_new,bestseller,description,images,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    ).run(
      p.kind, p.name, p.category, p.capacity, p.color, p.condition, p.battery, p.price, p.old_price, p.installments,
      p.installment_price, p.quantity, 0, p.featured, 1, 0, p.description, p.images, now, now
    );
    return Number(r.lastInsertRowid);
  }
  stats() {
    const row = (kind) =>
      this.q(
        `SELECT COUNT(*) AS total,
          SUM(CASE WHEN quantity > 0 AND sold_out_manual = 0 THEN 1 ELSE 0 END) AS available,
          SUM(CASE WHEN quantity <= 0 OR sold_out_manual = 1 THEN 1 ELSE 0 END) AS soldout,
          COALESCE(SUM(CASE WHEN quantity > 0 AND sold_out_manual = 0 THEN quantity ELSE 0 END),0) AS units,
          COALESCE(SUM(sold_count),0) AS sales
         FROM products WHERE kind = ?`
      ).get(kind);
    return { iphone: row('iphone'), accessory: row('accessory') };
  }

  // ---------- backup / restauração ----------
  backupTo(file) {
    this.db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
  }
  // Troca o banco inteiro por um arquivo de backup (já validado).
  restoreFrom(file) {
    this.close();
    for (const ext of ['-wal', '-shm']) {
      try {
        fs.unlinkSync(this.file + ext);
      } catch {}
    }
    fs.copyFileSync(file, this.file);
    this.open();
  }
}

// Confere se um arquivo é mesmo um backup válido da loja antes de restaurar.
function validateBackup(file) {
  let db;
  try {
    db = new DatabaseSync(file, { readOnly: true });
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((r) => r.name);
    return ['settings', 'products', 'images'].every((t) => tables.includes(t));
  } catch {
    return false;
  } finally {
    try {
      db && db.close();
    } catch {}
  }
}

module.exports = { Store, DEFAULTS, validateBackup };
