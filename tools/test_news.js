/* 실제 소식 저장소를 방문자가 읽기만 할 수 있는지 확인한다. 글을 남기지 않는다.
   사용법: node tools/test_news.js */
const assert = require('node:assert'), fs = require('node:fs');
const [, API, KEY] = fs.readFileSync(`${__dirname}/../qna.js`, 'utf8').match(/const API = '([^']+)', KEY = '([^']+)'/);
const rpc = async (f, a = {}) => { const r = await fetch(`${API}/rest/v1/rpc/${f}`, { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json' }, body: JSON.stringify(a) }); return { s: r.status, j: await r.json().catch(() => null) }; };
(async () => {
  const l = await rpc('news_list');
  if (l.s === 404) return console.log('소식 저장소가 아직 없어요. tools/news.sql을 Supabase에서 실행해야 해요.');
  assert.equal(l.s, 200); assert.ok(Array.isArray(l.j.posts));
  for (const p of l.j.posts) assert.deepEqual(Object.keys(p).sort(), ['at', 'body', 'id', 'kind', 'pinned', 'title']);
  for (const [f, a] of [['news_admin_save', { p_id: null, p_kind: 'update', p_title: 'x', p_body: 'x', p_pinned: false }], ['news_admin_delete', { p_id: 0 }]]) {
    const r = await rpc(f, a); assert.ok([401, 403].includes(r.s), `${f} ${r.s}`);
  }
  const t = await fetch(`${API}/rest/v1/news?select=*`, { headers: { apikey: KEY, 'accept-profile': 'qna' } }); assert.ok(t.status >= 400, `qna.news ${t.status}`);
  console.log(`소식 저장소 시험 통과 (글 ${l.j.total + (l.j.pin ? 1 : 0)}개)`);
})().catch(e => { console.error(e); process.exit(1); });
