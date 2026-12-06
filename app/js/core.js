/* Tractor Parts core: numbers, dates (Solar Hijri and Gregorian), storage and
   the shop's rules (selling, stock, credit, reports). No DOM here, so the rules
   run in tests under Node too. */
(function (root) {
  'use strict';
  const C = {};

  /* ---------- numbers ---------- */
  const FA = '۰۱۲۳۴۵۶۷۸۹', AR = '٠١٢٣٤٥٦٧٨٩';
  C.ascii = s => String(s ?? '')
    .replace(/[۰-۹]/g, d => FA.indexOf(d)).replace(/[٠-٩]/g, d => AR.indexOf(d))
    .replace(/٫/g, '.').replace(/[٬,]/g, '');
  C.num = v => { const n = parseFloat(C.ascii(v)); return Number.isFinite(n) ? n : 0; };
  C.r2 = n => Math.round((+n || 0) * 100) / 100;
  C.r3 = n => Math.round((+n || 0) * 1000) / 1000;
  C.uid = p => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  C.clamp = (n, a, b) => Math.min(b, Math.max(a, n));

  /* ---------- dates ---------- */
  const pad = n => String(n).padStart(2, '0');
  C.dayKey = (d = new Date()) => { d = new Date(d); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  C.fromKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
  C.addDays = (k, n) => { const d = C.fromKey(k); d.setDate(d.getDate() + n); return C.dayKey(d); };
  C.hour = at => new Date(at).getHours();

  let persianFmt = null;
  try { persianFmt = new Intl.DateTimeFormat('en-u-ca-persian-nu-latn', { year: 'numeric', month: 'numeric', day: 'numeric' }); } catch (_) { persianFmt = null; }
  C.hasHijri = !!persianFmt;
  const hijriCache = new Map();
  C.hijri = k => {
    let v = hijriCache.get(k);
    if (v) return v;
    const p = {};
    for (const x of persianFmt.formatToParts(C.fromKey(k))) if (x.type !== 'literal') p[x.type] = parseInt(x.value, 10);
    v = { y: p.year, m: p.month, d: p.day };
    hijriCache.set(k, v);
    return v;
  };
  C.parts = (k, cal) => {
    if (cal === 'hijri' && persianFmt) return C.hijri(k);
    const [y, m, d] = k.split('-').map(Number);
    return { y, m, d };
  };
  const cmp = (a, b) => a.y - b.y || a.m - b.m;
  /** Day keys of one calendar month. */
  C.monthDays = (y, m, cal) => {
    if (cal !== 'hijri' || !persianFmt) {
      const out = []; const n = new Date(y, m, 0).getDate();
      for (let d = 1; d <= n; d++) out.push(`${y}-${pad(m)}-${pad(d)}`);
      return out;
    }
    // Hijri year y starts near 21 March of y+621; walk to the first day of month m.
    let k = C.dayKey(new Date(y + 621, 2, 21 + Math.round((m - 1) * 30.5), 12));
    for (let i = 0; i < 80 && cmp(C.hijri(k), { y, m }) < 0; i++) k = C.addDays(k, 1);
    for (let i = 0; i < 80 && cmp(C.hijri(k), { y, m }) > 0; i++) k = C.addDays(k, -1);
    while (C.hijri(k).d > 1) k = C.addDays(k, -1);
    const out = [];
    while (C.hijri(k).m === m) { out.push(k); k = C.addDays(k, 1); }
    return out;
  };
  /** The days of the day, month or year containing `anchor`. */
  C.period = (kind, anchor, cal) => {
    const p = C.parts(anchor, cal);
    if (kind === 'day') return { kind, days: [anchor], y: p.y, m: p.m, d: p.d };
    if (kind === 'month') return { kind, days: C.monthDays(p.y, p.m, cal), y: p.y, m: p.m };
    const days = []; for (let m = 1; m <= 12; m++) days.push(...C.monthDays(p.y, m, cal));
    return { kind, days, y: p.y };
  };
  C.shift = (kind, anchor, cal, dir) => {
    if (kind === 'day') return C.addDays(anchor, dir);
    const per = C.period(kind, anchor, cal);
    const edge = dir < 0 ? C.addDays(per.days[0], -1) : C.addDays(per.days[per.days.length - 1], 1);
    return C.period(kind, edge, cal).days[0];
  };
  C.HIJRI_MONTHS = {
    fa: ['حمل', 'ثور', 'جوزا', 'سرطان', 'اسد', 'سنبله', 'میزان', 'عقرب', 'قوس', 'جدی', 'دلو', 'حوت'],
    en: ['Hamal', 'Sawr', 'Jawza', 'Saratan', 'Asad', 'Sunbula', 'Mizan', 'Aqrab', 'Qaws', 'Jadi', 'Dalw', 'Hut'],
  };
  C.GREG_MONTHS = {
    fa: ['جنوری', 'فبروری', 'مارچ', 'اپریل', 'می', 'جون', 'جولای', 'اگست', 'سپتامبر', 'اکتوبر', 'نومبر', 'دسامبر'],
    en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  };
  C.WEEKDAYS = {
    fa: ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه'],
    en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  };
  C.monthName = (m, cal, lang) => (cal === 'hijri' && persianFmt ? C.HIJRI_MONTHS : C.GREG_MONTHS)[lang === 'fa' ? 'fa' : 'en'][m - 1];

  /* ---------- defaults ---------- */
  C.DEFAULT_SETTINGS = {
    lang: 'fa', calendar: 'hijri', digits: 'fa', theme: 'dark', currency: '؋',
    shop: { name: 'Tractor Parts', fa: 'پرزه‌جات تراکتور', phone: '', address: '', footer: 'پرزه فروخته شده با بل قابل تبادله است' },
    paper: 80, defaultMin: 2, setupDone: false,
  };
  /** Every part group a tractor has. icon = key in icons.js */
  C.DEFAULT_CATS = [
    ['engine', 'Engine', 'انجن', 'engine'],
    ['fuel', 'Fuel system', 'سیستم تیل', 'fuel'],
    ['filters', 'Filters', 'فلترها', 'filter'],
    ['cooling', 'Cooling & radiator', 'سیستم سردی و رادیاتور', 'cooling'],
    ['gaskets', 'Gaskets & seals', 'واشرها و کاسه‌نمدها', 'gasket'],
    ['clutch', 'Clutch', 'کلچ', 'clutch'],
    ['gearbox', 'Gearbox & transmission', 'گیربکس', 'gearbox'],
    ['pto', 'PTO', 'پی‌تی‌او (شفت قدرت)', 'pto'],
    ['axle', 'Axles & differential', 'اکسل و دیفرنسیل', 'axle'],
    ['hydraulic', 'Hydraulics & lift', 'هایدرولیک و جک', 'hydraulic'],
    ['hitch', 'Hitch & 3-point linkage', 'قلاب و بازوهای عقب', 'hitch'],
    ['brakes', 'Brakes', 'بریک', 'brake'],
    ['steering', 'Steering & front axle', 'ستیرنگ و اکسل پیش', 'steering'],
    ['electrical', 'Electrical & starter', 'برق و سلف', 'electric'],
    ['lights', 'Lights & gauges', 'چراغ‌ها و ساعت‌ها', 'light'],
    ['bearings', 'Bearings', 'بلبرینگ‌ها', 'bearing'],
    ['belts', 'Belts & hoses', 'تسمه‌ها و پایپ‌ها', 'belt'],
    ['tyres', 'Tyres & wheels', 'تایر و رینگ', 'tyre'],
    ['body', 'Body, cab & seat', 'بادی، کابین و چوکی', 'seat'],
    ['oils', 'Oils & grease', 'روغن و گریس', 'oil'],
    ['hardware', 'Bolts & hardware', 'پیچ و مهره', 'bolt'],
    ['tools', 'Tools', 'ابزار', 'tool'],
    ['other', 'Other', 'متفرقه', 'box'],
  ].map(([key, en, fa, icon], i) => ({ key, en, fa, icon, ord: i }));

  /* ---------- state ---------- */
  C.STORES = ['parts', 'sales', 'customers', 'payments', 'suppliers', 'purchases', 'stockLog'];
  const clone = o => JSON.parse(JSON.stringify(o));
  C.emptyState = () => {
    const s = { settings: clone(C.DEFAULT_SETTINGS), cats: C.DEFAULT_CATS.map(c => ({ ...c })) };
    for (const k of C.STORES) s[k] = [];
    return s;
  };
  C.mergeSettings = saved => {
    const d = clone(C.DEFAULT_SETTINGS);
    if (!saved) return d;
    return { ...d, ...saved, shop: { ...d.shop, ...(saved.shop || {}) } };
  };
  /** Apply a list of changes ({store, put} or {store, del}) to state in memory. */
  C.apply = (state, changes) => {
    for (const ch of changes) {
      if (ch.store === 'settings') { state.settings = ch.put; continue; }
      if (ch.store === 'cats') { state.cats = ch.put; continue; }
      const arr = state[ch.store];
      if (ch.put) { const i = arr.findIndex(x => x.id === ch.put.id); if (i >= 0) arr[i] = ch.put; else arr.push(ch.put); }
      else if (ch.del) { const i = arr.findIndex(x => x.id === ch.del); if (i >= 0) arr.splice(i, 1); }
    }
    return state;
  };

  /* ---------- lookups ---------- */
  const sum = (a, f) => a.reduce((s, x) => s + (+f(x) || 0), 0);
  C.sum = sum;
  C.byId = (arr, id) => arr.find(x => x.id === id);
  C.cat = (state, key) => state.cats.find(c => c.key === key) || state.cats.find(c => c.key === 'other') || { key, en: key, fa: key, icon: 'box', ord: 99 };
  /** ok, low or out */
  C.stockState = p => { const q = +p.stock || 0; return q <= 0 ? 'out' : q <= (+p.min || 0) ? 'low' : 'ok'; };
  C.lowParts = state => state.parts.filter(p => C.stockState(p) !== 'ok');
  C.stockValue = state => C.r2(sum(state.parts, p => Math.max(0, +p.stock || 0) * (+p.cost || 0)));
  const norm = s => C.ascii(s).toLowerCase().replace(/[\s\-_./]+/g, '');
  /** Search by name (Dari or English), part number, OEM number, brand, tractor model or shelf. */
  C.search = (parts, q, cat) => {
    const words = String(q || '').trim().split(/\s+/).filter(Boolean).map(norm);
    return parts.filter(p => {
      if (cat && cat !== 'all' && p.cat !== cat) return false;
      if (!words.length) return true;
      const hay = norm([p.fa, p.en, p.partNo, p.oem, p.brand, p.fits, p.shelf].join(' '));
      return words.every(w => hay.includes(w));
    });
  };
  C.nextNo = state => 1 + state.sales.reduce((m, s) => Math.max(m, +s.no || 0), 1000);

  /* ---------- selling ---------- */
  const err = code => { const e = new Error(code); e.code = code; return e; };
  /** Price a cart: [{id, qty, price?}] + discount → lines and totals. */
  C.price = (state, o) => {
    const lines = [];
    for (const c of o.cart || []) {
      const p = C.byId(state.parts, c.id);
      if (!p) throw err('part_gone');
      const qty = Math.max(1, Math.floor(C.num(c.qty)));
      const price = c.price != null && c.price !== '' ? Math.max(0, C.num(c.price)) : +p.price || 0;
      lines.push({ id: p.id, fa: p.fa, en: p.en, partNo: p.partNo || '', unit: p.unit || 'pc', qty, price, cost: +p.cost || 0 });
    }
    if (!lines.length) throw err('empty');
    const sub = C.r2(sum(lines, l => l.qty * l.price));
    const discount = C.clamp(C.r2(C.num(o.discount)), 0, sub);
    const total = C.r2(sub - discount);
    const cost = C.r2(sum(lines, l => l.qty * l.cost));
    return { lines, sub, discount, total, cost };
  };
  /** Parts in the cart that would go below zero. */
  C.shortages = (state, cart) => {
    const need = {};
    for (const c of cart || []) need[c.id] = (need[c.id] || 0) + Math.max(1, Math.floor(C.num(c.qty)));
    return Object.entries(need).map(([id, q]) => { const p = C.byId(state.parts, id); return p && q > (+p.stock || 0) ? { part: p, need: q, have: +p.stock || 0 } : null; }).filter(Boolean);
  };
  const logRow = (part, kind, qty, note, at, ref) => ({ store: 'stockLog', put: { id: C.uid('l'), at, day: C.dayKey(at), part, kind, qty, note: note || '', ref: ref || '' } });
  /** Make a sale. paid = cash taken now; the rest goes on the customer's account. */
  C.sell = (state, o, now = Date.now()) => {
    const pr = C.price(state, o);
    const paid = o.paid == null || o.paid === '' ? pr.total : C.clamp(C.r2(C.num(o.paid)), 0, pr.total);
    const credit = C.r2(pr.total - paid);
    if (credit > 0 && !o.customer) throw err('need_customer');
    const sale = { id: C.uid('s'), no: C.nextNo(state), at: now, day: C.dayKey(now), items: pr.lines, sub: pr.sub, discount: pr.discount, total: pr.total, cost: pr.cost, paid, credit, customer: o.customer || '', note: o.note || '', status: 'done' };
    const changes = [{ store: 'sales', put: sale }];
    const take = {};
    for (const l of pr.lines) take[l.id] = (take[l.id] || 0) + l.qty;
    for (const [id, q] of Object.entries(take)) {
      const p = C.byId(state.parts, id);
      changes.push({ store: 'parts', put: { ...p, stock: (+p.stock || 0) - q } });
      changes.push(logRow(id, 'sale', -q, '#' + sale.no, now, sale.id));
    }
    return { sale, changes };
  };
  /** Cancel a sale: stock goes back, and its credit leaves the customer's balance. */
  C.voidSale = (state, id, reason, now = Date.now()) => {
    const s = C.byId(state.sales, id);
    if (!s || s.status === 'void') throw err('not_found');
    const changes = [{ store: 'sales', put: { ...s, status: 'void', voidAt: now, voidReason: reason || '' } }];
    const back = {};
    for (const l of s.items) back[l.id] = (back[l.id] || 0) + l.qty;
    for (const [pid, q] of Object.entries(back)) {
      const p = C.byId(state.parts, pid); if (!p) continue;
      changes.push({ store: 'parts', put: { ...p, stock: (+p.stock || 0) + q } });
      changes.push(logRow(pid, 'void', q, '#' + s.no, now, s.id));
    }
    return changes;
  };
  /** A customer brings parts back. Money back in cash, or taken off what they owe. */
  C.returnItems = (state, saleId, lines, now = Date.now()) => {
    const s = C.byId(state.sales, saleId);
    if (!s || s.status === 'void') throw err('not_found');
    const ret = (s.returns || []).slice();
    const changes = []; let value = 0;
    for (const r of lines) {
      const l = s.items.find(x => x.id === r.id); if (!l) continue;
      const already = sum(ret.filter(x => x.id === r.id), x => x.qty);
      const q = C.clamp(Math.floor(C.num(r.qty)), 0, l.qty - already);
      if (!q) continue;
      ret.push({ id: r.id, qty: q, price: l.price, at: now });
      value += q * l.price;
      const p = C.byId(state.parts, r.id);
      if (p) { changes.push({ store: 'parts', put: { ...p, stock: (+p.stock || 0) + q } }); changes.push(logRow(r.id, 'return', q, '#' + s.no, now, s.id)); }
    }
    if (!value) throw err('nothing');
    // Share the bill's discount out over the returned items.
    const share = s.sub > 0 ? s.discount * value / s.sub : 0;
    changes.unshift({ store: 'sales', put: { ...s, returns: ret, returned: C.r2((+s.returned || 0) + value - share) } });
    return changes;
  };

  /* ---------- customers ---------- */
  /** What a customer owes now, and a dated history. */
  C.customerSummary = (state, cid) => {
    const c = C.byId(state.customers, cid);
    const sales = state.sales.filter(s => s.customer === cid && s.status !== 'void');
    const pays = state.payments.filter(p => p.customer === cid);
    const rows = [];
    if (c && +c.openDebt) rows.push({ at: c.created || 0, kind: 'old', amount: +c.openDebt });
    for (const s of sales) {
      if (s.credit > 0) rows.push({ at: s.at, kind: 'sale', amount: s.credit, ref: s });
      if (s.returned > 0 && s.credit > 0) rows.push({ at: (s.returns[s.returns.length - 1] || {}).at || s.at, kind: 'return', amount: -Math.min(s.returned, s.credit), ref: s });
    }
    for (const p of pays) rows.push({ at: p.at, kind: 'pay', amount: -p.amount, ref: p });
    rows.sort((a, b) => a.at - b.at);
    let bal = 0; for (const r of rows) { bal = C.r2(bal + r.amount); r.balance = bal; }
    return { owes: bal, bought: C.r2(sum(sales, s => s.total - (+s.returned || 0))), visits: sales.length, ledger: rows.reverse() };
  };
  C.debtors = state => state.customers.map(c => ({ c, owes: C.customerSummary(state, c.id).owes })).filter(x => x.owes > 0.004).sort((a, b) => b.owes - a.owes);

  /* ---------- buying ---------- */
  /** Receive stock from a supplier: stock goes up and each part's cost becomes the new price paid. */
  C.receive = (state, o, now = Date.now()) => {
    const items = [];
    for (const r of o.items || []) {
      const p = C.byId(state.parts, r.id); const qty = Math.floor(C.num(r.qty));
      if (!p || qty <= 0) continue;
      items.push({ id: p.id, fa: p.fa, en: p.en, partNo: p.partNo || '', qty, cost: Math.max(0, C.num(r.cost)) });
    }
    if (!items.length) throw err('empty');
    const total = C.r2(sum(items, i => i.qty * i.cost));
    const buy = { id: C.uid('b'), at: now, day: C.dayKey(now), supplier: o.supplier || '', items, total, paid: o.paid == null || o.paid === '' ? total : C.clamp(C.num(o.paid), 0, total), note: o.note || '' };
    const changes = [{ store: 'purchases', put: buy }];
    const add = {};
    for (const i of items) add[i.id] = add[i.id] ? { qty: add[i.id].qty + i.qty, cost: i.cost } : { qty: i.qty, cost: i.cost };
    for (const [id, a] of Object.entries(add)) {
      const p = C.byId(state.parts, id);
      changes.push({ store: 'parts', put: { ...p, stock: (+p.stock || 0) + a.qty, cost: a.cost > 0 ? a.cost : p.cost } });
      changes.push(logRow(id, 'in', a.qty, '', now, buy.id));
    }
    return { buy, changes };
  };
  /** Change one part's stock by hand: kind add | remove | count. */
  C.adjust = (state, id, kind, qty, note, now = Date.now()) => {
    const p = C.byId(state.parts, id); if (!p) throw err('not_found');
    const q = Math.floor(C.num(qty)); const cur = +p.stock || 0;
    const next = kind === 'count' ? Math.max(0, q) : kind === 'remove' ? Math.max(0, cur - Math.max(0, q)) : cur + Math.max(0, q);
    if (next === cur) return [];
    return [{ store: 'parts', put: { ...p, stock: next } }, logRow(id, kind === 'count' ? 'count' : next > cur ? 'in' : 'out', next - cur, note, now)];
  };
  /** How many to order so a low part is back to twice its minimum. */
  C.reorderQty = p => Math.max(1, Math.max(2 * (+p.min || 1), 1) - Math.max(0, +p.stock || 0));

  /* ---------- reports ---------- */
  C.report = (state, days) => {
    const set = new Set(days);
    const sales = state.sales.filter(s => set.has(s.day) && s.status !== 'void');
    const r = {};
    r.count = sales.length;
    r.gross = C.r2(sum(sales, s => s.sub));
    r.discount = C.r2(sum(sales, s => s.discount));
    r.returned = C.r2(sum(sales, s => s.returned));
    r.net = C.r2(sum(sales, s => s.total) - r.returned);
    const retCost = sum(sales, s => sum(s.returns || [], x => x.qty * ((s.items.find(l => l.id === x.id) || {}).cost || 0)));
    r.cost = C.r2(sum(sales, s => s.cost) - retCost);
    r.profit = C.r2(r.net - r.cost);
    r.credit = C.r2(sum(sales, s => s.credit));
    r.cashIn = C.r2(sum(sales, s => s.paid) + sum(state.payments.filter(p => set.has(p.day)), p => p.amount));
    r.collected = C.r2(sum(state.payments.filter(p => set.has(p.day)), p => p.amount));
    r.bought = C.r2(sum(state.purchases.filter(b => set.has(b.day)), b => b.total));
    r.pieces = sum(sales, s => sum(s.items, l => l.qty));
    const by = {}, cats = {};
    for (const s of sales) for (const l of s.items) {
      const k = l.id; by[k] = by[k] || { id: k, fa: l.fa, en: l.en, partNo: l.partNo, qty: 0, total: 0 };
      by[k].qty += l.qty; by[k].total += l.qty * l.price;
      const p = C.byId(state.parts, l.id); const ck = p ? p.cat : 'other';
      cats[ck] = (cats[ck] || 0) + l.qty * l.price;
    }
    r.top = Object.values(by).sort((a, b) => b.total - a.total);
    r.cats = Object.entries(cats).map(([key, total]) => ({ key, total: C.r2(total) })).sort((a, b) => b.total - a.total);
    r.byDay = days.map(d => ({ day: d, total: C.r2(sum(sales.filter(s => s.day === d), s => s.total - (+s.returned || 0))) }));
    return r;
  };

  /* ---------- storage (IndexedDB) ---------- */
  const DB_NAME = 'tractor-parts', DB_VER = 1;
  C.openDB = (name = DB_NAME) => new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') return rej(new Error('no_indexeddb'));
    const rq = indexedDB.open(name, DB_VER);
    rq.onupgradeneeded = () => { const db = rq.result; for (const s of ['kv', ...C.STORES]) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' }); };
    rq.onsuccess = () => res(rq.result);
    rq.onerror = () => rej(rq.error);
  });
  C.loadAll = async db => {
    const getAll = s => new Promise((res, rej) => { const rq = db.transaction(s).objectStore(s).getAll(); rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); });
    const state = C.emptyState();
    const kv = await getAll('kv');
    const g = id => kv.find(x => x.id === id);
    if (g('settings')) state.settings = C.mergeSettings(g('settings').value);
    if (g('cats')) state.cats = g('cats').value;
    for (const s of C.STORES) state[s] = await getAll(s);
    state.sales.sort((a, b) => a.at - b.at);
    return state;
  };
  C.save = (db, changes) => new Promise((res, rej) => {
    const stores = new Set(['kv']);
    for (const c of changes) stores.add(c.store === 'settings' || c.store === 'cats' ? 'kv' : c.store);
    const tx = db.transaction([...stores], 'readwrite');
    for (const c of changes) {
      if (c.store === 'settings' || c.store === 'cats') tx.objectStore('kv').put({ id: c.store, value: c.put });
      else if (c.put) tx.objectStore(c.store).put(c.put);
      else if (c.del) tx.objectStore(c.store).delete(c.del);
    }
    tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error('aborted'));
  });
  C.wipeAndLoad = (db, state) => new Promise((res, rej) => {
    const tx = db.transaction(['kv', ...C.STORES], 'readwrite');
    for (const s of ['kv', ...C.STORES]) tx.objectStore(s).clear();
    tx.objectStore('kv').put({ id: 'settings', value: state.settings });
    tx.objectStore('kv').put({ id: 'cats', value: state.cats });
    for (const s of C.STORES) for (const x of state[s] || []) tx.objectStore(s).put(x);
    tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
  });
  C.exportJSON = state => JSON.stringify({ format: 'tractor-parts/1', exported: new Date().toISOString(), ...state });
  C.importJSON = text => {
    const j = JSON.parse(String(text).replace(/^﻿/, '').trim());
    if (!j || j.format !== 'tractor-parts/1' || !Array.isArray(j.parts)) throw err('not_backup');
    const s = C.emptyState();
    s.settings = C.mergeSettings(j.settings); if (Array.isArray(j.cats)) s.cats = j.cats;
    for (const k of C.STORES) if (Array.isArray(j[k])) s[k] = j[k];
    return s;
  };
  /** CSV that Excel opens with Dari text intact. */
  C.csv = rows => '﻿' + rows.map(r => r.map(v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\r\n');

  root.TPCore = C;
  if (typeof module !== 'undefined') module.exports = C;
})(typeof window !== 'undefined' ? window : globalThis);
