/* 섹터·테마: 계산과 이름 바꾸기를 시험하고, 실제 저장소를 방문자가 읽기만 할 수 있는지 확인한다. 아무것도 남기지 않는다.
   사용법: node tools/test_sectors.js [--local] */
const assert = require('node:assert'), fs = require('node:fs');
const S = require('../sectors.js'), { X } = S, src = f => fs.readFileSync(`${__dirname}/../${f}`, 'utf8');

assert.equal(S.since('2026-05-31', 3), '2026-02-28'); assert.equal(S.since('2026-12-25', 12), '2025-12-25'); assert.equal(S.since('2026-01-15', 3), '2025-10-15'); assert.equal(S.since('2026-01-15', 0), '2024-01-01');
assert.deepEqual(S.split(' HBM, #로봇,,HBM ,반도체 장비'), ['HBM', '로봇', '반도체 장비']);

const day = (date, open, close) => ({ date, open, high: 9999, low: 1, close });
const px = { 가: [day('2026-12-01', 2000, 1500)], 나: [day('2026-12-02', 1000, 500)], 다: [day('2026-01-05', 3000, 3000)], 라: [{ date: '2026-12-03', halt: true }] };
const s = (name, listing, o) => ({ id: 'd' + name, name, listing, price: 1000, check: { rate: 100 }, ...o });
const all = [s('가', '2026-12-01'), s('나', '2026-12-02', { check: { rate: 300 } }), s('다', '2026-01-05'), s('라', '2026-12-03', { check: null }), s('몰라', '2026-12-04'), s('스팩', '2026-12-01', { spac: true }), s('철회', '2026-12-01', { withdrawn: true }), s('앞날', '2027-01-04')];
X.stocks = () => all;
X.base = { sectors: ['반도체', '로봇', '기타'], stocks: { d가: { name: '가', sector: '반도체', themes: ['HBM', '장비'], by: 'draft' }, 옛번호: { name: '나', sector: '반도체', themes: ['HBM'], by: 'hand' }, d다: { name: '다', sector: '로봇', themes: [], by: 'auto', sure: true }, d라: { name: '라', sector: '로봇', themes: [], by: 'draft' }, d몰라: { name: '몰라', sector: '로봇', themes: [], by: 'auto', sure: false } } };
const calc = months => S.calc(all, x => px[x.name] && { base: 1000, days: px[x.name] }, { months, today: '2026-12-25' });
let t = calc(3), g = S.groups(t.used, 's');
assert.deepEqual(t.used.map(x => x.name), ['가', '나', '라']); assert.deepEqual([t.none, t.noRate, t.noPrice], [['몰라'], ['라'], ['라']]);
assert.deepEqual(g, [{ name: '반도체', n: 2, rate: 200, open: 50, close: 0 }, { name: '로봇', n: 1, rate: null, open: null, close: null }]);
assert.deepEqual(S.groups(t.used, 't').map(x => [x.name, x.n]), [['HBM', 2], ['장비', 1]]);
assert.equal(calc(12).used.length, 4);
assert.deepEqual([S.of(all[4]).sector, S.of(all[4]).guess], ['', '로봇']);
/* 픽맘이 고친 값이 언제나 먼저고, 바꾼 이름은 초안에도 이어진다. */
X.live = { stocks: [{ stock: 'd가', name: '가', sector: '우주', themes: [] }, { stock: '없는번호', name: '몰라', sector: '로봇', themes: ['x'] }], sectors: [{ name: '우주', to: null }, { name: '로봇', to: '로봇·기계' }, { name: '로봇·기계', to: null }] };
assert.equal(S.of(all[0]).sector, '우주'); assert.deepEqual(S.of(all[0]).themes, []); assert.equal(S.of(all[2]).sector, '로봇·기계'); assert.equal(S.of(all[4]).sector, '로봇·기계');
assert.deepEqual(S.names(), ['반도체', '로봇·기계', '우주', '기타']);

const J = JSON.parse(src('sectors.json'));
for (const [id, x] of Object.entries(J.stocks)) assert.ok(J.sectors.includes(x.sector) && Array.isArray(x.themes) && x.themes.length <= 10 && x.themes.every(t => t.length <= 20) && ['hand', 'draft', 'auto'].includes(x.by), id + x.name);
assert.ok(J.sectors.every(n => n.length <= 20));
console.log('섹터 계산 시험 통과');

const [, API, KEY] = src('qna.js').match(/const API = '([^']+)', KEY = '([^']+)'/);
const rpc = async (f, a = {}) => { const r = await fetch(`${API}/rest/v1/rpc/${f}`, { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json' }, body: JSON.stringify(a) }); return { s: r.status, j: await r.json().catch(() => null) }; };
if (!process.argv.includes('--local')) (async () => {
  const l = await rpc('sectors_list');
  if (l.s === 404) return console.log('섹터 저장소가 아직 없어요. tools/sectors.sql을 Supabase에서 실행해야 해요.');
  assert.equal(l.s, 200); assert.ok(Array.isArray(l.j.stocks) && Array.isArray(l.j.sectors));
  for (const [f, a] of [['sectors_admin_save', { p_stock: 'test', p_name: 'test', p_sector: '', p_themes: [] }], ['sectors_admin_name', { p_from: '', p_to: 'test' }]]) { const r = await rpc(f, a); assert.ok([401, 403].includes(r.s), `${f} ${r.s}`); }
  for (const n of ['sector_names', 'stock_sectors']) { const r = await fetch(`${API}/rest/v1/${n}?select=*`, { headers: { apikey: KEY, 'accept-profile': 'qna' } }); assert.ok(r.status >= 400, `qna.${n} ${r.status}`); }
  console.log(`섹터 저장소 시험 통과 (고친 종목 ${l.j.stocks.length}개)`);
})().catch(e => { console.error(e); process.exit(1); });
