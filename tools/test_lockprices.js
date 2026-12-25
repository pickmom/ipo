/* lockprices.js의 등락률 시험. 숫자는 지어낸 것이다. */
const assert = require('assert');
globalThis.Logic = require('../logic.js');
const { days } = require('../lockprices.js');
const r = { at: 1, dates: ['2026-01-02', '2026-01-05', '2026-01-06'], open: [1, null, 1], close: [1000, 1000, 525], volume: [1, 0, 1], factor: { 0: .3, 2: .5 } };
const l = days(r, { '2026-01-02': 100, '2026-01-06': 90 });
assert.equal(l[1].r, 0); assert.equal(l[1].halt, true); assert.equal(l[1].m, null);
assert(Math.abs(l[2].r - 5) < 1e-9, '기준가가 절반이 된 날은 떨어진 것이 아니라 5% 오른 것');
assert(Math.abs(l[2].m + 10) < 1e-9);
assert.equal(days(r)[2].m, null, '지수가 없어도 된다');
console.log('해제 전후 주가 화면 시험 통과');
