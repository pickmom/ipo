const assert = require('node:assert'), { calc, list } = require('../returns.js');
const day = (date, open, high, close) => ({ date, open, high, low: 1, close, volume: 1, value: 1 });
const px = {
  가: { base: 1000, days: [day('2025-03-03', 2000, 3000, 1500), day('2025-03-04', 1, 1, 1400), day('2025-03-05', 1, 1, 900), day('2025-03-06', 1, 1, 9999)] },
  나: { base: 10000, days: [day('2025-04-01', 11000, 12000, 8000), day('2025-04-02', 1, 1, 10000), day('2025-04-03', 1, 1, 10000)] },
  다: { base: 500, days: [day('2025-05-02', 1000, 1000, 1000), day('2025-05-07', 1, 1, 1000), day('2025-05-08', 1, 1, 1000)] },
  새: { base: 500, days: [day('2026-12-22', 1000, 1000, 1000)] },
  스팩: { base: 2000, days: [day('2024-02-01', 4000, 5000, 2000), day('2024-02-02', 1, 1, 1990), day('2024-02-05', 1, 1, 2000)] }
};
const s = (name, listing, o) => ({ name, listing, price: px[name]?.base, result: { equalAvg: 0.5 }, ...o });
const all = [s('가', '2025-03-03', { result: { equalAvg: 2 } }), s('나', '2025-04-01'), s('다', '2025-05-02', { result: { equalAvg: 0 } }), s('새', '2026-12-22'),
  s('없음', '2025-06-02'), s('철회', '2025-06-02', { withdrawn: true }), s('앞날', '2027-01-04'), s('옛날', '2023-12-20'), s('스팩', '2024-02-01', { spac: true, price: null, result: { equalAvg: 10 } })];
const run = o => calc(all, x => px[x.name] || null, { today: '2026-12-24', ...o });
let t = run({});
assert.deepEqual([t.used.length, t.paid.length, t.wait, t.noPrice, t.noQty], [3, 2, ['새'], ['없음'], ['다']]);
assert.equal(t.rows[0].pct, (100 + 10 + 100) / 3);
assert.deepEqual(t.rows.map(r => r.sum), [2000 + 500, 4000 + 1000, 1000 - 1000, 800, -200]);
assert.equal(t.rows[0].avg, 1250);
t = run({ one: true }); assert.equal(t.paid.length, 3); assert.equal(t.rows[0].sum, 1000 + 1000 + 500);
t = run({ year: '2024' }); assert.equal(t.used.length, 0); assert.equal(t.rows[0].pct, null);
t = run({ spac: true, year: '2024' }); assert.deepEqual([t.rows[0].pct, t.rows[0].sum, t.rows[3].sum], [100, 20000, -100]);
t = run({}); let l = list(t);
assert.deepEqual(l.map(x => x.name), ['다', '나', '가']);
assert.deepEqual(l.map(x => x.at[0].won), [null, 500, 2000]); assert.equal(l[2].at[4].pct.toFixed(6), '-10.000000');
assert.deepEqual(list(t, 1).map(x => x.name), ['가', '다', '나']);
assert.equal(l.reduce((a, x) => a + (x.at[1].won || 0), 0), t.rows[1].sum);
console.log('균등 배정 수익률 계산 시험 통과');
