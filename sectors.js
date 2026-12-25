/* 섹터(종목마다 하나)와 테마(여러 개). 공개 사이트에서만 쓴다. 통계 탭의 '섹터별'과 종목 창의 표시, 운영자가 고치는 창이 여기에 있다.
   초안은 sectors.json에 있고 새 종목은 tools/sector_draft.py가 더한다. 픽맘이 고친 값은 Q&A와 같은 Supabase에 있으며(tools/sectors.sql) 언제나 초안보다 먼저다.
   sure가 false인 자동 초안은 픽맘이 고를 때까지 방문자에게 보이지 않는다. */
const Sectors = (() => {
  const Q = globalThis.Qna, LAST = 'gongmoju.sectors.last', ETC = '기타';
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const X = { base: null, live: { stocks: [], sectors: [] }, state: 'wait', ready: null, stocks: () => [], months: 12, by: 's', sort: 'n' };
  const good = l => Array.isArray(l?.stocks) && Array.isArray(l?.sectors);

  /* ---------- 종목의 섹터 찾기 ---------- */
  /* 이름을 바꾸거나 합친 섹터는 지금 이름으로 읽는다. */
  function now(name) { for (let i = 0, m; i < 20 && (m = X.live.sectors.find(x => x.name === name && x.to)); i++) name = m.to; return name; }
  /* 직접 넣은 일정이 나중에 DART 일정을 대신하면 종목 번호가 바뀐다. 그때는 종목명으로 찾는다. */
  const row = s => X.live.stocks.find(x => x.stock === s.id) || X.live.stocks.find(x => x.name === s.name && !X.stocks().some(o => o.id === x.stock));
  const draft = s => X.base && (X.base.stocks[s.id] || Object.values(X.base.stocks).find(x => x.name === s.name));
  /* by: hand 픽맘이 고침, draft 초안, auto 자동 초안. 방문자에게 보일 섹터가 없으면 sector는 ''이고, 자신 없는 초안은 guess에만 둔다. */
  function of(s) {
    if (s.spac) return { sector: '', themes: [], by: '' };
    const r = row(s), b = r ? null : draft(s);
    if (r) return { sector: now(r.sector), themes: r.themes, by: 'hand', row: r };
    if (!b) return { sector: '', themes: [], by: '' };
    const hide = b.by === 'auto' && !b.sure;
    return { sector: hide ? '' : now(b.sector), guess: now(b.sector), themes: b.themes, by: b.by };
  }
  /* 지금 쓰는 섹터 이름 전부. 기타는 맨 뒤에 둔다. */
  function names() {
    const l = [...new Set([...(X.base?.sectors || []).map(now), ...X.live.sectors.filter(x => !x.to).map(x => x.name)])];
    return [...l.filter(n => n !== ETC), ...l.filter(n => n === ETC)];
  }

  /* ---------- 계산 ---------- */
  const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  function since(today, months) {
    if (!months) return '2024-01-01';
    const [y, m, d] = today.split('-').map(Number), last = new Date(Date.UTC(y, m - months, 0)).getUTCDate();
    return new Date(Date.UTC(y, m - 1 - months, Math.min(d, last))).toISOString().slice(0, 10);
  }
  const sum = l => ({ n: l.length, rate: mean(l.map(x => x.rate).filter(v => v != null)), open: mean(l.map(x => x.open).filter(v => v != null)), close: mean(l.map(x => x.close).filter(v => v != null)) });
  /* 기간 안에 상장한 일반 공모주. 경쟁률이나 첫날 주가가 없는 종목은 그 값의 평균에서만 빠진다. */
  function calc(stocks, find, { months = 0, today, of: f = of }) {
    const from = since(today, months), used = [], none = [];
    for (const s of stocks) {
      if (s.spac || s.withdrawn || !s.listing || s.listing > today || s.listing < from) continue;
      const o = f(s); if (!o.sector) { none.push(s.name); continue; }
      const p = find(s), d = p?.days?.[0], offer = s.price || (p?.base > 0 ? p.base : null), ok = d && !d.halt && d.date === s.listing && offer;
      used.push({ id: s.id, name: s.name, listing: s.listing, sector: o.sector, themes: o.themes, rate: s.check?.rate > 0 ? s.check.rate : null, open: ok ? (d.open / offer - 1) * 100 : null, close: ok ? (d.close / offer - 1) * 100 : null });
    }
    return { used, none, noRate: used.filter(x => x.rate == null).map(x => x.name), noPrice: used.filter(x => x.close == null).map(x => x.name) };
  }
  function groups(used, by) {
    const m = new Map();
    for (const x of used) for (const k of by === 't' ? x.themes : [x.sector]) m.set(k, [...(m.get(k) || []), x]);
    return [...m].map(([name, l]) => ({ name, ...sum(l) }));
  }
  const order = (l, k) => l.sort((a, b) => (k === 'new' ? b.listing.localeCompare(a.listing) : (b[k] ?? -1e9) - (a[k] ?? -1e9)) || a.name.localeCompare(b.name, 'ko'));

  /* ---------- 화면 ---------- */
  const link = (k, name) => `#sectors/${k}/${encodeURIComponent(name)}`;
  const comma = v => Math.round(v).toLocaleString('ko-KR');
  const pct = v => { if (v == null) return '<td class="n">-</td>'; const t = v.toFixed(1), n = +t; return `<td class="n ${n > 0 ? 'up' : n < 0 ? 'down' : ''}">${n > 0 ? '+' : ''}${n ? t : '0.0'}</td>`; };
  const cells = x => `<td class="n">${x.rate == null ? '-' : comma(x.rate)}</td>${pct(x.open)}${pct(x.close)}`;
  const press = (k, v, on, text) => `<button class="btn" id="sct-${k}${v}" data-x="${k}" data-v="${v}" aria-pressed="${on}">${text}</button>`;
  const SPAN = [[3, '최근 3개월'], [6, '6개월'], [12, '1년'], [0, '전체']];
  const span = () => `<div class="seg" role="group" aria-label="상장한 기간">${SPAN.map(([m, t]) => press('m', m, X.months === m, t)).join('')}</div>`;
  const heads = (first, many) => `<thead><tr><th scope="col">${first}</th>${many ? '<th scope="col">종목</th>' : ''}<th scope="col">기관<br>경쟁률</th><th scope="col">상장일<br>시초가</th><th scope="col">상장일<br>장마감</th></tr></thead>`;
  const period = () => X.months ? `최근 ${X.months === 12 ? '1년' : X.months + '개월'} 동안` : '2024년부터 지금까지';
  const pick = (opts) => `<label class="sort" for="sctsort">순서<select id="sctsort">${opts.map(([v, t]) => `<option value="${v}"${X.sort === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
  const HIGH = [['rate', '기관 경쟁률 높은순'], ['open', '시초가 수익률 높은순'], ['close', '장마감 수익률 높은순']];

  function basis(t) {
    const left = (l, why) => l.length ? `<li>${why} ${l.length}종목: ${l.map(esc).join(', ')}</li>` : '';
    return `<section class="base"><h3>이렇게 계산했어요</h3><ul>
    <li>스팩과 철회한 종목을 빼고, 고른 기간 안에 상장한 종목만 넣었어요.</li>
    <li><b>기관 경쟁률</b>은 수요예측 때 기관투자자 경쟁률의 평균이에요. 1,000이면 1,000 대 1이에요.</li>
    <li><b>시초가와 장마감</b>은 상장일 가격이 공모가보다 얼마나 높거나 낮았는지를 종목마다 구해 평균 낸 값(%)이에요.</li>
    <li>종목 수가 적으면 한 종목의 결과에 평균이 크게 달라져요.</li>
    <li>섹터는 종목마다 하나, 테마는 여러 개예요. 증권신고서의 사업 내용을 바탕으로 나눴고, 거래소의 공식 업종 분류와는 달라요.</li>
    ${left(t.noRate, '기관 경쟁률을 확인하지 못해 그 평균에서만 뺀')}${left(t.noPrice, '첫날 주가가 아직 없어 수익률 평균에서만 뺀')}${left(t.none, '아직 섹터를 정하지 않아 뺀')}
    </ul><p>출처: 금융감독원 DART, <a href="https://www.data.go.kr/data/15094808/openapi.do" target="_blank" rel="noopener">금융위원회 주식시세정보(공공데이터포털)</a>. 첫날 주가는 다음 영업일 오후에 더해져요.</p></section>`;
  }

  /* 섹터나 테마 하나를 골랐을 때: 그 안의 종목 */
  function one(stocks, t, kind, name) {
    const l = t.used.filter(x => kind === 't' ? x.themes.includes(name) : x.sector === name), all = sum(l), today = Logic.today();
    const md = d => `${+d.slice(5, 7)}/${+d.slice(8)}`;
    const soon = stocks.filter(s => !s.withdrawn && !s.spac && (!s.listing || s.listing > today) && (s.listing || (s.subEnd || s.subStart || '') >= today)).filter(s => { const o = of(s); return kind === 't' ? o.sector && o.themes.includes(name) : o.sector === name; }).sort((a, b) => (a.subStart || '9').localeCompare(b.subStart || '9'));
    const sort = ['rate', 'open', 'close'].includes(X.sort) ? X.sort : 'new';
    return `<p class="back"><a class="btn" href="#sectors">‹ ${X.by === 't' ? '테마' : '섹터'} 목록</a></p><h2 class="sct-h">${esc(name)} <small>${kind === 't' ? '테마' : '섹터'}</small></h2>${span()}
    ${soon.length ? `<section class="soonl"><h3>곧 청약하거나 상장하는 종목</h3><ul>${soon.map(s => `<li><button class="lk" data-a="stock" data-v="${esc(s.id)}">${esc(s.name)}</button> <span>${[s.subStart && `청약 ${md(s.subStart)}`, s.listing && `상장 ${md(s.listing)}`].filter(Boolean).join(' · ')}</span></li>`).join('')}</ul></section>` : ''}
    ${!l.length ? `<p>${period()} 상장한 종목이 없어요.</p>` : `<p>${period()} 상장한 ${l.length}종목이에요. 이름을 누르면 자세한 내용이 나와요.</p>${pick([['n', '최근 상장순'], ...HIGH])}
    <p class="unit">경쟁률은 대 1, 가격은 공모가 대비 %</p><table class="sct">${heads('종목')}<tbody><tr class="avg"><th scope="row">평균</th>${cells(all)}</tr>${order(l, sort).map(x => `<tr><th scope="row"><button class="lk" data-a="stock" data-v="${esc(x.id)}">${esc(x.name)}</button><small>${x.listing.slice(2).replace(/-/g, '.')} 상장</small></th>${cells(x)}</tr>`).join('')}</tbody></table>`}`;
  }

  function view(stocks, rest = '') {
    const P = globalThis.Prices, wrap = h => `<section class="ret">${h}</section>`, head = '<h2 class="vh">섹터별</h2>';
    if (!stocks.length || X.state === 'wait' || P.state() === 'wait') return wrap(head + '<p>자료를 불러오는 중이에요.</p>');
    if (X.state === 'fail' || P.state() === 'fail') return wrap(head + '<p>자료를 불러오지 못했어요. 인터넷 연결을 확인하고 새로 고침 해 주세요.</p>');
    const t = calc(stocks, P.find, { months: X.months, today: Logic.today() });
    const [kind, code] = rest.split('/'); let name = ''; try { name = decodeURIComponent(code || ''); } catch { /* 잘못된 주소는 목록으로 */ }
    if (name && (kind === 's' || kind === 't')) { X.by = kind; return wrap(one(stocks, t, kind, kind === 's' ? now(name) : name) + basis(t)); }
    const many = X.by === 't', g = groups(t.used, X.by).filter(x => !many || x.n > 1), sort = X.sort;
    return wrap(`${head}<p>${period()} 상장한 일반 공모주 ${t.used.length}종목을 ${many ? '테마' : '섹터'}별로 모았어요. ${many ? '테마' : '섹터'}를 누르면 종목이 나와요.</p>${span()}
    <div class="seg" role="group" aria-label="나누는 방법">${press('by', 's', !many, '섹터별')}${press('by', 't', many, '테마별')}</div>
    ${pick([['n', '종목 많은순'], ...HIGH])}
    <p class="unit">경쟁률은 대 1, 가격은 공모가 대비 %, 모두 평균</p>
    ${g.length ? `<table class="sct">${heads(many ? '테마' : '섹터', true)}<tbody><tr class="avg"><th scope="row">전체</th><td class="n">${t.used.length}</td>${cells(sum(t.used))}</tr>${order(g, sort).map(x => `<tr><th scope="row"><a href="${link(X.by, x.name)}">${esc(x.name)}</a></th><td class="n">${x.n}</td>${cells(x)}</tr>`).join('')}</tbody></table>` : '<p>이 기간에는 보여 드릴 종목이 없어요.</p>'}
    ${many ? '<p class="more2">이 기간에 두 종목 이상인 테마만 보여 드려요. 한 종목에 테마가 여러 개일 수 있어요.</p>' : ''}${manage(stocks)}${basis(t)}`);
  }

  const chips = s => { const o = of(s); return o.sector ? `<a href="${link('s', o.sector)}">${esc(o.sector)}</a>${o.themes.map(t => `<a class="t" href="${link('t', t)}"># ${esc(t)}</a>`).join('')}` : ''; };
  const html = s => s.spac ? '' : `<div class="sc-in" data-s="${esc(s.id)}">${chips(s)}</div>`;
  const tag = s => { const n = of(s).sector; return n ? `<span class="sg"><span class="vh">섹터 </span>${esc(n)}</span>` : ''; };

  function redraw() {
    for (const e of document.querySelectorAll('.sc-in')) { const s = X.stocks().find(x => x.id === e.dataset.s); if (s) e.innerHTML = chips(s); }
    X.draw?.();
  }
  function take(l) {
    if (!good(l)) return;
    const was = JSON.stringify(X.live); X.live = { stocks: l.stocks, sectors: l.sectors }; Q.keep(localStorage, LAST, X.live);
    if (JSON.stringify(X.live) !== was) redraw();
  }
  async function load() {
    if (!Q) return;
    try { const l = await Q.rpc('sectors_list'); X.ready = true; take(l); }
    catch (e) { if (e.status === 404) { X.ready = false; X.draw?.(); } else console.error(e); }
  }

  /* ---------- 운영자 ---------- */
  const owner = () => !!Q?.owner();
  const NOT = '<p class="err">고친 값을 저장할 곳이 아직 준비되지 않았어요. Supabase에서 섹터 설정을 먼저 실행해 주세요.</p>';
  const button = s => owner() && !s.spac ? `<button class="btn" data-x="edit" data-v="${esc(s.id)}">섹터·테마 고치기</button>` : '';
  const live = () => X.stocks().filter(s => !s.spac && !s.withdrawn);
  const count = n => live().filter(s => of(s).sector === n).length;
  const open = h => { const d = document.querySelector('#dlg'); d.innerHTML = `<div class="qd">${h}</div>`; if (!d.open) d.showModal(); d.scrollTop = 0; };
  const end = (go, more = '') => `<p class="err" role="alert"></p><div class="bar"><button class="btn go">${go}</button>${more}</div>`;
  const CLOSE = '<button type="button" class="btn" data-a="close">닫기</button>';

  function manage(stocks) {
    if (!owner()) return '';
    const todo = stocks.filter(s => !s.spac && !s.withdrawn).filter(s => ['', 'auto'].includes(of(s).by));
    return `<section class="sct-m"><h3>섹터 관리 <span>픽맘에게만 보여요</span></h3>${X.ready === false ? NOT : ''}
    ${todo.length ? `<p><b>확인할 새 종목 ${todo.length}개</b><br>자동으로 붙인 초안이에요. 열어서 맞는지 보고 저장해 주세요.</p><ul>${todo.map(s => { const o = of(s); return `<li><button class="btn" data-x="edit" data-v="${esc(s.id)}">${esc(s.name)}</button> <span>${o.sector ? `초안 ${esc(o.sector)}, 방문자에게 보이는 중` : o.guess ? `추측 ${esc(o.guess)}, 방문자에게 안 보임` : '아직 초안이 없어요'}</span></li>`; }).join('')}</ul>` : '<p>새로 확인할 종목이 없어요.</p>'}
    <p><b>종목 고치기</b><br>종목 이름을 눌러 창을 열고, 아래쪽 "섹터·테마 고치기"를 누르세요.</p>
    <p><b>섹터 이름 바꾸기, 합치기</b><br>아래에서 섹터를 누르세요. 숫자는 종목 수예요.</p>
    <div class="seg">${names().map(n => `<button class="btn" data-x="name" data-v="${esc(n)}">${esc(n)} ${count(n)}</button>`).join('')}<button class="btn go" data-x="add">새 섹터 만들기</button></div></section>`;
  }

  const split = v => [...new Set(String(v).split(/[,\n]/).map(t => t.replace(/^[#\s]+/, '').trim()).filter(Boolean))];
  function edit(id) {
    const s = X.stocks().find(x => x.id === id); if (!s) return;
    const o = of(s), was = o.sector || o.guess || '', n = {};
    for (const x of live()) for (const t of of(x).themes) n[t] = (n[t] || 0) + 1;
    const all = Object.keys(n).sort((a, b) => n[b] - n[a] || a.localeCompare(b, 'ko')), what = draft(s)?.what;
    open(`<h2>${esc(s.name)}</h2>${what ? `<p>${esc(what)}</p>` : ''}${X.ready === false ? NOT : '<p>저장하면 모든 방문자에게 바로 보여요.</p>'}<form data-x="save" data-v="${esc(id)}">
      <label>섹터 (하나)<select name="sector" required>${was ? '' : '<option value="">골라 주세요</option>'}${names().map(x => `<option${x === was ? ' selected' : ''}>${esc(x)}</option>`).join('')}<option value="+">+ 새 섹터 만들기</option></select></label>
      <label class="new" hidden>새 섹터 이름<input name="fresh" maxlength="20" autocomplete="off"></label>
      <label>테마 (여러 개면 쉼표로 나눠 적어요)<input name="themes" autocomplete="off" placeholder="예: HBM, 반도체 장비" value="${esc(o.themes.join(', '))}"></label>
      <p class="qt">아래에서 눌러도 들어가요. 없는 테마는 위 칸에 새로 적으면 돼요.</p><div class="seg pickt">${all.map(t => `<button type="button" class="btn" data-x="theme" data-v="${esc(t)}" aria-pressed="${o.themes.includes(t)}">${esc(t)}</button>`).join('')}</div>
      ${end('저장', `<button type="button" class="btn" data-a="stock" data-v="${esc(id)}">돌아가기</button>${o.row ? `<button type="button" class="btn" data-x="undo" data-v="${esc(id)}">처음 값으로 되돌리기</button>` : ''}`)}</form>`);
  }
  function name(n) {
    const c = count(n);
    open(`<h2>${esc(n)}</h2><p>지금 ${c}종목이 이 섹터에 있어요.</p>${X.ready === false ? NOT : ''}
      <form data-x="rename" data-v="${esc(n)}"><label>새 이름으로 바꾸기<input name="to" maxlength="20" autocomplete="off" value="${esc(n)}" required></label>${end('이름 바꾸기')}</form>
      <form data-x="merge" data-v="${esc(n)}"><label>다른 섹터로 합치기<select name="to" required><option value="">골라 주세요</option>${names().filter(x => x !== n).map(x => `<option>${esc(x)}</option>`).join('')}</select></label><p class="qt">${c}종목이 모두 고른 섹터로 옮겨지고 "${esc(n)}"은(는) 목록에서 사라져요. 다시 나누려면 종목마다 고쳐야 해요.</p>${end('합치기')}</form><div class="bar">${CLOSE}</div>`);
  }
  const add = () => open(`<h2>새 섹터 만들기</h2>${X.ready === false ? NOT : ''}<form data-x="add"><label>섹터 이름<input name="to" maxlength="20" autocomplete="off" required></label><p class="qt">만든 뒤 종목 창의 "섹터·테마 고치기"에서 고를 수 있어요. 종목이 하나도 없는 섹터는 방문자에게 보이지 않아요.</p>${end('만들기', CLOSE)}</form>`);

  const WHY = { out: '로그인이 풀렸어요. 소식 화면 맨 아래에서 다시 로그인해 주세요.', used: '예전에 쓰다가 바꾸거나 합친 이름이에요. 다른 이름을 적어 주세요.', form: '이름은 20자까지, 테마는 10개까지 넣을 수 있어요.', dup: '이미 있는 이름이에요. 합치려면 아래 "다른 섹터로 합치기"를 써 주세요.', have: '이미 있는 섹터예요.' };
  const stop = k => Object.assign(new Error(k), { say: WHY[k] });
  const send = async (f, a) => { await Q.admin(f, a); X.ready = true; take(await Q.rpc('sectors_list')); };
  const SAVE = {
    async save(f, id) {
      const s = X.stocks().find(x => x.id === id), fresh = f.sector.value === '+', sector = (fresh ? f.fresh.value : f.sector.value).trim(), themes = split(f.themes.value);
      if (!s) return;
      if (!sector || themes.length > 10 || themes.some(t => t.length > 20)) throw stop('form');
      if (fresh && names().includes(sector)) throw stop('have');
      await send('sectors_admin_save', { p_stock: row(s)?.stock || s.id, p_name: s.name, p_sector: sector, p_themes: themes }); X.show?.(id);
    },
    async rename(f, from) { const to = f.to.value.trim(); if (!to) throw stop('form'); if (to === from) return shut(); if (names().includes(to)) throw stop('dup'); await send('sectors_admin_name', { p_from: from, p_to: to }); shut(); },
    async merge(f, from) { await send('sectors_admin_name', { p_from: from, p_to: f.to.value }); shut(); },
    async add(f) { const to = f.to.value.trim(); if (!to) throw stop('form'); if (names().includes(to)) throw stop('have'); await send('sectors_admin_name', { p_from: '', p_to: to }); shut(); }
  };
  const shut = () => { document.querySelector('#dlg').close(); redraw(); };
  async function run(box, b, fn) {
    const err = box.querySelector('[role=alert]'); err.textContent = ''; b.disabled = true;
    try { await fn(); } catch (x) { console.error(x); err.textContent = x.status === 404 ? '고친 값을 저장할 곳이 아직 준비되지 않았어요. Supabase에서 섹터 설정을 먼저 실행해 주세요.' : WHY[x.message] || x.say || '저장하지 못했어요. 잠시 뒤 다시 해 주세요.'; }
    b.disabled = false;
  }

  const CLICK = {
    m(v) { X.months = +v; X.draw?.(); }, by(v) { X.by = v; X.draw?.(); }, edit, name, add,
    theme(v, b) { const i = b.form.themes, l = split(i.value); i.value = (l.includes(v) ? l.filter(t => t !== v) : [...l, v]).join(', '); mark(b.form); },
    undo(v, b) { const s = X.stocks().find(x => x.id === v), r = s && row(s); if (r) run(b.form, b, async () => { await send('sectors_admin_save', { p_stock: r.stock, p_name: r.name, p_sector: '', p_themes: [] }); X.show?.(v); }); }
  };
  const mark = f => { const l = split(f.themes.value); for (const b of f.querySelectorAll('[data-x=theme]')) b.setAttribute('aria-pressed', l.includes(b.dataset.v)); };

  function on(o) {
    Object.assign(X, o);
    if (Q) { const l = Q.keep(localStorage, LAST); if (good(l)) X.live = l; }
    const dlg = document.querySelector('#dlg');
    document.addEventListener('click', e => {
      const b = e.target.closest('button[data-x]'); if (b) CLICK[b.dataset.x]?.(b.dataset.v, b);
      if (e.target.closest('.sc-in a')) dlg.close();
    });
    document.addEventListener('change', e => { if (e.target.id === 'sctsort') { X.sort = e.target.value; X.draw?.(); } });
    dlg.addEventListener('input', e => {
      const f = e.target.form; if (f?.dataset.x !== 'save') return;
      if (e.target.name === 'sector') { const on = e.target.value === '+'; f.querySelector('.new').hidden = !on; f.fresh.required = on; if (on) f.fresh.focus(); }
      if (e.target.name === 'themes') mark(f);
    });
    /* app.js도 submit을 듣고 있으므로 여기서 멈춘다. */
    dlg.addEventListener('submit', e => {
      const f = e.target, k = f.dataset.x; if (!SAVE[k]) return;
      e.preventDefault(); e.stopPropagation(); run(f, f.querySelector('.btn.go'), () => SAVE[k](f, f.dataset.v));
    });
    fetch('sectors.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(j => { X.base = j; X.state = 'ok'; }, e => { console.error(e); X.state = 'fail'; }).then(redraw);
    load();
  }
  return { on, view, html, tag, button, calc, groups, since, of, names, split, X };
})();
globalThis.Sectors = Sectors;
if (typeof module !== 'undefined') module.exports = Sectors;
