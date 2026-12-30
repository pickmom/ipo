const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
globalThis.Trends = require('../trends.js'); const { calc, CONDS } = require('../ranges.js'), lock = CONDS[0];
const px = o => ({ base: 1000, days: [{ date: o.d || '2026-01-05', open: o.open, close: 1, halt: o.halt }] });
const P = { a: px({ open: 1000 }), b: px({ open: 1001 }), c: px({ open: 2000 }), d: px({ open: 900 }), e: px({ open: 1999 }), old: px({ open: 1500, d: '2025-08-31' }), halt: px({ open: 0, halt: true }), sp: px({ open: 3000 }), nov: px({ open: 3000 }) };
const s = (name, lockPct, o) => ({ id: name, name, listing: '2026-01-05', price: 1000, check: { lockPct }, ...o });
const all = [s('a', 9.99), s('b', 0), s('c', 10), s('d', 39.99), s('e', 40), s('old', 100, { listing: '2025-08-31' }), s('halt', 5), s('sp', 5, { spac: true }), s('nov', null), s('off', 5, { withdrawn: true }), s('later', 5, { listing: '2026-02-01' })];
let t = calc(all, x => P[x.name] || null, lock, { today: '2026-01-31' });
assert.deepEqual(t.bins.map(b => [b.name, b.n, b.up, b.twice]), [['10% 미만', 2, 1, 0], ['10~20%', 1, 1, 1], ['20~40%', 1, 0, 0], ['40% 이상', 1, 1, 0]]);
assert.deepEqual([t.n, t.noPrice, t.noValue], [5, ['halt'], ['nov']]); assert.equal(t.bins[0].mid.toFixed(3), '0.050');
t = calc(all, x => P[x.name] || null, lock, { old: true, today: '2026-01-31' }); assert.deepEqual([t.n, t.bins[3].n], [1, 1]);
/* 실제 자료: [공모주 리포트] 4편(2026-12-24까지)의 표와 같아야 한다. */
const read = f => JSON.parse(fs.readFileSync(path.join(__dirname, '..', f))), key = x => x.name.replace(/\s/g, ''), prices = read('prices.json').stocks;
const real = [...new Map([...read('dart-past.json').stocks, ...read('dart.json').stocks].map(x => [x.id, x])).values()], find = x => prices.find(p => p.listing === x.listing && key(p) === key(x));
t = calc(real, find, lock, { today: '2026-12-24' });
console.log(process.argv[2] ? [t, calc(real, find, lock, { old: true, today: '2026-12-24' })].map(t => [t.n, t.noPrice, t.noValue, t.bins.map(b => [b.n, b.up, b.twice, b.mid.toFixed(1)].join('/'))]) : '');
assert.deepEqual(t.bins.map(b => [b.n, b.up, b.twice, Math.round(b.mid)]), [[37, 23, 12, 47], [13, 11, 4, 60], [9, 9, 4, 98], [24, 24, 23, 241]]);
/* 나머지 여섯 조건(2026-12-24까지). 글에 쓰는 숫자와 같아야 한다. [종목 수, 높게 시작, 두 배 이상, 중앙값] */
const PIN = {
  rate: [[[24, 11, 6, -1], [24, 21, 13, 105], [35, 35, 24, 158]], [[28, 17, 0, 6], [51, 44, 13, 58], [51, 44, 22, 81]]],
  float: [[[35, 32, 24, 136], [30, 21, 12, 76], [18, 14, 7, 63]], [[65, 57, 27, 75], [41, 32, 6, 44], [22, 15, 1, 23]]],
  band: [[[9, 6, 5, 112], [9, 2, 0, -8], [0, 0, 0, 0], [65, 59, 38, 113], [0, 0, 0, 0]], [[15, 10, 0, 7], [7, 3, 0, 0], [0, 0, 0, 0], [57, 50, 17, 56], [51, 42, 18, 67]]],
  lock2: [[[18, 7, 4, -2], [10, 5, 3, 10], [22, 22, 7, 83], [33, 33, 29, 206]], [[85, 61, 15, 33], [31, 30, 15, 93], [12, 12, 4, 72], [2, 2, 1, 93]]],
  float2: [[[50, 45, 33, 129], [22, 15, 8, 55], [11, 7, 2, 20]], [[71, 63, 30, 75], [39, 29, 4, 42], [18, 12, 0, 13]]],
  sub: [[[20, 8, 4, -2], [19, 15, 5, 60], [44, 44, 34, 168]], [[33, 17, 0, 2], [36, 30, 5, 36], [61, 58, 30, 98]]]
};
for (const [id, eras] of Object.entries(PIN)) eras.forEach((want, old) => assert.deepEqual(calc(real, find, CONDS.find(c => c.id === id), { old: !!old, today: '2026-12-24' }).bins.map(b => [b.n, b.up, b.twice, b.n ? Math.round(b.mid) : 0]), want, id));
/* 환매청구권은 2024년부터 통째로 센다. */
const pb = CONDS.find(c => c.id === 'putback'), g = calc(real, find, pb, { old: true, today: '2026-12-24' });
assert.deepEqual(g.bins.map(b => [b.n, b.up, b.twice, Math.round(b.mid)]), [[33, 22, 11, 31], [180, 150, 67, 70]]); assert.ok(g.bins[0].list.every(x => /^[36]개월$/.test(x.tag)));
/* 여는 날: 그날부터 열리고, 날짜가 빈 조건은 열리지 않는다. */
const { live, OPEN } = require('../ranges.js'), keep = { ...OPEN }, ids = d => live(d).map(c => c.id);
for (const [id, d] of Object.entries(OPEN)) assert.ok(d === '' || /^20\d\d-\d\d-\d\d$/.test(d), id); for (const c of CONDS) assert.ok(c.id in OPEN, c.id);
Object.assign(OPEN, { lock: '2026-12-30', rate: '2027-01-01', float: '2027-01-02', putback: '', band: '2027-01-06', lock2: '', float2: '', sub: '' });
assert.deepEqual([ids('2026-12-29'), ids('2026-12-31'), ids('2027-01-01'), ids('2027-02-01')], [[], ['lock'], ['lock', 'rate'], ['lock', 'rate', 'float', 'band']]); Object.assign(OPEN, keep);
/* 1.5배 이상으로 시작한 종목(2026-12-24까지). 두 배 이상도 함께 센다. */
const HALF = { lock: [[17, 8, 9, 24], [40, 17, 6, 2]], rate: [[8, 19, 31], [4, 28, 33]], float: [[31, 17, 10], [40, 18, 6]], putback: [[13, 110]], band: [[6, 0, 0, 52, 0], [3, 1, 0, 30, 31]], lock2: [[5, 3, 18, 32], [31, 24, 8, 2]], float2: [[42, 12, 4], [44, 16, 4]], sub: [[6, 11, 41], [3, 14, 48]] };
for (const c of CONDS) HALF[c.id].forEach((want, old) => assert.deepEqual(calc(real, find, c, { old: !!old, today: '2026-12-24' }).bins.map(b => b.half), want, c.id));
assert.deepEqual(calc([s('x', 5, { price: 1000 }), s('y', 5)], x => px({ open: x.name === 'x' ? 1500 : 1499 }), lock, { today: '2026-01-31' }).bins[0].half, 1);
console.log('조건별 수익률 계산 시험 통과');
