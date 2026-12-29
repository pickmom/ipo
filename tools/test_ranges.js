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
console.log('조건별 수익률 계산 시험 통과');
