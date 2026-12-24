/* 종목별 블로그 글(기업분석, 수요예측, 발행실적). 공개 사이트에서만 쓴다. 글 번호는 Q&A와 같은 Supabase에 있고(tools/posts.sql), 운영자 로그인도 qna.js의 것을 함께 쓴다.
   글이 없는 종목과 종류는 방문자에게 아무것도 보여 주지 않는다. */
globalThis.Posts = (() => {
  if (!globalThis.Qna) return null;
  const BLOG = 'raphaelmom_22', LAST = 'gongmoju.posts.last', { esc, keep } = Qna;
  const KIND = { about: ['기업분석', '픽맘의 기업분석 글 보기'], demand: ['수요예측', '픽맘의 수요예측 분석 글 보기'], result: ['발행실적', '픽맘의 발행실적 정리 글 보기'] };
  const dlg = document.querySelector('#dlg');
  /* 마지막 목록을 기기에 두어, 종목 창을 열 때 링크가 바로 보이게 한다. */
  const P = { list: [], ready: null, stocks: () => [] };
  { const l = keep(localStorage, LAST); if (Array.isArray(l)) P.list = l; }

  /* 붙여 넣은 글에서 글 번호만 꺼낸다. 제목과 주소가 함께 붙어도 된다. 빈칸이면 '', 픽맘 블로그 글이 아니면 null. */
  function number(v) {
    const t = String(v ?? '').trim(); if (!t) return '';
    for (const m of t.matchAll(/(?:https?:\/\/)?(?:m\.)?blog\.naver\.com\/[^\s<>"']+/gi)) {
      let u; try { u = new URL(m[0].replace(/^(?!https?:)/i, 'https://')); } catch { continue; }
      const [who, no] = u.pathname.split('/').filter(Boolean), q = u.searchParams;
      const id = q.get('blogId') || who, n = q.get('logNo') || no;
      if (id?.toLowerCase() === BLOG && /^\d{6,20}$/.test(n || '')) return n;
    }
    return null;
  }
  const url = n => `https://blog.naver.com/${BLOG}/${n}`;
  /* 직접 만든 일정을 나중에 더하면 종목 번호가 바뀐다. 그때는 번호가 사라진 줄을 종목명으로 찾는다. */
  const of = s => P.list.find(p => p.stock === s.id) || P.list.find(p => p.name === s.name && !P.stocks().some(x => x.id === p.stock));

  const link = (s, k) => { const n = of(s)?.[k]; return /^\d+$/.test(n || '') ? `<a href="${url(n)}" target="_blank" rel="noopener"><span aria-hidden="true">📝</span><span>${KIND[k][1]}</span></a>` : ''; };
  const html = (s, k) => `<div class="bp" data-s="${esc(s.id)}" data-k="${k}">${link(s, k)}</div>`;
  const mark = s => of(s) ? '<span class="pm" title="블로그 글 있음"><span aria-hidden="true">📝</span><span class="vh">블로그 글 있음</span></span>' : '';

  function take(list) {
    const was = JSON.stringify(P.list); P.list = list; keep(localStorage, LAST, list);
    if (JSON.stringify(list) === was) return;
    /* 열려 있는 종목 창은 링크 자리만 채운다. */
    for (const e of dlg.querySelectorAll('.bp')) { const s = P.stocks().find(x => x.id === e.dataset.s); if (s) e.innerHTML = link(s, e.dataset.k); }
    P.draw?.();
  }
  async function load() {
    try { const l = (await Qna.rpc('posts_list')).posts; P.ready = true; take(l); }
    catch (e) { if (e.status === 404) P.ready = false; else console.error(e); }
  }

  /* ---------- 운영자 ---------- */
  function form(id) {
    const s = P.stocks().find(x => x.id === id); if (!s) return;
    const p = of(s) || {};
    dlg.innerHTML = `<div class="qd"><h2>${esc(s.name)}</h2><p>블로그 글 주소를 붙여 넣으면 모든 방문자에게 바로 보여요. 칸을 비우면 링크가 사라져요.</p>${P.ready === false ? '<p class="err">글을 연결할 저장소가 아직 준비되지 않았어요. Supabase에서 블로그 글 설정을 먼저 실행해 주세요.</p>' : ''}<form data-p="save" data-v="${esc(id)}">
      ${Object.entries(KIND).map(([k, [t]]) => `<label>${t} 글<input name="${k}" inputmode="url" autocomplete="off" placeholder="https://blog.naver.com/${BLOG}/..." value="${p[k] ? url(p[k]) : ''}"></label>`).join('')}
      <p class="err" role="alert"></p><div class="bar"><button class="btn go">저장</button><button type="button" class="btn" data-a="stock" data-v="${esc(id)}">돌아가기</button></div></form></div>`;
    if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0;
  }
  const button = s => Qna.owner() ? `<button class="btn" data-p="edit" data-v="${esc(s.id)}">블로그 글 연결</button>` : '';
  document.addEventListener('click', e => { const b = e.target.closest('button[data-p=edit]'); if (b) form(b.dataset.v); });
  /* app.js도 submit을 듣고 있으므로 여기서 멈춘다. */
  dlg.addEventListener('submit', async e => {
    const f = e.target; if (f.dataset.p !== 'save') return;
    e.preventDefault(); e.stopPropagation();
    const err = f.querySelector('[role=alert]'), b = f.querySelector('.btn.go'), s = P.stocks().find(x => x.id === f.dataset.v), v = {};
    err.textContent = '';
    for (const k in KIND) {
      v[k] = number(f[k].value);
      if (v[k] === null) { err.textContent = `${KIND[k][0]} 칸을 확인해 주세요. blog.naver.com/${BLOG}/ 뒤에 글 번호가 있는 주소만 넣을 수 있어요.`; f[k].focus(); return; }
    }
    if (!s) return;
    const n = Object.values(v).filter(Boolean);
    if (new Set(n).size < n.length) { err.textContent = '같은 글이 두 칸에 들어 있어요. 주소를 확인해 주세요.'; return; }
    b.disabled = true;
    try {
      const old = of(s), key = old?.stock || s.id;
      await Qna.admin('posts_admin_save', { p_stock: key, p_name: s.name, p_about: v.about, p_demand: v.demand, p_result: v.result });
      take([...P.list.filter(p => p.stock !== key), ...(n.length ? [{ stock: key, name: s.name, about: v.about || null, demand: v.demand || null, result: v.result || null }] : [])]);
      if (f.isConnected && dlg.open) P.show?.(s.id);
    } catch (x) {
      console.error(x);
      err.textContent = x.message === 'out' ? '로그인이 풀렸어요. 주소를 복사해 두고, 소식 화면 맨 아래에서 다시 로그인해 주세요.' : x.status === 404 ? '글을 연결할 저장소가 아직 준비되지 않았어요. Supabase에서 블로그 글 설정을 먼저 실행해 주세요.' : x.say;
    }
    b.disabled = false;
  });

  return { html, mark, button, number, any: () => P.list.length > 0, has: (s, u) => { const n = number(u), p = of(s); return !!n && !!p && Object.keys(KIND).some(k => p[k] === n); },
    on(o) { Object.assign(P, o); load(); } };
})();
