'use strict';
// Validação e limpeza de tudo que chega do painel. Nada entra no banco sem passar por aqui.

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const str = (v, max = 200) =>
  String(v ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

const text = (v, max = 2000) =>
  String(v ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .trim()
    .slice(0, max);

const bool = (v) => v === true || v === 1 || v === '1' || v === 'true' || v === 'on';

function money(v, label) {
  if (v === '' || v === null || v === undefined) return null;
  let n;
  if (typeof v === 'number') n = v;
  else {
    const s = String(v).trim().replace(/[R$\s]/g, '');
    // "5.490,50" (padrão brasileiro) ou "5490.50" / "5490"
    n = s.includes(',') ? Number(s.replace(/\./g, '').replace(',', '.')) : Number(s);
  }
  if (!Number.isFinite(n) || n < 0 || n > 10_000_000) throw new HttpError(400, `Valor inválido em "${label}".`);
  return Math.round(n * 100) / 100;
}

function intOrNull(v, min, max, label) {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new HttpError(400, `Valor inválido em "${label}".`);
  return n;
}

const digits = (v) => String(v ?? '').replace(/\D/g, '');

function handle(v) {
  let s = str(v, 120);
  s = s.replace(/^https?:\/\/(www\.)?[^/]+\//i, '').replace(/^@/, '').replace(/[/?#].*$/, '');
  return s.replace(/[^a-zA-Z0-9._]/g, '').slice(0, 40);
}

function url(v) {
  const s = str(v, 300);
  if (!s) return '';
  const full = /^https?:\/\//i.test(s) ? s : 'https://' + s;
  try {
    const u = new URL(full);
    if (!/^https?:$/.test(u.protocol)) return '';
    return u.toString();
  } catch {
    return '';
  }
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

function cleanHours(arr) {
  if (!Array.isArray(arr) || arr.length !== 7) throw new HttpError(400, 'Horário de funcionamento inválido.');
  return arr.map((d) => {
    const closed = bool(d && d.closed);
    const open = HHMM.test(d && d.open) ? d.open : '09:00';
    const close = HHMM.test(d && d.close) ? d.close : '18:00';
    return { closed, open, close };
  });
}

function validTimezone(tz) {
  try {
    new Intl.DateTimeFormat('pt-BR', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

// `imageExists(id)` é passado pelo servidor para confirmar que a imagem existe de verdade.
function cleanSettings(input, imageExists) {
  const o = {};
  const has = (k) => Object.prototype.hasOwnProperty.call(input, k);
  const S = (k, max) => has(k) && (o[k] = str(input[k], max));

  S('storeName', 60);
  S('tagline', 140);
  S('heroTitle', 80);
  S('heroSubtitle', 220);
  S('phone', 40);
  S('email', 100);
  S('street', 120);
  S('number', 20);
  S('complement', 60);
  S('neighborhood', 80);
  S('city', 80);
  S('state', 40);
  S('zip', 20);
  S('announcementText', 160);
  S('seoTitle', 70);
  S('seoDescription', 170);

  if (has('whatsapp')) {
    let d = digits(input.whatsapp);
    if (d && (d.length === 10 || d.length === 11)) d = '55' + d; // DDD + número → adiciona o código do Brasil
    if (d && (d.length < 12 || d.length > 15)) throw new HttpError(400, 'WhatsApp inválido. Use DDD + número, ex: (85) 99999-9999.');
    o.whatsapp = d;
  }
  if (has('instagram')) o.instagram = handle(input.instagram);
  if (has('facebook')) o.facebook = url(input.facebook);
  if (has('tiktok')) o.tiktok = url(input.tiktok);
  if (has('youtube')) o.youtube = url(input.youtube);
  if (has('siteUrl')) o.siteUrl = url(input.siteUrl).replace(/\/$/, '');

  if (has('accent')) {
    if (!/^#[0-9a-fA-F]{6}$/.test(input.accent)) throw new HttpError(400, 'Cor inválida.');
    o.accent = input.accent.toLowerCase();
  }
  if (has('theme')) {
    if (!['auto', 'light', 'dark'].includes(input.theme)) throw new HttpError(400, 'Tema inválido.');
    o.theme = input.theme;
  }
  if (has('soldoutMode')) {
    if (!['show', 'hide'].includes(input.soldoutMode)) throw new HttpError(400, 'Opção de esgotados inválida.');
    o.soldoutMode = input.soldoutMode;
  }
  if (has('announcementEnabled')) o.announcementEnabled = bool(input.announcementEnabled);
  if (has('notifyEnabled')) o.notifyEnabled = bool(input.notifyEnabled);

  if (has('defaultInstallments')) o.defaultInstallments = intOrNull(input.defaultInstallments, 0, 24, 'Parcelas padrão') ?? 0;
  if (has('newDays')) o.newDays = intOrNull(input.newDays, 0, 90, 'Dias de novidade') ?? 14;
  if (has('cardFeePercent')) {
    const n = Number(String(input.cardFeePercent).replace(',', '.'));
    if (!Number.isFinite(n) || n < 0 || n > 100) throw new HttpError(400, 'Acréscimo do cartão inválido.');
    o.cardFeePercent = Math.round(n * 100) / 100;
  }
  if (has('timezone')) {
    if (!validTimezone(input.timezone)) throw new HttpError(400, 'Fuso horário inválido.');
    o.timezone = input.timezone;
  }
  if (has('hours')) o.hours = cleanHours(input.hours);
  if (has('highlights')) {
    if (!Array.isArray(input.highlights)) throw new HttpError(400, 'Destaques inválidos.');
    o.highlights = input.highlights.map((h) => str(h, 60)).filter(Boolean).slice(0, 4);
  }
  for (const k of ['logo', 'heroImage']) {
    if (has(k)) {
      const id = input[k] === null || input[k] === '' ? null : Number(input[k]);
      if (id !== null && (!Number.isInteger(id) || !imageExists(id))) throw new HttpError(400, 'Imagem não encontrada.');
      o[k] = id;
    }
  }
  return o;
}

const ACCESSORY_CATEGORIES = ['Capinhas', 'Películas', 'Carregadores', 'Cabos', 'Fones de ouvido', 'Fontes', 'Outros'];

function cleanProduct(input, kind, imageExists) {
  if (!input || typeof input !== 'object') throw new HttpError(400, 'Dados inválidos.');
  const name = str(input.name, 80);
  if (!name) throw new HttpError(400, kind === 'iphone' ? 'Informe o modelo do iPhone.' : 'Informe o nome do acessório.');

  const price = money(input.price, 'Preço') ?? 0;
  const oldPrice = money(input.oldPrice, 'Preço antigo');
  const installmentPrice = money(input.installmentPrice, 'Total parcelado');
  const installments = intOrNull(input.installments, 0, 24, 'Parcelas');
  const quantity = intOrNull(input.quantity, 0, 9999, 'Quantidade') ?? 0;
  const battery = kind === 'iphone' ? intOrNull(input.battery, 1, 100, 'Saúde da bateria') : null;

  const condition = ['novo', 'seminovo'].includes(input.condition) ? input.condition : 'novo';

  let images = Array.isArray(input.images) ? input.images.map(Number) : [];
  images = [...new Set(images)].slice(0, 8);
  for (const id of images) {
    if (!Number.isInteger(id) || !imageExists(id)) throw new HttpError(400, 'Uma das fotos não foi encontrada. Envie novamente.');
  }

  let category = '';
  if (kind === 'accessory') {
    category = str(input.category, 40) || 'Outros';
  }

  return {
    name,
    category,
    capacity: kind === 'iphone' ? str(input.capacity, 20) : '',
    color: str(input.color, 40),
    condition: kind === 'iphone' ? condition : 'novo',
    battery: condition === 'seminovo' ? battery : null,
    price,
    old_price: oldPrice && oldPrice > price ? oldPrice : null,
    installments,
    installment_price: installmentPrice,
    quantity,
    sold_out_manual: bool(input.soldOutManual) ? 1 : 0,
    featured: bool(input.featured) ? 1 : 0,
    is_new: bool(input.isNew) ? 1 : 0,
    bestseller: bool(input.bestseller) ? 1 : 0,
    description: text(input.description, 1200),
    images: JSON.stringify(images),
  };
}

module.exports = { HttpError, cleanSettings, cleanProduct, ACCESSORY_CATEGORIES, str, digits };
