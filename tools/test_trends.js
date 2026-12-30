const assert = require('node:assert'), { monthly, years, timing, allot } = require('../trends.js'), Returns = require('../returns.js');
const day = (date, open, close) => ({ date, open, high: 9999, low: 1, close, volume: 1, value: 1 });
const px = {
  가: { base: 1000, days: [day('2025-03-03', 2000, 1500), day('2025-03-04', 1, 1400), day('2025-03-05', 1, 1500)] },
  나: { base: 1000, days: [day('2025-03-20', 800, 900), day('2025-03-21', 1, 990), day('2025-03-24', 1, 600)] },
  다: { base: 500, days: [day('2026-01-02', 1000, 1000), day('2026-01-05', 1, 1300), day('2026-01-06', 1, 1010)] },
  새: { base: 500, days: [day('2026-02-20', 600, 750)] },
  스팩: { base: 2000, days: [day('2025-03-05', 4000, 2000), day('2025-03-06', 1, 1990), day('2025-03-07', 1, 2000)] }
};
const s = (name, listing, equalAvg, o) => ({ id: name, name, listing, price: px[name]?.base, result: equalAvg == null ? undefined : { equalAvg }, ...o });
const all = [s('가', '2025-03-03', .4), s('나', '2025-03-20', 1), s('다', '2026-01-02', 7), s('새', '2026-02-20', .99), s('오늘', '2026-02-23'),
  s('철회', '2025-03-04', 3, { withdrawn: true }), s('앞날', '2026-03-04', 3), s('옛날', '2023-12-20', 3), s('스팩', '2025-03-05', 10, { spac: true, price: null })];
const today = '2026-02-23', find = x => px[x.name] || null;
let m = monthly(all, find, { today });
assert.equal(m.length, 26); assert.deepEqual([m[0].k, m.at(-1).k], ['2024-01', '2026-02']);
const at = k => m.find(x => x.k === k);
assert.equal(at('2025-03').n, 2); assert.equal(at('2025-03').pct.toFixed(6), '20.000000');
assert.deepEqual([at('2025-04').n, at('2025-04').pct], [0, null]);
assert.deepEqual([at('2026-02').n, at('2026-02').pct], [2, 50]);   // 주가가 아직 없는 '오늘'은 종목 수에만 들어간다
assert.deepEqual(years(m).map(y => [y.y, y.n, y.pct == null ? null : Math.round(y.pct)]), [['2026', 3, 75], ['2025', 2, 20], ['2024', 0, null]]);
assert.equal(monthly(all, find, { today, spac: true }).reduce((t, x) => t + x.n, 0), 1);
const c = Returns.calc(all, find, { today }), t = timing(c.used);
assert.deepEqual(c.used.map(x => x.name), ['가', '나', '다']);
assert.deepEqual(t.map(x => [x.early, x.same, x.late]), [[1, 1, 1], [1, 0, 2], [1, 1, 1]]);
assert.deepEqual(t[0].bins, [0, 1, 1, 0, 1]); t.forEach(x => assert.equal(x.bins.reduce((a, b) => a + b), 3));
assert.equal(t[1].mid.toFixed(6), '10.000000');
assert.equal(c.first.n, 3); assert.equal(c.first.mid.toFixed(6), '50.000000'); assert.equal(c.first.below, 1); assert.equal(c.first.mean, c.rows[2].pct);
const a = allot(all, { today });
assert.deepEqual([a.n, a.under, a.mid.toFixed(3), a.out], [4, 2, '0.995', ['오늘']]); assert.deepEqual(a.sizes, [1, 1, 1, 0, 1]);
assert.deepEqual([allot(all, { today, year: '2025' }).n, allot(all, { today, spac: true }).mean], [2, 10]);
/* 5거래일: 최고가가 같으면 앞선 날, 다섯 날이 안 된 종목은 기다린다. */
const { five } = require('../trends.js'), d5 = (d, hs, cs) => hs.map((h, i) => ({ date: `${d.slice(0, 8)}${String(+d.slice(8) + i).padStart(2, '0')}`, open: 100, high: h, low: 1, close: cs[i] }));
const p5 = { A: { days: d5('2026-01-05', [200, 200, 150, 150, 150], [150, 160, 150, 140, 151]) }, B: { days: d5('2026-01-05', [110, 120, 130, 140, 150], [100, 90, 110, 120, 130]) }, C: { days: d5('2026-01-20', [110, 120], [1, 1]) }, D: { days: d5('2025-06-02', [110, 120], [1, 1]) } };
const f = five([s('A', '2026-01-05'), s('B', '2026-01-05'), s('C', '2026-01-20'), s('D', '2025-06-02')], x => p5[x.name], { today: '2026-01-22' });
assert.deepEqual([f.n, f.top, f.wait, f.noPrice], [2, [1, 0, 0, 0, 1], ['C'], ['D']]);
assert.deepEqual(f.rows.map(x => [x.up, x.same, x.down]), [[1, 1, 0], [1, 0, 1], [1, 1, 0], [1, 0, 1], [2, 0, 0]]);
console.log('월별 추이, 매도 시점, 배정 수량 계산 시험 통과');
