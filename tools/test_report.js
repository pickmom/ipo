const assert = require('node:assert'), { month, figures, groups, carry, equal, place } = require('../report.js');
const s = (name, listing, o) => ({ id: name, name, listing, price: 100, low: 80, high: 100, result: { equalAvg: 2 }, ...o });
const stocks = [s('가', '2026-12-10'), s('나', '2026-12-28'), s('다', '2026-11-20'), s('라', '2026-12-11', { spac: true }), s('마', '2026-12-12', { withdrawn: true }), s('바', '2026-12-15')];
const paths = new Map([
  ['가2026-12-10', { dates: ['2026-12-10', '2026-12-11', '2027-01-04'], close: [200, 120, 999], factor: { 1: .5 } }],   // 무상증자로 기준가가 절반
  ['나2026-12-28', { dates: ['2026-12-28'], close: [90] }],
  ['다2026-11-20', { dates: ['2026-11-20', '2026-11-30', '2026-12-10'], close: [150, 50, 80] }]]);
const find = x => ({ base: 100, days: [{ date: x.listing, open: 160 }] });
const m = month(stocks, paths, find, '2026-12'), p = month(stocks, paths, find, '2026-11'), r = v => Math.round(v * 10) / 10;
assert.deepEqual([m.n, m.spac, m.out, m.asof], [3, 1, ['바'], '2026-12-28']);
assert.deepEqual(m.list.map(x => [x.name, r(x.first), r(x.end), x.n, x.turn == null ? null : r(x.turn), x.later]), [['가', 100, 140, 1, 20, null], ['나', -10, -10, 0, null, null]]);
assert.deepEqual([groups(m).up.length, groups(m).down.length, groups(m).wait.length], [1, 0, 1]);
const f = figures(m); assert.deepEqual([f.openUp, f.firstUp, r(f.first), r(f.end)], [2, 1, 45, 65]);
assert.deepEqual(carry(p, '2026-12', () => null).map(x => [r(x.end), r(x.now), r(x.run)]), [[-50, -20, 60]]);
assert.deepEqual(carry(p, '2026-12', () => ({ date: '2026-12-28', close: 200, factor: 2 })).map(x => [r(x.now), r(x.run)]), [[0, 100]]);
const e = equal(m); assert.deepEqual([e.open, e.first, e.end].map(r), [240, 180, 260]);
assert.deepEqual([70, 80, 90, 100, 110].map(price => place({ offer: price, low: 80, high: 100 })), ['하단 미만', '하단', '범위 안', '상단', '상단 초과']);
console.log('report 시험 통과');
