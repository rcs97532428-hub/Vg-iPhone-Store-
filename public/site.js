/* Vitrine pública. Os dados vêm embutidos na página (abre rápido) e são atualizados sozinhos a cada ~25s. */
(() => {
  'use strict';
  document.documentElement.classList.add('js');

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ------------------------------------------------------------ ícones
  const ico = (inner, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${inner}</svg>`;
  const I = {
    wa: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/></svg>',
    ig: ico('<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/>'),
    fb: ico('<path d="M14 8h3V4h-3a4 4 0 0 0-4 4v2H7v4h3v6h4v-6h3l1-4h-4V8.5A.5.5 0 0 1 14.5 8"/>'),
    tt: ico('<path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 3c.3 2.4 1.9 4 4.5 4.2"/>'),
    yt: ico('<rect x="2.5" y="5" width="19" height="14" rx="4.5"/><path d="M10 9l5 3-5 3z" fill="currentColor"/>'),
    share: ico('<path d="M12 15V3"/><path d="M8 7l4-4 4 4"/><path d="M5 12v6a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3v-6"/>'),
    search: ico('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>'),
    filter: ico('<path d="M4 6h16M7 12h10M10 18h4"/>'),
    pin: ico('<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
    clock: ico('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    phone: ico('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>'),
    route: ico('<path d="M3 11l18-8-8 18-2-8-8-2z"/>'),
    close: ico('<path d="M6 6l12 12M18 6L6 18"/>'),
    bat: ico('<rect x="2" y="7" width="18" height="10" rx="2.5"/><path d="M22 11v2"/><path d="M6 10.5v3M10 10.5v3"/>'),
    check: ico('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    tag: ico('<path d="M3 12V4h8l10 10-8 8L3 12z"/><circle cx="7.5" cy="8.5" r="1" fill="currentColor" stroke="none"/>'),
    link: ico('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/>'),
  };

  // ------------------------------------------------------------ estado
  let data = JSON.parse($('#boot').textContent);
  let dataKey = JSON.stringify(data);
  const st = { q: '', cond: '', model: '', cap: '', maxPrice: null, sort: 'rel', cat: '' };
  const prods = () => data.products;
  const S = () => data.settings;

  // ------------------------------------------------------------ utilidades
  const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0, maximumFractionDigits: 0 });
  const brl2 = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const money = (n) => (Number.isInteger(n) ? brl.format(n) : brl2.format(n));
  const fullName = (p) => [p.name, p.capacity, p.color].filter(Boolean).join(' ');
  const metaLine = (p) => [p.capacity, p.color].filter(Boolean).join(' · ');

  const COLORS = [
    [/titanio natural|natural/, '#b9b2a6'], [/titanio deserto|deserto|desert/, '#c9a98a'], [/titanio azul|azul titanio/, '#6d7b8d'],
    [/titanio branco|branco titanio/, '#e5e3dc'], [/titanio preto|preto titanio|black titanium/, '#3a3a3c'],
    [/laranja|orange/, '#e3873f'], [/dourado|gold|ouro/, '#e3d0ae'], [/prata|silver/, '#dcdcde'],
    [/preto|black|grafite|graphite|meia[- ]noite|midnight|space|cinza/, '#2f2f33'], [/branco|white|estelar|starlight/, '#f1ede6'],
    [/rosa|pink/, '#f3c7d0'], [/verde|green|alpine|alpino/, '#a9c8b0'], [/roxo|purple|lilas|violeta|deep purple/, '#cbb6e0'],
    [/amarelo|yellow/, '#f1e08a'], [/vermelho|red|product/, '#c8333f'], [/azul|blue|sierra|pacifico|ultramarine|ultramarino/, '#8fb3d9'],
  ];
  const colorHex = (name) => {
    const n = norm(name);
    for (const [re, hex] of COLORS) if (re.test(n)) return hex;
    return '#cfd3da';
  };
  const mix = (hex, to, t) => {
    const c = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const a = c(hex), b = to;
    return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join('');
  };
  let phId = 0;
  function phoneSvg(p) {
    const id = 'g' + ++phId;
    const hex = colorHex(p.color);
    const isPhone = p.kind === 'iphone';
    if (!isPhone) {
      return `<svg class="ph" viewBox="0 0 200 200" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${mix(hex, [255, 255, 255], .35)}"/><stop offset="1" stop-color="${hex}"/></linearGradient></defs><rect x="52" y="52" width="96" height="96" rx="26" fill="url(#${id})" stroke="rgba(0,0,0,.14)"/><path d="M82 100h36M100 82v36" stroke="rgba(255,255,255,.75)" stroke-width="6" stroke-linecap="round"/></svg>`;
    }
    return `<svg class="ph" viewBox="0 0 200 200" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${mix(hex, [255, 255, 255], .38)}"/><stop offset="1" stop-color="${mix(hex, [0, 0, 0], .08)}"/></linearGradient></defs><ellipse cx="100" cy="186" rx="44" ry="5" fill="rgba(0,0,0,.14)"/><rect x="58" y="12" width="84" height="170" rx="21" fill="url(#${id})" stroke="rgba(0,0,0,.2)"/><rect x="65" y="19" width="42" height="44" rx="12" fill="rgba(0,0,0,.16)" stroke="rgba(255,255,255,.3)"/><circle cx="78" cy="31" r="7" fill="#0d0d0f" stroke="rgba(255,255,255,.35)"/><circle cx="95" cy="31" r="7" fill="#0d0d0f" stroke="rgba(255,255,255,.35)"/><circle cx="86.5" cy="49" r="7" fill="#0d0d0f" stroke="rgba(255,255,255,.35)"/><circle cx="98" cy="50" r="2.3" fill="rgba(255,255,255,.7)"/></svg>`;
  }

  // ------------------------------------------------------------ WhatsApp
  const waLink = (text) => (S().whatsapp ? `https://wa.me/${S().whatsapp}?text=${encodeURIComponent(text)}` : '');
  const siteBase = () => S().siteUrl || location.origin;
  function waMsg(p) {
    const link = `${siteBase()}/#p-${p.id}`;
    if (p.soldOut) return `Olá! Vi que o ${fullName(p)} está esgotado. Podem me avisar quando chegar outro?\n${link}`;
    if (p.kind === 'iphone') {
      const estado = p.condition === 'seminovo' ? `Seminovo${p.battery ? ', bateria ' + p.battery + '%' : ''}` : 'Novo';
      const preco = p.price > 0 ? ` por ${money(p.price)}` : '';
      return `Olá! Tenho interesse no ${fullName(p)} (${estado})${preco}. Ainda está disponível?\n${link}`;
    }
    const preco = p.price > 0 ? ` (${money(p.price)})` : '';
    return `Olá! Gostaria de consultar o acessório: ${fullName(p)}${preco}. Está disponível?\n${link}`;
  }
  const waBtn = (p, cls = '') => {
    const href = waLink(waMsg(p));
    if (!href) return '';
    const label = p.soldOut ? 'Quero ser avisado' : p.kind === 'iphone' ? 'Tenho interesse' : 'Consultar';
    return `<a class="btn ${p.soldOut ? 'btn-outline' : ''} ${cls}" href="${esc(href)}" target="_blank" rel="noopener">${I.wa}${label}</a>`;
  };

  // ------------------------------------------------------------ toast e compartilhar
  let toastT;
  function toast(msg, ms = 2600, onClick) {
    const t = $('#toast');
    t.textContent = msg;
    t.style.pointerEvents = onClick ? 'auto' : 'none';
    t.onclick = onClick || null;
    t.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('show'), ms);
  }
  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch {}
      ta.remove();
      return ok;
    }
  }
  async function share(url, title) {
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    }
    toast((await copyText(url)) ? 'Link copiado!' : 'Não foi possível copiar o link');
  }

  // ------------------------------------------------------------ horário de funcionamento
  const DAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const DAYS_SHORT = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  function nowIn(tz) {
    try {
      const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: 'numeric', minute: 'numeric', hour12: false }).formatToParts(new Date());
      const get = (t) => parts.find((p) => p.type === t).value;
      return { day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday')), min: (Number(get('hour')) % 24) * 60 + Number(get('minute')) };
    } catch {
      const d = new Date();
      return { day: d.getDay(), min: d.getHours() * 60 + d.getMinutes() };
    }
  }
  function openStatus() {
    const hours = S().hours || [];
    if (!hours.some((h) => !h.closed)) return null;
    const { day, min } = nowIn(S().timezone);
    const today = hours[day];
    if (!today.closed && min >= toMin(today.open) && min < toMin(today.close)) return { open: true, text: `Aberto agora · fecha às ${today.close}` };
    if (!today.closed && min < toMin(today.open)) return { open: false, text: `Fechado · abre hoje às ${today.open}` };
    for (let i = 1; i <= 7; i++) {
      const d = (day + i) % 7;
      if (!hours[d].closed) return { open: false, text: `Fechado · abre ${i === 1 ? 'amanhã' : DAYS[d]} às ${hours[d].open}` };
    }
    return null;
  }

  // ------------------------------------------------------------ cards
  function badgesFor(p) {
    if (p.soldOut) return '';
    const b = [];
    if (p.discount > 0) b.push(`<span class="badge b-off">-${p.discount}%</span>`);
    if (p.isNew) b.push('<span class="badge b-new">Novidade</span>');
    if (p.featured) b.push('<span class="badge b-hot">Destaque</span>');
    if (p.lowStock) b.push('<span class="badge b-low">Poucas unidades</span>');
    return `<div class="badges">${b.slice(0, 2).join('')}</div>`;
  }
  const mediaHtml = (p, eager) =>
    p.images[0]
      ? `<img src="${esc(p.images[0])}" alt="${esc(fullName(p))}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`
      : phoneSvg(p);
  const priceHtml = (p) => {
    if (p.price <= 0) return '<span class="price">Consulte</span>';
    return `<span class="price">${money(p.price)}</span>${p.oldPrice ? `<s class="old">${money(p.oldPrice)}</s>` : ''}`;
  };
  const instHtml = (p) => (p.installment ? `ou ${p.installment.n}x de ${money(p.installment.value)}${p.installment.interestFree ? ' <em>sem juros</em>' : ''}` : '');

  function cardHtml(p, i = 0, animate = true, eager = false) {
    const pills = [];
    if (p.kind === 'iphone') {
      pills.push(`<span class="pill">${p.condition === 'seminovo' ? 'Seminovo' : 'Novo'}</span>`);
      if (p.condition === 'seminovo' && p.battery) pills.push(`<span class="pill bat">${I.bat}Bateria ${p.battery}%</span>`);
    } else if (p.category) {
      pills.push(`<span class="pill cat">${esc(p.category)}</span>`);
    }
    return `<article class="card ${p.soldOut ? 'soldout' : ''} ${animate ? 'reveal' : ''}" style="--i:${i % 8}" data-id="${p.id}">
      <a class="card-media" href="#p-${p.id}" aria-label="Ver detalhes de ${esc(fullName(p))}">
        ${mediaHtml(p, eager)}${badgesFor(p)}${p.soldOut ? '<span class="soldout-tag">ESGOTADO</span>' : ''}
      </a>
      <div class="card-body">
        <h3>${esc(p.name)}</h3>
        <p class="meta">${esc(metaLine(p))}</p>
        <div class="pills">${pills.join('')}</div>
        <div class="price-row">${priceHtml(p)}</div>
        <p class="inst">${p.soldOut ? '' : instHtml(p)}</p>
        ${waBtn(p)}
      </div>
    </article>`;
  }

  // ------------------------------------------------------------ scroll reveal
  const io = 'IntersectionObserver' in window
    ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -6% 0px' })
    : null;
  function observe(root = document) {
    $$('.reveal:not(.in)', root).forEach((el) => (io ? io.observe(el) : el.classList.add('in')));
  }

  // ------------------------------------------------------------ cabeçalho, hero, rodapé
  function renderChrome() {
    const s = S();
    document.title = document.title || s.storeName;
    $('#brand').innerHTML = `${s.logo ? `<img src="${esc(s.logo)}" alt="">` : `<span class="mark">${esc((s.storeName.trim()[0] || 'i').toUpperCase())}</span>`}<span>${esc(s.storeName)}</span>`;
    const ig = $('#navIg');
    ig.hidden = !s.instagram;
    if (s.instagram) { ig.href = `https://instagram.com/${s.instagram}`; ig.innerHTML = I.ig; }
    $('#navShare').innerHTML = I.share;
    const wa = $('#navWa');
    const g = waLink('Olá! Vim pelo site e gostaria de mais informações.');
    wa.hidden = !g;
    if (g) wa.href = g;
    const fab = $('#waFab');
    fab.hidden = !g;
    if (g) { fab.href = g; fab.innerHTML = I.wa; }

    const an = $('#announce');
    an.hidden = !s.announcement;
    an.textContent = s.announcement || '';

    // rodapé
    $('#footName').textContent = s.storeName;
    $('#footTag').textContent = s.tagline;
    const soc = [];
    if (s.instagram) soc.push(`<a href="https://instagram.com/${esc(s.instagram)}" target="_blank" rel="noopener">${I.ig}Seguir @${esc(s.instagram)}</a>`);
    if (s.facebook) soc.push(`<a class="round" href="${esc(s.facebook)}" target="_blank" rel="noopener" aria-label="Facebook">${I.fb}</a>`);
    if (s.tiktok) soc.push(`<a class="round" href="${esc(s.tiktok)}" target="_blank" rel="noopener" aria-label="TikTok">${I.tt}</a>`);
    if (s.youtube) soc.push(`<a class="round" href="${esc(s.youtube)}" target="_blank" rel="noopener" aria-label="YouTube">${I.yt}</a>`);
    if (g) soc.push(`<a class="round" href="${esc(g)}" target="_blank" rel="noopener" aria-label="WhatsApp">${I.wa}</a>`);
    $('#social').innerHTML = soc.join('');
    const msg = `Confira os iPhones da ${s.storeName}: ${s.siteUrl}`;
    $('#shareRow').innerHTML =
      `<button class="btn btn-sm btn-soft" type="button" data-share>${I.share}Compartilhar o site</button>` +
      `<a class="btn btn-sm btn-soft" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(msg)}">${I.wa}Enviar por WhatsApp</a>` +
      `<button class="btn btn-sm btn-soft" type="button" data-copy>${I.link}Copiar link</button>`;
  }

  function renderHero() {
    const s = S();
    const avail = prods().filter((p) => p.kind === 'iphone' && !p.soldOut);
    const pricesList = avail.map((p) => p.price).filter((n) => n > 0);
    const stat = [];
    if (avail.length) stat.push(`<li>${I.check}<span><b>${avail.length}</b> iPhone${avail.length > 1 ? 's' : ''} disponíve${avail.length > 1 ? 'is' : 'l'}</span></li>`);
    if (pricesList.length) stat.push(`<li>${I.tag}<span>A partir de <b>${money(Math.min(...pricesList))}</b></span></li>`);
    (s.highlights || []).forEach((h) => stat.push(`<li>${I.check}<span><b>${esc(h)}</b></span></li>`));
    const os = openStatus();
    const feat = avail[0];
    const g = waLink('Olá! Vim pelo site e gostaria de mais informações.');
    $('#hero').innerHTML = `
      ${s.heroImage ? `<div class="hero-img" style="background-image:url('${esc(s.heroImage)}')"></div>` : ''}
      <div class="wrap hero-in">
        <div>
          ${os ? `<p class="eyebrow"><span class="dot ${os.open ? '' : 'off'}"></span>${esc(os.text)}</p>` : ''}
          <h1>${esc(s.heroTitle)}</h1>
          <p class="lead">${esc(s.heroSubtitle)}</p>
          <div class="cta">
            <a class="btn btn-light" href="#iphones">Ver iPhones disponíveis</a>
            ${g ? `<a class="btn btn-ghost" href="${esc(g)}" target="_blank" rel="noopener">${I.wa}Falar no WhatsApp</a>` : ''}
          </div>
          ${stat.length ? `<ul class="hero-stats">${stat.join('')}</ul>` : ''}
        </div>
        ${feat ? `<a class="hero-card" href="#p-${feat.id}">
          <div class="hc-media">${feat.images[0] ? `<img src="${esc(feat.images[0])}" alt="${esc(fullName(feat))}" fetchpriority="high" decoding="async">` : phoneSvg(feat)}</div>
          <p class="hc-tag">${feat.isNew ? 'Acabou de chegar' : feat.featured ? 'Em destaque' : 'Disponível agora'}</p>
          <p class="hc-name">${esc(feat.name)}</p>
          <p class="hc-price">${esc(metaLine(feat))}${feat.price > 0 ? ' · ' + money(feat.price) : ''}</p>
          <span class="btn btn-light btn-block">Ver detalhes</span>
        </a>` : ''}
      </div>`;
  }

  // ------------------------------------------------------------ vitrines horizontais
  function renderRails() {
    const avail = prods().filter((p) => !p.soldOut);
    const hot = avail.filter((p) => p.isNew || p.discount > 0 || p.featured).slice(0, 10);
    $('#novidades').hidden = !hot.length;
    $('#railNew').innerHTML = hot.map((p, i) => cardHtml(p, i, false, i < 2)).join('');
    const best = avail.filter((p) => p.bestseller).slice(0, 10);
    $('#maisvendidos').hidden = !best.length;
    $('#railBest').innerHTML = best.map((p, i) => cardHtml(p, i, false)).join('');
  }

  // ------------------------------------------------------------ iPhones: filtros e grade
  const family = (name) => {
    const m = /iphone\s+(\d{1,2}e?|air|se|xr|xs|x)\b/i.exec(name);
    return m ? `iPhone ${m[1].toUpperCase() === 'AIR' ? 'Air' : m[1].toUpperCase().replace(/E$/, 'e')}` : name;
  };
  const capNum = (c) => { const m = /(\d+)\s*(gb|tb)/i.exec(c); return m ? Number(m[1]) * (m[2].toLowerCase() === 'tb' ? 1024 : 1) : 0; };

  function filteredPhones() {
    let list = prods().filter((p) => p.kind === 'iphone');
    const tokens = norm(st.q).split(/\s+/).filter(Boolean);
    if (tokens.length) {
      list = list.filter((p) => {
        const hay = norm([p.name, p.capacity, p.color, p.condition === 'seminovo' ? 'seminovo usado' : 'novo lacrado'].join(' '));
        return tokens.every((t) => hay.includes(t));
      });
    }
    if (st.cond) list = list.filter((p) => p.condition === st.cond);
    if (st.model) list = list.filter((p) => family(p.name) === st.model);
    if (st.cap) list = list.filter((p) => p.capacity === st.cap);
    if (st.maxPrice != null) list = list.filter((p) => p.price <= st.maxPrice);
    const sold = (a, b) => Number(a.soldOut) - Number(b.soldOut);
    if (st.sort === 'asc') list.sort((a, b) => sold(a, b) || (a.price || 1e12) - (b.price || 1e12));
    if (st.sort === 'desc') list.sort((a, b) => sold(a, b) || b.price - a.price);
    if (st.sort === 'new') list.sort((a, b) => sold(a, b) || b.createdAt - a.createdAt);
    return list;
  }

  function renderFilterControls() {
    const all = prods().filter((p) => p.kind === 'iphone');
    $('#toolbar').hidden = !all.length;
    const fams = [...new Set(all.map((p) => family(p.name)))].sort((a, b) => (parseInt(b.replace(/\D/g, '')) || 0) - (parseInt(a.replace(/\D/g, '')) || 0));
    $('#fModel').innerHTML = fams.map((f) => `<button type="button" class="chip ${st.model === f ? 'on' : ''}" data-model="${esc(f)}">${esc(f)}</button>`).join('');
    const caps = [...new Set(all.map((p) => p.capacity).filter(Boolean))].sort((a, b) => capNum(a) - capNum(b));
    $('#fCap').innerHTML = caps.map((c) => `<button type="button" class="chip ${st.cap === c ? 'on' : ''}" data-cap="${esc(c)}">${esc(c)}</button>`).join('');
    const prices = all.map((p) => p.price).filter((n) => n > 0);
    const slider = $('#fPrice');
    const wrap = slider.closest('.f-group');
    if (prices.length && Math.max(...prices) > Math.min(...prices)) {
      const min = Math.floor(Math.min(...prices) / 100) * 100;
      const max = Math.ceil(Math.max(...prices) / 100) * 100;
      slider.min = min; slider.max = max; slider.step = 50;
      if (st.maxPrice != null && st.maxPrice > max) st.maxPrice = null;
      slider.value = st.maxPrice ?? max;
      $('#priceVal').textContent = st.maxPrice == null || st.maxPrice >= max ? 'sem limite' : money(st.maxPrice);
      wrap.hidden = false;
    } else wrap.hidden = true;
    $('#fSort').value = st.sort;
    $$('#segCond button').forEach((b) => b.classList.toggle('on', b.dataset.v === st.cond));
    const nActive = [st.model, st.cap, st.maxPrice != null, st.sort !== 'rel'].filter(Boolean).length;
    $('#btnFilters').innerHTML = `${I.filter}Filtros${nActive ? ` (${nActive})` : ''}`;
  }

  function renderPhones(animate = false) {
    const all = prods().filter((p) => p.kind === 'iphone');
    const list = filteredPhones();
    const avail = all.filter((p) => !p.soldOut).length;
    $('#iphoneCount').textContent = !all.length ? '' : avail ? `${avail} aparelho${avail > 1 ? 's' : ''} disponíve${avail > 1 ? 'is' : 'l'} agora` : 'Sem aparelhos disponíveis no momento';
    $('#gridPhones').innerHTML = list.map((p, i) => cardHtml(p, i, animate, i < 2)).join('');
    const empty = $('#emptyPhones');
    const g = waLink(`Olá! Estou procurando um iPhone${st.q ? ' ' + st.q : ''}. Vocês têm ou conseguem para mim?`);
    if (!all.length) {
      empty.hidden = false;
      empty.innerHTML = `<h3>Novos aparelhos em breve</h3><p>Estamos atualizando o estoque. Chame a gente para saber o que está chegando.</p><div class="row">${g ? `<a class="btn btn-wa" href="${esc(g)}" target="_blank" rel="noopener">${I.wa}Falar no WhatsApp</a>` : ''}</div>`;
    } else if (!list.length) {
      empty.hidden = false;
      empty.innerHTML = `<h3>Nenhum iPhone encontrado</h3><p>Tente outro modelo ou limpe os filtros. Procurando algo específico? A gente pode conseguir para você.</p><div class="row"><button class="btn btn-soft" type="button" data-clear>Limpar filtros</button>${g ? `<a class="btn btn-wa" href="${esc(g)}" target="_blank" rel="noopener">${I.wa}Pedir no WhatsApp</a>` : ''}</div>`;
    } else empty.hidden = true;
    if (animate) observe($('#gridPhones'));
  }

  // ------------------------------------------------------------ acessórios
  const CAT_ORDER = ['Capinhas', 'Películas', 'Carregadores', 'Cabos', 'Fones de ouvido', 'Fontes', 'Outros'];
  function renderAcc(animate = false) {
    const acc = prods().filter((p) => p.kind === 'accessory');
    $('#acessorios').hidden = !acc.length;
    $('#navAcc').hidden = !acc.length;
    if (!acc.length) return;
    const cats = [...new Set(acc.map((p) => p.category || 'Outros'))].sort((a, b) => (CAT_ORDER.indexOf(a) + 99) % 99 - (CAT_ORDER.indexOf(b) + 99) % 99 || a.localeCompare(b));
    if (st.cat && !cats.includes(st.cat)) st.cat = '';
    $('#catChips').hidden = cats.length < 2;
    $('#catChips').innerHTML = ['', ...cats].map((c) => `<button type="button" class="chip ${st.cat === c ? 'on' : ''}" data-cat="${esc(c)}">${c || 'Todos'}</button>`).join('');
    const list = acc.filter((p) => !st.cat || (p.category || 'Outros') === st.cat);
    $('#gridAcc').innerHTML = list.map((p, i) => cardHtml(p, i, animate)).join('');
    if (animate) observe($('#gridAcc'));
  }

  // ------------------------------------------------------------ onde estamos
  let mapObserver;
  function renderWhere() {
    const s = S();
    const hasHours = (s.hours || []).some((h) => !h.closed);
    const show = s.fullAddress || s.phone || s.whatsapp || hasHours;
    $('#onde').hidden = !show;
    if (!show) return;
    const os = openStatus();
    $('#openLine').innerHTML = os ? `<span class="eyebrow-inline">${esc(os.text)}</span>` : 'Venha nos visitar ou fale com a gente.';
    const rows = [];
    if (s.fullAddress) rows.push(`<div class="info-row">${I.pin}<div><h4>Endereço</h4><p>${[s.address.line1, s.address.line2, s.address.zip && 'CEP ' + s.address.zip].filter(Boolean).map(esc).join('<br>')}</p></div></div>`);
    if (hasHours) {
      const { day } = nowIn(s.timezone);
      const order = [1, 2, 3, 4, 5, 6, 0];
      rows.push(`<div class="info-row">${I.clock}<div style="flex:1"><h4>Horário de funcionamento</h4><table class="hours">${order.map((d) => `<tr class="${d === day ? 'today' : ''}"><td>${DAYS_SHORT[d]}</td><td>${s.hours[d].closed ? 'Fechado' : `${s.hours[d].open} – ${s.hours[d].close}`}</td></tr>`).join('')}</table></div></div>`);
    }
    if (s.phone || s.whatsapp) {
      const shown = s.phone || ('+' + s.whatsapp);
      rows.push(`<div class="info-row">${I.phone}<div><h4>Telefone e WhatsApp</h4><p>${esc(shown)}${s.phone && s.whatsapp ? '<br>WhatsApp: ' + esc(fmtWa(s.whatsapp)) : ''}</p></div></div>`);
    }
    const g = waLink('Olá! Gostaria de mais informações.');
    const btns = [];
    if (s.mapsDir) btns.push(`<a class="btn btn-accent" href="${esc(s.mapsDir)}" target="_blank" rel="noopener">${I.route}Como chegar</a>`);
    if (g) btns.push(`<a class="btn btn-wa" href="${esc(g)}" target="_blank" rel="noopener">${I.wa}WhatsApp</a>`);
    const tel = (s.phone || '').replace(/[^\d+]/g, '');
    if (tel.length >= 8) btns.push(`<a class="btn btn-soft" href="tel:${esc(tel)}">${I.phone}Ligar</a>`);
    $('#whereInfo').innerHTML = rows.join('') + `<div class="where-btns">${btns.join('')}</div>`;
    const map = $('#mapBox');
    map.hidden = !s.mapsEmbed;
    $('.where').style.gridTemplateColumns = s.mapsEmbed ? '' : '1fr';
    if (s.mapsEmbed && !map.dataset.src) {
      map.dataset.src = s.mapsEmbed;
      map.innerHTML = '<div class="map-ph">Carregando mapa…</div>';
      const load = () => { map.innerHTML = `<iframe title="Mapa da loja" src="${esc(map.dataset.src)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>`; };
      if ('IntersectionObserver' in window) {
        mapObserver = new IntersectionObserver((es) => { if (es[0].isIntersecting) { load(); mapObserver.disconnect(); } }, { rootMargin: '400px' });
        mapObserver.observe(map);
      } else load();
    } else if (!s.mapsEmbed) { map.dataset.src = ''; map.innerHTML = ''; }
  }
  function fmtWa(n) {
    const m = /^55(\d{2})(\d{4,5})(\d{4})$/.exec(n);
    return m ? `(${m[1]}) ${m[2]}-${m[3]}` : '+' + n;
  }

  function renderNotify() {
    const g = waLink('Olá! Quero ser avisado(a) quando chegarem novos iPhones.');
    $('#avisos').hidden = !(S().notifyEnabled && g);
    if (g) $('#notifyBtn').href = g;
  }

  function renderAll(animate = true) {
    renderChrome();
    renderHero();
    renderRails();
    renderFilterControls();
    renderPhones(animate);
    renderAcc(animate);
    renderWhere();
    renderNotify();
    $('#icoSearch').innerHTML = I.search;
    if (animate) observe();
  }

  // ------------------------------------------------------------ detalhe do produto (gaveta)
  let sheetPushed = false;
  let openId = null;
  function sheetHtml(p) {
    const slides = p.images.length
      ? p.images.map((u, i) => `<div class="g-slide"><img src="${esc(u)}" alt="${esc(fullName(p))} — foto ${i + 1}" ${i ? 'loading="lazy"' : ''} decoding="async"></div>`).join('')
      : `<div class="g-slide">${phoneSvg(p)}</div>`;
    const dots = p.images.length > 1 ? `<div class="g-dots">${p.images.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>` : '';
    const pills = [];
    if (p.kind === 'iphone') {
      pills.push(`<span class="pill">${p.condition === 'seminovo' ? 'Seminovo' : 'Novo'}</span>`);
      if (p.condition === 'seminovo' && p.battery) pills.push(`<span class="pill bat">${I.bat}Bateria ${p.battery}%</span>`);
    } else if (p.category) pills.push(`<span class="pill cat">${esc(p.category)}</span>`);
    if (p.isNew) pills.push('<span class="pill" style="background:var(--accent);color:var(--on-accent)">Novidade</span>');
    if (p.discount > 0) pills.push(`<span class="pill" style="background:#ff3b30;color:#fff">-${p.discount}%</span>`);
    const spec = [];
    if (p.kind === 'iphone') {
      spec.push(['Modelo', p.name]);
      if (p.capacity) spec.push(['Capacidade', p.capacity]);
      if (p.color) spec.push(['Cor', p.color]);
      spec.push(['Estado', p.condition === 'seminovo' ? 'Seminovo' : 'Novo']);
      if (p.condition === 'seminovo' && p.battery) spec.push(['Saúde da bateria', p.battery + '%']);
    } else {
      if (p.category) spec.push(['Categoria', p.category]);
      if (p.color) spec.push(['Variação', p.color]);
    }
    spec.push(['Disponibilidade', p.soldOut ? 'Esgotado' : p.lowStock ? 'Poucas unidades' : 'Em estoque']);
    return `<div class="d-grid">
      <div class="gallery"><div class="g-track" id="gTrack">${slides}</div>${dots}${p.soldOut ? '<span class="soldout-tag">ESGOTADO</span>' : ''}</div>
      <div class="d-info">
        <div class="pills">${pills.join('')}</div>
        <h2 id="sheetTitle">${esc(p.name)}</h2>
        ${metaLine(p) ? `<p class="meta">${esc(metaLine(p))}</p>` : ''}
        <div class="price-row" style="${p.soldOut ? 'opacity:.6' : ''}">${priceHtml(p)}</div>
        <p class="inst">${p.soldOut ? '' : instHtml(p)}</p>
        ${p.description ? `<p class="d-desc">${esc(p.description)}</p>` : ''}
        <ul class="d-spec">${spec.map(([k, v]) => `<li><span>${esc(k)}</span><span>${esc(v)}</span></li>`).join('')}</ul>
        <div class="d-btns">${waBtn(p, 'btn-wa btn-block')}<button class="btn btn-soft btn-block" type="button" data-share-product="${p.id}">${I.share}Compartilhar este aparelho</button></div>
      </div></div>`;
  }
  function openSheet(id, pushed) {
    const p = prods().find((x) => x.id === id);
    if (!p) return false;
    openId = id;
    sheetPushed = pushed;
    $('#sheetBody').innerHTML = sheetHtml(p);
    $('.sheet-x').innerHTML = I.close;
    $('#sheet').hidden = false;
    document.body.style.overflow = 'hidden';
    const tr = $('#gTrack');
    if (tr) tr.addEventListener('scroll', () => {
      const i = Math.round(tr.scrollLeft / tr.clientWidth);
      $$('.g-dots i').forEach((d, k) => d.classList.toggle('on', k === i));
    }, { passive: true });
    $('.sheet-x').focus({ preventScroll: true });
    document.title = `${fullName(p)} | ${S().storeName}`;
    return true;
  }
  function hideSheet() {
    if ($('#sheet').hidden) return;
    $('#sheet').hidden = true;
    document.body.style.overflow = '';
    openId = null;
    document.title = baseTitle;
  }
  function closeSheet() {
    if ($('#sheet').hidden) return;
    if (sheetPushed) { sheetPushed = false; history.back(); } // o evento hashchange fecha a gaveta
    else { history.replaceState(null, '', location.pathname + location.search); hideSheet(); }
  }
  const baseTitle = document.title;
  function routeHash(initial) {
    const m = /^#p-(\d+)$/.exec(location.hash);
    if (m) {
      if (!openSheet(Number(m[1]), !initial)) {
        history.replaceState(null, '', location.pathname + location.search);
        toast('Esse produto não está mais disponível no catálogo.');
      }
    } else hideSheet();
  }

  // ------------------------------------------------------------ eventos
  function bind() {
    document.addEventListener('click', (e) => {
      const t = e.target.closest('[data-close],[data-model],[data-cap],[data-cat],[data-clear],[data-share],[data-copy],[data-share-product],#navShare,#btnFilters,#fClear,#segCond button');
      if (!t) return;
      if (t.hasAttribute('data-close')) return closeSheet();
      if (t.dataset.model !== undefined) { st.model = st.model === t.dataset.model ? '' : t.dataset.model; return refreshPhones(); }
      if (t.dataset.cap !== undefined) { st.cap = st.cap === t.dataset.cap ? '' : t.dataset.cap; return refreshPhones(); }
      if (t.dataset.cat !== undefined) { st.cat = t.dataset.cat; return renderAcc(false); }
      if (t.hasAttribute('data-clear') || t.id === 'fClear') { Object.assign(st, { q: '', cond: '', model: '', cap: '', maxPrice: null, sort: 'rel' }); $('#q').value = ''; return refreshPhones(); }
      if (t.matches('#segCond button')) { st.cond = t.dataset.v; return refreshPhones(); }
      if (t.id === 'btnFilters') { const f = $('#filters'); f.hidden = !f.hidden; t.setAttribute('aria-expanded', String(!f.hidden)); return; }
      if (t.hasAttribute('data-share') || t.id === 'navShare') return share(S().siteUrl, S().storeName);
      if (t.hasAttribute('data-copy')) return copyText(S().siteUrl).then((ok) => toast(ok ? 'Link copiado!' : 'Não foi possível copiar'));
      if (t.hasAttribute('data-share-product')) return share(`${S().siteUrl}/#p-${t.dataset.shareProduct}`, S().storeName);
    });
    let qT;
    $('#q').addEventListener('input', (e) => { clearTimeout(qT); qT = setTimeout(() => { st.q = e.target.value; refreshPhones(); }, 120); });
    $('#fPrice').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      st.maxPrice = v >= Number(e.target.max) ? null : v;
      $('#priceVal').textContent = st.maxPrice == null ? 'sem limite' : money(st.maxPrice);
      renderPhones(false);
      renderFilterControlsLight();
    });
    $('#fSort').addEventListener('change', (e) => { st.sort = e.target.value; refreshPhones(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });
    window.addEventListener('hashchange', () => routeHash(false));
  }
  function renderFilterControlsLight() {
    const nActive = [st.model, st.cap, st.maxPrice != null, st.sort !== 'rel'].filter(Boolean).length;
    $('#btnFilters').innerHTML = `${I.filter}Filtros${nActive ? ` (${nActive})` : ''}`;
  }
  function refreshPhones() { renderFilterControls(); renderPhones(false); }

  // ------------------------------------------------------------ atualização automática
  async function poll() {
    if (document.visibilityState !== 'visible') return;
    try {
      const r = await fetch('/api/public', { headers: { Accept: 'application/json' } });
      if (!r.ok) return;
      const next = await r.json();
      const key = JSON.stringify(next);
      if (key === dataKey) return;
      data = next;
      dataKey = key;
      renderAll(false);
      observe();
      if (openId != null) {
        const p = prods().find((x) => x.id === openId);
        if (p) $('#sheetBody').innerHTML = sheetHtml(p);
        else { hideSheet(); history.replaceState(null, '', location.pathname + location.search); }
      }
      toast('Estoque atualizado');
    } catch {}
  }

  // ------------------------------------------------------------ aviso de novos aparelhos para quem volta
  function welcomeBack() {
    try {
      const ids = prods().filter((p) => p.kind === 'iphone' && !p.soldOut).map((p) => p.id);
      const seen = JSON.parse(localStorage.getItem('seenPhones') || 'null');
      localStorage.setItem('seenPhones', JSON.stringify(ids));
      if (!seen) return;
      const fresh = ids.filter((i) => !seen.includes(i)).length;
      if (fresh) toast(`${fresh} novo${fresh > 1 ? 's' : ''} aparelho${fresh > 1 ? 's' : ''} desde a sua última visita`, 5000, () => { location.hash = ''; $('#iphones').scrollIntoView({ behavior: 'smooth' }); });
    } catch {}
  }

  // ------------------------------------------------------------ início
  bind();
  renderAll(true);
  routeHash(true);
  setTimeout(welcomeBack, 1200);
  setInterval(poll, 25000);
  document.addEventListener('visibilitychange', poll);
  setTimeout(() => $$('.reveal:not(.in)').forEach((el) => { const r = el.getBoundingClientRect(); if (r.top < innerHeight) el.classList.add('in'); }), 1500);
})();
