/* Tractor Parts: the screens. Home, Sell, Parts, Bills, Customers, Stock in,
   Reports and Settings. Rules live in core.js; words in i18n.js. */
(function () {
  'use strict';
  const C = window.TPCore, FS = window.TractorFiles, ic = window.TPIcon, I18N = window.TPI18N;
  const $ = (s, r = document) => r.querySelector(s);
  const native = window.tpNative || null;
  const QS = new URLSearchParams(location.search);
  const DEMO = QS.has('demo');

  let S = C.emptyState(), db = null;
  const U = {
    tab: 'home', sellQ: '', sellCat: 'all', cart: [], cust: '', disc: '', paid: '', credit: false,
    partsQ: '', partsCat: 'all', partsFilter: 'all', billDay: C.dayKey(), billQ: '', custQ: '',
    rep: { kind: 'day', anchor: C.dayKey() }, rcv: null,
  };

  /* ---------- words, numbers, dates ---------- */
  const lang = () => S.settings.lang === 'en' ? 'en' : 'fa';
  const t = (k, v) => {
    const d = I18N[lang()], s = (d && d[k]) ?? I18N.en[k] ?? k;
    return v ? s.replace(/\{(\w+)\}/g, (_, x) => (v[x] ?? '')) : s;
  };
  const FA = '۰۱۲۳۴۵۶۷۸۹';
  const dg = s => (S.settings.digits === 'fa' ? String(s).replace(/\d/g, d => FA[d]).replace(/,/g, '٬').replace(/\.(?=[۰-۹])/g, '٫') : String(s));
  const n = (x, dec = 2) => dg((+x || 0).toLocaleString('en-US', { maximumFractionDigits: dec }));
  const money = x => `${n(x)} ${S.settings.currency || '؋'}`;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const name = p => (p ? (lang() === 'fa' ? p.fa || p.en : p.en || p.fa) : '');
  const other = p => (p ? (lang() === 'fa' ? p.en : p.fa) : '');
  const cal = () => S.settings.calendar;
  const fmtDay = (k, withWeek) => {
    const p = C.parts(k, cal());
    const w = withWeek ? C.WEEKDAYS[lang()][C.fromKey(k).getDay()] + ' ' : '';
    return w + (lang() === 'fa' ? `${dg(p.d)} ${C.monthName(p.m, cal(), 'fa')} ${dg(p.y)}` : `${p.d} ${C.monthName(p.m, cal(), 'en')} ${p.y}`);
  };
  const fmtTime = at => { const d = new Date(at); return dg(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`); };
  const today = () => C.dayKey();
  const bd = x => `<bdi>${x}</bdi>`;
  const catName = key => name(C.cat(S, key));
  const unitName = u => t('unit_' + (u || 'pc'));

  /* ---------- saving ---------- */
  async function commit(changes, msg) {
    if (!changes || !changes.length) return;
    C.apply(S, changes);
    try { if (db) await C.save(db, changes); } catch (e) { console.error(e); toast(t('save_fail'), true); }
    if (msg) toast(msg);
    render();
  }
  const setSettings = (patch, msg) => commit([{ store: 'settings', put: { ...S.settings, ...patch, shop: { ...S.settings.shop, ...(patch.shop || {}) } } }], msg);

  /* ---------- small UI pieces ---------- */
  let toastTimer = null;
  function toast(msg, bad) {
    const el = $('#toast'); el.textContent = msg; el.className = bad ? 'bad' : ''; el.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, bad ? 4200 : 2400);
  }
  function sheet(html, wide) {
    const el = $('#sheet');
    el.innerHTML = `<div class="sheet-back" data-act="closeSheet"></div><div class="sheet-box${wide ? ' wide' : ''}" role="dialog" aria-modal="true">${html}</div>`;
    el.hidden = false; document.body.classList.add('noscroll');
    const f = el.querySelector('[autofocus]'); if (f && matchMedia('(pointer:fine)').matches) setTimeout(() => f.focus(), 30);
  }
  function closeSheet() { const el = $('#sheet'); el.hidden = true; el.innerHTML = ''; document.body.classList.remove('noscroll'); }
  const sheetHead = (title, sub) => `<div class="sh-head"><div><h2>${title}</h2>${sub ? `<p class="sub">${sub}</p>` : ''}</div><button class="icon-btn" data-act="closeSheet" aria-label="${t('close')}">${ic('x')}</button></div>`;
  const field = (id, label, value, o = {}) => `<label class="fld${o.wide ? ' wide' : ''}"><span>${label}${o.req ? ' <b class="req">*</b>' : ''}</span>${o.hint ? `<small>${o.hint}</small>` : ''}<input id="${id}" value="${esc(value ?? '')}" ${o.num ? 'inputmode="decimal" dir="ltr"' : ''} ${o.ltr ? 'dir="ltr"' : ''} ${o.auto ? 'autofocus' : ''} placeholder="${esc(o.ph || '')}" autocomplete="off"></label>`;
  const val = id => { const e = document.getElementById(id); return e ? e.value.trim() : ''; };
  const badge = p => { const st = C.stockState(p); return `<span class="stock ${st}">${n(p.stock, 0)}<small>${st === 'out' ? t('out_of_stock') : st === 'low' ? t('low') : t('in_stock')}</small></span>`; };
  const catIcon = key => `<span class="cat-ic">${ic(C.cat(S, key).icon)}</span>`;
  const empty = (icon, text, btn) => `<div class="empty">${ic(icon)}<p>${text}</p>${btn || ''}</div>`;
  const plate = (label, value, cls) => `<div class="plate ${cls || ''}"><span>${label}</span><b>${value}</b></div>`;
  const confirmBox = (title, text, act, id, btnLabel, danger) => sheet(`${sheetHead(title)}<p class="lead">${text}</p><div class="sh-foot"><button class="btn" data-act="closeSheet">${t('cancel')}</button><button class="btn ${danger ? 'danger' : 'go'}" data-act="${act}" data-id="${esc(id || '')}">${btnLabel}</button></div>`);

  /* ---------- navigation ---------- */
  const NAV = [
    ['home', 'home', 'nav_home'], ['sell', 'cart', 'nav_sell'], ['parts', 'parts', 'nav_parts'], ['bills', 'receipt', 'nav_bills'],
    ['customers', 'users', 'nav_customers'], ['stockin', 'truck', 'nav_stockin'], ['reports', 'chart', 'nav_reports'], ['settings', 'gear', 'nav_settings'],
  ];
  const MOBILE_NAV = ['home', 'sell', 'parts', 'bills'];
  function renderNav() {
    const low = C.lowParts(S).length;
    $('#nav').innerHTML = NAV.map(([id, icon, k]) => `<button class="nav-btn${U.tab === id ? ' on' : ''}" data-act="tab" data-id="${id}">${ic(icon)}<span>${t(k)}</span>${id === 'parts' && low ? `<i class="dot">${n(low, 0)}</i>` : ''}</button>`).join('');
    const moreOn = !MOBILE_NAV.includes(U.tab);
    $('#tabbar').innerHTML = NAV.filter(x => MOBILE_NAV.includes(x[0])).map(([id, icon, k]) => `<button class="${U.tab === id ? 'on' : ''}" data-act="tab" data-id="${id}">${ic(icon)}<span>${t(k)}</span>${id === 'parts' && low ? '<i class="dot"></i>' : ''}</button>`).join('')
      + `<button class="${moreOn ? 'on' : ''}" data-act="more">${ic('more')}<span>${t('nav_more')}</span></button>`;
    $('#shopname').textContent = lang() === 'fa' ? S.settings.shop.fa || S.settings.shop.name : S.settings.shop.name || S.settings.shop.fa;
    $('#shopname-m').textContent = $('#shopname').textContent;
    for (const b of document.querySelectorAll('[data-act="lang"]')) b.textContent = lang() === 'fa' ? 'EN' : 'دری';
    for (const b of document.querySelectorAll('[data-act="theme"]')) b.innerHTML = ic(S.settings.theme === 'light' ? 'moon' : 'sun');
  }
  function render() {
    document.documentElement.lang = lang() === 'fa' ? 'fa' : 'en';
    document.documentElement.dir = lang() === 'fa' ? 'rtl' : 'ltr';
    document.documentElement.dataset.theme = S.settings.theme === 'light' ? 'light' : 'dark';
    if (!S.settings.setupDone) { $('#main').innerHTML = pageSetup(); $('#cartbar').hidden = true; document.body.classList.add('setup'); return; }
    document.body.classList.remove('setup');
    renderNav();
    const page = { home: pageHome, sell: pageSell, parts: pageParts, bills: pageBills, customers: pageCustomers, stockin: pageStockIn, reports: pageReports, settings: pageSettings }[U.tab] || pageHome;
    const keepFocus = document.activeElement && document.activeElement.id && $('#main').contains(document.activeElement) ? { id: document.activeElement.id, s: document.activeElement.selectionStart } : null;
    $('#main').innerHTML = page();
    if (keepFocus) { const e = document.getElementById(keepFocus.id); if (e) { e.focus(); try { e.setSelectionRange(keepFocus.s, keepFocus.s); } catch (_) { /* ignore */ } } }
    renderCartBar();
  }
  const head = (title, sub, actions) => `<div class="head"><div class="head-t"><h1>${title}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div>${actions ? `<div class="actions">${actions}</div>` : ''}</div>`;

  /* ---------- first launch ---------- */
  function pageSetup() {
    const s = S.settings;
    return `<div class="setup-box">
      <div class="setup-logo"><img src="icons/icon.svg" alt=""></div>
      <h1>${t('welcome')}</h1><p class="sub">${t('welcome_sub')}</p>
      <h3 class="step"><i>1</i>${t('setup_lang')}</h3>
      <div class="seg big"><button class="${s.lang === 'fa' ? 'on' : ''}" data-act="setLang" data-id="fa">دری</button><button class="${s.lang === 'en' ? 'on' : ''}" data-act="setLang" data-id="en">English</button></div>
      <h3 class="step"><i>2</i>${t('setup_shop')}</h3>
      <div class="grid2">${field('su-fa', t('shop_fa'), s.shop.fa)}${field('su-en', t('shop_en'), s.shop.name, { ltr: true })}${field('su-ph', t('phone'), s.shop.phone, { num: true })}</div>
      <h3 class="step"><i>3</i>${t('setup_start')}</h3>
      <div class="choice">
        <button class="choice-btn" data-act="finishSetup" data-id="examples">${ic('parts')}<b>${t('setup_examples')}</b><small>${t('setup_examples_sub')}</small></button>
        <button class="choice-btn" data-act="finishSetup" data-id="empty">${ic('plus')}<b>${t('setup_empty')}</b><small>${t('setup_empty_sub')}</small></button>
      </div>
    </div>`;
  }

  /* ---------- home ---------- */
  function pageHome() {
    const r = C.report(S, [today()]);
    const low = C.lowParts(S).sort((a, b) => (+a.stock || 0) - (+b.stock || 0));
    const owed = C.sum(C.debtors(S), d => d.owes);
    const last = S.sales.filter(s => s.day === today()).slice(-5).reverse();
    const tile = (act, id, icon, title, sub, cls) => `<button class="tile ${cls || ''}" data-act="${act}" data-id="${id || ''}"><span class="tile-ic">${ic(icon)}</span><b>${title}</b><small>${sub}</small></button>`;
    return `${head(t('hello'), fmtDay(today(), true))}
    <div class="tiles">
      ${tile('tab', 'sell', 'cart', t('tile_sell'), t('tile_sell_sub'), 'hi')}
      ${tile('findPart', '', 'search', t('tile_find'), t('tile_find_sub'))}
      ${tile('newPart', '', 'plus', t('tile_add'), t('tile_add_sub'))}
      ${tile('receive', '', 'truck', t('tile_receive'), t('tile_receive_sub'))}
      ${tile('takePayment', '', 'money', t('tile_pay'), t('tile_pay_sub'))}
      ${tile('tab', 'reports', 'chart', t('tile_reports'), t('tile_reports_sub'))}
    </div>
    <div class="plates">
      ${plate(t('today_sales'), money(r.net))}${plate(t('today_profit'), money(r.profit), 'good')}
      ${plate(t('today_bills'), n(r.count, 0))}${plate(t('customers_owe'), money(owed), owed > 0 ? 'warn' : '')}
    </div>
    <div class="cols">
      <section class="panel"><div class="panel-h"><h3>${ic('warn')}${t('low_stock')}</h3>${low.length ? `<button class="btn sm" data-act="lowList">${t('see_all')} (${n(low.length, 0)})</button>` : ''}</div>
        ${low.length ? `<div class="rows">${low.slice(0, 6).map(partRow).join('')}</div>` : empty('check', t('all_stock_ok'))}</section>
      <section class="panel"><div class="panel-h"><h3>${ic('receipt')}${t('last_bills')}</h3><button class="btn sm" data-act="tab" data-id="bills">${t('see_all')}</button></div>
        ${last.length ? `<div class="rows">${last.map(billRow).join('')}</div>` : empty('receipt', t('no_sales_today'), `<button class="btn go" data-act="tab" data-id="sell">${ic('cart')}${t('tile_sell')}</button>`)}</section>
    </div>`;
  }

  /* ---------- part rows and search ---------- */
  function partRow(p) {
    const sub = [p.partNo, p.brand, p.fits].filter(Boolean).map(esc).join(' · ');
    return `<button class="row-btn part-row" data-act="openPart" data-id="${p.id}">${catIcon(p.cat)}
      <span class="r-main"><b>${esc(name(p))}</b><small>${sub || esc(other(p))}</small></span>
      ${p.shelf ? `<span class="shelf" title="${t('shelf')}">${ic('shelf')}${esc(p.shelf)}</span>` : ''}
      <span class="r-price">${money(p.price)}</span>${badge(p)}</button>`;
  }
  function catChips(cur, act, counts) {
    const used = S.cats.filter(c => counts[c.key]);
    return `<div class="chips" role="tablist"><button class="chip${cur === 'all' ? ' on' : ''}" data-act="${act}" data-id="all">${ic('list')}${t('all')}<i>${n(C.sum(Object.values(counts), x => x), 0)}</i></button>${used.map(c => `<button class="chip${cur === c.key ? ' on' : ''}" data-act="${act}" data-id="${c.key}">${ic(c.icon)}${esc(name(c))}<i>${n(counts[c.key], 0)}</i></button>`).join('')}</div>`;
  }
  const countBy = parts => { const o = {}; for (const p of parts) o[p.cat] = (o[p.cat] || 0) + 1; return o; };
  const searchBox = (id, value, ph) => `<div class="search">${ic('search')}<input id="${id}" data-in="${id}" value="${esc(value)}" placeholder="${esc(ph)}" autocomplete="off" type="search">${value ? `<button class="icon-btn" data-act="clearSearch" data-id="${id}" aria-label="${t('clear')}">${ic('x')}</button>` : ''}</div>`;

  /* ---------- parts ---------- */
  function pageParts() {
    let list = C.search(S.parts, U.partsQ, 'all');
    const counts = countBy(list);
    if (U.partsCat !== 'all') list = list.filter(p => p.cat === U.partsCat);
    if (U.partsFilter !== 'all') list = list.filter(p => (U.partsFilter === 'out' ? C.stockState(p) === 'out' : C.stockState(p) !== 'ok'));
    list.sort((a, b) => C.cat(S, a.cat).ord - C.cat(S, b.cat).ord || name(a).localeCompare(name(b)));
    const lowN = C.lowParts(S).length, outN = S.parts.filter(p => C.stockState(p) === 'out').length;
    return `${head(t('nav_parts'), t('parts_sub', { n: bd(n(S.parts.length, 0)), v: bd(money(C.stockValue(S))) }), `<button class="btn go" data-act="newPart">${ic('plus')}${t('add_part')}</button>`)}
      ${searchBox('parts-q', U.partsQ, t('search_ph'))}
      <div class="seg"><button class="${U.partsFilter === 'all' ? 'on' : ''}" data-act="partsFilter" data-id="all">${t('all')}</button><button class="${U.partsFilter === 'low' ? 'on' : ''}" data-act="partsFilter" data-id="low">${ic('warn')}${t('low_and_out')} (${n(lowN, 0)})</button><button class="${U.partsFilter === 'out' ? 'on' : ''}" data-act="partsFilter" data-id="out">${t('out_of_stock')} (${n(outN, 0)})</button></div>
      ${catChips(U.partsCat, 'partsCat', counts)}
      ${list.length ? `<div class="rows">${list.slice(0, 400).map(partRow).join('')}</div>${list.length > 400 ? `<p class="muted center">${t('more_results', { n: n(list.length - 400, 0) })}</p>` : ''}`
        : S.parts.length ? empty('search', t('nothing_found')) : empty('parts', t('no_parts_yet'), `<button class="btn go" data-act="newPart">${ic('plus')}${t('add_part')}</button>`)}`;
  }
  function openPart(id) {
    const p = C.byId(S.parts, id); if (!p) return;
    const margin = +p.price > 0 && +p.cost > 0 ? Math.round((p.price - p.cost) / p.price * 100) : null;
    const log = S.stockLog.filter(l => l.part === id).sort((a, b) => b.at - a.at).slice(0, 12);
    const info = (icon, label, v) => (v ? `<div class="info">${ic(icon)}<span>${label}</span><b>${v}</b></div>` : '');
    sheet(`${sheetHead(esc(name(p)), esc(other(p)))}
      <div class="part-top">${catIcon(p.cat)}<div class="stock-big ${C.stockState(p)}"><b>${n(p.stock, 0)}</b><span>${unitName(p.unit)} · ${C.stockState(p) === 'out' ? t('out_of_stock') : C.stockState(p) === 'low' ? t('low_stock_min', { m: n(p.min, 0) }) : t('in_stock')}</span></div>
        <div class="price-big"><span>${t('sell_price')}</span><b>${money(p.price)}</b></div></div>
      <div class="stock-acts">
        <button class="btn go big" data-act="sellThis" data-id="${p.id}">${ic('cart')}${t('sell_this')}</button>
        <button class="btn big" data-act="adjust" data-id="${p.id}" data-kind="add">${ic('in')}${t('stock_add')}</button>
        <button class="btn big" data-act="adjust" data-id="${p.id}" data-kind="remove">${ic('out')}${t('stock_remove')}</button>
        <button class="btn big" data-act="adjust" data-id="${p.id}" data-kind="count">${ic('count')}${t('stock_count')}</button>
      </div>
      <div class="infos">
        ${info('tag', t('part_no'), esc(p.partNo))}${info('tag', t('oem_no'), esc(p.oem))}${info('gear', t('category'), esc(catName(p.cat)))}
        ${info('box', t('brand'), esc(p.brand))}${info('truck', t('fits'), esc(p.fits))}${info('shelf', t('shelf'), esc(p.shelf))}
        ${info('money', t('buy_price'), +p.cost ? money(p.cost) : '')}${info('chart', t('margin'), margin != null ? dg(margin) + (lang() === 'fa' ? '٪' : '%') : '')}
        ${info('warn', t('min_stock'), n(p.min, 0))}${info('edit', t('note'), esc(p.note))}
      </div>
      ${log.length ? `<h3 class="mini">${t('stock_history')}</h3><div class="log">${log.map(l => `<div><span>${fmtDay(l.day)} ${fmtTime(l.at)}</span><span>${t('log_' + l.kind)} ${esc(l.note)}</span><b class="${l.qty > 0 ? 'pos' : 'neg'}">${l.qty > 0 ? '+' : '−'}${n(Math.abs(l.qty), 0)}</b></div>`).join('')}</div>` : ''}
      <div class="sh-foot"><button class="btn danger ghost" data-act="askDeletePart" data-id="${p.id}">${ic('trash')}${t('delete')}</button><button class="btn" data-act="editPart" data-id="${p.id}">${ic('edit')}${t('edit')}</button></div>`, true);
  }
  const UNITS = ['pc', 'set', 'pair', 'box', 'can', 'l', 'kg', 'm'];
  function editPart(id, preset) {
    const p = id ? C.byId(S.parts, id) : { cat: preset && preset.cat && preset.cat !== 'all' ? preset.cat : 'engine', unit: 'pc', min: S.settings.defaultMin, stock: 0, ...(preset || {}) };
    sheet(`${sheetHead(id ? t('edit_part') : t('add_part'), t('part_form_hint'))}
      <div class="form">
        <h3 class="mini">${t('what_is_it')}</h3>
        <div class="grid2">${field('pf-fa', t('name_fa'), p.fa, { auto: true, ph: 'فلتر روغن' })}${field('pf-en', t('name_en'), p.en, { ltr: true, ph: 'Oil filter' })}</div>
        <label class="fld wide"><span>${t('category')}</span><div class="cat-pick" id="pf-cat" data-val="${p.cat}">${S.cats.map(c => `<button type="button" class="${p.cat === c.key ? 'on' : ''}" data-act="pickCat" data-id="${c.key}">${ic(c.icon)}<span>${esc(name(c))}</span></button>`).join('')}</div></label>
        <h3 class="mini">${t('numbers_fit')}</h3>
        <div class="grid2">${field('pf-no', t('part_no'), p.partNo, { ltr: true, hint: t('part_no_hint') })}${field('pf-oem', t('oem_no'), p.oem, { ltr: true, hint: t('oem_hint') })}
        ${field('pf-brand', t('brand'), p.brand, { ph: 'Perkins, SKF, Bosch…' })}${field('pf-fits', t('fits'), p.fits, { hint: t('fits_hint'), ph: 'MF 285, MTZ-80' })}</div>
        <h3 class="mini">${t('price_stock')}</h3>
        <div class="grid3">${field('pf-cost', t('buy_price'), p.cost, { num: true, hint: t('buy_hint') })}${field('pf-price', t('sell_price'), p.price, { num: true, req: true })}
        <label class="fld"><span>${t('unit')}</span><select id="pf-unit">${UNITS.map(u => `<option value="${u}" ${p.unit === u ? 'selected' : ''}>${unitName(u)}</option>`).join('')}</select></label>
        ${id ? '' : field('pf-stock', t('stock_now'), p.stock, { num: true })}${field('pf-min', t('min_stock'), p.min, { num: true, hint: t('min_hint') })}${field('pf-shelf', t('shelf'), p.shelf, { hint: t('shelf_hint'), ph: 'A1' })}</div>
        ${field('pf-note', t('note'), p.note, { wide: true })}
      </div>
      <div class="sh-foot"><button class="btn" data-act="${id ? 'openPart' : 'closeSheet'}" data-id="${id || ''}">${t('cancel')}</button><button class="btn go big" data-act="savePart" data-id="${id || ''}">${ic('save')}${t('save')}</button></div>`, true);
  }
  function savePart(id) {
    const fa = val('pf-fa'), en = val('pf-en');
    if (!fa && !en) { toast(t('need_name'), true); document.getElementById('pf-fa').focus(); return; }
    const price = C.num(val('pf-price'));
    if (!(price > 0)) { toast(t('need_price'), true); document.getElementById('pf-price').focus(); return; }
    const old = id ? C.byId(S.parts, id) : null;
    const p = { ...(old || { id: C.uid('p'), created: Date.now(), stock: 0 }), fa, en, cat: $('#pf-cat').dataset.val, partNo: val('pf-no'), oem: val('pf-oem'), brand: val('pf-brand'), fits: val('pf-fits'),
      cost: C.num(val('pf-cost')), price, unit: $('#pf-unit').value, min: Math.max(0, Math.floor(C.num(val('pf-min')))), shelf: val('pf-shelf'), note: val('pf-note') };
    delete p.example;
    const changes = [{ store: 'parts', put: p }];
    if (!old) { const q = Math.max(0, Math.floor(C.num(val('pf-stock')))); p.stock = q; if (q) changes.push({ store: 'stockLog', put: { id: C.uid('l'), at: Date.now(), day: today(), part: p.id, kind: 'in', qty: q, note: t('log_first') } }); }
    const dup = p.partNo && S.parts.find(x => x.id !== p.id && x.partNo && C.ascii(x.partNo).toLowerCase() === C.ascii(p.partNo).toLowerCase());
    commit(changes, dup ? t('dup_no', { name: name(dup) }) : t('saved')).then(() => openPart(p.id));
  }
  function adjustSheet(id, kind) {
    const p = C.byId(S.parts, id); if (!p) return;
    sheet(`${sheetHead(t('stock_' + kind), esc(name(p)))}
      <p class="lead">${t('adjust_' + kind + '_hint', { n: n(p.stock, 0), u: unitName(p.unit) })}</p>
      <div class="stepper big"><button class="btn" data-act="step" data-id="adj-q" data-d="-1">${ic('minus')}</button><input id="adj-q" inputmode="numeric" dir="ltr" value="${kind === 'count' ? n(p.stock, 0) : '1'}" autofocus><button class="btn" data-act="step" data-id="adj-q" data-d="1">${ic('plus')}</button></div>
      ${field('adj-note', t('why'), '', { wide: true, ph: kind === 'remove' ? t('why_remove_ph') : '' })}
      <div class="sh-foot"><button class="btn" data-act="openPart" data-id="${id}">${t('cancel')}</button><button class="btn go big" data-act="doAdjust" data-id="${id}" data-kind="${kind}">${ic('check')}${t('save')}</button></div>`);
  }

  /* ---------- sell ---------- */
  function pageSell() {
    const all = C.search(S.parts, U.sellQ, 'all');
    const counts = countBy(all);
    const list = (U.sellCat === 'all' ? all : all.filter(p => p.cat === U.sellCat)).sort((a, b) => name(a).localeCompare(name(b))).slice(0, 200);
    const inCart = id => C.sum(U.cart.filter(c => c.id === id), c => c.qty);
    const results = list.length ? `<div class="rows">${list.map(p => {
      const q = inCart(p.id);
      return `<div class="sell-row${C.stockState(p) === 'out' ? ' dim' : ''}">${catIcon(p.cat)}<button class="r-main plain" data-act="openPart" data-id="${p.id}"><b>${esc(name(p))}</b><small>${[p.partNo, p.fits].filter(Boolean).map(esc).join(' · ') || esc(other(p))}</small></button>
        ${badge(p)}<span class="r-price">${money(p.price)}</span><button class="add-btn${q ? ' has' : ''}" data-act="addCart" data-id="${p.id}" aria-label="${t('add')}">${q ? `<i>${n(q, 0)}</i>` : ''}${ic('plus')}</button></div>`;
    }).join('')}</div>` : S.parts.length ? empty('search', t('nothing_found'), `<button class="btn" data-act="newPartFromSearch">${ic('plus')}${t('add_as_new')}</button>`) : empty('parts', t('no_parts_yet'), `<button class="btn go" data-act="newPart">${ic('plus')}${t('add_part')}</button>`);
    return `${head(t('nav_sell'), t('sell_sub'))}
      <div class="sell">
        <div class="sell-left">${searchBox('sell-q', U.sellQ, t('search_ph'))}${catChips(U.sellCat, 'sellCat', counts)}${results}</div>
        <aside class="sell-right panel" id="cart-panel">${cartHTML()}</aside>
      </div>`;
  }
  function cartHTML() {
    if (!U.cart.length) return `<div class="panel-h"><h3>${ic('receipt')}${t('bill')}</h3></div>${empty('cart', t('cart_empty'))}`;
    let pr; try { pr = C.price(S, { cart: U.cart, discount: U.disc }); } catch (_) { U.cart = U.cart.filter(c => C.byId(S.parts, c.id)); return cartHTML(); }
    const short = C.shortages(S, U.cart);
    const cust = U.cust ? C.byId(S.customers, U.cust) : null;
    const paid = U.credit ? (U.paid === '' ? 0 : C.clamp(C.num(U.paid), 0, pr.total)) : pr.total;
    return `<div class="panel-h"><h3>${ic('receipt')}${t('bill')} <small>${n(C.sum(U.cart, c => c.qty), 0)} ${t('pieces')}</small></h3><button class="btn sm ghost" data-act="clearCart">${ic('trash')}${t('clear')}</button></div>
      <div class="cart">${pr.lines.map((l, i) => `<div class="cart-line"><div class="cl-top"><b>${esc(lang() === 'fa' ? l.fa || l.en : l.en || l.fa)}</b><button class="icon-btn sm" data-act="rmCart" data-i="${i}" aria-label="${t('delete')}">${ic('x')}</button></div>
        <div class="cl-bot"><div class="stepper"><button data-act="qty" data-i="${i}" data-d="-1" aria-label="−">${ic('minus')}</button><b>${n(l.qty, 0)}</b><button data-act="qty" data-i="${i}" data-d="1" aria-label="+">${ic('plus')}</button></div>
        <span class="muted">×</span><button class="price-edit" data-act="linePrice" data-i="${i}" title="${t('change_price')}">${money(l.price)}${ic('edit')}</button><b class="cl-sum">${money(l.qty * l.price)}</b></div></div>`).join('')}</div>
      ${short.length ? `<div class="alert">${ic('warn')}<span>${t('short_warn')}: ${short.map(s => `${esc(name(s.part))} (${n(s.have, 0)})`).join('، ')}</span></div>` : ''}
      <button class="cust-pick${cust ? ' set' : ''}" data-act="pickCustomer">${ic('users')}<span>${cust ? `<b>${esc(cust.name)}</b><small>${esc(cust.phone || '')}</small>` : t('choose_customer')}</span>${cust ? `<i data-act="noCustomer" aria-label="${t('clear')}">${ic('x')}</i>` : ic('next', 'flip')}</button>
      <div class="totals">
        <div><span>${t('subtotal')}</span><b>${money(pr.sub)}</b></div>
        <label class="disc"><span>${t('discount')}</span><input id="disc" data-in="disc" inputmode="decimal" dir="ltr" value="${esc(U.disc)}" placeholder="0"></label>
        <div class="grand"><span>${t('total')}</span><b>${money(pr.total)}</b></div>
      </div>
      <div class="seg pay"><button class="${U.credit ? '' : 'on'}" data-act="payMode" data-id="cash">${ic('money')}${t('pay_cash')}</button><button class="${U.credit ? 'on' : ''}" data-act="payMode" data-id="credit">${ic('users')}${t('pay_credit')}</button></div>
      ${U.credit ? `<label class="fld"><span>${t('paid_now')}</span><small>${t('paid_now_hint')}</small><input id="paid" data-in="paid" inputmode="decimal" dir="ltr" value="${esc(U.paid)}" placeholder="0"></label>
        <div class="owe-line">${t('goes_on_account')}: <b>${money(pr.total - paid)}</b></div>` : ''}
      <button class="btn go huge" data-act="finishSale">${ic('check')}${t('finish_sale')} · ${money(pr.total)}</button>`;
  }
  function renderCartBar() {
    const bar = $('#cartbar');
    const show = U.cart.length && (U.tab === 'sell') && matchMedia('(max-width: 899px)').matches;
    bar.hidden = !show;
    if (show) { let tot = 0; try { tot = C.price(S, { cart: U.cart, discount: U.disc }).total; } catch (_) { /* ignore */ } bar.innerHTML = `<button data-act="openCart">${ic('receipt')}<span>${t('bill')} · ${n(C.sum(U.cart, c => c.qty), 0)} ${t('pieces')}</span><b>${money(tot)}</b>${ic('next', 'flip')}</button>`; }
  }
  const refreshCart = () => {
    const cp = $('#cart-panel'); if (cp) cp.innerHTML = cartHTML();
    const cs = $('#cart-sheet'); if (cs) cs.innerHTML = cartHTML();
    if (U.tab === 'sell') { const f = document.activeElement && document.activeElement.id; if (f === 'sell-q') { /* keep typing */ } }
    renderCartBar();
  };
  function addToCart(id, qty = 1) {
    const p = C.byId(S.parts, id); if (!p) return;
    const c = U.cart.find(x => x.id === id);
    if (c) c.qty += qty; else U.cart.push({ id, qty, price: null });
    if ((+p.stock || 0) < C.sum(U.cart.filter(x => x.id === id), x => x.qty)) toast(t('not_enough', { name: name(p), n: n(p.stock, 0) }), true);
    else if (navigator.vibrate) navigator.vibrate(15);
  }
  function invoiceHTML(s) {
    const sh = S.settings.shop, cust = s.customer ? C.byId(S.customers, s.customer) : null;
    const rtl = lang() === 'fa';
    const ret = s.returned > 0 ? `<tr class="neg"><td colspan="3">${t('returned')}</td><td>−${n(s.returned)}</td></tr>` : '';
    return `<div class="inv" dir="${rtl ? 'rtl' : 'ltr'}">
      <div class="inv-h"><b>${esc(sh.fa || sh.name)}</b>${sh.fa && sh.name ? `<span>${esc(sh.name)}</span>` : ''}${sh.phone ? `<span>${dg(esc(sh.phone))}</span>` : ''}${sh.address ? `<span>${esc(sh.address)}</span>` : ''}</div>
      <div class="inv-m"><span>${t('bill_no')} <b>${bd(dg(s.no))}</b></span><span>${bd(fmtDay(s.day))} · ${bd(fmtTime(s.at))}</span></div>
      ${cust ? `<div class="inv-m"><span>${t('customer')}: <b>${esc(cust.name)}</b></span>${cust.phone ? `<span>${dg(esc(cust.phone))}</span>` : ''}</div>` : ''}
      ${s.status === 'void' ? `<div class="inv-void">${t('cancelled')}</div>` : ''}
      <table><thead><tr><th>${t('part')}</th><th>${t('qty')}</th><th>${t('price')}</th><th>${t('amount')}</th></tr></thead><tbody>
      ${s.items.map(l => `<tr><td>${esc(rtl ? l.fa || l.en : l.en || l.fa)}${l.partNo ? `<small>${esc(l.partNo)}</small>` : ''}</td><td>${n(l.qty, 0)}</td><td>${n(l.price)}</td><td>${n(l.qty * l.price)}</td></tr>`).join('')}
      </tbody><tfoot>
      ${s.discount ? `<tr><td colspan="3">${t('subtotal')}</td><td>${n(s.sub)}</td></tr><tr><td colspan="3">${t('discount')}</td><td>−${n(s.discount)}</td></tr>` : ''}
      <tr class="big"><td colspan="3">${t('total')} (${esc(S.settings.currency)})</td><td>${n(s.total)}</td></tr>${ret}
      <tr><td colspan="3">${t('paid')}</td><td>${n(s.paid)}</td></tr>
      ${s.credit > 0 ? `<tr class="big"><td colspan="3">${t('on_account')}</td><td>${n(s.credit)}</td></tr>` : ''}
      </tfoot></table>
      ${sh.footer ? `<div class="inv-f">${esc(sh.footer)}</div>` : ''}</div>`;
  }
  function invoiceText(s) {
    const L = [S.settings.shop.fa || S.settings.shop.name, `${t('bill_no')} ${s.no} · ${fmtDay(s.day)} ${fmtTime(s.at)}`, '----------------'];
    for (const l of s.items) L.push(`${lang() === 'fa' ? l.fa || l.en : l.en || l.fa}${l.partNo ? ' [' + l.partNo + ']' : ''}\n  ${n(l.qty, 0)} × ${n(l.price)} = ${n(l.qty * l.price)}`);
    L.push('----------------');
    if (s.discount) L.push(`${t('discount')}: −${n(s.discount)}`);
    L.push(`${t('total')}: ${money(s.total)}`);
    if (s.credit > 0) L.push(`${t('on_account')}: ${money(s.credit)}`);
    if (S.settings.shop.phone) L.push(S.settings.shop.phone);
    return L.join('\n');
  }
  function showBill(id, justSold) {
    const s = C.byId(S.sales, id); if (!s) return;
    const canReturn = s.status !== 'void';
    sheet(`${sheetHead(justSold ? `${ic('check', 'ok')} ${t('sale_done')}` : `${t('bill_no')} ${dg(s.no)}`, justSold ? `${t('bill_no')} ${bd(dg(s.no))} · ${bd(money(s.total))}` : fmtDay(s.day, true))}
      <div class="inv-wrap">${invoiceHTML(s)}</div>
      <div class="sh-foot wrap">
        ${canReturn && !justSold ? `<button class="btn danger ghost" data-act="askVoid" data-id="${s.id}">${ic('x')}${t('cancel_bill')}</button><button class="btn" data-act="returnSheet" data-id="${s.id}">${ic('undo')}${t('return_items')}</button>` : ''}
        <button class="btn" data-act="shareBill" data-id="${s.id}">${ic('share')}${t('share')}</button>
        <button class="btn ${justSold ? '' : 'go'}" data-act="printBill" data-id="${s.id}">${ic('print')}${t('print')}</button>
        ${justSold ? `<button class="btn go big" data-act="newSale">${ic('plus')}${t('new_sale')}</button>` : ''}
      </div>`, true);
  }

  /* ---------- customers ---------- */
  function customerPicker() {
    const q = C.ascii(U.custQ).toLowerCase();
    const list = S.customers.filter(c => !q || C.ascii([c.name, c.phone, c.village, c.tractor].join(' ')).toLowerCase().includes(q)).sort((a, b) => a.name.localeCompare(b.name)).slice(0, 60);
    sheet(`${sheetHead(t('choose_customer'))}
      ${searchBox('cust-pick-q', U.custQ, t('customer_search_ph'))}
      <button class="btn go wide" data-act="newCustomer" data-id="pick">${ic('plus')}${t('add_customer')}</button>
      <div class="rows" id="cust-pick-list">${list.map(c => { const o = C.customerSummary(S, c.id).owes; return `<button class="row-btn" data-act="setCustomer" data-id="${c.id}"><span class="avatar">${esc((c.name || '?').slice(0, 1))}</span><span class="r-main"><b>${esc(c.name)}</b><small>${[c.phone, c.village, c.tractor].filter(Boolean).map(esc).join(' · ')}</small></span>${o > 0 ? `<span class="owe">${money(o)}</span>` : ''}</button>`; }).join('') || empty('users', t('no_customers'))}</div>`);
  }
  function pageCustomers() {
    const q = C.ascii(U.custQ).toLowerCase();
    const rows = S.customers.filter(c => !q || C.ascii([c.name, c.phone, c.village, c.tractor].join(' ')).toLowerCase().includes(q))
      .map(c => ({ c, owes: C.customerSummary(S, c.id).owes })).sort((a, b) => b.owes - a.owes || a.c.name.localeCompare(b.c.name));
    const total = C.sum(rows, r => Math.max(0, r.owes));
    return `${head(t('nav_customers'), t('customers_sub', { n: bd(n(S.customers.length, 0)), v: bd(money(total)) }), `<button class="btn go" data-act="newCustomer">${ic('plus')}${t('add_customer')}</button>`)}
      ${searchBox('cust-q', U.custQ, t('customer_search_ph'))}
      ${rows.length ? `<div class="rows">${rows.map(({ c, owes }) => `<button class="row-btn" data-act="openCustomer" data-id="${c.id}"><span class="avatar">${esc((c.name || '?').slice(0, 1))}</span><span class="r-main"><b>${esc(c.name)}</b><small>${[c.phone && dg(c.phone), c.village, c.tractor].filter(Boolean).map(esc).join(' · ')}</small></span>${owes > 0.004 ? `<span class="owe">${t('owes')} ${money(owes)}</span>` : `<span class="paid-up">${ic('check')}${t('paid_up')}</span>`}</button>`).join('')}</div>`
        : empty('users', t('no_customers'), `<button class="btn go" data-act="newCustomer">${ic('plus')}${t('add_customer')}</button>`)}`;
  }
  function editCustomer(id, from) {
    const c = id ? C.byId(S.customers, id) : {};
    sheet(`${sheetHead(id ? t('edit_customer') : t('add_customer'))}<div class="form"><div class="grid2">
      ${field('cf-name', t('cust_name'), c.name, { auto: true, req: true })}${field('cf-phone', t('phone'), c.phone, { num: true })}
      ${field('cf-village', t('village'), c.village)}${field('cf-tractor', t('their_tractor'), c.tractor, { ph: 'MF 285' })}
      ${id ? '' : field('cf-debt', t('old_debt'), '', { num: true, hint: t('old_debt_hint') })}${field('cf-note', t('note'), c.note)}</div></div>
      <div class="sh-foot"><button class="btn" data-act="closeSheet">${t('cancel')}</button><button class="btn go big" data-act="saveCustomer" data-id="${id || ''}" data-from="${from || ''}">${ic('save')}${t('save')}</button></div>`);
  }
  function openCustomer(id) {
    const c = C.byId(S.customers, id); if (!c) return;
    const sm = C.customerSummary(S, id);
    const row = r => `<div class="led"><span>${fmtDay(C.dayKey(r.at || Date.now()))}</span><span>${r.kind === 'sale' ? `${t('led_sale')} <button class="link" data-act="showBill" data-id="${r.ref.id}">#${dg(r.ref.no)}</button>` : t('led_' + r.kind)}${r.ref && r.ref.note ? ' · ' + esc(r.ref.note) : ''}</span><b class="${r.amount > 0 ? 'neg' : 'pos'}">${r.amount > 0 ? '+' : '−'}${n(Math.abs(r.amount))}</b><small>${n(r.balance)}</small></div>`;
    sheet(`${sheetHead(esc(c.name), [c.phone && dg(c.phone), c.village, c.tractor].filter(Boolean).map(esc).join(' · '))}
      <div class="plates">${plate(t('owes_now'), money(sm.owes), sm.owes > 0 ? 'warn' : 'good')}${plate(t('bought_total'), money(sm.bought))}${plate(t('bills'), n(sm.visits, 0))}</div>
      <div class="stock-acts">${sm.owes > 0 ? `<button class="btn go big" data-act="takePayment" data-id="${c.id}">${ic('money')}${t('take_payment')}</button>` : ''}
        ${c.phone ? `<a class="btn big" href="tel:${esc(C.ascii(c.phone))}">${ic('phone')}${t('call')}</a>` : ''}
        <button class="btn big" data-act="printStatement" data-id="${c.id}">${ic('print')}${t('statement')}</button>
        <button class="btn big" data-act="editCustomer" data-id="${c.id}">${ic('edit')}${t('edit')}</button></div>
      <h3 class="mini">${t('account_history')}</h3>
      ${sm.ledger.length ? `<div class="ledger">${sm.ledger.slice(0, 150).map(row).join('')}</div>` : `<p class="muted">${t('nothing_yet')}</p>`}
      <div class="sh-foot"><button class="btn danger ghost" data-act="askDeleteCustomer" data-id="${c.id}">${ic('trash')}${t('delete')}</button></div>`, true);
  }
  function paymentSheet(cid) {
    const debt = C.debtors(S);
    const c = cid ? C.byId(S.customers, cid) : null;
    if (!c) {
      sheet(`${sheetHead(t('take_payment'), t('who_pays'))}${debt.length ? `<div class="rows">${debt.map(d => `<button class="row-btn" data-act="takePayment" data-id="${d.c.id}"><span class="avatar">${esc(d.c.name.slice(0, 1))}</span><span class="r-main"><b>${esc(d.c.name)}</b><small>${esc(d.c.phone || '')}</small></span><span class="owe">${money(d.owes)}</span></button>`).join('')}</div>` : empty('check', t('nobody_owes'))}`);
      return;
    }
    const owes = C.customerSummary(S, c.id).owes;
    sheet(`${sheetHead(t('take_payment'), `${esc(c.name)} · ${t('owes')} ${bd(money(owes))}`)}
      ${field('pay-amt', t('amount_received'), owes > 0 ? n(owes).replace(/[٬,]/g, '') : '', { num: true, auto: true })}${field('pay-note', t('note'), '', { wide: true })}
      <div class="sh-foot"><button class="btn" data-act="openCustomer" data-id="${c.id}">${t('cancel')}</button><button class="btn go big" data-act="savePayment" data-id="${c.id}">${ic('check')}${t('save')}</button></div>`);
  }

  /* ---------- bills ---------- */
  function billRow(s) {
    const cust = s.customer ? C.byId(S.customers, s.customer) : null;
    const items = s.items.map(l => (lang() === 'fa' ? l.fa || l.en : l.en || l.fa)).join('، ');
    return `<button class="row-btn bill-row${s.status === 'void' ? ' void' : ''}" data-act="showBill" data-id="${s.id}"><span class="bill-no">#${dg(s.no)}<small>${fmtTime(s.at)}</small></span>
      <span class="r-main"><b>${esc(items)}</b><small>${cust ? esc(cust.name) : t('walk_in')}${s.credit > 0 ? ` · <em class="owe-t">${t('on_account')} ${money(s.credit)}</em>` : ''}${s.status === 'void' ? ` · ${t('cancelled')}` : ''}</small></span><span class="r-price">${money(s.total - (+s.returned || 0))}</span></button>`;
  }
  function pageBills() {
    const q = C.ascii(U.billQ).toLowerCase().replace('#', '');
    let list;
    if (q) list = S.sales.filter(s => String(s.no).includes(q) || s.items.some(l => C.ascii([l.fa, l.en, l.partNo].join(' ')).toLowerCase().includes(q)) || (s.customer && (C.byId(S.customers, s.customer) || {}).name?.toLowerCase().includes(q))).slice(-100).reverse();
    else list = S.sales.filter(s => s.day === U.billDay).reverse();
    const r = C.report(S, [U.billDay]);
    return `${head(t('nav_bills'), t('bills_sub'))}
      ${searchBox('bill-q', U.billQ, t('bill_search_ph'))}
      ${q ? '' : `<div class="daynav"><button class="btn" data-act="billDay" data-d="-1">${ic('back', 'flip')}</button><div><b>${fmtDay(U.billDay, true)}</b><small>${bd(n(r.count, 0) + ' ' + t('bills'))} · ${bd(money(r.net))}</small></div><button class="btn" data-act="billDay" data-d="1" ${U.billDay >= today() ? 'disabled' : ''}>${ic('next', 'flip')}</button>${U.billDay !== today() ? `<button class="btn sm" data-act="billDay" data-d="0">${t('today')}</button>` : ''}</div>`}
      ${list.length ? `<div class="rows">${list.map(billRow).join('')}</div>` : empty('receipt', q ? t('nothing_found') : t('no_bills_day'))}`;
  }
  function returnSheet(id) {
    const s = C.byId(S.sales, id); if (!s) return;
    sheet(`${sheetHead(t('return_items'), `${t('bill_no')} ${dg(s.no)}`)}<p class="lead">${t('return_hint')}</p>
      <div class="rows">${s.items.map((l, i) => { const back = C.sum((s.returns || []).filter(x => x.id === l.id), x => x.qty); const max = l.qty - back;
        return `<div class="ret-row"><span class="r-main"><b>${esc(lang() === 'fa' ? l.fa || l.en : l.en || l.fa)}</b><small>${t('sold')} ${n(l.qty, 0)}${back ? ` · ${t('returned')} ${n(back, 0)}` : ''}</small></span><div class="stepper"><button data-act="step" data-id="ret-${i}" data-d="-1" data-max="${max}">${ic('minus')}</button><input id="ret-${i}" inputmode="numeric" dir="ltr" value="0" data-max="${max}"><button data-act="step" data-id="ret-${i}" data-d="1" data-max="${max}">${ic('plus')}</button></div></div>`; }).join('')}</div>
      <div class="sh-foot"><button class="btn" data-act="showBill" data-id="${s.id}">${t('cancel')}</button><button class="btn go big" data-act="doReturn" data-id="${s.id}">${ic('undo')}${t('return_items')}</button></div>`);
  }

  /* ---------- stock in (buying) ---------- */
  function pageStockIn() {
    const low = C.lowParts(S).sort((a, b) => (+a.stock || 0) - (+b.stock || 0));
    const buys = S.purchases.slice().sort((a, b) => b.at - a.at).slice(0, 20);
    const sup = id => (C.byId(S.suppliers, id) || {}).name || t('no_supplier');
    return `${head(t('nav_stockin'), t('stockin_sub'), `<button class="btn go" data-act="receive">${ic('truck')}${t('receive_stock')}</button>`)}
      <div class="cols">
        <section class="panel"><div class="panel-h"><h3>${ic('warn')}${t('reorder_list')} <small>${n(low.length, 0)}</small></h3>${low.length ? `<div class="row"><button class="btn sm" data-act="shareReorder">${ic('share')}${t('share')}</button><button class="btn sm" data-act="receiveLow">${ic('truck')}${t('receive_these')}</button></div>` : ''}</div>
          ${low.length ? `<div class="rows">${low.map(p => `<button class="row-btn" data-act="openPart" data-id="${p.id}">${catIcon(p.cat)}<span class="r-main"><b>${esc(name(p))}</b><small>${[p.partNo, p.brand].filter(Boolean).map(esc).join(' · ')}</small></span>${badge(p)}<span class="order-q">${t('order')} <b>${n(C.reorderQty(p), 0)}</b></span></button>`).join('')}</div>` : empty('check', t('all_stock_ok'))}</section>
        <section class="panel"><div class="panel-h"><h3>${ic('truck')}${t('suppliers')}</h3><button class="btn sm" data-act="newSupplier">${ic('plus')}${t('add')}</button></div>
          ${S.suppliers.length ? `<div class="rows">${S.suppliers.map(s => { const tot = C.sum(S.purchases.filter(b => b.supplier === s.id), b => b.total); return `<button class="row-btn" data-act="editSupplier" data-id="${s.id}"><span class="avatar">${esc(s.name.slice(0, 1))}</span><span class="r-main"><b>${esc(s.name)}</b><small>${[s.phone && dg(s.phone), s.city].filter(Boolean).map(esc).join(' · ')}</small></span><span class="r-price">${money(tot)}</span></button>`; }).join('')}</div>` : empty('truck', t('no_suppliers'))}</section>
      </div>
      <section class="panel"><div class="panel-h"><h3>${ic('list')}${t('recent_deliveries')}</h3></div>
        ${buys.length ? `<div class="rows">${buys.map(b => `<div class="row-btn static"><span class="bill-no">${fmtDay(b.day)}</span><span class="r-main"><b>${esc(sup(b.supplier))}</b><small>${b.items.map(i => `${esc(lang() === 'fa' ? i.fa || i.en : i.en || i.fa)} ×${n(i.qty, 0)}`).join('، ')}</small></span><span class="r-price">${money(b.total)}</span></div>`).join('')}</div>` : empty('truck', t('no_deliveries'))}</section>`;
  }
  function receiveSheet() {
    const r = U.rcv || (U.rcv = { supplier: '', items: [], q: '' });
    const found = r.q ? C.search(S.parts, r.q, 'all').slice(0, 8) : [];
    const tot = C.sum(r.items, i => C.num(i.qty) * C.num(i.cost));
    sheet(`${sheetHead(t('receive_stock'), t('receive_hint'))}
      <label class="fld"><span>${t('supplier')}</span><select id="rc-sup" data-in="rcSup"><option value="">${t('no_supplier')}</option>${S.suppliers.map(s => `<option value="${s.id}" ${r.supplier === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
      <div class="rc-lines">${r.items.length ? r.items.map((it, i) => { const p = C.byId(S.parts, it.id); return `<div class="rc-line"><span class="r-main"><b>${esc(name(p))}</b><small>${t('stock_now')}: ${n(p.stock, 0)}</small></span>
        <label><span>${t('qty')}</span><input data-in="rcQty" data-i="${i}" inputmode="numeric" dir="ltr" value="${esc(it.qty)}"></label><label><span>${t('buy_price')}</span><input data-in="rcCost" data-i="${i}" inputmode="decimal" dir="ltr" value="${esc(it.cost)}"></label><button class="icon-btn" data-act="rcRemove" data-i="${i}">${ic('x')}</button></div>`; }).join('') : `<p class="muted">${t('receive_empty')}</p>`}</div>
      ${searchBox('rc-q', r.q, t('receive_search_ph'))}
      <div class="rows" id="rc-found">${found.map(p => `<button class="row-btn" data-act="rcAdd" data-id="${p.id}">${catIcon(p.cat)}<span class="r-main"><b>${esc(name(p))}</b><small>${esc(p.partNo || '')}</small></span>${badge(p)}${ic('plus')}</button>`).join('')}</div>
      <div class="totals"><div class="grand"><span>${t('total')}</span><b id="rc-tot">${money(tot)}</b></div></div>
      <div class="sh-foot"><button class="btn" data-act="closeSheet">${t('cancel')}</button><button class="btn go big" data-act="saveReceive" ${r.items.length ? '' : 'disabled'}>${ic('check')}${t('save_delivery')}</button></div>`, true);
  }
  function editSupplier(id) {
    const s = id ? C.byId(S.suppliers, id) : {};
    sheet(`${sheetHead(id ? t('edit_supplier') : t('add_supplier'))}<div class="form"><div class="grid2">${field('sf-name', t('supplier_name'), s.name, { auto: true, req: true })}${field('sf-phone', t('phone'), s.phone, { num: true })}${field('sf-city', t('city'), s.city)}${field('sf-note', t('note'), s.note)}</div></div>
      <div class="sh-foot">${id ? `<button class="btn danger ghost" data-act="deleteSupplier" data-id="${id}">${ic('trash')}${t('delete')}</button>` : ''}<button class="btn" data-act="closeSheet">${t('cancel')}</button><button class="btn go big" data-act="saveSupplier" data-id="${id || ''}">${ic('save')}${t('save')}</button></div>`);
  }

  /* ---------- reports ---------- */
  function pageReports() {
    const R = U.rep, per = C.period(R.kind, R.anchor, cal());
    const days = per.days.filter(d => d <= today());
    const r = C.report(S, days);
    const label = R.kind === 'day' ? fmtDay(R.anchor, true) : R.kind === 'month' ? `${C.monthName(per.m, cal(), lang())} ${dg(per.y)}` : dg(per.y);
    let bars = '';
    if (R.kind !== 'day') {
      const groups = R.kind === 'month' ? r.byDay.map(d => ({ l: dg(C.parts(d.day, cal()).d), v: d.total }))
        : Array.from({ length: 12 }, (_, i) => ({ l: C.monthName(i + 1, cal(), lang()).slice(0, 3), v: C.sum(r.byDay.filter(d => C.parts(d.day, cal()).m === i + 1), d => d.total) }));
      const max = Math.max(1, ...groups.map(g => g.v));
      bars = `<section class="panel"><div class="panel-h"><h3>${ic('chart')}${t('sales_by_' + (R.kind === 'month' ? 'day' : 'month'))}</h3></div><div class="bars">${groups.map(g => `<div class="bar" title="${money(g.v)}"><i style="height:${Math.round(g.v / max * 100)}%"></i><span>${g.l}</span></div>`).join('')}</div></section>`;
    }
    const catMax = Math.max(1, ...r.cats.map(c => c.total));
    return `${head(t('nav_reports'), t('reports_sub'), `<button class="btn" data-act="exportSales">${ic('download')}${t('export_csv')}</button>`)}
      <div class="seg">${['day', 'month', 'year'].map(k => `<button class="${R.kind === k ? 'on' : ''}" data-act="repKind" data-id="${k}">${t('per_' + k)}</button>`).join('')}</div>
      <div class="daynav"><button class="btn" data-act="repShift" data-d="-1">${ic('back', 'flip')}</button><div><b>${label}</b></div><button class="btn" data-act="repShift" data-d="1" ${per.days[per.days.length - 1] >= today() ? 'disabled' : ''}>${ic('next', 'flip')}</button></div>
      <div class="plates">${plate(t('sales'), money(r.net))}${plate(t('profit'), money(r.profit), r.profit >= 0 ? 'good' : 'warn')}${plate(t('bills'), n(r.count, 0))}${plate(t('pieces_sold'), n(r.pieces, 0))}
        ${plate(t('cash_in'), money(r.cashIn))}${plate(t('credit_given'), money(r.credit), r.credit > 0 ? 'warn' : '')}${plate(t('debt_collected'), money(r.collected))}${plate(t('stock_bought'), money(r.bought))}</div>
      ${bars}
      <div class="cols">
        <section class="panel"><div class="panel-h"><h3>${ic('tag')}${t('top_parts')}</h3></div>${r.top.length ? `<div class="toplist">${r.top.slice(0, 12).map((x, i) => `<div><i>${dg(i + 1)}</i><span>${esc(lang() === 'fa' ? x.fa || x.en : x.en || x.fa)}<small>${n(x.qty, 0)} ${t('pieces')}</small></span><b>${money(x.total)}</b></div>`).join('')}</div>` : empty('chart', t('no_sales_period'))}</section>
        <section class="panel"><div class="panel-h"><h3>${ic('parts')}${t('by_category')}</h3></div>${r.cats.length ? `<div class="hbars">${r.cats.map(c => `<div>${catIcon(c.key)}<span>${esc(catName(c.key))}</span><div class="hb"><i style="width:${Math.round(c.total / catMax * 100)}%"></i></div><b>${money(c.total)}</b></div>`).join('')}</div>` : empty('chart', t('no_sales_period'))}</section>
      </div>
      <section class="panel"><div class="panel-h"><h3>${ic('box')}${t('stock_now')}</h3></div><div class="plates">${plate(t('stock_value'), money(C.stockValue(S)))}${plate(t('stock_sell_value'), money(C.sum(S.parts, p => Math.max(0, +p.stock || 0) * (+p.price || 0))))}${plate(t('low_and_out'), n(C.lowParts(S).length, 0), 'warn')}${plate(t('customers_owe'), money(C.sum(C.debtors(S), d => d.owes)))}</div></section>`;
  }

  /* ---------- settings and backup ---------- */
  function pageSettings() {
    const s = S.settings, ex = S.parts.filter(p => p.example).length;
    return `${head(t('nav_settings'), '')}
      <div class="cols">
      <section class="panel"><h3>${t('language')}</h3><div class="seg big"><button class="${s.lang === 'fa' ? 'on' : ''}" data-act="setLang" data-id="fa">دری</button><button class="${s.lang === 'en' ? 'on' : ''}" data-act="setLang" data-id="en">English</button></div>
        <h3>${t('look')}</h3><div class="seg"><button class="${s.theme !== 'light' ? 'on' : ''}" data-act="setTheme" data-id="dark">${ic('moon')}${t('theme_dark')}</button><button class="${s.theme === 'light' ? 'on' : ''}" data-act="setTheme" data-id="light">${ic('sun')}${t('theme_light')}</button></div>
        <h3>${t('calendar')}</h3><div class="seg"><button class="${s.calendar === 'hijri' ? 'on' : ''}" data-act="setCal" data-id="hijri">${t('cal_hijri')}</button><button class="${s.calendar !== 'hijri' ? 'on' : ''}" data-act="setCal" data-id="greg">${t('cal_greg')}</button></div>
        <h3>${t('digits')}</h3><div class="seg"><button class="${s.digits === 'fa' ? 'on' : ''}" data-act="setDigits" data-id="fa">۱۲۳</button><button class="${s.digits !== 'fa' ? 'on' : ''}" data-act="setDigits" data-id="en">123</button></div>
        <h3>${t('bill_paper')}</h3><div class="seg"><button class="${+s.paper === 58 ? 'on' : ''}" data-act="setPaper" data-id="58">58 mm</button><button class="${+s.paper === 80 ? 'on' : ''}" data-act="setPaper" data-id="80">80 mm</button><button class="${s.paper === 'a4' ? 'on' : ''}" data-act="setPaper" data-id="a4">A4</button></div></section>
      <section class="panel"><h3>${t('shop_details')}</h3><div class="form">
        ${field('st-fa', t('shop_fa'), s.shop.fa)}${field('st-en', t('shop_en'), s.shop.name, { ltr: true })}${field('st-phone', t('phone'), s.shop.phone, { num: true })}${field('st-addr', t('address'), s.shop.address)}
        ${field('st-foot', t('bill_footer'), s.shop.footer)}<div class="grid2">${field('st-cur', t('currency'), s.currency)}${field('st-min', t('default_min'), s.defaultMin, { num: true })}</div>
        <button class="btn go" data-act="saveShop">${ic('save')}${t('save')}</button></div></section>
      </div>
      <section class="panel" id="backup"><h3>${ic('save')}${t('backup')}</h3><p class="hint">${t('backup_hint')}</p><p class="where" id="bk-where"></p>
        <div class="btn-grid">
          <button class="btn go big" data-act="backupNow">${ic('save')}${t('backup_now')}</button>
          ${FS.canSaveAs ? `<button class="btn big" data-act="backupAs">${ic('download')}${t('backup_copy')}</button>` : ''}
          <button class="btn big" data-act="restoreFile">${ic('upload')}${t('restore')}</button>
          ${FS.canPick ? `<button class="btn big" data-act="pickFolder">${ic('folder')}${t('backup_folder')}</button>` : ''}
          ${FS.canOpenFolder ? `<button class="btn big" data-act="openFolder">${ic('folder')}${t('open_folder')}</button>` : ''}
        </div>
        <div id="bk-list"></div>
        <h3>${t('excel')}</h3><div class="btn-grid"><button class="btn" data-act="exportParts">${ic('download')}${t('export_parts')}</button><button class="btn" data-act="exportSales">${ic('download')}${t('export_sales')}</button><button class="btn" data-act="exportCustomers">${ic('download')}${t('export_customers')}</button></div>
        <input type="file" id="restore-input" accept=".json,application/json" hidden></section>
      <section class="panel danger-zone"><h3>${ic('warn')}${t('danger')}</h3><div class="btn-grid">
        ${ex ? `<button class="btn" data-act="askDeleteExamples">${ic('trash')}${t('delete_examples', { n: n(ex, 0) })}</button>` : `<button class="btn" data-act="addExamples">${ic('plus')}${t('add_examples')}</button>`}
        <button class="btn danger" data-act="askErase">${ic('trash')}${t('erase_all')}</button></div></section>
      <p class="muted center small">Tractor Parts · ${t('offline_note')}</p>`;
  }
  async function fillBackupInfo() {
    const w = $('#bk-where'); if (!w) return;
    try { const p = await FS.place(); w.innerHTML = `${ic('folder')} ${esc(p.label)}`; } catch (_) { /* ignore */ }
    const list = (await FS.list('Backups').catch(() => [])).filter(f => /\.json$/.test(f.name)).sort((a, b) => b.name.localeCompare(a.name)).slice(0, 10);
    const el = $('#bk-list'); if (!el || !list.length) return;
    el.innerHTML = `<h3 class="mini">${t('saved_backups')}</h3><div class="rows">${list.map(f => `<div class="row-btn static">${ic('save')}<span class="r-main"><b dir="ltr">${esc(f.name)}</b>${f.size ? `<small>${n(f.size / 1024, 0)} KB</small>` : ''}</span><button class="btn sm" data-act="restoreSaved" data-id="${esc(f.name)}">${ic('upload')}${t('restore')}</button></div>`).join('')}</div>`;
  }
  const stamp = () => { const d = new Date(), p = x => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`; };
  const lastBackup = () => { try { return +localStorage.getItem('tp-last-backup') || 0; } catch (_) { return 0; } };
  const markBackup = () => { try { localStorage.setItem('tp-last-backup', String(Date.now())); } catch (_) { /* ignore */ } };
  async function autoBackup() {
    if (FS.kind === 'web' || DEMO || !S.settings.setupDone || Date.now() - lastBackup() < 20 * 3600e3) return;
    try {
      await FS.save('Backups', `auto_${stamp()}.json`, C.exportJSON(S), 'application/json'); markBackup();
      const autos = (await FS.list('Backups')).filter(f => /^auto_.*\.json$/.test(f.name)).sort((a, b) => b.name.localeCompare(a.name));
      for (const f of autos.slice(30)) await FS.remove('Backups', f.name).catch(() => {});
    } catch (e) { console.warn('auto backup', e); }
  }
  async function restoreText(text) {
    let st; try { st = C.importJSON(text); } catch (_) { toast(t('not_backup'), true); return; }
    sheet(`${sheetHead(t('restore'))}<p class="lead">${t('restore_q', { p: n(st.parts.length, 0), s: n(st.sales.length, 0), c: n(st.customers.length, 0) })}</p>
      <div class="sh-foot"><button class="btn" data-act="closeSheet">${t('cancel')}</button><button class="btn go" data-act="doRestore">${ic('upload')}${t('restore')}</button></div>`);
    pendingRestore = st;
  }
  let pendingRestore = null;
  async function doRestore() {
    if (!pendingRestore) return;
    try { if (FS.kind !== 'web') await FS.save('Backups', `before-restore_${stamp()}.json`, C.exportJSON(S), 'application/json'); } catch (_) { /* ignore */ }
    S = pendingRestore; pendingRestore = null; S.settings.setupDone = true;
    if (db) await C.wipeAndLoad(db, S);
    closeSheet(); toast(t('restored')); render();
  }
  async function exportCSV(kind) {
    let rows, file;
    if (kind === 'parts') {
      rows = [[t('name_fa'), t('name_en'), t('category'), t('part_no'), t('oem_no'), t('brand'), t('fits'), t('shelf'), t('unit'), t('buy_price'), t('sell_price'), t('stock_now'), t('min_stock')]];
      for (const p of S.parts) rows.push([p.fa, p.en, catName(p.cat), p.partNo, p.oem, p.brand, p.fits, p.shelf, unitName(p.unit), p.cost, p.price, p.stock, p.min]);
      file = `parts_${stamp()}.csv`;
    } else if (kind === 'sales') {
      rows = [[t('bill_no'), t('date'), t('part'), t('part_no'), t('qty'), t('price'), t('amount'), t('customer'), t('status')]];
      for (const s of S.sales) for (const l of s.items) rows.push([s.no, `${s.day} ${fmtTime(s.at)}`, lang() === 'fa' ? l.fa || l.en : l.en || l.fa, l.partNo, l.qty, l.price, l.qty * l.price, (C.byId(S.customers, s.customer) || {}).name || '', s.status === 'void' ? t('cancelled') : '']);
      file = `sales_${stamp()}.csv`;
    } else {
      rows = [[t('cust_name'), t('phone'), t('village'), t('their_tractor'), t('owes_now')]];
      for (const c of S.customers) rows.push([c.name, c.phone, c.village, c.tractor, C.customerSummary(S, c.id).owes]);
      file = `customers_${stamp()}.csv`;
    }
    try { const where = await FS.save('Exports', file, C.csv(rows), 'text/csv'); toast(t('saved_to', { w: where })); if (FS.canShare) FS.share(file, C.csv(rows), file).catch(() => {}); } catch (e) { toast(String(e.message || e), true); }
  }

  /* ---------- printing ---------- */
  async function printHTML(html) {
    const a4 = S.settings.paper === 'a4', w = a4 ? 210 : +S.settings.paper || 80;
    $('#print-area').innerHTML = `<style>@page{size:${a4 ? 'A4' : w + 'mm auto'};margin:${a4 ? '14mm' : '0'}}#print-area .inv{width:${a4 ? 'auto' : w + 'mm'}}</style>${html}`;
    $('#print-area').className = a4 ? 'a4' : 'roll';
    try {
      if (native && native.print) await native.print({});
      else if (FS.kind === 'android' && FS.canPrint) {
        const probe = document.createElement('div'); probe.className = 'roll'; probe.style.cssText = `position:absolute;left:-9999px;top:0;width:${w}mm`; probe.innerHTML = html; document.body.appendChild(probe);
        const hMm = a4 ? 297 : Math.ceil(probe.firstElementChild.getBoundingClientRect().height * 25.4 / 96) + 8; probe.remove();
        await FS.print({ name: S.settings.shop.name || 'Tractor Parts', widthMm: w, heightMm: hMm });
      } else window.print();
    } catch (e) { toast(String(e && e.message || e), true); }
  }
  function statementHTML(cid) {
    const c = C.byId(S.customers, cid), sm = C.customerSummary(S, cid), sh = S.settings.shop;
    return `<div class="inv" dir="${lang() === 'fa' ? 'rtl' : 'ltr'}"><div class="inv-h"><b>${esc(sh.fa || sh.name)}</b><span>${t('statement')}</span></div>
      <div class="inv-m"><span>${t('customer')}: <b>${esc(c.name)}</b></span><span>${fmtDay(today())}</span></div>
      <table><thead><tr><th>${t('date')}</th><th></th><th>${t('amount')}</th><th>${t('balance')}</th></tr></thead><tbody>
      ${sm.ledger.slice().reverse().map(r => `<tr><td>${fmtDay(C.dayKey(r.at || Date.now()))}</td><td>${r.kind === 'sale' ? `${t('led_sale')} #${dg(r.ref.no)}` : t('led_' + r.kind)}</td><td>${r.amount > 0 ? '' : '−'}${n(Math.abs(r.amount))}</td><td>${n(r.balance)}</td></tr>`).join('')}
      </tbody><tfoot><tr class="big"><td colspan="3">${t('owes_now')}</td><td>${money(sm.owes)}</td></tr></tfoot></table></div>`;
  }

  /* ---------- actions ---------- */
  const A = {
    tab: el => { U.tab = el.dataset.id; closeSheet(); render(); window.scrollTo(0, 0); if (U.tab === 'settings') fillBackupInfo(); try { history.replaceState(null, '', '#' + U.tab); } catch (_) { /* ignore */ } },
    more: () => sheet(`${sheetHead(t('nav_more'))}<div class="more-grid">${NAV.filter(x => !MOBILE_NAV.includes(x[0])).map(([id, icon, k]) => `<button class="tile" data-act="tab" data-id="${id}"><span class="tile-ic">${ic(icon)}</span><b>${t(k)}</b></button>`).join('')}</div>`),
    closeSheet,
    lang: () => setSettings({ lang: lang() === 'fa' ? 'en' : 'fa', digits: lang() === 'fa' ? 'en' : 'fa' }),
    theme: () => setSettings({ theme: S.settings.theme === 'light' ? 'dark' : 'light' }),
    setLang: el => { if (!S.settings.setupDone) { S.settings.lang = el.dataset.id; S.settings.digits = el.dataset.id; render(); return; } setSettings({ lang: el.dataset.id, digits: el.dataset.id }); },
    setTheme: el => setSettings({ theme: el.dataset.id }),
    setCal: el => setSettings({ calendar: el.dataset.id }),
    setDigits: el => setSettings({ digits: el.dataset.id }),
    setPaper: el => setSettings({ paper: el.dataset.id === 'a4' ? 'a4' : +el.dataset.id }),
    finishSetup: async el => {
      const shop = { fa: val('su-fa'), name: val('su-en'), phone: val('su-ph') };
      const changes = [{ store: 'settings', put: { ...S.settings, setupDone: true, shop: { ...S.settings.shop, ...shop } } }];
      if (el.dataset.id === 'examples') for (const p of window.TPSeed()) changes.push({ store: 'parts', put: p });
      await commit(changes, t('ready'));
      U.tab = 'home'; render();
    },
    saveShop: () => setSettings({ currency: val('st-cur') || '؋', defaultMin: Math.max(0, Math.floor(C.num(val('st-min')))), shop: { fa: val('st-fa'), name: val('st-en'), phone: val('st-phone'), address: val('st-addr'), footer: val('st-foot') } }, t('saved')),
    clearSearch: el => { const m = { 'parts-q': 'partsQ', 'sell-q': 'sellQ', 'bill-q': 'billQ', 'cust-q': 'custQ', 'cust-pick-q': 'custQ', 'rc-q': null }[el.dataset.id]; if (el.dataset.id === 'rc-q') { U.rcv.q = ''; receiveSheet(); return; } if (m) U[m] = ''; if (el.dataset.id === 'cust-pick-q') { customerPicker(); return; } render(); const i = document.getElementById(el.dataset.id); if (i) i.focus(); },
    findPart: () => { U.tab = 'parts'; render(); setTimeout(() => { const i = $('#parts-q'); if (i) i.focus(); }, 30); },
    lowList: () => { U.tab = 'parts'; U.partsFilter = 'low'; U.partsCat = 'all'; render(); },
    partsCat: el => { U.partsCat = el.dataset.id; render(); },
    partsFilter: el => { U.partsFilter = el.dataset.id; render(); },
    sellCat: el => { U.sellCat = el.dataset.id; render(); },
    openPart: el => openPart(el.dataset.id),
    newPart: () => editPart(null, { cat: U.tab === 'parts' ? U.partsCat : U.sellCat }),
    newPartFromSearch: () => editPart(null, /[a-z]/i.test(U.sellQ) ? { en: U.sellQ } : { fa: U.sellQ }),
    editPart: el => editPart(el.dataset.id),
    pickCat: el => { const box = $('#pf-cat'); box.dataset.val = el.dataset.id; for (const b of box.children) b.classList.toggle('on', b === el); },
    savePart: el => savePart(el.dataset.id),
    askDeletePart: el => { const p = C.byId(S.parts, el.dataset.id); confirmBox(t('delete_part'), t('delete_part_q', { name: esc(name(p)) }), 'deletePart', p.id, t('delete'), true); },
    deletePart: el => { closeSheet(); U.cart = U.cart.filter(c => c.id !== el.dataset.id); commit([{ store: 'parts', del: el.dataset.id }], t('deleted')); },
    adjust: el => adjustSheet(el.dataset.id, el.dataset.kind),
    step: el => { const i = document.getElementById(el.dataset.id); const max = el.dataset.max != null ? +el.dataset.max : Infinity; i.value = String(C.clamp(Math.floor(C.num(i.value)) + +el.dataset.d, 0, max)); },
    doAdjust: el => { const ch = C.adjust(S, el.dataset.id, el.dataset.kind, val('adj-q'), val('adj-note')); commit(ch, ch.length ? t('saved') : t('no_change')).then(() => openPart(el.dataset.id)); },
    sellThis: el => { addToCart(el.dataset.id); closeSheet(); U.tab = 'sell'; render(); toast(t('added')); },
    addCart: el => { addToCart(el.dataset.id); render(); },
    qty: el => { const i = +el.dataset.i, c = U.cart[i]; if (!c) return; c.qty += +el.dataset.d; if (c.qty <= 0) U.cart.splice(i, 1); refreshCart(); if (U.tab === 'sell' && !$('#cart-sheet')) render(); },
    rmCart: el => { U.cart.splice(+el.dataset.i, 1); refreshCart(); if (!$('#cart-sheet')) render(); else if (!U.cart.length) closeSheet(); },
    clearCart: () => { U.cart = []; U.cust = ''; U.disc = ''; U.paid = ''; U.credit = false; closeSheet(); render(); },
    linePrice: el => { const i = +el.dataset.i, c = U.cart[i], p = C.byId(S.parts, c.id); sheet(`${sheetHead(t('change_price'), esc(name(p)))}${field('lp', t('price'), c.price ?? p.price, { num: true, auto: true, hint: t('change_price_hint', { p: money(p.price) }) })}<div class="sh-foot"><button class="btn" data-act="closeSheet">${t('cancel')}</button><button class="btn go" data-act="setLinePrice" data-i="${i}">${ic('check')}${t('save')}</button></div>`); },
    setLinePrice: el => { const c = U.cart[+el.dataset.i]; const v = val('lp'); c.price = v === '' ? null : C.num(v); closeSheet(); render(); },
    openCart: () => sheet(`<div class="sh-head"><div></div><button class="icon-btn" data-act="closeSheet">${ic('x')}</button></div><div id="cart-sheet">${cartHTML()}</div>`),
    pickCustomer: (el, ev) => { if (ev.target.closest('[data-act="noCustomer"]')) return; customerPicker(); },
    noCustomer: () => { U.cust = ''; if (U.credit) U.credit = false; refreshCart(); },
    setCustomer: el => { U.cust = el.dataset.id; U.custQ = ''; closeSheet(); render(); if (matchMedia('(max-width: 899px)').matches) A.openCart(); },
    payMode: el => { U.credit = el.dataset.id === 'credit'; if (U.credit && !U.cust) { toast(t('pick_customer_first')); customerPicker(); return; } refreshCart(); },
    finishSale: async () => {
      let res;
      try { res = C.sell(S, { cart: U.cart, discount: U.disc, customer: U.cust, paid: U.credit ? (U.paid === '' ? 0 : U.paid) : '' }); }
      catch (e) { toast(t('err_' + (e.code || 'x')), true); if (e.code === 'need_customer') customerPicker(); return; }
      U.cart = []; U.cust = ''; U.disc = ''; U.paid = ''; U.credit = false; U.sellQ = '';
      await commit(res.changes);
      showBill(res.sale.id, true);
    },
    newSale: () => { closeSheet(); U.tab = 'sell'; render(); setTimeout(() => { const i = $('#sell-q'); if (i && matchMedia('(pointer:fine)').matches) i.focus(); }, 30); },
    showBill: el => showBill(el.dataset.id),
    printBill: el => printHTML(invoiceHTML(C.byId(S.sales, el.dataset.id))),
    shareBill: el => FS.shareText(invoiceText(C.byId(S.sales, el.dataset.id)), t('bill')).then(() => { if (FS.kind !== 'android') toast(t('copied')); }),
    askVoid: el => sheet(`${sheetHead(t('cancel_bill'))}<p class="lead">${t('void_q')}</p>${field('void-why', t('why'), '', { wide: true, auto: true })}<div class="sh-foot"><button class="btn" data-act="showBill" data-id="${el.dataset.id}">${t('back')}</button><button class="btn danger" data-act="doVoid" data-id="${el.dataset.id}">${ic('x')}${t('cancel_bill')}</button></div>`),
    doVoid: el => { const ch = C.voidSale(S, el.dataset.id, val('void-why')); commit(ch, t('bill_cancelled')).then(() => showBill(el.dataset.id)); },
    returnSheet: el => returnSheet(el.dataset.id),
    doReturn: el => { const s = C.byId(S.sales, el.dataset.id); const lines = s.items.map((l, i) => ({ id: l.id, qty: C.num(val('ret-' + i)) })); try { commit(C.returnItems(S, s.id, lines), t('returned_ok')).then(() => showBill(s.id)); } catch (e) { toast(t('err_' + (e.code || 'x')), true); } },
    billDay: el => { const d = +el.dataset.d; U.billDay = d === 0 ? today() : C.addDays(U.billDay, d); if (U.billDay > today()) U.billDay = today(); render(); },
    newCustomer: el => editCustomer(null, el.dataset.id),
    editCustomer: el => editCustomer(el.dataset.id),
    openCustomer: el => openCustomer(el.dataset.id),
    saveCustomer: el => {
      const nm = val('cf-name'); if (!nm) { toast(t('need_name'), true); return; }
      const id = el.dataset.id, old = id ? C.byId(S.customers, id) : null;
      const c = { ...(old || { id: C.uid('c'), created: Date.now(), openDebt: C.num(val('cf-debt')) }), name: nm, phone: val('cf-phone'), village: val('cf-village'), tractor: val('cf-tractor'), note: val('cf-note') };
      commit([{ store: 'customers', put: c }], t('saved')).then(() => { if (el.dataset.from === 'pick') { U.cust = c.id; closeSheet(); render(); if (matchMedia('(max-width: 899px)').matches) A.openCart(); } else openCustomer(c.id); });
    },
    askDeleteCustomer: el => { const c = C.byId(S.customers, el.dataset.id); const o = C.customerSummary(S, c.id).owes; confirmBox(t('delete'), o > 0 ? t('delete_cust_owes', { name: esc(c.name), v: money(o) }) : t('delete_cust_q', { name: esc(c.name) }), 'deleteCustomer', c.id, t('delete'), true); },
    deleteCustomer: el => { closeSheet(); commit([{ store: 'customers', del: el.dataset.id }], t('deleted')); },
    takePayment: el => paymentSheet(el.dataset.id),
    savePayment: el => { const a = C.r2(C.num(val('pay-amt'))); if (!(a > 0)) { toast(t('need_amount'), true); return; } commit([{ store: 'payments', put: { id: C.uid('y'), customer: el.dataset.id, amount: a, at: Date.now(), day: today(), note: val('pay-note') } }], t('payment_saved')).then(() => openCustomer(el.dataset.id)); },
    printStatement: el => printHTML(statementHTML(el.dataset.id)),
    receive: () => { U.rcv = { supplier: '', items: [], q: '' }; receiveSheet(); },
    receiveLow: () => { U.rcv = { supplier: '', q: '', items: C.lowParts(S).map(p => ({ id: p.id, qty: String(C.reorderQty(p)), cost: String(p.cost || '') })) }; receiveSheet(); },
    rcAdd: el => { const p = C.byId(S.parts, el.dataset.id); if (!U.rcv.items.some(i => i.id === p.id)) U.rcv.items.push({ id: p.id, qty: '1', cost: String(p.cost || '') }); U.rcv.q = ''; receiveSheet(); },
    rcRemove: el => { U.rcv.items.splice(+el.dataset.i, 1); receiveSheet(); },
    saveReceive: async () => { try { const r = C.receive(S, U.rcv); U.rcv = null; closeSheet(); await commit(r.changes, t('delivery_saved', { n: n(r.buy.items.length, 0) })); } catch (e) { toast(t('err_' + (e.code || 'x')), true); } },
    shareReorder: () => { const tx = [t('reorder_list'), ...C.lowParts(S).map(p => `• ${name(p)}${p.partNo ? ' [' + p.partNo + ']' : ''} — ${t('order')} ${C.reorderQty(p)}`)].join('\n'); FS.shareText(tx, t('reorder_list')).then(() => { if (FS.kind !== 'android') toast(t('copied')); }); },
    newSupplier: () => editSupplier(null),
    editSupplier: el => editSupplier(el.dataset.id),
    saveSupplier: el => { const nm = val('sf-name'); if (!nm) { toast(t('need_name'), true); return; } const old = el.dataset.id ? C.byId(S.suppliers, el.dataset.id) : null; closeSheet(); commit([{ store: 'suppliers', put: { ...(old || { id: C.uid('u') }), name: nm, phone: val('sf-phone'), city: val('sf-city'), note: val('sf-note') } }], t('saved')); },
    deleteSupplier: el => { closeSheet(); commit([{ store: 'suppliers', del: el.dataset.id }], t('deleted')); },
    repKind: el => { U.rep.kind = el.dataset.id; render(); },
    repShift: el => { U.rep.anchor = C.shift(U.rep.kind, U.rep.anchor, cal(), +el.dataset.d); if (U.rep.anchor > today()) U.rep.anchor = today(); render(); },
    exportParts: () => exportCSV('parts'), exportSales: () => exportCSV('sales'), exportCustomers: () => exportCSV('customers'),
    backupNow: async () => { try { const w = await FS.save('Backups', `backup_${stamp()}.json`, C.exportJSON(S), 'application/json'); markBackup(); toast(t('saved_to', { w })); fillBackupInfo(); } catch (e) { toast(String(e.message || e), true); } },
    backupAs: async () => { try { const w = await FS.saveAs(`tractor-parts_${stamp()}.json`, C.exportJSON(S), 'application/json', t('backup_copy')); if (w) toast(t('saved_to', { w })); } catch (e) { toast(String(e.message || e), true); } },
    restoreFile: async () => { if (FS.canOpenFile) { try { const f = await FS.openFile(t('restore')); if (f) restoreText(f.data); } catch (e) { toast(String(e.message || e), true); } } else $('#restore-input').click(); },
    restoreSaved: async el => { try { restoreText(await FS.read('Backups', el.dataset.id)); } catch (e) { toast(String(e.message || e), true); } },
    doRestore,
    pickFolder: async () => { try { const d = await FS.pickFolder(t('backup_folder')); if (d) { toast(t('saved')); fillBackupInfo(); } } catch (e) { toast(String(e.message || e), true); } },
    openFolder: () => FS.openFolder('Backups'),
    askDeleteExamples: () => confirmBox(t('delete_examples', { n: '' }), t('delete_examples_q'), 'deleteExamples', '', t('delete'), true),
    deleteExamples: () => { closeSheet(); commit(S.parts.filter(p => p.example).map(p => ({ store: 'parts', del: p.id })), t('deleted')); },
    addExamples: () => commit(window.TPSeed().filter(p => !C.byId(S.parts, p.id)).map(p => ({ store: 'parts', put: p })), t('saved')),
    askErase: () => confirmBox(t('erase_all'), t('erase_q'), 'erase', '', t('erase_all'), true),
    erase: async () => {
      try { if (FS.kind !== 'web') await FS.save('Backups', `before-erase_${stamp()}.json`, C.exportJSON(S), 'application/json'); } catch (_) { /* ignore */ }
      const keep = S.settings; S = C.emptyState(); S.settings = { ...keep };
      if (db) await C.wipeAndLoad(db, S); closeSheet(); U.cart = []; toast(t('erased')); render();
    },
  };

  /* ---------- typing ---------- */
  let typeTimer = null;
  const H = {
    'parts-q': el => { U.partsQ = el.value; debounce(render); },
    'sell-q': el => { U.sellQ = el.value; debounce(render); },
    'bill-q': el => { U.billQ = el.value; debounce(render); },
    'cust-q': el => { U.custQ = el.value; debounce(render); },
    'cust-pick-q': el => { U.custQ = el.value; debounce(() => { customerPicker(); const i = $('#cust-pick-q'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }); },
    'rc-q': el => { U.rcv.q = el.value; debounce(() => { receiveSheet(); const i = $('#rc-q'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }); },
    disc: el => { U.disc = el.value; debounce(() => { refreshCart(); const i = document.getElementById('disc'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 400); },
    paid: el => { U.paid = el.value; debounce(() => { refreshCart(); const i = document.getElementById('paid'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 400); },
    rcSup: el => { U.rcv.supplier = el.value; },
    rcQty: el => { U.rcv.items[+el.dataset.i].qty = el.value; rcTotal(); },
    rcCost: el => { U.rcv.items[+el.dataset.i].cost = el.value; rcTotal(); },
  };
  const rcTotal = () => { const e = $('#rc-tot'); if (e) e.textContent = money(C.sum(U.rcv.items, i => C.num(i.qty) * C.num(i.cost))); };
  function debounce(fn, ms = 180) { clearTimeout(typeTimer); typeTimer = setTimeout(fn, ms); }

  document.addEventListener('click', ev => {
    const el = ev.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const fn = A[el.dataset.act]; if (!fn) return;
    if (el.tagName === 'A') return;
    ev.preventDefault();
    Promise.resolve(fn(el, ev)).catch(e => { console.error(e); toast(String(e && e.message || e), true); });
  });
  document.addEventListener('input', ev => { const el = ev.target.closest('[data-in]'); if (el && H[el.dataset.in]) H[el.dataset.in](el); });
  document.addEventListener('change', ev => {
    if (ev.target.id === 'restore-input') { const f = ev.target.files[0]; if (!f) return; f.text().then(restoreText); ev.target.value = ''; }
    else if (ev.target.dataset.in === 'rcSup') H.rcSup(ev.target);
  });
  document.addEventListener('keydown', ev => {
    if (ev.key === 'Escape' && !$('#sheet').hidden) { closeSheet(); return; }
    if (ev.key === 'Enter' && ev.target.id === 'sell-q') { const first = document.querySelector('.sell-row .add-btn'); if (first && C.search(S.parts, U.sellQ, U.sellCat).length === 1) first.click(); }
    if (ev.key === '/' && document.activeElement === document.body) { const i = $('#sell-q') || $('#parts-q'); if (i) { ev.preventDefault(); i.focus(); } }
  });
  let lastWide = matchMedia('(max-width: 899px)').matches;
  addEventListener('resize', () => { const w = matchMedia('(max-width: 899px)').matches; if (w !== lastWide) { lastWide = w; renderCartBar(); } });

  /* ---------- start ---------- */
  async function start() {
    const hash = location.hash.slice(1);
    if (NAV.some(x => x[0] === hash)) U.tab = hash;
    try {
      db = await C.openDB(DEMO ? 'tractor-parts-demo' : undefined);
      S = await C.loadAll(db);
      if (DEMO && !S.settings.setupDone) {
        const ch = [{ store: 'settings', put: { ...S.settings, setupDone: true, lang: QS.get('lang') === 'en' ? 'en' : 'fa', digits: QS.get('lang') === 'en' ? 'en' : 'fa' } }, ...window.TPSeed().map(p => ({ store: 'parts', put: p }))];
        C.apply(S, ch); await C.save(db, ch);
      }
    } catch (e) { console.error(e); db = null; toast('Storage is not available: data will not be kept.', true); }
    if (QS.get('lang') === 'en' || QS.get('lang') === 'fa') { S.settings.lang = QS.get('lang'); S.settings.digits = QS.get('lang'); }
    render();
    if (U.tab === 'settings') fillBackupInfo();
    autoBackup();
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  window.TPApp = { get state() { return S; }, U };
  start();
})();
