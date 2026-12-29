/* 상장사의 실권주·일반공모: 켰을 때만 보이고, 공모주 종목 수와 증권사 집계에는 섞이지 않는다. */
const assert = require('node:assert'), L = require('../logic.js');
const ipo = { id: 'a', name: '가', brokers: 'KB', subStart: '2027-01-25', subEnd: '2027-01-26', refund: '2027-01-28', listing: '2027-01-29', low: 1, high: 2 };
const ex = { id: 'e1', name: '나', brokers: '키움', more: 'rights', subStart: '2027-01-26', subEnd: '2027-01-27', refund: '2027-01-29', listing: '2027-01-29' };
const base = ['sub', 'refund', 'list', 'put'], ev = (l, kinds) => L.layout('2027-01', l, () => false, { kinds }).flatMap(w => w.ev.map(e => e.s.id + e.kind)).sort();
assert.deepEqual(ev([ipo, ex], base), ev([ipo], base));
assert.deepEqual(ev([ipo, ex], ['rights']), ['e1list', 'e1refund', 'e1rights']);
assert.deepEqual(ev([ipo, ex], [...base, 'rights']).length, 6);
assert.deepEqual(ev([{ ...ex, withdrawn: true }], ['rights']), ['e1off']);
assert.deepEqual(ev([{ ...ex, hold: true }], ['rights']), ['e1rights']);
assert.deepEqual([L.summary('2027-01', [ipo]).gen, L.summary('2027-01', [ipo]).brokers], [1, [['KB', 1]]]);
console.log('실권주 달력 시험 통과');
