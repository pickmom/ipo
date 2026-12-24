/* 실제 Q&A 저장소가 비공개를 지키는지 확인한다. 시험 질문을 하나 남겼다가 바로 지운다.
   사용법: node tools/test_qna.js */
const assert = require('node:assert'), fs = require('node:fs');
const [, API, KEY] = fs.readFileSync(`${__dirname}/../qna.js`, 'utf8').match(/const API = '([^']+)', KEY = '([^']+)'/);
const ask = async (path, body, method = 'POST') => { const r = await fetch(API + path, { method, headers: { apikey: KEY, 'content-type': 'application/json' }, body: body && JSON.stringify(body) }); return { s: r.status, j: await r.json().catch(() => null) }; };
const rpc = (f, a = {}) => ask(`/rest/v1/rpc/${f}`, a);
(async () => {
  const pw = `t-${crypto.randomUUID().slice(0, 12)}`, body = '자동 시험 질문입니다. 곧 지워져요.';
  const { s, j } = await rpc('qna_ask', { p_nick: '시험', p_pw: pw, p_body: body });
  assert.equal(s, 200); assert.ok(j.id, JSON.stringify(j));
  try {
    const list = await rpc('qna_list'); assert.equal(list.s, 200);
    for (const p of list.j.posts) assert.deepEqual(Object.keys(p).sort(), ['at', 'done', 'id']);
    assert.ok(list.j.posts.some(p => p.id === j.id)); assert.ok(!JSON.stringify(list.j.posts).includes('시험'));
    assert.equal((await rpc('qna_open', { p_id: j.id, p_pw: 'wrong-pass' })).j.err, 'wrong');
    assert.equal((await rpc('qna_open', { p_id: j.id, p_pw: pw })).j.body, body);
    for (const [f, a] of [['qna_admin_list'], ['qna_admin_answer', { p_id: j.id, p_answer: 'x' }], ['qna_admin_delete', { p_id: j.id }], ['qna_admin_faq', { p_id: null, p_q: 'x', p_a: 'x' }], ['qna_admin_faq_delete', { p_id: 0 }]]) {
      const r = await rpc(f, a); assert.ok([401, 403].includes(r.s), `${f} ${r.s}`);
    }
    for (const t of ['posts', 'owner', 'faq', 'hits', 'conf']) {
      const a = await ask(`/rest/v1/${t}?select=*`, null, 'GET'); assert.ok(a.s >= 400, `${t} ${a.s}`);
      const r = await fetch(`${API}/rest/v1/${t}?select=*`, { headers: { apikey: KEY, 'accept-profile': 'qna' } }); assert.ok(r.status >= 400, `qna.${t} ${r.status}`);
    }
    assert.ok((await ask('/auth/v1/token?grant_type=password', { email: 'nobody@example.com', password: 'wrong-pass' })).s === 400);
  } finally { console.log('지우기', (await rpc('qna_delete', { p_id: j.id, p_pw: pw })).j); }
  assert.equal((await rpc('qna_open', { p_id: j.id, p_pw: pw })).j.err, 'gone');
  console.log('Q&A 저장소 시험 통과');
})().catch(e => { console.error(e); process.exit(1); });
