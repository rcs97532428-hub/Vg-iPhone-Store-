/* Painel administrativo. Tudo que você muda aqui aparece na hora no site (o site consulta o banco de dados). */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const app = $('#app');

  const ico = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const I = {
    home: ico('<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>'),
    phone: ico('<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>'),
    bag: ico('<path d="M5 8h14l-1 12H6L5 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>'),
    store: ico('<path d="M4 9l1.5-5h13L20 9"/><path d="M4 9a3 3 0 0 0 5.3 1.9A3 3 0 0 0 14.7 11 3 3 0 0 0 20 9"/><path d="M5 12v8h14v-8"/>'),
    user: ico('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
    plus: ico('<path d="M12 5v14M5 12h14"/>'),
    close: ico('<path d="M6 6l12 12M18 6L6 18"/>'),
    camera: ico('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
    check: ico('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    copy: ico('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
    ext: ico('<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'),
  };

  function setAccent(hex) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    const root = document.documentElement.style;
    root.setProperty('--accent', hex);
    root.setProperty('--on-accent', 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? '#111111' : '#ffffff');
  }
  const S = { tab: 'home', settings: null, products: [], categories: [], site: '', imageUrls: {}, q: '', filt: 'all', ed: null };

  // ------------------------------------------------------------ utilidades
  const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const money = (n) => (Number.isInteger(n) ? brl.format(n).replace(',00', '') : brl.format(n));
  let toastT;
  function toast(msg, err = false) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.toggle('err', err);
    t.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('show'), err ? 4500 : 2400);
  }
  function parseMoney(v, label) {
    let s = String(v ?? '').trim().replace(/[R$\s]/g, '');
    if (!s) return '';
    const n = s.includes(',') ? Number(s.replace(/\./g, '').replace(',', '.')) : Number(s);
    if (!Number.isFinite(n) || n < 0) throw new Error(`Valor inválido em "${label}".`);
    return n;
  }

  async function api(path, opt = {}) {
    const o = { method: opt.method || 'GET', credentials: 'same-origin', headers: { 'X-Requested-With': 'painel' } };
    if (opt.body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(opt.body); }
    if (opt.raw) { o.body = opt.raw; o.headers['Content-Type'] = opt.type || 'application/octet-stream'; }
    let r;
    try { r = await fetch('/api/admin' + path, o); } catch { throw new Error('Sem conexão. Verifique sua internet e tente de novo.'); }
    if (r.status === 401 && path !== '/login') { renderLogin('Sessão expirada. Entre novamente.'); throw new Error('Sessão expirada.'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Algo deu errado. Tente de novo.');
    return j;
  }
  const guard = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { toast(e.message, true); } };

  // ------------------------------------------------------------ login
  function renderLogin(msg = '') {
    document.body.style.overflow = '';
    app.innerHTML = `<div class="login"><form class="login-card" id="loginForm" autocomplete="on">
      <div class="logo">${esc((S.settings?.storeName || 'L')[0].toUpperCase())}</div>
      <h1>Painel da loja</h1><p class="sub">Digite sua senha para continuar</p>
      <label class="f"><input type="password" id="pw" name="password" placeholder="Senha" autocomplete="current-password" required autofocus></label>
      <p class="err-text" id="loginErr">${esc(msg)}</p>
      <button class="btn block" type="submit">Entrar</button></form></div>`;
    $('#loginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('button', e.target);
      btn.disabled = true;
      try {
        await api('/login', { method: 'POST', body: { password: $('#pw').value } });
        await boot();
      } catch (err) {
        $('#loginErr').textContent = err.message;
        btn.disabled = false;
        $('#pw').select();
      }
    });
  }

  // ------------------------------------------------------------ carregamento
  async function boot() {
    try {
      const d = await api('/bootstrap');
      Object.assign(S, { settings: d.settings, products: d.products, categories: d.categories, site: d.site, imageUrls: d.imageUrls });
      renderShell();
    } catch (e) {
      if (!/Sessão/.test(e.message)) renderLogin();
    }
  }

  const TABS = [['home', 'Início', I.home], ['iphone', 'iPhones', I.phone], ['accessory', 'Acessórios', I.bag], ['store', 'Loja', I.store], ['account', 'Conta', I.user]];
  function renderShell() {
    setAccent(S.settings.accent);
    app.innerHTML = `<div class="shell">
      <header class="topbar"><div class="name" id="topName">${esc(S.settings.storeName)}</div><a class="btn sm ghost" href="/" target="_blank" rel="noopener">Ver site ${I.ext}</a></header>
      <main id="view"></main>
      <nav class="nav" aria-label="Menu">${TABS.map(([k, l, i]) => `<button type="button" data-tab="${k}" class="${S.tab === k ? 'on' : ''}">${i}<span>${l}</span></button>`).join('')}</nav></div>`;
    renderView();
  }
  function setTab(t) {
    S.tab = t;
    S.q = ''; S.filt = 'all';
    $$('.nav button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
    renderView();
    window.scrollTo(0, 0);
  }
  function renderView() {
    const v = $('#view');
    if (S.tab === 'home') v.innerHTML = homeHtml();
    else if (S.tab === 'iphone' || S.tab === 'accessory') { v.innerHTML = listShell(S.tab); renderList(); }
    else if (S.tab === 'store') v.innerHTML = storeHtml();
    else v.innerHTML = accountHtml();
  }

  // ------------------------------------------------------------ início
  const isSold = (p) => p.soldOut;
  function stats() {
    const f = (k) => {
      const l = S.products.filter((p) => p.kind === k);
      return { avail: l.filter((p) => !p.soldOut).length, out: l.filter((p) => p.soldOut).length, units: l.filter((p) => !p.soldOut).reduce((a, p) => a + p.quantity, 0), sales: l.reduce((a, p) => a + p.soldCount, 0) };
    };
    return { iphone: f('iphone'), accessory: f('accessory') };
  }
  function homeHtml() {
    const s = S.settings;
    const st = stats();
    const hasAddr = s.street && s.city;
    const steps = [
      ['Cadastrar o WhatsApp da loja', !!s.whatsapp], ['Preencher endereço e horário', !!hasAddr], ['Informar o @ do Instagram', !!s.instagram],
      ['Enviar a logo da loja', !!s.logo], ['Cadastrar o primeiro iPhone', S.products.some((p) => p.kind === 'iphone')],
    ];
    const pending = steps.filter((x) => !x[1]).length;
    return `<h1 class="page-title">Início</h1>
      ${!s.whatsapp ? `<div class="banner">Cadastre o número de WhatsApp na aba <b>Loja</b>. Sem ele, os botões "Tenho interesse" não aparecem no site.</div>` : ''}
      <div class="stats">
        <div class="stat"><b>${st.iphone.avail}</b><span>iPhones disponíveis</span></div>
        <div class="stat"><b>${st.iphone.out}</b><span>iPhones esgotados</span></div>
        <div class="stat"><b>${st.accessory.avail}</b><span>Acessórios disponíveis</span></div>
        <div class="stat"><b>${st.iphone.sales + st.accessory.sales}</b><span>Vendas registradas</span></div>
      </div>
      <div class="quick">
        <button class="btn" data-act="new" data-kind="iphone">${I.plus}Novo iPhone</button>
        <button class="btn ghost" data-act="new" data-kind="accessory">${I.plus}Novo acessório</button>
      </div>
      <div class="card"><h2>Link para a bio do Instagram</h2><p class="hint">Copie este endereço e cole em "Site" no perfil do Instagram.</p>
        <div class="linkbox"><input type="text" readonly value="${esc(S.site)}" id="siteLink" aria-label="Link do site"><button class="btn ghost" data-act="copylink">${I.copy}Copiar</button></div></div>
      ${pending ? `<div class="card"><h2>Falta pouco para sua loja ficar completa</h2><p class="hint">${pending} ${pending > 1 ? 'itens' : 'item'} para concluir.</p>
        <ul class="check">${steps.map(([t, ok]) => `<li class="${ok ? 'done' : ''}"><span class="dotc">${I.check}</span>${t}</li>`).join('')}</ul>
        <button class="btn ghost block" style="margin-top:12px" data-tab="store">Ir para Loja</button></div>` : ''}
      <div class="card"><h2>Como funciona</h2>
        <p class="hint" style="margin:0">Quando você vende um aparelho, toque em <b>Vendi 1</b> na lista. Ao chegar a zero, o site mostra <b>ESGOTADO</b> sozinho. Para repor, toque em <b>+</b>. Tudo que você altera aparece na hora no site.</p></div>`;
  }

  // ------------------------------------------------------------ listas de produtos
  function listShell(kind) {
    const label = kind === 'iphone' ? 'iPhones' : 'Acessórios';
    return `<h1 class="page-title">${label}<button class="btn sm" data-act="new" data-kind="${kind}">${I.plus}Novo</button></h1>
      <div class="tools"><input type="search" id="pq" placeholder="Buscar…" aria-label="Buscar" value="${esc(S.q)}">
      <div class="seg" id="pf"><button type="button" data-f="all" class="${S.filt === 'all' ? 'on' : ''}">Todos</button><button type="button" data-f="avail" class="${S.filt === 'avail' ? 'on' : ''}">Disponíveis</button><button type="button" data-f="out" class="${S.filt === 'out' ? 'on' : ''}">Esgotados</button></div></div>
      <div class="plist" id="plist"></div>`;
  }
  const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  function renderList() {
    const kind = S.tab;
    let list = S.products.filter((p) => p.kind === kind);
    const total = list.length;
    const q = norm(S.q);
    if (q) list = list.filter((p) => q.split(/\s+/).every((t) => norm([p.name, p.color, p.capacity, p.category].join(' ')).includes(t)));
    if (S.filt === 'avail') list = list.filter((p) => !p.soldOut);
    if (S.filt === 'out') list = list.filter((p) => p.soldOut);
    $('#plist').innerHTML = list.length
      ? list.map(rowHtml).join('')
      : `<div class="empty"><b>${total ? 'Nada encontrado' : kind === 'iphone' ? 'Nenhum iPhone cadastrado' : 'Nenhum acessório cadastrado'}</b>${total ? 'Tente outra busca ou filtro.' : 'Toque em "Novo" para cadastrar o primeiro.'}</div>`;
  }
  function rowHtml(p) {
    const sub = p.kind === 'iphone'
      ? [p.capacity, p.color, p.condition === 'seminovo' ? 'Seminovo' + (p.battery ? ` ${p.battery}%` : '') : 'Novo'].filter(Boolean).join(' · ')
      : [p.category, p.color].filter(Boolean).join(' · ');
    const tag = p.soldOut ? `<span class="tag out">ESGOTADO</span>` : p.quantity <= 2 ? `<span class="tag low">Restam ${p.quantity}</span>` : `<span class="tag ok">Disponível</span>`;
    const reason = p.soldOut ? (p.quantity <= 0 ? 'Estoque zerado' : 'Marcado como esgotado') : '';
    return `<div class="row-p" data-id="${p.id}">
      <div class="thumb">${p.images[0] ? `<img src="${esc(p.images[0])}" alt="" loading="lazy">` : I.camera}</div>
      <div><div class="p-name">${esc(p.name)} ${tag}</div><div class="p-sub">${esc(sub)}${reason ? ` · ${reason}` : ''}</div>
        <div class="p-price">${p.price > 0 ? money(p.price) : 'Consulte'}${p.oldPrice ? `<s>${money(p.oldPrice)}</s>` : ''}</div></div>
      <div class="p-ctl">
        <div class="stepper"><button data-act="dec" aria-label="Diminuir estoque">−</button><span title="Quantidade em estoque">${p.quantity}</span><button data-act="inc" aria-label="Aumentar estoque">+</button></div>
        <button class="btn sm ok" data-act="sell" ${p.quantity <= 0 ? 'disabled' : ''}>Vendi 1</button>
        <button class="btn sm ghost" data-act="edit">Editar</button>
        <button class="btn sm ghost" data-act="more" aria-label="Mais opções">•••</button>
      </div>
      <div class="p-more">
        <button class="btn sm ghost" data-act="dup">Duplicar</button>
        ${p.quantity > 0 ? `<button class="btn sm ghost" data-act="soldout">${p.soldOutManual ? 'Voltar a disponível' : 'Marcar esgotado'}</button>` : ''}
        <button class="btn sm danger" data-act="del">Excluir</button>
      </div></div>`;
  }
  function putProduct(p) {
    const i = S.products.findIndex((x) => x.id === p.id);
    if (i >= 0) S.products[i] = p;
    else S.products.unshift(p);
  }

  // ------------------------------------------------------------ editor de produto
  const MODELS = ['iPhone 11', 'iPhone 11 Pro', 'iPhone 11 Pro Max', 'iPhone 12 mini', 'iPhone 12', 'iPhone 12 Pro', 'iPhone 12 Pro Max', 'iPhone 13 mini', 'iPhone 13', 'iPhone 13 Pro', 'iPhone 13 Pro Max', 'iPhone 14', 'iPhone 14 Plus', 'iPhone 14 Pro', 'iPhone 14 Pro Max', 'iPhone 15', 'iPhone 15 Plus', 'iPhone 15 Pro', 'iPhone 15 Pro Max', 'iPhone 16e', 'iPhone 16', 'iPhone 16 Plus', 'iPhone 16 Pro', 'iPhone 16 Pro Max', 'iPhone 17', 'iPhone Air', 'iPhone 17 Pro', 'iPhone 17 Pro Max'];
  const CAPS = ['64GB', '128GB', '256GB', '512GB', '1TB', '2TB'];
  const COLORS = ['Preto', 'Branco', 'Azul', 'Rosa', 'Verde', 'Amarelo', 'Roxo', 'Vermelho', 'Meia-noite', 'Estelar', 'Grafite', 'Prateado', 'Dourado', 'Titânio Natural', 'Titânio Preto', 'Titânio Branco', 'Titânio Deserto', 'Titânio Azul', 'Laranja Cósmico'];

  function openEditor(p, kind) {
    const k = p ? p.kind : kind;
    S.ed = {
      id: p ? p.id : null, kind: k, condition: p ? p.condition : 'novo',
      images: p ? p.imageIds.map((id, i) => ({ id, url: p.images[i] })) : [],
      p: p || { name: '', capacity: '', color: '', battery: null, price: '', oldPrice: null, installmentsRaw: null, installmentPriceRaw: null, quantity: 1, featured: false, isNewManual: false, bestseller: false, soldOutManual: false, description: '', category: S.categories[0] },
    };
    const e = S.ed.p;
    const iph = k === 'iphone';
    const sw = (name, t, d, on) => `<label class="switch"><span><span class="t">${t}</span><br><span class="d">${d}</span></span><input type="checkbox" name="${name}" ${on ? 'checked' : ''}></label>`;
    const div = document.createElement('div');
    div.className = 'modal';
    div.id = 'modal';
    div.innerHTML = `<div class="modal-top"><button class="btn sm ghost" data-act="ed-close">Cancelar</button><h2>${p ? 'Editar' : 'Novo'} ${iph ? 'iPhone' : 'acessório'}</h2><span style="width:78px"></span></div>
      <div class="modal-body"><form id="edForm" autocomplete="off">
        <div class="card"><h2>Fotos</h2><p class="hint">A primeira foto é a principal. Fotos em pé ou quadradas ficam melhores. Até 8.</p>
          <div class="photos" id="photos"></div><input type="file" id="fileIn" accept="image/*" multiple hidden></div>
        <div class="card"><h2>Informações</h2><br>
          <label class="f">${iph ? 'Modelo *' : 'Nome do acessório *'}<input type="text" name="name" value="${esc(e.name)}" maxlength="80" ${iph ? 'list="dlModels"' : ''} placeholder="${iph ? 'Ex: iPhone 15 Pro Max' : 'Ex: Capinha transparente MagSafe'}"></label>
          ${iph ? `<datalist id="dlModels">${MODELS.map((m) => `<option value="${m}">`).join('')}</datalist>` : `<label class="f">Categoria<select name="category">${S.categories.map((c) => `<option ${c === e.category ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>`}
          <div class="two">
            ${iph ? `<label class="f">Capacidade<input type="text" name="capacity" value="${esc(e.capacity)}" list="dlCaps" placeholder="256GB"></label><datalist id="dlCaps">${CAPS.map((c) => `<option value="${c}">`).join('')}</datalist>` : ''}
            <label class="f">${iph ? 'Cor' : 'Cor / variação'}<input type="text" name="color" value="${esc(e.color)}" list="dlColors" placeholder="${iph ? 'Titânio Natural' : 'Preto'}"></label><datalist id="dlColors">${COLORS.map((c) => `<option value="${c}">`).join('')}</datalist>
          </div>
          ${iph ? `<div class="f" style="margin-bottom:14px">Estado<div class="seg" id="condSeg"><button type="button" data-act="ed-cond" data-v="novo" class="${S.ed.condition === 'novo' ? 'on' : ''}">Novo</button><button type="button" data-act="ed-cond" data-v="seminovo" class="${S.ed.condition === 'seminovo' ? 'on' : ''}">Seminovo</button></div></div>
          <label class="f" id="batRow" ${S.ed.condition === 'seminovo' ? '' : 'hidden'}>Saúde da bateria (%)<input type="number" name="battery" min="1" max="100" inputmode="numeric" value="${e.battery ?? ''}" placeholder="Ex: 92"></label>` : ''}
          <label class="f">Descrição (opcional)<textarea name="description" maxlength="1200" placeholder="${iph ? 'Ex: Acompanha caixa e cabo. Garantia de 90 dias.' : 'Detalhes do acessório'}">${esc(e.description)}</textarea></label>
        </div>
        <div class="card"><h2>Preço e estoque</h2><br>
          <div class="two">
            <label class="f">Preço à vista (R$)<input type="text" name="price" inputmode="decimal" value="${e.price === '' ? '' : String(e.price).replace('.', ',')}" placeholder="5490"></label>
            <label class="f">Quantidade em estoque<input type="number" name="quantity" min="0" max="9999" inputmode="numeric" value="${e.quantity}"><small>Em 0, o site mostra ESGOTADO sozinho.</small></label>
          </div>
          <div class="two">
            <label class="f">Preço antigo (opcional)<input type="text" name="oldPrice" inputmode="decimal" value="${e.oldPrice ? String(e.oldPrice).replace('.', ',') : ''}" placeholder="5990"><small>Mostra riscado e a % de desconto.</small></label>
            <label class="f">Parcelas<input type="number" name="installments" min="0" max="24" inputmode="numeric" value="${e.installmentsRaw ?? ''}" placeholder="Padrão: ${S.settings.defaultInstallments}x"><small>Vazio = padrão da loja. 1 = sem parcelar.</small></label>
          </div>
          <label class="f">Total parcelado (R$, opcional)<input type="text" name="installmentPrice" inputmode="decimal" value="${e.installmentPriceRaw ? String(e.installmentPriceRaw).replace('.', ',') : ''}" placeholder="Vazio = usa o acréscimo padrão do cartão"><small>Use se o valor no cartão é diferente do à vista.</small></label>
        </div>
        <div class="card"><h2>Destaques</h2>
          ${sw('featured', 'Destaque', 'Aparece no topo da lista e em "Novidades e ofertas".', e.featured)}
          ${sw('isNew', 'Novidade', 'Mostra a etiqueta "Novidade" (também é automático nos primeiros dias).', e.isNewManual)}
          ${sw('bestseller', 'Mais vendido', 'Aparece na seção "Mais vendidos".', e.bestseller)}
          ${sw('soldOutManual', 'Marcar como esgotado', 'Esconde a compra mesmo com estoque.', e.soldOutManual)}
        </div>
        ${p ? `<button type="button" class="btn danger block" data-act="ed-del">Excluir este ${iph ? 'iPhone' : 'acessório'}</button>` : ''}
      </form></div>
      <div class="savebar"><button class="btn" data-act="ed-save" id="edSave">${p ? 'Salvar alterações' : 'Cadastrar'}</button></div>`;
    document.body.appendChild(div);
    document.body.style.overflow = 'hidden';
    renderPhotos();
    $('.modal-body', div).scrollTop = 0;
    $('#fileIn').addEventListener('change', onFiles);
  }
  function closeEditor() {
    $('#modal')?.remove();
    document.body.style.overflow = '';
    S.ed = null;
  }
  function renderPhotos() {
    const imgs = S.ed.images;
    $('#photos').innerHTML = imgs.map((im, i) => `<div class="photo ${im.busy ? 'busy' : ''}">${im.url ? `<img src="${esc(im.url)}" alt="">` : ''}
      ${im.busy ? '' : `<button type="button" class="x" data-act="ed-photo-x" data-i="${i}" aria-label="Remover foto">${I.close}</button>${i === 0 ? '<span class="main">Principal</span>' : `<button type="button" class="main btn2" data-act="ed-photo-main" data-i="${i}">Tornar principal</button>`}`}</div>`).join('') +
      (imgs.length < 8 ? `<button type="button" class="addphoto" data-act="ed-add-photo">${I.camera}<span>Adicionar</span></button>` : '');
  }

  // redimensiona no próprio celular antes de enviar (fotos de 12MP viram ~150KB e o site abre mais rápido)
  async function loadBitmap(file) {
    if ('createImageBitmap' in window) {
      try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { try { return await createImageBitmap(file); } catch {} }
    }
    return new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = () => rej(new Error('Não foi possível ler essa imagem. Tente outra foto.'));
      im.src = URL.createObjectURL(file);
    });
  }
  async function prepareImage(file, { max = 1280, type = 'image/jpeg', q = 0.85 } = {}) {
    const bmp = await loadBitmap(file);
    const w = bmp.width || bmp.naturalWidth, h = bmp.height || bmp.naturalHeight;
    const sc = Math.min(1, max / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * sc));
    c.height = Math.max(1, Math.round(h * sc));
    const ctx = c.getContext('2d');
    if (type === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, type, q));
    if (!blob) throw new Error('Não foi possível preparar a imagem.');
    return blob;
  }
  async function uploadImage(file, opts) {
    const blob = await prepareImage(file, opts);
    return api('/images', { method: 'POST', raw: blob, type: blob.type });
  }
  async function onFiles(e) {
    const files = [...e.target.files];
    e.target.value = '';
    const room = 8 - S.ed.images.length;
    for (const f of files.slice(0, room)) {
      const slot = { busy: true, url: '' };
      S.ed.images.push(slot);
      renderPhotos();
      try {
        const r = await uploadImage(f);
        slot.id = r.id; slot.url = r.url; slot.busy = false;
      } catch (err) {
        S.ed.images = S.ed.images.filter((x) => x !== slot);
        toast(err.message, true);
      }
      if (S.ed) renderPhotos();
    }
  }

  const saveEditor = guard(async () => {
    const ed = S.ed;
    if (ed.images.some((i) => i.busy)) return toast('Aguarde o envio das fotos terminar.', true);
    const f = $('#edForm');
    const v = (n) => f.elements[n]?.value ?? '';
    const c = (n) => !!f.elements[n]?.checked;
    const body = {
      kind: ed.kind, name: v('name'), category: v('category'), capacity: v('capacity'), color: v('color'), condition: ed.condition,
      battery: v('battery'), price: parseMoney(v('price'), 'Preço à vista'), oldPrice: parseMoney(v('oldPrice'), 'Preço antigo'),
      installments: v('installments'), installmentPrice: parseMoney(v('installmentPrice'), 'Total parcelado'),
      quantity: v('quantity') === '' ? 0 : Number(v('quantity')), description: v('description'),
      featured: c('featured'), isNew: c('isNew'), bestseller: c('bestseller'), soldOutManual: c('soldOutManual'),
      images: ed.images.map((i) => i.id),
    };
    if (!String(body.name).trim()) return toast(ed.kind === 'iphone' ? 'Informe o modelo do iPhone.' : 'Informe o nome do acessório.', true);
    const btn = $('#edSave');
    btn.disabled = true;
    try {
      const r = ed.id ? await api('/products/' + ed.id, { method: 'PUT', body }) : await api('/products', { method: 'POST', body });
      putProduct(r.product);
      closeEditor();
      if (S.tab === 'iphone' || S.tab === 'accessory') renderList(); else renderView();
      toast(ed.id ? 'Salvo! O site já foi atualizado.' : 'Cadastrado! Já está no site.');
    } finally {
      btn.disabled = false;
    }
  });

  // ------------------------------------------------------------ ações nas linhas da lista
  const rowAction = guard(async (act, id, row) => {
    const p = S.products.find((x) => x.id === id);
    if (!p) return;
    if (act === 'edit') return openEditor(p);
    if (act === 'more') return row.classList.toggle('more');
    if (act === 'inc' || act === 'dec') {
      const r = await api(`/products/${id}/adjust`, { method: 'POST', body: { delta: act === 'inc' ? 1 : -1 } });
      putProduct(r.product);
      renderList();
      if (r.product.soldOut && act === 'dec') toast('Estoque zerado: o site já mostra ESGOTADO.');
      return;
    }
    if (act === 'sell') {
      const r = await api(`/products/${id}/sell`, { method: 'POST' });
      putProduct(r.product);
      renderList();
      return toast(r.product.soldOut ? 'Vendido! Era a última unidade: o site já mostra ESGOTADO.' : `Venda registrada. Restam ${r.product.quantity}.`);
    }
    if (act === 'soldout') {
      const r = await api(`/products/${id}/soldout`, { method: 'POST', body: { soldOut: !p.soldOutManual } });
      putProduct(r.product);
      renderList();
      return toast(r.product.soldOutManual ? 'Marcado como esgotado.' : 'Voltou a ficar disponível.');
    }
    if (act === 'dup') {
      const r = await api(`/products/${id}/duplicate`, { method: 'POST' });
      putProduct(r.product);
      renderList();
      toast('Duplicado! Ajuste o que for diferente (ex: capacidade ou cor).');
      return openEditor(r.product);
    }
    if (act === 'del') {
      if (!confirm(`Excluir "${p.name}"? Isso não pode ser desfeito.\n\nDica: se só acabou o estoque, use "Vendi 1" ou "Marcar esgotado" para manter no catálogo.`)) return;
      await api('/products/' + id, { method: 'DELETE' });
      S.products = S.products.filter((x) => x.id !== id);
      renderList();
      toast('Produto excluído.');
    }
  });

  // ------------------------------------------------------------ aba Loja
  const DAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  function fmtWaView(n) {
    const m = /^55(\d{2})(\d{4,5})(\d{4})$/.exec(n || '');
    return m ? `(${m[1]}) ${m[2]}-${m[3]}` : n || '';
  }
  function upRow(key, label, hint) {
    const url = S.imageUrls[key];
    return `<div class="f" style="margin-bottom:14px"><span style="font-size:13px;font-weight:600;color:var(--muted)">${label}</span>
      <div class="up-row"><div class="up-prev" id="prev-${key}">${url ? `<img src="${esc(url)}" alt="">` : 'Sem imagem'}</div>
      <div style="display:grid;gap:8px"><button class="btn sm ghost" type="button" data-act="pick" data-key="${key}">${I.camera}Escolher imagem</button>
      <button class="btn sm ghost" type="button" data-act="unpick" data-key="${key}" ${url ? '' : 'hidden'} id="rm-${key}">Remover</button></div>
      <input type="file" accept="image/*" hidden id="file-${key}"></div><small style="color:var(--muted)">${hint}</small></div>`;
  }
  function storeHtml() {
    const s = S.settings;
    const t = (k, label, extra = '', hint = '') => `<label class="f">${label}<input type="${extra.type || 'text'}" data-k="${k}" value="${esc(s[k])}" ${extra.attr || ''}>${hint ? `<small>${hint}</small>` : ''}</label>`;
    const order = [1, 2, 3, 4, 5, 6, 0];
    const sw = (k, t1, d, on) => `<label class="switch"><span><span class="t">${t1}</span><br><span class="d">${d}</span></span><input type="checkbox" data-k="${k}" ${on ? 'checked' : ''}></label>`;
    return `<h1 class="page-title">Dados da loja</h1>
      <div class="card"><h2>Identidade</h2><br>
        ${t('storeName', 'Nome da loja', { attr: 'maxlength="60"' })}
        ${t('tagline', 'Frase curta', { attr: 'maxlength="140"' }, 'Aparece no rodapé e quando o link é compartilhado.')}
        ${t('heroTitle', 'Título principal do site', { attr: 'maxlength="80"' })}
        <label class="f">Texto abaixo do título<textarea data-k="heroSubtitle" maxlength="220" style="min-height:70px">${esc(s.heroSubtitle)}</textarea></label>
        ${upRow('logo', 'Logo da loja', 'Quadrada funciona melhor. Fundo transparente (PNG) é ótimo.')}
        ${upRow('heroImage', 'Imagem de fundo do topo (opcional)', 'Foto da fachada ou de aparelhos. Fica escurecida atrás do título.')}
        <div class="two"><label class="f">Cor de destaque<input type="color" data-k="accent" value="${esc(s.accent)}"></label>
        <label class="f">Tema<select data-k="theme"><option value="auto" ${s.theme === 'auto' ? 'selected' : ''}>Automático (segue o celular)</option><option value="light" ${s.theme === 'light' ? 'selected' : ''}>Sempre claro</option><option value="dark" ${s.theme === 'dark' ? 'selected' : ''}>Sempre escuro</option></select></label></div>
      </div>
      <div class="card"><h2>Contato</h2><br>
        <label class="f">WhatsApp da loja<input type="tel" data-k="whatsapp" inputmode="tel" value="${esc(fmtWaView(s.whatsapp))}" placeholder="(85) 99999-9999"><small>É para este número que os clientes são enviados.</small></label>
        ${t('phone', 'Telefone fixo (opcional)', { type: 'tel', attr: 'inputmode="tel"' })}
        ${t('email', 'E-mail (opcional)', { type: 'email' })}</div>
      <div class="card"><h2>Redes sociais</h2><br>
        ${t('instagram', 'Instagram (@ da loja)', { attr: 'placeholder="@sualoja" autocapitalize="none"' })}
        ${t('facebook', 'Facebook (link)', { type: 'url', attr: 'placeholder="https://facebook.com/sualoja"' })}
        ${t('tiktok', 'TikTok (link)', { type: 'url', attr: 'placeholder="https://tiktok.com/@sualoja"' })}
        ${t('youtube', 'YouTube (link)', { type: 'url' })}</div>
      <div class="card"><h2>Endereço</h2><br>
        <div class="two">${t('street', 'Rua / avenida')}${t('number', 'Número')}</div>
        <div class="two">${t('complement', 'Complemento / loja')}${t('neighborhood', 'Bairro')}</div>
        <div class="three"><div style="grid-column: span 2">${t('city', 'Cidade')}</div>${t('state', 'UF', { attr: 'maxlength="2" style="text-transform:uppercase"' })}</div>
        ${t('zip', 'CEP', { attr: 'inputmode="numeric" placeholder="00000-000"' })}
        <p class="hint" style="margin:0">O mapa e o botão "Como chegar" aparecem automaticamente quando rua e cidade estão preenchidas.</p></div>
      <div class="card"><h2>Horário de funcionamento</h2><p class="hint">O site mostra "Aberto agora" ou "Fechado" automaticamente.</p>
        ${order.map((d) => { const h = s.hours[d]; return `<div class="hours-row" data-d="${d}"><span class="d">${DAYS[d]}</span>
          <input type="time" data-h="open" value="${h.open}" ${h.closed ? 'disabled' : ''}><input type="time" data-h="close" value="${h.close}" ${h.closed ? 'disabled' : ''}>
          <label class="cl"><input type="checkbox" data-h="closed" ${h.closed ? 'checked' : ''}> Fechado neste dia</label></div>`; }).join('')}</div>
      <div class="card"><h2>Catálogo</h2><br>
        <div class="f" style="margin-bottom:14px">Produtos esgotados
          <div class="seg" id="soldSeg"><button type="button" data-act="soldmode" data-v="show" class="${s.soldoutMode === 'show' ? 'on' : ''}">Continuam aparecendo</button><button type="button" data-act="soldmode" data-v="hide" class="${s.soldoutMode === 'hide' ? 'on' : ''}">Somem do site</button></div>
          <small style="color:var(--muted)">Quando aparecem, ficam apagados com a faixa ESGOTADO e vão para o fim da lista.</small></div>
        <div class="three">${t('defaultInstallments', 'Parcelas padrão', { type: 'number', attr: 'min="0" max="24" inputmode="numeric"' })}${t('cardFeePercent', 'Acréscimo cartão (%)', { attr: 'inputmode="decimal"' })}${t('newDays', 'Dias como novidade', { type: 'number', attr: 'min="0" max="90" inputmode="numeric"' })}</div>
        <p class="hint" style="margin:0">Parcelas e acréscimo valem para todos os produtos. Acréscimo 0 = "sem juros". Em cada produto dá para mudar. Novidade: produtos novos ganham a etiqueta por esses dias (0 desliga).</p></div>
      <div class="card"><h2>Destaques no topo do site</h2><p class="hint">Até 3 frases curtas, por exemplo: "Garantia de 90 dias" ou "Aceitamos seu aparelho na troca". Escreva só o que for verdade na sua loja.</p>
        ${[0, 1, 2].map((i) => `<label class="f"><input type="text" data-hl="${i}" maxlength="60" value="${esc((s.highlights || [])[i] || '')}"></label>`).join('')}</div>
      <div class="card"><h2>Avisos</h2>
        ${sw('announcementEnabled', 'Faixa de aviso no topo', 'Ex: promoção da semana, horário especial.', s.announcementEnabled)}
        ${t('announcementText', 'Texto da faixa', { attr: 'maxlength="160"' })}
        ${sw('notifyEnabled', 'Convite "avise-me de novidades"', 'Mostra um botão para o cliente pedir aviso no WhatsApp.', s.notifyEnabled)}</div>
      <div class="card"><h2>Google (SEO)</h2><p class="hint">Opcional. Se deixar em branco, o site gera automaticamente.</p>
        ${t('seoTitle', 'Título no Google', { attr: 'maxlength="70"' })}
        <label class="f">Descrição no Google<textarea data-k="seoDescription" maxlength="170" style="min-height:70px">${esc(s.seoDescription)}</textarea></label>
        ${t('siteUrl', 'Endereço do site (domínio próprio)', { type: 'url', attr: 'placeholder="https://www.sualoja.com.br"' }, 'Só preencha depois de configurar seu domínio.')}</div>
      <div style="height:72px"></div>
      <div class="savebar store-bar"><button class="btn" id="saveStore" data-act="save-store">Salvar alterações</button></div>`;
  }

  const saveStore = guard(async () => {
    const g = (k) => $(`#view [data-k="${k}"]`);
    const text = (k) => g(k).value;
    const body = {};
    ['storeName', 'tagline', 'heroTitle', 'heroSubtitle', 'whatsapp', 'phone', 'email', 'instagram', 'facebook', 'tiktok', 'youtube',
      'street', 'number', 'complement', 'neighborhood', 'city', 'zip', 'accent', 'theme', 'announcementText', 'seoTitle', 'seoDescription', 'siteUrl',
      'defaultInstallments', 'cardFeePercent', 'newDays'].forEach((k) => { body[k] = text(k); });
    body.state = text('state').toUpperCase();
    body.announcementEnabled = g('announcementEnabled').checked;
    body.notifyEnabled = g('notifyEnabled').checked;
    body.soldoutMode = S.settings.soldoutMode;
    body.logo = S.settings.logo;
    body.heroImage = S.settings.heroImage;
    body.hours = [];
    $$('#view .hours-row').forEach((r) => {
      body.hours[Number(r.dataset.d)] = { closed: $('[data-h=closed]', r).checked, open: $('[data-h=open]', r).value || '09:00', close: $('[data-h=close]', r).value || '18:00' };
    });
    body.highlights = $$('#view [data-hl]').map((i) => i.value);
    const btn = $('#saveStore');
    btn.disabled = true;
    try {
      const r = await api('/settings', { method: 'PUT', body });
      S.settings = r.settings;
      S.imageUrls = r.imageUrls;
      setAccent(S.settings.accent);
      $('#topName').textContent = S.settings.storeName;
      toast('Salvo! O site já foi atualizado.');
      renderView();
    } finally {
      btn.disabled = false;
    }
  });

  const pickImage = guard(async (key, file) => {
    const opts = key === 'logo' ? { max: 512, type: 'image/png' } : { max: 1920, type: 'image/jpeg', q: 0.8 };
    const r = await uploadImage(file, opts);
    S.settings[key] = r.id;
    S.imageUrls[key] = r.url;
    $('#prev-' + key).innerHTML = `<img src="${esc(r.url)}" alt="">`;
    $('#rm-' + key).hidden = false;
    toast('Imagem pronta. Toque em "Salvar alterações" para publicar.');
  });

  // ------------------------------------------------------------ aba Conta
  function accountHtml() {
    return `<h1 class="page-title">Conta</h1>
      <form class="card" id="pwForm" autocomplete="off"><h2>Trocar senha</h2><p class="hint">Use pelo menos 8 caracteres.</p>
        <label class="f">Senha atual<input type="password" name="current" autocomplete="current-password"></label>
        <label class="f">Nova senha<input type="password" name="next" autocomplete="new-password"></label>
        <label class="f">Repita a nova senha<input type="password" name="again" autocomplete="new-password"></label>
        <button class="btn block" type="submit">Trocar senha</button></form>
      <div class="card"><h2>Backup</h2><p class="hint">Baixe uma cópia de tudo (produtos, fotos e configurações). Faça de vez em quando e guarde no Drive ou no e-mail.</p>
        <a class="btn ghost block" href="/api/admin/backup" download>Baixar backup agora</a>
        <p class="hint" style="margin:18px 0 8px">Para restaurar um backup (substitui tudo que está no site):</p>
        <button class="btn danger block" type="button" data-act="restore">Restaurar de um backup…</button><input type="file" id="restoreFile" hidden></div>
      <div class="card"><button class="btn ghost block" data-act="logout">Sair do painel</button></div>`;
  }

  // ------------------------------------------------------------ eventos globais
  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-act],[data-tab],[data-f]');
    if (!el) return;
    if (el.dataset.tab) return setTab(el.dataset.tab);
    if (el.dataset.f) { S.filt = el.dataset.f; $$('#pf button').forEach((b) => b.classList.toggle('on', b === el)); return renderList(); }
    const act = el.dataset.act;
    const row = el.closest('.row-p');
    if (row && !['new'].includes(act)) return rowAction(act, Number(row.dataset.id), row);
    switch (act) {
      case 'new': return openEditor(null, el.dataset.kind);
      case 'copylink': return navigator.clipboard.writeText(S.site).then(() => toast('Link copiado! Cole na bio do Instagram.')).catch(() => { $('#siteLink').select(); toast('Selecione e copie o link.'); });
      case 'ed-close': return closeEditor();
      case 'ed-save': return saveEditor();
      case 'ed-cond': S.ed.condition = el.dataset.v; $$('#condSeg button').forEach((b) => b.classList.toggle('on', b === el)); $('#batRow').hidden = el.dataset.v !== 'seminovo'; return;
      case 'ed-add-photo': return $('#fileIn').click();
      case 'ed-photo-x': S.ed.images.splice(Number(el.dataset.i), 1); return renderPhotos();
      case 'ed-photo-main': { const [im] = S.ed.images.splice(Number(el.dataset.i), 1); S.ed.images.unshift(im); return renderPhotos(); }
      case 'ed-del': return guard(async () => {
        const p = S.products.find((x) => x.id === S.ed.id);
        if (!confirm(`Excluir "${p.name}"? Isso não pode ser desfeito.`)) return;
        await api('/products/' + p.id, { method: 'DELETE' });
        S.products = S.products.filter((x) => x.id !== p.id);
        closeEditor();
        renderView();
        toast('Produto excluído.');
      })();
      case 'save-store': return saveStore();
      case 'soldmode': S.settings.soldoutMode = el.dataset.v; return $$('#soldSeg button').forEach((b) => b.classList.toggle('on', b === el));
      case 'pick': return $('#file-' + el.dataset.key).click();
      case 'unpick': S.settings[el.dataset.key] = null; S.imageUrls[el.dataset.key] = null; $('#prev-' + el.dataset.key).textContent = 'Sem imagem'; el.hidden = true; return toast('Removida. Toque em "Salvar alterações" para publicar.');
      case 'restore': return $('#restoreFile').click();
      case 'logout': return guard(async () => { await api('/logout', { method: 'POST' }); S.settings = null; renderLogin(); })();
    }
  });
  document.addEventListener('input', (ev) => {
    if (ev.target.id === 'pq') { S.q = ev.target.value; renderList(); }
  });
  document.addEventListener('change', (ev) => {
    const t = ev.target;
    if (t.id && t.id.startsWith('file-') && t.files[0]) { pickImage(t.id.slice(5), t.files[0]); t.value = ''; }
    if (t.matches?.('[data-h=closed]')) { const r = t.closest('.hours-row'); $$('[data-h=open],[data-h=close]', r).forEach((i) => { i.disabled = t.checked; }); }
    if (t.id === 'restoreFile' && t.files[0]) {
      const f = t.files[0];
      t.value = '';
      if (!confirm('Restaurar este backup? Tudo que está no site agora será substituído.')) return;
      guard(async () => { await api('/restore', { method: 'POST', raw: f, type: 'application/octet-stream' }); toast('Backup restaurado!'); await boot(); })();
    }
  });
  document.addEventListener('submit', (ev) => {
    if (ev.target.id === 'edForm') { ev.preventDefault(); return saveEditor(); } // Enter num campo salva em vez de recarregar
    if (ev.target.id !== 'pwForm') return;
    ev.preventDefault();
    guard(async () => {
      const f = ev.target.elements;
      if (f.next.value !== f.again.value) throw new Error('As senhas novas não são iguais.');
      await api('/password', { method: 'POST', body: { current: f.current.value, next: f.next.value } });
      ev.target.reset();
      toast('Senha alterada com sucesso.');
    })();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#modal')) closeEditor(); });

  boot();
})();
