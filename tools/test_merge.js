const assert = require('node:assert'), { mergeDart } = require('../store.js');
const auto = o => ({ id: 'd1', name: '인터엑스', spac: false, withdrawn: false, brokers: '한국/BNK', subStart: '2026-12-09', subEnd: '2026-12-10', refund: '2026-12-14', listing: '', low: 10000, high: 13000, price: 8000, url: 'u', updated: '2026-12-20', notes: [], ...o });
const hand = o => ({ id: 'h1', name: '인터엑스', spac: false, withdrawn: false, brokers: '한국', subStart: '2026-12-09', subEnd: '2026-12-10', refund: '', listing: '2026-12-21', low: 10000, high: 13000, price: 8000, memo: '내 메모', seq: 1, updated: '2026-12-19', ...o });
let [s, ...rest] = mergeDart([hand()], [auto()]);
assert.equal(rest.length, 0); assert.equal(s.id, 'h1'); assert.equal(s.brokers, '한국'); assert.equal(s.listing, '2026-12-21');
assert.equal(s.refund, '2026-12-14'); assert.equal(s.memo, '내 메모');
[s] = mergeDart([hand()], [auto({ subStart: '2026-12-16', subEnd: '2026-12-17' })]);
assert.equal(s.subStart, '2026-12-09'); assert.match(s.memo, /청약 시작일이 12월 16일로/);
[s] = mergeDart([hand()], [auto({ withdrawn: true, refund: '', price: null })]);
assert.equal(s.withdrawn, true); assert.equal(s.refund, ''); assert.match(s.memo, /철회신고서/);
[s] = mergeDart([], [auto()]);
assert.match(s.memo, /자동으로.*상장일은 아직/); assert.equal(s.listing, ''); assert.ok(!('notes' in s));
assert.equal(mergeDart([], [auto({ subStart: '', subEnd: '' })]).length, 0);
assert.equal(mergeDart([hand({ name: '우리투자제1호스팩' })], [auto({ name: '우리투자제1호기업인수목적(주)' })]).length, 1);
assert.equal(mergeDart([hand({ subStart: '2026-03-02', subEnd: '2026-03-03', listing: '' })], [auto()]).length, 2);
[s] = mergeDart([hand({ price: 9000 })], [auto()]); assert.equal(s.price, 9000); assert.match(s.memo, /공모가가 8,000원으로/);
assert.deepEqual(mergeDart([hand()], []), [hand()]);
assert.equal(mergeDart([hand({ name: '신영해피투모로우제12호스팩', spac: true, subStart: '', subEnd: '', listing: '2026-12-03' })], [auto({ name: '신영스팩12호', spac: true, subStart: '2026-11-24', listing: '2026-12-03' })]).length, 1);
assert.equal(mergeDart([hand({ name: '신영스팩11호', spac: true })], [auto({ name: '신영스팩12호', spac: true })]).length, 2);
const lock = { total: 100, unlocks: [0.5, 1, 3, 30].map(months => ({ months, qty: 10, pct: 10 })) };
[s] = mergeDart([hand()], [auto({ lock })], d => d === '2027-01-21');
assert.deepEqual(s.lockups.map(x => [x.after, x.date]), [['15일', '2027-01-05'], ['1개월', '2027-01-22'], ['3개월', '2027-03-22'], ['2년 6개월', '2029-06-21']]);
assert.equal(mergeDart([hand({ listing: '2026-08-31' })], [auto({ lock: { unlocks: [{ months: 6, qty: 1, pct: 1 }] } })])[0].lockups[0].date, '2027-03-01');
assert.equal(mergeDart([], [auto({ lock })])[0].lockups[0].date, '');
assert.equal(mergeDart([hand({ opinion: '의견' })], [auto()])[0].opinion, '의견');
/* 기관이 확약하고 받은 물량은 보호예수 표에 더해진다 */
{
  const lock = { total: 1000, unlocks: [{ months: 1, qty: 100, pct: 10 }] }, result = { rate: 5, locks: [{ after: '1개월', qty: 50, pct: 5 }, { after: '15일', qty: 20, pct: 2 }, { after: '없음', qty: 900, pct: 93 }] };
  const [x] = mergeDart([], [auto({ listing: '2026-08-31', lock, result, demand: { count: 3 } })]);
  assert.deepEqual(x.lockups.map(u => [u.after, u.qty, u.pct, u.inst]), [['15일', 20, 2, 20], ['1개월', 150, 15, 50]]);
  assert.equal(x.result.rate, 5); assert.equal(x.demand.count, 3); assert.equal(x.lockPartial, undefined);
  assert.equal(mergeDart([], [auto({ listing: '2026-08-31', result })])[0].lockPartial, true);
  assert.equal(mergeDart([], [auto({ withdrawn: true, result })])[0].result, undefined);
}
console.log('합치기 시험 통과');
