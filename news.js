/* 소식 게시판(#news). 공개 사이트에서만 쓴다. 글은 Q&A와 같은 Supabase에 있고(tools/news.sql), 운영자 로그인도 qna.js의 것을 함께 쓴다.
   방문자는 읽기만 한다. 첫 화면에는 가장 새 글 한 줄이 나오고, 글이 없거나 저장소가 준비되지 않았으면 그 줄은 나오지 않는다. */
globalThis.News = (() => {
  if (!globalThis.Qna) return null;
  const dlg = document.querySelector('#dlg'), main = document.querySelector('#main'), $ = s => dlg.querySelector(s), { esc, keep } = Qna;
  const LAST = 'gongmoju.news.last', READ = 'gongmoju.news.read', DRAFT = 'gongmoju.news.draft';
  const KIND = { update: '업데이트', story: '픽맘 이야기' }, FRESH = 30 * 864e5;
  /* lists는 종류별로 받아 둔 목록('' = 전체), open은 펼쳐 둔 글 번호. 마지막 목록을 기기에 두어 첫 화면이 바로 나오게 한다. */
  const N = { kind: '', lists: {}, state: {}, open: new Set(), at: 0, setup: false };
  { const l = keep(localStorage, LAST); if (Array.isArray(l?.posts)) { N.lists[''] = l; N.state[''] = 'ok'; } }
  const has = h => /^news(-\d+)?$/.test(h), here = () => { const h = location.hash.slice(1); return !h || h === 'home' || has(h); };
  const draw = () => { if (here()) N.draw?.(); };

  const all = l => l ? [l.pin, ...l.posts].filter(Boolean) : [];
  const newest = () => all(N.lists['']).reduce((a, p) => !a || p.id > a.id ? p : a, null);
  const find = id => Object.values(N.lists).flatMap(all).find(p => p.id === +id);
  const read = () => keep(localStorage, READ) || [], isNew = p => Date.now() - new Date(p.at) < FRESH && !read().includes(p.id);
  const day = (t, long) => { const [y, m, d] = new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }).split('-').map(Number); return long ? `${y}년 ${m}월 ${d}일` : `${m}/${d}`; };
  /* 글은 모두 글자로만 바꿔 넣고, http 주소만 링크로 만든다. */
  function text(v) {
    return String(v).split(/(https?:\/\/[\w\-.~:/?#[\]@!$&'()*+,;=%]+)/).map((s, i) => {
      if (i % 2 === 0) return esc(s).replace(/\n/g, '<br>');
      const end = s.match(/[.,!?;:)\]']*$/)[0], url = s.slice(0, s.length - end.length);
      let host; try { host = new URL(url).hostname; } catch { return esc(s); }
      return `<a href="${esc(url)}" target="_blank" rel="noopener">${/^(m\.)?blog\.naver\.com$/.test(host) ? '네이버 블로그에서 보기' : esc(host.replace(/^www\./, '') + ' 열기')}</a>${esc(end)}`;
    }).join('');
  }

  async function load(kind = N.kind) {
    N.at = Date.now();
    try {
      const l = await Qna.rpc('news_list', { p_kind: kind || null });
      N.lists[kind] = l; N.state[kind] = 'ok'; N.setup = false;
      if (!kind) keep(localStorage, LAST, l);
    } catch (e) { console.error(e); N.setup = e.status === 404; if (!N.lists[kind]) N.state[kind] = 'fail'; }
    foot(); draw();
  }
  /* 모든 화면 맨 아래의 "최근 업데이트" 줄. 업데이트 소식이 없으면 나오지 않는다. */
  function foot() {
    const el = document.querySelector('#upd'); if (!el) return;
    const l = N.lists[''], p = [...all(l), ...all(N.lists.update)].filter(p => p.kind === 'update').reduce((a, p) => !a || p.id > a.id ? p : a, null);
    if (!p && l?.total > l?.posts.length && !('update' in N.state)) { N.state.update = ''; load('update'); }
    el.hidden = !p; if (p) el.innerHTML = `최근 업데이트 ${day(p.at, true)} <a href="#news-${p.id}">달라진 점 보기 ›</a>`;
  }
  const reload = () => { N.lists = N.lists[''] ? { '': N.lists[''] } : {}; N.state = N.lists[''] ? { '': 'ok' } : {}; return Promise.all([load(''), N.kind && load(N.kind)]); };

  /* ---------- 화면 ---------- */
  function line() {
    if (!N.at) load('');
    const p = newest();
    if (!p) return Qna.owner() && N.state[''] === 'ok' ? '<a class="nl" href="#news"><span>📢 <b>첫 소식을 써 보세요</b></span></a>' : '';
    return `<a class="nl" href="#news-${p.id}"><span><span aria-hidden="true">📢</span> ${day(p.at)} ${KIND[p.kind] ? `<b class="nk">[${KIND[p.kind]}]</b> ` : ''}<b>${esc(p.title)}</b>${isNew(p) ? ' <em>새 글</em>' : ''}</span></a>`;
  }
  const item = p => `<details data-id="${p.id}"${N.open.has(p.id) ? ' open' : ''}><summary id="news-s${p.id}"><span><small>${p.pinned ? '<b>📌 고정</b> · ' : ''}${day(p.at, true)} · ${KIND[p.kind] || ''}</small><strong>${esc(p.title)}</strong></span>${isNew(p) ? '<em>새 글</em>' : ''}</summary><div class="nb"><p>${text(p.body)}</p>${Qna.owner() ? `<button class="btn" data-n="write" data-v="${p.id}">고치기</button>` : ''}</div></details>`;
  function view() {
    const l = N.lists[N.kind], posts = all(l), own = Qna.owner();
    if (Date.now() - N.at > 6e4 && posts.length <= 21) load();
    const list = posts.length ? `<div class="nw">${posts.map(item).join('')}</div>${l.posts.length < l.total ? '<button class="btn" data-n="older">이전 소식 더 보기</button>' : ''}`
      : l ? '<p>아직 올라온 소식이 없어요.</p>' : N.state[N.kind] === 'fail' ? (N.setup && own ? '<p>소식 저장소가 아직 준비되지 않았어요. Supabase에서 소식 설정을 먼저 실행해 주세요.</p>' : '<p>소식을 불러오지 못했어요.</p>') + '<button class="btn" data-n="reload">다시 불러오기</button>' : '<p>소식을 불러오는 중이에요.</p>';
    return `<div class="qna news"><section class="qh"><h1>소식</h1><p>사이트에서 달라진 점과 픽맘의 이야기를 모아 두었어요. 제목을 누르면 펼쳐져요.</p>${own ? '<div class="bar"><button class="btn go" data-n="write">소식 쓰기</button><button class="btn" data-n="logout">로그아웃</button></div>' : ''}</section>
      <section><div class="seg" role="group" aria-label="소식 종류">${[['', '전체'], ...Object.entries(KIND)].map(([k, t]) => `<button class="btn" id="news-k${k}" data-n="kind" data-v="${k}" aria-pressed="${N.kind === k}">${t}</button>`).join('')}</div>${list}</section>
      <a class="btn" href="#home">홈으로</a>${own ? '' : '<br><button class="lk qo" data-n="login">운영자 로그인</button>'}</div>`;
  }

  /* ---------- 쓰기 ---------- */
  const draft = id => { const d = keep(localStorage, DRAFT); return d && (d.id || 0) === (id || 0) ? d : null; };
  function form(id) {
    const p = id ? find(id) : { kind: 'update' }; if (!p) return;
    const d = draft(id), v = { ...p, ...d };
    dlg.innerHTML = `<div class="qd"><h2>${id ? '소식 고치기' : '소식 쓰기'}</h2>${d ? '<p class="qt">쓰던 내용을 불러왔어요. <button type="button" class="lk" data-n="drop">쓰던 내용 버리기</button></p>' : ''}<form data-n="save" data-v="${id || ''}">
      <div class="way" role="radiogroup" aria-label="종류">${Object.entries(KIND).map(([k, t]) => `<label><input type="radio" name="kind" value="${k}"${v.kind === k ? ' checked' : ''}>${t}</label>`).join('')}</div>
      <label>제목<input name="title" maxlength="60" autocomplete="off" value="${esc(v.title)}" required></label>
      <label>내용<textarea name="body" rows="9" maxlength="5000" required>${esc(v.body)}</textarea></label><p class="qt">블로그 주소를 붙여 넣으면 누를 수 있는 링크로 바뀌어요.</p>
      <label class="ck"><input type="checkbox" name="pinned"${v.pinned ? ' checked' : ''}><span>목록 맨 위에 고정</span></label>
      <p class="err" role="alert"></p><div class="bar"><button class="btn go">${id ? '고쳐서 올리기' : '올리기'}</button><button type="button" class="btn" data-a="close">닫기</button><span class="sp"></span>${id ? '<button type="button" class="btn bad" data-n="askrm">지우기</button>' : ''}</div></form><div class="qdel"></div></div>`;
    if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0;
  }
  const values = f => ({ kind: f.kind.value, title: f.title.value, body: f.body.value, pinned: f.pinned.checked });
  const theForm = () => $('form[data-n=save]');
  /* 로그인이 풀려도 쓰던 글은 기기에 남아 있다. */
  const say = e => { console.error(e); const p = $('.err'); if (dlg.open && p) p.textContent = e.message === 'out' ? '로그인이 풀렸어요. 창을 닫고 다시 로그인해 주세요. 쓰던 글은 이 기기에 남아 있어요.' : e.status === 404 ? '소식 저장소가 아직 준비되지 않았어요. 쓰던 글은 이 기기에 남아 있어요.' : e.say; };

  const DO = {
    kind(v) { N.kind = v; if (!N.lists[v]) { N.state[v] = ''; load(v); } draw(); },
    reload() { N.state[N.kind] = ''; draw(); return load(); },
    async older() {
      const k = N.kind, l = N.lists[k], j = await Qna.rpc('news_list', { p_kind: k || null, p_before: l.posts.at(-1).id });
      l.posts.push(...j.posts); l.total = j.total; draw();
    },
    login: () => Qna.login(), logout: () => Qna.logout(),
    write: v => form(+v || 0),
    drop() { const id = +theForm().dataset.v || 0; keep(localStorage, DRAFT, null); form(id); },
    askrm() { $('.qdel').innerHTML = `<p class="err">소식이 지워지고 되돌릴 수 없어요.</p><button class="btn bad" data-n="rm" data-v="${theForm().dataset.v}">지우기</button>`; $('.qdel .btn').scrollIntoView({ block: 'nearest' }); },
    async rm(v) { await Qna.admin('news_admin_delete', { p_id: +v }); if (draft(+v)) keep(localStorage, DRAFT, null); dlg.close(); if (location.hash === `#news-${v}`) history.replaceState(null, '', '#news'); return reload(); }
  };
  document.addEventListener('click', async e => {
    const b = e.target.closest('button[data-n]'); if (!b) return;
    b.disabled = true;
    try { await DO[b.dataset.n](b.dataset.v || ''); } catch (x) { say(x); }
    b.disabled = false;
  });
  /* app.js도 submit을 듣고 있으므로 여기서 멈춘다. */
  dlg.addEventListener('submit', async e => {
    const f = e.target; if (f.dataset.n !== 'save') return;
    e.preventDefault(); e.stopPropagation();
    const b = $('.btn.go'), d = values(f); b.disabled = true; $('.err').textContent = '';
    try {
      const { id } = await Qna.admin('news_admin_save', { p_id: +f.dataset.v || null, p_kind: d.kind, p_title: d.title, p_body: d.body, p_pinned: d.pinned });
      keep(localStorage, DRAFT, null); N.open.add(id); N.kind = ''; dlg.close(); await reload();
    } catch (x) { say(x); }
    b.disabled = false;
  });
  dlg.addEventListener('input', () => { const f = theForm(); if (f) keep(localStorage, DRAFT, { id: +f.dataset.v || 0, ...values(f) }); });

  /* 펼친 글은 읽은 글로 적어 두고, 화면을 다시 그려도 펼친 채로 둔다. */
  main.addEventListener('toggle', e => {
    const id = +e.target.dataset?.id; if (!id || !e.target.closest('.nw')) return;
    if (!e.target.open) return void N.open.delete(id);
    N.open.add(id);
    if (!read().includes(id)) { keep(localStorage, READ, [...read(), id].slice(-300)); e.target.querySelector('summary em')?.remove(); }
  }, true);
  const jump = () => { const id = +location.hash.match(/^#news-(\d+)$/)?.[1]; if (id) { N.open.add(id); N.kind = ''; } };
  addEventListener('hashchange', jump); jump();
  foot(); load('');

  return { has, line, view, onDraw(f) { N.draw = f; } };
})();
