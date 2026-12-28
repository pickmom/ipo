/* 계좌 설정 계산 확인: node tools/test_accounts.js */
const assert = require('assert'), L = require('../logic.js'), eq = assert.deepEqual;
const row = (was, name = was) => ({ was, name }), m = (...names) => ({ multi: true, names }), o = name => ({ multi: false, names: [name] });
/* 정한 적이 없는 사람: 기록에 이름이 둘 이상이면 그대로 쓰고, 아니면 물어본다 */
eq(L.accountsOf(undefined, ['나', '남편']), m('나', '남편'));
assert.equal(L.accountsOf(undefined, []).ask, true); assert.equal(L.accountsOf({ multi: 'x' }, ['나']).ask, true);
eq(L.accountsOf(m('나', '나', ' ', '아들'), []), m('나', '아들'));
/* 이름 바꾸기, 맞바꾸기, 빈칸 */
let r = L.namesOf([row('나'), row('남편', '신랑 '), row('')], ['나', '남편']);
eq(r.names, ['나', '신랑', '계좌 3']); eq([...r.map], [['남편', '신랑']]);
eq([...L.namesOf([row('나', '남편'), row('남편', '나')], ['나', '남편']).map], [['나', '남편'], ['남편', '나']]);
/* 지난 기록이 섞이거나 이름이 사라지는 저장은 막는다 */
assert(L.namesOf([row('나'), row('남편', '아빠')], ['나', '남편', '아빠']).bad); assert(L.namesOf([row('나'), row('', '나')], []).bad); assert(L.namesOf([row('나', ''), row('남편')], ['나']).bad);
/* 뺐던 이름을 새 줄에 다시 적는 것은 된다 */
eq(L.namesOf([row('나'), row('', '아빠')], ['나', '아빠']).names, ['나', '아빠']);
/* 백업: 빈 기기는 백업을 따르고, 기록이 있으면 합친다. 설정이 없는 예전 백업도 된다 */
eq(L.mergeAccounts(null, m('나', '남편'), [], ['나']), m('나', '남편')); eq(L.mergeAccounts(o('내 계좌'), null, [], ['본인']), o('본인'));
assert.equal(L.mergeAccounts(o('내 계좌'), null, [], ['나', '남편']), null); eq(L.mergeAccounts(m('나', '아들'), null, [], ['나', '남편']), m('나', '아들', '남편'));
eq(L.mergeAccounts(m('나', '신랑'), m('나', '남편'), ['나'], ['남편']), m('나', '신랑', '남편')); eq(L.mergeAccounts(null, o('나'), ['나'], ['나']), o('나'));
eq(L.mergeAccounts(null, m('나', '딸'), ['나', '남편'], []), m('나', '남편', '딸')); eq(L.mergeAccounts(m('나', '딸'), null, ['나'], ['나']), m('나', '딸'));
console.log('ok');
