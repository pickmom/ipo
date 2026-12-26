/* 내 통계의 월별 화면 계산 확인: node tools/test_monthstats.js */
const assert = require('assert'), L = require('../logic.js');
const r = (o) => ({ offer: 10000, alloc: 2, subFee: 2000, tax: 0, fee: 0, subEnd: '2026-11-20', owner: '본인', broker: '가', name: '하나', sells: [], ...o });
const recs = [
  r({ sells: [{ date: '2026-12-01', price: 15000, qty: 1 }, { date: '2027-01-05', price: 9000, qty: 1 }] }),
  r({ owner: '배우자', sells: [{ date: '2026-12-03', price: 20000, qty: 2, cost: 100 }] }),
  r({ name: '둘', alloc: 0, refund: '2026-12-02' }),
  r({ name: '보유', subEnd: '2026-12-10' }), r({ name: '대기', alloc: null, subEnd: '2026-12-11' })
];
const d = L.monthStats(recs, '2026-12'), j = L.monthStats(recs, '2027-01');
assert.equal(d.net, 3000 + 17900 - 2000); assert.equal(d.basis, 30000); assert.equal(d.fees, 2000 + 2100 + 2000);
assert.deepEqual([d.items.length, d.tried, d.got], [3, 1, 1]);
assert.equal(j.net, -1000); assert.equal(j.fees, 0); assert.equal(j.items[0].sells.length, 1);
/* 달마다 더한 값은 월별 막대와 같아야 한다 */
for (const y of ['2026', '2027']) L.stats(recs, y).months.forEach((n, i) => assert.equal(L.monthStats(recs, `${y}-${String(i + 1).padStart(2, '0')}`).net, n));
const g = L.groupBy(d.items, x => x.name);
assert.deepEqual(g.map(x => [x.name, x.net]), [['하나', 20900], ['둘', -2000]]); assert.equal(g[0].items[0].r.owner, '배우자');
console.log('ok');
