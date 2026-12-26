/* 달력 청약 줄의 표시: 상장 유형과 환매청구권 */
const assert = require('node:assert'), L = require('../logic.js');
const t = (demand, o) => L.tags({ name: '가', demand, ...o }).join('·');
assert.equal(t({ special: '기술성장기업', grades: ['A', 'BBB'], putback: false }), '기술A/BBB');
assert.equal(t({ special: '기술성장기업', grades: ['A'], putback: true, putbackMonths: 6 }), '기술A·환매6개월');
assert.equal(t({ special: '기술성장기업', grades: ['AA', 'A'], model: true }), '사업모델AA/A');
assert.equal(t({ special: '기술성장기업' }), '기술특례');
assert.equal(t({ special: '이익미실현', putback: true, putbackMonths: 3 }), '이익미실현·환매3개월');
assert.equal(t({ special: '성장성 추천', putback: true }), '성장성추천·환매청구권');
assert.equal(t({ special: '', putback: false }) + t({}) + t(undefined) + t({ grades: ['<b>'], special: null }), '');
assert.equal(t({ special: '이익미실현' }, { spac: true }) + t({ special: '이익미실현' }, { withdrawn: true }), '');
/* 이미지에서 표시를 다음 줄에 적으면 칸이 한 줄 늘어난다 */
const s = [{ id: 'a', name: '가', subStart: '2027-01-25', subEnd: '2027-01-26', low: 1, high: 2 }, { id: 'b', name: '나', subStart: '2027-01-25', subEnd: '2027-01-26' }];
const rows = o => L.layout('2027-01', s, () => false, o).flatMap(w => w.ev.map(e => [e.s.id, e.row]));
assert.deepEqual([rows(), rows({ tall: e => e.s.id === 'a' })], [[['a', 0], ['b', 2]], [['a', 0], ['b', 3]]]);
console.log('달력 표시 시험 통과');
