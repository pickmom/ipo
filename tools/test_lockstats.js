/* lockstats.js의 계산 시험. 숫자는 모두 지어낸 것이다. */
const assert = require('assert');
globalThis.Logic = require('../logic.js');
const S = require('../lockstats.js');
const near = (a, b) => assert(Math.abs(a - b) < 1e-6, `${a} != ${b}`);

const dates = Array.from({ length: 16 }, (_, i) => `2026-03-${String(i + 2).padStart(2, '0')}`), fill = f => dates.map((_, i) => f(i));
const index = { KOSPI: Object.fromEntries(dates.map((d, i) => [d, 100 + i])), KOSDAQ: Object.fromEntries(dates.map(d => [d, 100])) };
const rel = (close, more) => ({ after: '1개월', release: dates[5], at: 5, dates, open: fill(() => 1), close, volume: fill(() => 1), ...more });
const stock = (name, more) => ({ id: name, name, listing: '2026-02-05', price: 1000, lockups: [{ after: '1개월', date: dates[5], pct: 3 }], check: { rate: 1200 }, result: { locks: [{ after: '없음', pct: 55 }, { after: '3개월', pct: 45 }] }, ...more });
const file = (name, r, market = 'KOSPI') => ({ name, listing: '2026-02-05', market, releases: [r] });

/* 해제일까지 10% 내리고, 그 뒤 20% 오름 */
const plain = fill(i => i < 5 ? 2000 : i < 15 ? 1800 : 2160);
/* 같은 움직임인데 해제 다음 날 1주가 2주로 나뉨. 상장 뒤 이 구간 앞에서도 절반이 된 적이 있음 */
const split = plain.map((v, i) => (i < 6 ? v : v / 2) / 2);
const lock = { index, stocks: [file('가', rel(plain)), file('나', rel(split, { factor: { 6: .5 }, since: .5 }), 'KOSDAQ'), file('다', rel(plain)), file('라', { ...rel(plain), dates: dates.slice(0, 12) }), file('마', rel(plain))] };
const l = S.cases([stock('가'), stock('나'), stock('다', { spac: true }), stock('라'), stock('마', { lockPartial: true })], lock);
assert.deepEqual(l.map(x => x.name), ['가', '나', '마'], '스팩과 덜 찬 해제는 뺀다');
for (const x of l) { near(x.pre, -10); near(x.post, 20); near(x.pos, 100); }
assert.deepEqual(l[0].won, [2000, 1800, 2160]); assert.equal(l[0].fit, null); assert.equal(l[0].moved, false);
assert.deepEqual(l[1].won, [1000, 900, 540], '가격은 그날 실제 가격'); assert.equal(l[1].fit, 500, '공모가도 해제 전날 기준으로'); assert.equal(l[1].moved, true);
near(l[0].mpre, 5); near(l[0].mpost, (115 / 105 - 1) * 100); near(l[1].mpost, 0);
assert.equal(l[0].held, 45); assert.equal(l[2].pct, null, '기관 물량만 아는 종목은 물량으로 나누지 않는다');
assert(S.SPLIT.good.bands[0].has(l[0])); assert(S.SPLIT.pct.bands[1].has(l[0])); assert(!S.SPLIT.pct.bands.some(b => b.has(l[2])));
for (const k in S.SPLIT) for (const v of [0, 1, 5, 10, 40, 50, 100, 500, 1000]) assert.equal(S.SPLIT[k].bands.filter(b => b.has({ pct: v, pos: v, rate: v, held: v })).length, 1, `${k} ${v}: 꼭 한 칸에만 들어간다`);

assert.equal(S.median([3, 1, 2]), 2); assert.equal(S.median([4, 1, 2, 3]), 2.5); assert.equal(S.median([]), null);
const five = v => v.map(post => ({ pre: 1, post, mpre: 0, mpost: 2 }));
assert.deepEqual(S.sum(five([1, 2, 3, 4])), { n: 4, pre: null, post: null, up: null }, '너무 적으면 건수만');
assert.deepEqual(S.sum(five([-1, 1, 3, 4, 5])), { n: 5, pre: 1, post: 3, up: 80 });
assert.deepEqual(S.sum(five([-1, 1, 3, 4, 5]), true), { n: 5, pre: 1, post: 1, up: 60 });
assert.equal(S.flow(l).length, 16); near(S.flow(l)[5].r, -10);

const dd = S.daily([l[0]]), dn = S.daily([l[0]], true);
assert.deepEqual(dd.map(d => d.n).slice(0, 7), [-5, -4, -3, -2, -1, 0, 1]);
near(dd[5].day, -10); near(dd[5].cum, -10); near(dd[15].day, 20); assert.equal(dd[5].down, 100); assert.equal(dd[4].down, 0); near(dd[5].m, 5);
near(dn[5].cum, -15); near(dn[5].day, -10 - (105 / 104 - 1) * 100); assert.equal(dn[4].down, 100, '제자리여도 지수가 올랐으면 지수보다 내린 것');
near(l[1].day[6], 0, '나뉜 날은 내린 것이 아니다'); assert.equal(l[1].close[6], 450);

const done = Array.from({ length: 12 }, (_, i) => ({ after: '1개월', pct: i < 10 ? 3 : 20 }));
const soon = (pct, date = '2026-04-10', more) => S.upcoming([stock('바', { lockups: [{ after: '1개월', date, pct }], ...more })], done, '2026-04-01');
assert.deepEqual([soon(3)[0].like.length, soon(3)[0].band], [10, '1~5%']);
assert.deepEqual([soon(20)[0].like.length, soon(20)[0].band], [12, ''], '비슷한 사례가 적으면 시점만 같은 사례');
assert.equal(soon(3, undefined, { lockPartial: true })[0].like.length, 12);
assert.equal(soon(3, '2026-06-01').length + soon(3, '2026-03-31').length, 0);
const next = [stock('나', { lockups: [{ after: '3개월', date: '2026-05-05', pct: 3 }] })];
assert.deepEqual([S.upcoming(next, [], '2026-04-10', { lock })[0].offer, S.upcoming(next, [], '2026-04-10', { lock })[0].fit], [1000, 250], '공모가는 사례가 없어도 나오고, 그동안의 분할을 맞춘다');
assert.equal(S.upcoming([stock('나', { price: null, lockups: next[0].lockups })], [], '2026-04-10', { base: () => 700 })[0].offer, 700);
const now = more => S.upcoming(next, [], '2026-04-10', { lock: { ...lock, last: [{ name: '나', listing: '2026-02-05', date: '2026-04-09', close: 300, ...more }] } })[0];
assert.equal(S.upcoming(next, [], '2026-04-10', { lock })[0].now, null, '최근 주가가 없으면 비운다');
near(now({ factor: .25 }).now.pos, 20); assert.equal(now({ factor: .25 }).fit, 250); near(now().now.pos, -70);
console.log('보호예수 통계 시험 통과');
