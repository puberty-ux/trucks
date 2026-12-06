// Rules of the shop, tested under Node: node --test test/core.test.js
const test = require('node:test');
const assert = require('node:assert');
const C = require('../app/js/core.js');
require('../app/js/seed.js');
require('../app/js/i18n.js');

function shop() {
  const s = C.emptyState();
  C.apply(s, globalThis.TPSeed().map(p => ({ store: 'parts', put: p })));
  C.apply(s, [{ store: 'customers', put: { id: 'c1', name: 'Haji Karim', created: 1 } }]);
  return s;
}
const part = (s, id) => C.byId(s.parts, id);

test('every word has Dari and English', () => {
  const { en, fa } = globalThis.TPI18N;
  for (const k of Object.keys(en)) { assert.ok(en[k], 'en ' + k); assert.ok(fa[k], 'fa ' + k); }
});

test('search finds parts by Dari, English, number and tractor', () => {
  const s = shop();
  assert.ok(C.search(s.parts, 'فلتر روغن').some(p => p.id === 'p-ex-13'));
  assert.ok(C.search(s.parts, 'oil filter').some(p => p.id === 'p-ex-13'));
  assert.deepStrictEqual(C.search(s.parts, 'flt301').map(p => p.id), ['p-ex-13']);
  assert.ok(C.search(s.parts, 'mtz').length >= 3);
  assert.ok(C.search(s.parts, '', 'filters').every(p => p.cat === 'filters'));
  assert.ok(C.search(s.parts, '۶۲۰۵').some(p => p.partNo === 'BRG-6205')); // Persian digits
});

test('a cash sale takes stock and records the bill', () => {
  const s = shop();
  const before = part(s, 'p-ex-13').stock;
  const r = C.sell(s, { cart: [{ id: 'p-ex-13', qty: 3 }, { id: 'p-ex-56', qty: 1 }], discount: '50' }, Date.UTC(2026, 11, 6, 8));
  C.apply(s, r.changes);
  assert.strictEqual(part(s, 'p-ex-13').stock, before - 3);
  const belt = part(s, 'p-ex-56').price;
  assert.strictEqual(r.sale.sub, 3 * 350 + belt);
  assert.strictEqual(r.sale.total, 3 * 350 + belt - 50);
  assert.strictEqual(r.sale.paid, r.sale.total);
  assert.strictEqual(r.sale.credit, 0);
  assert.strictEqual(r.sale.no, 1001);
  assert.strictEqual(s.stockLog.filter(l => l.kind === 'sale').length, 2);
});

test('credit needs a customer and shows on their account', () => {
  const s = shop();
  assert.throws(() => C.sell(s, { cart: [{ id: 'p-ex-1', qty: 1 }], paid: 0 }), e => e.code === 'need_customer');
  const r = C.sell(s, { cart: [{ id: 'p-ex-1', qty: 1 }], customer: 'c1', paid: 2500 });
  C.apply(s, r.changes);
  assert.strictEqual(r.sale.credit, 10000);
  assert.strictEqual(C.customerSummary(s, 'c1').owes, 10000);
  C.apply(s, [{ store: 'payments', put: { id: 'y1', customer: 'c1', amount: 4000, at: Date.now(), day: C.dayKey() } }]);
  assert.strictEqual(C.customerSummary(s, 'c1').owes, 6000);
  assert.strictEqual(C.debtors(s)[0].owes, 6000);
});

test('a changed price on the bill is used', () => {
  const s = shop();
  const p = C.price(s, { cart: [{ id: 'p-ex-13', qty: 2, price: '300' }] });
  assert.strictEqual(p.total, 600);
});

test('cancelling a bill returns stock and removes the credit', () => {
  const s = shop();
  const before = part(s, 'p-ex-25').stock;
  const r = C.sell(s, { cart: [{ id: 'p-ex-25', qty: 2 }], customer: 'c1', paid: 0 });
  C.apply(s, r.changes);
  C.apply(s, C.voidSale(s, r.sale.id, 'wrong part'));
  assert.strictEqual(part(s, 'p-ex-25').stock, before);
  assert.strictEqual(C.customerSummary(s, 'c1').owes, 0);
  assert.strictEqual(C.report(s, [r.sale.day]).net, 0);
  assert.throws(() => C.voidSale(s, r.sale.id), e => e.code === 'not_found');
});

test('returning some parts puts them back and lowers the sale', () => {
  const s = shop();
  const before = part(s, 'p-ex-13').stock;
  const r = C.sell(s, { cart: [{ id: 'p-ex-13', qty: 4 }] });
  C.apply(s, r.changes);
  C.apply(s, C.returnItems(s, r.sale.id, [{ id: 'p-ex-13', qty: 1 }]));
  assert.strictEqual(part(s, 'p-ex-13').stock, before - 3);
  assert.strictEqual(C.report(s, [r.sale.day]).net, 3 * 350);
  // cannot return more than was sold
  C.apply(s, C.returnItems(s, r.sale.id, [{ id: 'p-ex-13', qty: 99 }]));
  assert.strictEqual(part(s, 'p-ex-13').stock, before);
  assert.throws(() => C.returnItems(s, r.sale.id, [{ id: 'p-ex-13', qty: 1 }]), e => e.code === 'nothing');
});

test('receiving stock adds it and updates the buy price', () => {
  const s = shop();
  const before = part(s, 'p-ex-14').stock;
  const r = C.receive(s, { supplier: '', items: [{ id: 'p-ex-14', qty: '10', cost: '190' }] });
  C.apply(s, r.changes);
  assert.strictEqual(part(s, 'p-ex-14').stock, before + 10);
  assert.strictEqual(part(s, 'p-ex-14').cost, 190);
  assert.strictEqual(r.buy.total, 1900);
});

test('stock count, low stock and reorder', () => {
  const s = shop();
  C.apply(s, C.adjust(s, 'p-ex-13', 'count', 2, ''));
  assert.strictEqual(part(s, 'p-ex-13').stock, 2);
  assert.strictEqual(C.stockState(part(s, 'p-ex-13')), 'low');
  assert.strictEqual(C.reorderQty(part(s, 'p-ex-13')), 18);
  C.apply(s, C.adjust(s, 'p-ex-13', 'remove', 5, 'broken'));
  assert.strictEqual(C.stockState(part(s, 'p-ex-13')), 'out');
  assert.deepStrictEqual(C.adjust(s, 'p-ex-13', 'count', 0, ''), []);
});

test('report profit is sales minus buy price', () => {
  const s = shop();
  const r = C.sell(s, { cart: [{ id: 'p-ex-13', qty: 2 }] });
  C.apply(s, r.changes);
  const rep = C.report(s, [r.sale.day]);
  assert.strictEqual(rep.net, 700);
  assert.strictEqual(rep.profit, 700 - 2 * 220);
  assert.strictEqual(rep.top[0].qty, 2);
  assert.strictEqual(rep.cats[0].key, 'filters');
});

test('backup round trip', () => {
  const s = shop();
  const back = C.importJSON(C.exportJSON(s));
  assert.strictEqual(back.parts.length, s.parts.length);
  assert.throws(() => C.importJSON('{"format":"other"}'));
  assert.ok(C.csv([['a,b', 'c"d']]).includes('"a,b","c""d"'));
});
