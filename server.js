'use strict';
// Servidor da vitrine + painel administrativo. Zero dependências externas (usa apenas o Node 22+).

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const os = require('node:os');
const { Store, validateBackup } = require('./lib/db');
const { HttpError, cleanSettings, cleanProduct, ACCESSORY_CATEGORIES } = require('./lib/validate');

const PUBLIC_DIR = path.join(__dirname, 'public');
const SESSION_DAYS = 30;
const MAX_JSON = 1024 * 1024;
const MAX_IMAGE = 6 * 1024 * 1024;
const MAX_BACKUP = 200 * 1024 * 1024;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
};

const round2 = (n) => Math.round(n * 100) / 100;
// Texto sobre a cor de destaque: escuro em cores claras (amarelo), branco em cores escuras.
function onAccent(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? '#111111' : '#ffffff';
}

// ------------------------------------------------------------------ senha e sessão
function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(pw, salt, 64);
  return `s1$${salt.toString('base64')}$${hash.toString('base64')}`;
}
function verifyPassword(pw, stored) {
  try {
    const [v, saltB, hashB] = stored.split('$');
    if (v !== 's1') return false;
    const expected = Buffer.from(hashB, 'base64');
    const got = crypto.scryptSync(pw, Buffer.from(saltB, 'base64'), expected.length);
    return crypto.timingSafeEqual(expected, got);
  } catch {
    return false;
  }
}

function createApp({ dataDir, log = console.log } = {}) {
  const store = new Store(dataDir);

  // ---- senha inicial do painel
  function rotateSecret() {
    store.setSecret('session', crypto.randomBytes(32).toString('hex'));
  }
  if (!store.getSecret('session')) rotateSecret();

  const resetPw = process.env.ADMIN_PASSWORD_RESET;
  if (resetPw) {
    if (resetPw.length < 8) throw new Error('ADMIN_PASSWORD_RESET precisa ter pelo menos 8 caracteres.');
    store.setSecret('admin_hash', hashPassword(resetPw));
    rotateSecret();
    log('[painel] Senha redefinida por ADMIN_PASSWORD_RESET. Remova essa variável depois de entrar.');
  } else if (!store.getSecret('admin_hash')) {
    let initial = process.env.ADMIN_PASSWORD;
    let generated = false;
    if (!initial) {
      initial = crypto.randomBytes(9).toString('base64url');
      generated = true;
    } else if (initial.length < 8) {
      throw new Error('ADMIN_PASSWORD precisa ter pelo menos 8 caracteres.');
    }
    store.setSecret('admin_hash', hashPassword(initial));
    if (generated) {
      log('==================================================================');
      log(' SENHA INICIAL DO PAINEL (anote e troque no painel, aba Conta):');
      log('   ' + initial);
      log('==================================================================');
    } else {
      log('[painel] Senha inicial definida a partir de ADMIN_PASSWORD.');
    }
  }

  function sign(payload) {
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const mac = crypto.createHmac('sha256', store.getSecret('session')).update(body).digest('base64url');
    return `${body}.${mac}`;
  }
  function readSession(req) {
    const m = /(?:^|;\s*)sid=([^;]+)/.exec(req.headers.cookie || '');
    if (!m) return null;
    const [body, mac] = m[1].split('.');
    if (!body || !mac) return null;
    const want = crypto.createHmac('sha256', store.getSecret('session')).update(body).digest('base64url');
    const a = Buffer.from(mac);
    const b = Buffer.from(want);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    try {
      const p = JSON.parse(Buffer.from(body, 'base64url').toString());
      return p.exp > Date.now() ? p : null;
    } catch {
      return null;
    }
  }

  // limite de tentativas de login (protege contra tentativas de adivinhar a senha)
  const attempts = new Map();
  function clientIp(req) {
    return (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || 'ip';
  }
  function loginBlocked(ip) {
    const a = attempts.get(ip);
    if (!a) return false;
    if (Date.now() > a.reset) {
      attempts.delete(ip);
      return false;
    }
    return a.count >= 8;
  }
  function loginFailed(ip) {
    const a = attempts.get(ip);
    if (!a || Date.now() > a.reset) attempts.set(ip, { count: 1, reset: Date.now() + 15 * 60 * 1000 });
    else a.count++;
  }

  // ------------------------------------------------------------------ dados públicos
  function addressParts(s) {
    const l1 = [s.street, s.number].filter(Boolean).join(', ') + (s.complement ? ` - ${s.complement}` : '');
    const l2 = [s.neighborhood, [s.city, s.state].filter(Boolean).join(' - ')].filter(Boolean).join(', ');
    return { line1: l1.trim(), line2: l2, zip: s.zip };
  }
  function publicSettings(req) {
    const s = store.getSettings();
    const a = addressParts(s);
    const full = [a.line1, a.line2, a.zip].filter(Boolean).join(', ');
    const hasAddr = !!(s.street && s.city);
    const q = encodeURIComponent(full);
    return {
      storeName: s.storeName,
      tagline: s.tagline,
      heroTitle: s.heroTitle,
      heroSubtitle: s.heroSubtitle,
      logo: s.logo ? `/img/${s.logo}` : null,
      heroImage: s.heroImage ? `/img/${s.heroImage}` : null,
      instagram: s.instagram,
      facebook: s.facebook,
      tiktok: s.tiktok,
      youtube: s.youtube,
      whatsapp: s.whatsapp,
      phone: s.phone,
      email: s.email,
      address: a,
      fullAddress: hasAddr ? full : '',
      mapsEmbed: hasAddr ? `https://www.google.com/maps?q=${q}&output=embed` : '',
      mapsDir: hasAddr ? `https://www.google.com/maps/dir/?api=1&destination=${q}` : '',
      hours: s.hours,
      timezone: s.timezone,
      accent: s.accent,
      theme: s.theme,
      announcement: s.announcementEnabled && s.announcementText ? s.announcementText : '',
      highlights: s.highlights,
      notifyEnabled: s.notifyEnabled,
      soldoutMode: s.soldoutMode,
      siteUrl: siteUrl(req),
    };
  }
  function siteUrl(req) {
    const s = store.getSettings();
    if (s.siteUrl) return s.siteUrl;
    const proto = (req.headers['x-forwarded-proto'] || (req.socket.encrypted ? 'https' : 'http')).split(',')[0].trim();
    const host = (req.headers['x-forwarded-host'] || req.headers.host || 'localhost').split(',')[0].trim();
    return `${proto}://${host}`;
  }

  function mapProduct(p, s, admin) {
    const soldOut = p.quantity <= 0 || p.sold_out_manual === 1;
    let imgs = [];
    try {
      imgs = JSON.parse(p.images).map((id) => `/img/${id}`);
    } catch {}
    const n = p.installments ?? s.defaultInstallments;
    let installment = null;
    if (p.price > 0 && n > 1) {
      const total = p.installment_price != null ? p.installment_price : round2(p.price * (1 + s.cardFeePercent / 100));
      installment = { n, value: round2(total / n), total, interestFree: total <= p.price + 0.005 };
    }
    const ageMs = Date.now() - p.created_at;
    const isNew = !soldOut && (p.is_new === 1 || (s.newDays > 0 && ageMs < s.newDays * 86400000));
    const out = {
      id: p.id,
      kind: p.kind,
      name: p.name,
      category: p.category,
      capacity: p.capacity,
      color: p.color,
      condition: p.condition,
      battery: p.battery,
      price: p.price,
      oldPrice: p.old_price,
      discount: p.old_price && p.old_price > p.price ? Math.round((1 - p.price / p.old_price) * 100) : 0,
      installment,
      soldOut,
      lowStock: !soldOut && p.quantity <= 2,
      isNew,
      featured: p.featured === 1,
      bestseller: p.bestseller === 1,
      description: p.description,
      images: imgs,
      createdAt: p.created_at,
    };
    if (admin) {
      Object.assign(out, {
        quantity: p.quantity,
        soldOutManual: p.sold_out_manual === 1,
        isNewManual: p.is_new === 1,
        installmentsRaw: p.installments,
        installmentPriceRaw: p.installment_price,
        soldCount: p.sold_count,
        imageIds: JSON.parse(p.images),
        updatedAt: p.updated_at,
      });
    }
    return out;
  }

  function publicProducts() {
    const s = store.getSettings();
    let list = store.listProducts().map((p) => mapProduct(p, s, false));
    if (s.soldoutMode === 'hide') list = list.filter((p) => !p.soldOut);
    list.sort((a, b) => Number(a.soldOut) - Number(b.soldOut) || Number(b.featured) - Number(a.featured) || b.createdAt - a.createdAt);
    return list;
  }

  function publicPayload(req) {
    const payload = { settings: publicSettings(req), products: publicProducts() };
    const body = JSON.stringify(payload);
    const v = crypto.createHash('sha1').update(body).digest('hex').slice(0, 12);
    return { payload, body, v };
  }

  // ------------------------------------------------------------------ arquivos estáticos
  const fileCache = new Map();
  function readStatic(rel) {
    const file = path.join(PUBLIC_DIR, rel);
    if (!file.startsWith(PUBLIC_DIR + path.sep)) return null;
    let st;
    try {
      st = fs.statSync(file);
    } catch {
      return null;
    }
    if (!st.isFile()) return null;
    const c = fileCache.get(file);
    if (c && c.mtime === st.mtimeMs) return c;
    const buf = fs.readFileSync(file);
    const entry = {
      mtime: st.mtimeMs,
      buf,
      gz: buf.length > 1024 ? zlib.gzipSync(buf, { level: 9 }) : null,
      etag: '"' + crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16) + '"',
      type: MIME[path.extname(file)] || 'application/octet-stream',
    };
    fileCache.set(file, entry);
    return entry;
  }
  function assetVersion(rel) {
    const e = readStatic(rel);
    return e ? e.etag.slice(1, 9) : '0';
  }

  const SEC_HEADERS = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'SAMEORIGIN',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  };
  const CSP =
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; " +
    "frame-src https://www.google.com https://maps.google.com; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'";

  function send(req, res, status, headers, body) {
    const h = { ...SEC_HEADERS, ...headers };
    if (typeof body === 'string') body = Buffer.from(body);
    const ae = req.headers['accept-encoding'] || '';
    const type = h['Content-Type'] || '';
    if (body && body.length > 1024 && /gzip/.test(ae) && /text|json|javascript|svg|xml/.test(type) && !h['Content-Encoding']) {
      body = zlib.gzipSync(body);
      h['Content-Encoding'] = 'gzip';
      h.Vary = 'Accept-Encoding';
    }
    h['Content-Length'] = body ? body.length : 0;
    res.writeHead(status, h);
    res.end(req.method === 'HEAD' ? undefined : body);
  }
  const sendJson = (req, res, status, obj, extra = {}) =>
    send(req, res, status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra }, JSON.stringify(obj));

  function sendStatic(req, res, rel, cacheControl) {
    const e = readStatic(rel);
    if (!e) return false;
    if (req.headers['if-none-match'] === e.etag) {
      res.writeHead(304, { ETag: e.etag, 'Cache-Control': cacheControl });
      res.end();
      return true;
    }
    const h = { 'Content-Type': e.type, ETag: e.etag, 'Cache-Control': cacheControl, ...SEC_HEADERS };
    let body = e.buf;
    if (e.gz && /gzip/.test(req.headers['accept-encoding'] || '')) {
      body = e.gz;
      h['Content-Encoding'] = 'gzip';
      h.Vary = 'Accept-Encoding';
    }
    h['Content-Length'] = body.length;
    res.writeHead(200, h);
    res.end(req.method === 'HEAD' ? undefined : body);
    return true;
  }

  const escHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const jsonForHtml = (o) =>
    JSON.stringify(o)
      .replace(/</g, '\\u003c')
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029');

  function renderIndex(req, res) {
    const tpl = readStatic('index.html');
    if (!tpl) return sendJson(req, res, 500, { error: 'index.html não encontrado' });
    const { payload, v } = publicPayload(req);
    const s = payload.settings;
    const cfg = store.getSettings();
    const base = s.siteUrl;
    const title = cfg.seoTitle || `${s.storeName} | iPhones novos e seminovos${cfg.city ? ' em ' + cfg.city : ''}`;
    const desc = cfg.seoDescription || `${s.tagline} Veja preços, modelos disponíveis e acessórios de ${s.storeName}.`;
    const ogImage = s.heroImage || s.logo || (payload.products.find((p) => p.images[0]) || {}).images?.[0] || '';

    const sameAs = [s.instagram && `https://instagram.com/${s.instagram}`, s.facebook, s.tiktok, s.youtube].filter(Boolean);
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const ld = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'ElectronicsStore',
          name: s.storeName,
          url: base,
          description: desc,
          ...(ogImage && { image: base + ogImage }),
          ...(s.phone || s.whatsapp ? { telephone: s.phone || '+' + s.whatsapp } : {}),
          ...(s.fullAddress && {
            address: { '@type': 'PostalAddress', streetAddress: s.address.line1, addressLocality: cfg.city, addressRegion: cfg.state, postalCode: cfg.zip, addressCountry: 'BR' },
          }),
          openingHoursSpecification: s.hours
            .map((h, i) => (h.closed ? null : { '@type': 'OpeningHoursSpecification', dayOfWeek: dayNames[i], opens: h.open, closes: h.close }))
            .filter(Boolean),
          ...(sameAs.length && { sameAs }),
        },
        ...payload.products
          .filter((p) => p.kind === 'iphone' && !p.soldOut && p.price > 0)
          .slice(0, 30)
          .map((p) => ({
            '@type': 'Product',
            name: [p.name, p.capacity, p.color].filter(Boolean).join(' '),
            ...(p.images[0] && { image: base + p.images[0] }),
            itemCondition: p.condition === 'novo' ? 'https://schema.org/NewCondition' : 'https://schema.org/UsedCondition',
            offers: { '@type': 'Offer', priceCurrency: 'BRL', price: p.price, availability: 'https://schema.org/InStock', url: `${base}/#p-${p.id}` },
          })),
      ],
    };

    const dark = cfg.theme !== 'light';
    const html = tpl.buf
      .toString()
      .replaceAll('{{TITLE}}', escHtml(title))
      .replaceAll('{{DESC}}', escHtml(desc))
      .replaceAll('{{CANON}}', escHtml(base + '/'))
      .replaceAll('{{OGIMAGE}}', ogImage ? `<meta property="og:image" content="${escHtml(base + ogImage)}"><meta name="twitter:card" content="summary_large_image">` : '')
      .replaceAll('{{SITENAME}}', escHtml(s.storeName))
      .replaceAll('{{ACCENT}}', s.accent)
      .replaceAll('{{ONACCENT}}', onAccent(s.accent))
      .replaceAll('{{THEMEATTR}}', cfg.theme === 'auto' ? '' : ` data-theme="${cfg.theme}"`)
      .replaceAll('{{THEMECOLOR}}', dark ? '#000000' : '#f5f5f7')
      .replaceAll('{{LD}}', jsonForHtml(ld))
      .replaceAll('{{BOOT}}', jsonForHtml(payload))
      .replaceAll('{{V_CSS}}', assetVersion('site.css'))
      .replaceAll('{{V_JS}}', assetVersion('site.js'))
      .replaceAll('{{WA}}', s.whatsapp ? `https://wa.me/${s.whatsapp}` : '#');
    send(req, res, 200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache', 'Content-Security-Policy': CSP }, html);
  }

  // faviconzinho gerado com a cor da loja e a inicial do nome
  function favicon(req, res) {
    const s = store.getSettings();
    const letter = escHtml((s.storeName.trim()[0] || 'i').toUpperCase());
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="${s.accent}"/><text x="32" y="44" font-family="-apple-system,Helvetica,Arial,sans-serif" font-size="36" font-weight="700" fill="#fff" text-anchor="middle">${letter}</text></svg>`;
    send(req, res, 200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=3600' }, svg);
  }

  // ------------------------------------------------------------------ leitura do corpo
  function readBody(req, limit) {
    return new Promise((resolve, reject) => {
      const chunks = [];
      let size = 0;
      // Se passar do limite, descarta o resto (sem guardar na memória) e responde 413 com uma mensagem clara.
      req.on('data', (c) => {
        size += c.length;
        if (size <= limit) chunks.push(c);
      });
      req.on('end', () => (size > limit ? reject(new HttpError(413, 'Arquivo muito grande.')) : resolve(Buffer.concat(chunks))));
      req.on('error', reject);
    });
  }
  async function readJson(req) {
    const buf = await readBody(req, MAX_JSON);
    try {
      return buf.length ? JSON.parse(buf.toString()) : {};
    } catch {
      throw new HttpError(400, 'JSON inválido.');
    }
  }

  function sniffImage(buf) {
    if (buf.length > 12 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
    if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
    if (buf.length > 12 && buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
    return null;
  }

  // ------------------------------------------------------------------ API do painel
  async function adminApi(req, res, url) {
    const route = url.pathname.replace('/api/admin', '');
    const method = req.method;
    const secure = siteUrl(req).startsWith('https');

    if (route === '/login' && method === 'POST') {
      const ip = clientIp(req);
      if (loginBlocked(ip)) throw new HttpError(429, 'Muitas tentativas. Aguarde alguns minutos e tente de novo.');
      const body = await readJson(req);
      if (!verifyPassword(String(body.password || ''), store.getSecret('admin_hash'))) {
        loginFailed(ip);
        await new Promise((r) => setTimeout(r, 400));
        throw new HttpError(401, 'Senha incorreta.');
      }
      attempts.delete(ip);
      const token = sign({ exp: Date.now() + SESSION_DAYS * 86400000 });
      return sendJson(req, res, 200, { ok: true }, {
        'Set-Cookie': `sid=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}${secure ? '; Secure' : ''}`,
      });
    }
    if (route === '/logout' && method === 'POST') {
      return sendJson(req, res, 200, { ok: true }, { 'Set-Cookie': `sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure ? '; Secure' : ''}` });
    }

    // daqui para baixo: só logado
    if (!readSession(req)) throw new HttpError(401, 'Sessão expirada. Entre novamente.');
    if (method !== 'GET' && req.headers['x-requested-with'] !== 'painel') throw new HttpError(403, 'Requisição não autorizada.');

    if (route === '/me' && method === 'GET') return sendJson(req, res, 200, { ok: true });

    if (route === '/bootstrap' && method === 'GET') {
      const s = store.getSettings();
      const all = store.listProducts().map((p) => mapProduct(p, s, true));
      return sendJson(req, res, 200, {
        settings: s,
        products: all,
        stats: store.stats(),
        categories: ACCESSORY_CATEGORIES,
        site: siteUrl(req),
        imageUrls: { logo: s.logo ? `/img/${s.logo}` : null, heroImage: s.heroImage ? `/img/${s.heroImage}` : null },
      });
    }

    if (route === '/settings' && method === 'PUT') {
      const body = await readJson(req);
      const patch = cleanSettings(body, (id) => store.imageExists(id));
      store.setSettings(patch);
      store.gcImages();
      const s = store.getSettings();
      return sendJson(req, res, 200, { ok: true, settings: s, imageUrls: { logo: s.logo ? `/img/${s.logo}` : null, heroImage: s.heroImage ? `/img/${s.heroImage}` : null } });
    }

    if (route === '/images' && method === 'POST') {
      const buf = await readBody(req, MAX_IMAGE);
      const mime = sniffImage(buf);
      if (!mime) throw new HttpError(400, 'Formato de imagem não aceito. Use JPG, PNG ou WebP.');
      const id = store.addImage(mime, buf);
      return sendJson(req, res, 201, { id, url: `/img/${id}` });
    }

    if (route === '/products' && method === 'POST') {
      const body = await readJson(req);
      const kind = body.kind === 'accessory' ? 'accessory' : 'iphone';
      const f = cleanProduct(body, kind, (id) => store.imageExists(id));
      const id = store.createProduct(kind, f);
      return sendJson(req, res, 201, { ok: true, product: mapProduct(store.getProduct(id), store.getSettings(), true) });
    }

    const m = /^\/products\/(\d+)(?:\/(sell|adjust|soldout|duplicate))?$/.exec(route);
    if (m) {
      const id = Number(m[1]);
      const action = m[2];
      const cur = store.getProduct(id);
      if (!cur) throw new HttpError(404, 'Produto não encontrado.');
      const out = (p) => sendJson(req, res, 200, { ok: true, product: mapProduct(p, store.getSettings(), true) });

      if (!action && method === 'PUT') {
        const body = await readJson(req);
        const f = cleanProduct(body, cur.kind, (i) => store.imageExists(i));
        store.updateProduct(id, f);
        store.gcImages();
        return out(store.getProduct(id));
      }
      if (!action && method === 'DELETE') {
        store.deleteProduct(id);
        store.gcImages();
        return sendJson(req, res, 200, { ok: true });
      }
      if (action === 'sell' && method === 'POST') return out(store.sellOne(id));
      if (action === 'adjust' && method === 'POST') {
        const body = await readJson(req);
        const delta = Number(body.delta);
        if (!Number.isInteger(delta) || Math.abs(delta) > 1000) throw new HttpError(400, 'Quantidade inválida.');
        return out(store.adjust(id, delta));
      }
      if (action === 'soldout' && method === 'POST') {
        const body = await readJson(req);
        return out(store.setSoldOut(id, !!body.soldOut));
      }
      if (action === 'duplicate' && method === 'POST') {
        const nid = store.duplicate(id);
        return sendJson(req, res, 201, { ok: true, product: mapProduct(store.getProduct(nid), store.getSettings(), true) });
      }
    }

    if (route === '/password' && method === 'POST') {
      const body = await readJson(req);
      if (!verifyPassword(String(body.current || ''), store.getSecret('admin_hash'))) throw new HttpError(400, 'A senha atual está incorreta.');
      const next = String(body.next || '');
      if (next.length < 8) throw new HttpError(400, 'A nova senha precisa ter pelo menos 8 caracteres.');
      store.setSecret('admin_hash', hashPassword(next));
      rotateSecret(); // derruba todas as outras sessões
      const token = sign({ exp: Date.now() + SESSION_DAYS * 86400000 });
      return sendJson(req, res, 200, { ok: true }, {
        'Set-Cookie': `sid=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}${secure ? '; Secure' : ''}`,
      });
    }

    if (route === '/backup' && method === 'GET') {
      const tmp = path.join(os.tmpdir(), `backup-${crypto.randomBytes(6).toString('hex')}.db`);
      store.backupTo(tmp);
      const buf = fs.readFileSync(tmp);
      fs.unlinkSync(tmp);
      const d = new Date().toISOString().slice(0, 10);
      return send(req, res, 200, {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename="backup-loja-${d}.db"`,
        'Cache-Control': 'no-store',
      }, buf);
    }

    if (route === '/restore' && method === 'POST') {
      const buf = await readBody(req, MAX_BACKUP);
      const tmp = path.join(os.tmpdir(), `restore-${crypto.randomBytes(6).toString('hex')}.db`);
      fs.writeFileSync(tmp, buf);
      try {
        if (!validateBackup(tmp)) throw new HttpError(400, 'Esse arquivo não é um backup válido da loja.');
        store.restoreFrom(tmp);
        if (!store.getSecret('session')) rotateSecret();
      } finally {
        try {
          fs.unlinkSync(tmp);
        } catch {}
      }
      return sendJson(req, res, 200, { ok: true });
    }

    throw new HttpError(404, 'Rota não encontrada.');
  }

  // ------------------------------------------------------------------ roteador principal
  async function handler(req, res) {
    try {
      const url = new URL(req.url, 'http://x');
      const p = url.pathname;
      const isRead = req.method === 'GET' || req.method === 'HEAD';

      if (p.startsWith('/api/admin/')) return await adminApi(req, res, url);

      if (isRead) {
        if (p === '/' || p === '/index.html') return renderIndex(req, res);
        if (p === '/api/public') {
          const { body, v } = publicPayload(req);
          if (req.headers['if-none-match'] === `"${v}"`) {
            res.writeHead(304, { ETag: `"${v}"`, 'Cache-Control': 'no-cache' });
            return res.end();
          }
          return send(req, res, 200, { 'Content-Type': MIME['.json'], ETag: `"${v}"`, 'Cache-Control': 'no-cache' }, body);
        }
        const im = /^\/img\/(\d+)$/.exec(p);
        if (im) {
          const img = store.getImage(Number(im[1]));
          if (!img) return sendJson(req, res, 404, { error: 'Imagem não encontrada' });
          const buf = Buffer.from(img.data);
          return send(req, res, 200, { 'Content-Type': img.mime, 'Cache-Control': 'public, max-age=31536000, immutable' }, buf);
        }
        if (p === '/favicon.svg' || p === '/favicon.ico') return favicon(req, res);
        if (p === '/robots.txt') {
          const base = siteUrl(req);
          return send(req, res, 200, { 'Content-Type': MIME['.txt'], 'Cache-Control': 'public, max-age=3600' }, `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\n\nSitemap: ${base}/sitemap.xml\n`);
        }
        if (p === '/sitemap.xml') {
          const base = siteUrl(req);
          const day = new Date().toISOString().slice(0, 10);
          return send(req, res, 200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
            `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${escHtml(base)}/</loc><lastmod>${day}</lastmod><changefreq>daily</changefreq><priority>1.0</priority></url></urlset>\n`);
        }
        if (p === '/admin' || p === '/admin/') {
          const e = readStatic('admin/index.html');
          if (e) {
            const html = e.buf
              .toString()
              .replaceAll('{{V_CSS}}', assetVersion('admin/admin.css'))
              .replaceAll('{{V_JS}}', assetVersion('admin/admin.js'));
            return send(req, res, 200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Content-Security-Policy': CSP }, html);
          }
        }
        // arquivos estáticos (css/js/svg). Só aceita extensões conhecidas, nunca o index.html cru.
        const rel = p.replace(/^\/+/, '');
        if (rel && !rel.includes('..') && /\.(css|js|svg|png|webmanifest)$/.test(rel)) {
          if (sendStatic(req, res, rel, 'public, max-age=31536000, immutable')) return;
        }
        return sendJson(req, res, 404, { error: 'Página não encontrada' });
      }
      return sendJson(req, res, 405, { error: 'Método não permitido' });
    } catch (e) {
      if (e instanceof HttpError) return sendJson(req, res, e.status, { error: e.message });
      log('[erro]', e);
      return sendJson(req, res, 500, { error: 'Erro interno do servidor.' });
    }
  }

  const server = http.createServer(handler);
  server.keepAliveTimeout = 65000;
  return { server, store, close: () => new Promise((r) => server.close(() => { store.close(); r(); })) };
}

module.exports = { createApp };

if (require.main === module) {
  const dataDir = process.env.DATA_DIR || path.join(__dirname, 'data');
  const port = Number(process.env.PORT) || 3000;
  const app = createApp({ dataDir });
  app.server.listen(port, '0.0.0.0', () => {
    console.log(`Loja no ar: http://localhost:${port}`);
    console.log(`Painel:     http://localhost:${port}/admin`);
    console.log(`Dados em:   ${dataDir}`);
  });
  const stop = () => app.close().then(() => process.exit(0));
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}
