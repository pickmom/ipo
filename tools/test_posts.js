/* 종목별 블로그 글: 주소 읽기를 시험하고, 실제 저장소를 방문자가 읽기만 할 수 있는지 확인한다. 글을 남기지 않는다.
   사용법: node tools/test_posts.js */
const assert = require('node:assert'), fs = require('node:fs');
const src = f => fs.readFileSync(`${__dirname}/../${f}`, 'utf8');
globalThis.Qna = { esc: String, keep: () => null };
globalThis.localStorage = {}; globalThis.document = { querySelector: () => ({ addEventListener() {} }), addEventListener() {} };
(0, eval)(src('posts.js'));
const n = Posts.number;
for (const u of ['https://blog.naver.com/raphaelmom_22/224514739548', 'blog.naver.com/raphaelmom_22/224514739548', 'https://m.blog.naver.com/raphaelmom_22/224514739548?referrerCode=1', 'http://m.blog.naver.com/PostView.naver?blogId=raphaelmom_22&logNo=224514739548&proxyReferer=', '제목 [공모주]\nhttps://blog.naver.com/raphaelmom_22/224514739548', 'https://blog.naver.com/Raphaelmom_22/224514739548#'])
  assert.equal(n(u), '224514739548', u);
assert.equal(n('  '), '');
for (const u of ['https://blog.naver.com/other/224514739548', 'https://blog.naver.com/raphaelmom_22', 'https://evil.com/raphaelmom_22/224514739548', 'https://blog.naver.com.evil.com/raphaelmom_22/224514739548', 'javascript:alert(1)', '224514739548', 'https://naver.me/abc'])
  assert.equal(n(u), null, u);
console.log('주소 읽기 시험 통과');

const [, API, KEY] = src('qna.js').match(/const API = '([^']+)', KEY = '([^']+)'/);
const rpc = async (f, a = {}) => { const r = await fetch(`${API}/rest/v1/rpc/${f}`, { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json' }, body: JSON.stringify(a) }); return { s: r.status, j: await r.json().catch(() => null) }; };
if (!process.argv.includes('--local')) (async () => {
  const l = await rpc('posts_list');
  if (l.s === 404) return console.log('블로그 글 저장소가 아직 없어요. tools/posts.sql을 Supabase에서 실행해야 해요.');
  assert.equal(l.s, 200); assert.ok(Array.isArray(l.j.posts));
  for (const p of l.j.posts) assert.deepEqual(Object.keys(p).sort(), ['about', 'demand', 'name', 'result', 'stock']);
  const r = await rpc('posts_admin_save', { p_stock: 'test', p_name: 'test', p_about: '', p_demand: '', p_result: '' }); assert.ok([401, 403].includes(r.s), `posts_admin_save ${r.s}`);
  const t = await fetch(`${API}/rest/v1/stock_posts?select=*`, { headers: { apikey: KEY, 'accept-profile': 'qna' } }); assert.ok(t.status >= 400, `qna.stock_posts ${t.status}`);
  console.log(`블로그 글 저장소 시험 통과 (종목 ${l.j.posts.length}개)`);
})().catch(e => { console.error(e); process.exit(1); });
