/* Q&A 게시판. 공개 사이트에서만 쓴다. 글은 Supabase에 있고, 비밀번호 확인과 비공개 처리는 모두 저장소 쪽(tools/qna.sql)에서 한다.
   아래 주소와 공개 키는 방문자에게 보여도 되는 값이다. 비밀 키(sb_secret_...)는 여기에 절대 넣지 않는다.
   주소가 비어 있으면 탭을 보여 주지 않는다. */
globalThis.Qna = (() => {
  const API = 'https://fhklozasbuvvfcpfhixe.supabase.co', KEY = 'sb_publishable_l8oPWJsPCbfez9Nq8oaBnQ_9J_BNu0G';
  if (!API) { document.querySelector('nav a[href="#qna"]')?.remove(); return null; }

  const dlg = document.querySelector('#dlg'), $ = s => dlg.querySelector(s);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), text = v => esc(v).replace(/\n/g, '<br>');
  const day = t => new Date(t).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric' }).replace(/\. ?/g, '/').replace(/\/$/, '');
  const keep = (box, k, v) => { try { if (v === undefined) return JSON.parse(box.getItem(k)); v === null ? box.removeItem(k) : box.setItem(k, JSON.stringify(v)); } catch { return null; } };
  const MINE = 'gongmoju.qna', DRAFT = 'gongmoju.qna.draft', LOGIN = 'gongmoju.qna.login';
  const Q = { state: 'wait', faq: [], posts: [], total: 0, all: null, login: keep(localStorage, LOGIN) };
  const mine = () => keep(localStorage, MINE) || [];
  const SAY = {
    form: '빈칸이 없는지, 글자 수가 맞는지 확인해 주세요.', link: '링크는 넣을 수 없어요. 주소를 빼고 적어 주세요.', number: '전화번호나 계좌번호처럼 보이는 숫자가 있어요. 빼고 적어 주세요.',
    many: '여러 번 시도해서 잠시 막아 두었어요. 한 시간 뒤에 다시 해 주세요.', full: '오늘은 질문이 너무 많이 들어왔어요. 내일 다시 남겨 주세요.', wrong: '비밀번호가 맞지 않아요.', gone: '지워진 질문이에요.',
    login: '이메일이나 비밀번호가 맞지 않아요.', out: '로그인이 풀렸어요. 다시 로그인해 주세요.', net: '연결하지 못했어요. 인터넷을 확인하고 잠시 뒤 다시 해 주세요.'
  };
  const fail = k => Object.assign(new Error(k), { say: SAY[k] || SAY.net });

  /* ---------- 저장소와 주고받기 ---------- */
  async function post(path, body, token) {
    let r;
    try { r = await fetch(API + path, { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) }); } catch { throw fail('net'); }
    const j = await r.json().catch(() => null);
    if (!r.ok) throw Object.assign(fail('net'), { status: r.status });
    if (j?.err) throw fail(j.err);
    return j;
  }
  const rpc = (f, a = {}, token) => post(`/rest/v1/rpc/${f}`, a, token);
  const saveLogin = j => { Q.login = j && { token: j.access_token, refresh: j.refresh_token, until: Date.now() + (j.expires_in - 60) * 1000 }; keep(localStorage, LOGIN, Q.login); };
  const logout = () => { saveLogin(null); Q.all = null; };
  let renewing = null;
  /* 운영자 로그인은 한 시간마다 새로 받는다. 이 기기에서 풀리면 로그인 창을 다시 연다. */
  async function admin(f, a) {
    if (!Q.login) throw fail('out');
    try {
      if (Date.now() > Q.login.until) await (renewing ||= post('/auth/v1/token?grant_type=refresh_token', { refresh_token: Q.login.refresh }).then(saveLogin).finally(() => { renewing = null; }));
      return await rpc(f, a, Q.login.token);
    } catch (e) { if ([400, 401, 403].includes(e.status)) { logout(); draw(); throw fail('out'); } throw e; }
  }

  /* 운영자 로그인은 소식 게시판(news.js)도 함께 쓴다. */
  const draw = () => { if (/^#(qna$|news)/.test(location.hash)) Q.draw?.(); };
  async function load() {
    try {
      if (Q.login) Q.all = await admin('qna_admin_list');
      else Object.assign(Q, await rpc('qna_list'));
      Q.state = 'ok';
    } catch (e) { console.error(e); if (e.message === 'out') return load(); if (Q.state !== 'ok') Q.state = 'fail'; }
    draw();
  }
  async function older() { const j = await rpc('qna_list', { p_before: Q.posts.at(-1).id }); Q.posts.push(...j.posts); Q.total = j.total; draw(); }

  /* ---------- 화면 ---------- */
  const PRIVACY = `<details class="qp"><summary>개인정보 안내</summary><ul>
    <li>받는 것: 닉네임, 비밀번호, 질문 내용. 비밀번호는 알아볼 수 없게 바꿔서 저장해요.</li>
    <li>쓰는 곳: 질문에 답하고, 본인이 쓴 글인지 확인할 때만 써요.</li>
    <li>보관: 직접 지울 때까지 보관하고, 게시판을 닫으면 모두 지워요. 질문을 열어 "질문 지우기"를 누르면 답변까지 바로 지워져요.</li>
    <li>광고 글과 비밀번호 맞히기를 막으려고 접속 주소를 알아볼 수 없게 바꿔 하루 이틀만 보관해요.</li>
    <li>글은 저장 서비스 Supabase의 서울 서버에 맡겨 보관하고, 다른 곳에는 주지 않아요.</li>
    <li>동의하지 않아도 되지만, 그러면 질문을 남길 수 없어요. 만 14세 미만은 이용할 수 없어요.</li>
    <li>운영자는 자산메이커 픽맘이에요. 글을 지워 달라는 요청은 <a href="https://blog.naver.com/raphaelmom_22" target="_blank" rel="noopener">블로그</a>로 알려 주세요. 비밀번호는 운영자도 볼 수 없어서 찾아 드릴 수 없어요.</li></ul></details>`;
  const LOST = '<b>비밀번호는 찾아 드릴 수 없으니, 잊으셨다면 새 질문으로 남겨 주세요.</b>';
  const badge = on => `<em class="qs${on ? ' on' : ''}">${on ? '답변 완료' : '답변 대기'}</em>`;
  const faqList = (l, edit) => `<div class="qf">${l.map(f => `<details><summary>${esc(f.q)}</summary><p>${text(f.a)}</p>${edit ? `<button class="btn" data-q="faq" data-v="${f.id}">고치기</button>` : ''}</details>`).join('')}</div>`;

  /* 픽맘의 카카오톡 오픈 채팅방. 첫 화면에는 카드로, Q&A에는 한 줄로 나온다. */
  const ROOM = 'https://open.kakao.com/o/p5e3EQ2i';
  const room = () => `<section class="room"><span class="ri" aria-hidden="true">💬</span><div><p>자산메이커 픽맘의 카카오톡 오픈 채팅방</p><h2>재테크 비상금 캐기</h2><p class="rt2">공모주ㆍ피클ㆍ앱테크ㆍ주식</p><p>돈 모으는 이야기를 편하게 나누는 방이에요. 궁금한 건 언제든 물어보세요. <b>종목 추천은 하지 않아요.</b></p></div><a class="btn" href="${ROOM}" target="_blank" rel="noopener">오픈 채팅방 들어가기</a></section>`;

  function view() {
    if (Q.login) return manage();
    const my = mine();
    const list = Q.state === 'wait' ? '<p>질문을 불러오는 중이에요.</p>' : Q.state === 'fail' ? '<p>질문을 불러오지 못했어요.</p><button class="btn" data-q="reload">다시 불러오기</button>'
      : !Q.posts.length ? '<p>아직 질문이 없어요. 첫 질문을 남겨 보세요.</p>'
      : `<ul class="rows">${Q.posts.map(p => `<li><button data-q="open" data-v="${p.id}"><span><strong><span aria-hidden="true">🔒</span> ${my.includes(p.id) ? '내가 남긴 질문' : '비공개 질문입니다'}</strong><small>${p.id}번 · ${day(p.at)}</small></span>${badge(p.done)}</button></li>`).join('')}</ul>${Q.posts.length < Q.total && Q.posts.at(-1).id > 1 ? '<button class="btn" data-q="older">이전 질문 더 보기</button>' : ''}`;
    return `<div class="qna"><section class="qh"><h1>Q&amp;A</h1><p>궁금한 점을 남기면 픽맘이 답해 드려요. 질문과 답변은 질문한 분과 픽맘만 볼 수 있어요.</p>${Q.faq.length ? `</section><section><h2>자주 묻는 질문</h2><p>같은 질문이 있는지 먼저 확인해 보세요.</p>${faqList(Q.faq)}</section><section class="qh">` : ''}<button class="btn go" data-q="ask">질문 남기기</button><p class="rl">바로 이야기하고 싶다면 <a href="${ROOM}" target="_blank" rel="noopener">카카오톡 오픈 채팅방</a>으로 오세요.</p></section>
      <section><h2>비공개 질문</h2>${Q.state === 'ok' && Q.posts.length ? `<p>내 질문을 누르고 비밀번호를 넣으면 답변을 볼 수 있어요. ${LOST}</p>` : ''}${list}</section>
      ${PRIVACY}<button class="lk qo" data-q="login">운영자 로그인</button></div>`;
  }
  function manage() {
    const a = Q.all, n = a?.posts.filter(p => p.answer == null).length;
    return `<div class="qna"><section class="qh"><h1>Q&amp;A 답변하기</h1><p>${a ? (n ? `답변을 기다리는 질문이 ${n}개 있어요.` : '기다리는 질문이 없어요.') : Q.state === 'fail' ? '불러오지 못했어요.' : '불러오는 중이에요.'}</p><div class="bar"><button class="btn" data-q="reload">새로 고침</button><button class="btn" data-q="logout">로그아웃</button>${globalThis.News ? '<a class="btn" href="#news">소식 쓰러 가기</a>' : ''}</div></section>
      ${a ? `<section><h2>받은 질문</h2>${a.posts.length ? `<ul class="rows">${a.posts.map(p => `<li><button data-q="reply" data-v="${p.id}"><span><strong>${esc(p.body.length > 60 ? p.body.slice(0, 60) + '…' : p.body)}</strong><small>${p.id}번 · ${esc(p.nick)} · ${day(p.at)}</small></span>${badge(p.answer != null)}</button></li>`).join('')}</ul>` : '<p>아직 받은 질문이 없어요.</p>'}</section>
      <section><h2>공개 Q&amp;A</h2><p>여기에 적은 질문과 답변은 모든 방문자에게 보여요.</p>${faqList(a.faq, true)}<button class="btn" data-q="faq">공개 Q&amp;A 쓰기</button></section>` : ''}</div>`;
  }

  /* ---------- 입력창 ---------- */
  function show(h) { dlg.innerHTML = `<div class="qd">${h}</div>`; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; }
  const buttons = (go, more = '') => `<p class="err" role="alert"></p><div class="bar"><button class="btn go">${go}</button><button type="button" class="btn" data-a="close">닫기</button><span class="sp"></span>${more}</div>`;
  const pwBox = (label, auto) => `<label>${label}<input name="pw" type="password" minlength="6" maxlength="30" autocomplete="${auto}" required></label>`;
  const find = (l, v) => l?.find(x => x.id === +v);
  const OPEN = {}; /* 지금 열어 둔 내 질문의 번호와 비밀번호. 지울 때 다시 묻지 않으려고 창이 열린 동안만 둔다. */

  const DO = {
    reload() { Q.state = 'wait'; draw(); return load(); },
    older,
    ask() {
      const d = keep(sessionStorage, DRAFT) || {};
      show(`<h2>질문 남기기</h2><form data-f="ask"><label>닉네임<input name="nick" maxlength="20" autocomplete="off" value="${esc(d.nick)}" required></label>${pwBox('비밀번호 (6자 이상)', 'new-password')}<p class="qt">답변을 볼 때 필요해요. 잊으면 찾아 드릴 수 없으니 적어 두세요.</p>
        <label>질문<textarea name="body" rows="6" minlength="5" maxlength="1000" required>${esc(d.body)}</textarea></label><p class="qt"><b>전화번호, 계좌번호, 주민등록번호는 적지 마세요.</b></p>
        ${PRIVACY}<label class="ck qc"><input type="checkbox" name="ok" required><span>만 14세 이상이고, 개인정보 안내에 동의해요.</span></label>${buttons('질문 남기기')}</form>`);
    },
    open(v) { show(`<h2>${+v}번 질문 열기</h2><form data-f="open" data-v="${+v}"><p>질문을 남길 때 정한 비밀번호를 넣어 주세요. ${LOST}</p>${pwBox('비밀번호', 'off')}${buttons('열기')}</form>`); $('input').focus(); },
    askdel() { $('.qdel').innerHTML = '<p class="err">질문과 답변이 모두 지워지고 되돌릴 수 없어요.</p><button class="btn bad" data-q="del">지우기</button>'; },
    async del() { await rpc('qna_delete', { p_id: OPEN.id, p_pw: OPEN.pw }); keep(localStorage, MINE, mine().filter(x => x !== OPEN.id)); show(`<h2>질문을 지웠어요</h2><div class="bar"><button class="btn go" data-a="close">닫기</button></div>`); return load(); },
    login() { show(`<h2>운영자 로그인</h2><form data-f="login"><p>픽맘 전용이에요. 질문하실 때는 로그인하지 않아도 돼요.</p><label>이메일<input name="email" type="email" autocomplete="username" required></label><label>비밀번호<input name="pw" type="password" autocomplete="current-password" required></label>${buttons('로그인')}</form>`); $('input').focus(); },
    logout() { post('/auth/v1/logout?scope=local', {}, Q.login?.token).catch(() => {}); logout(); return DO.reload(); },
    reply(v) {
      const p = find(Q.all?.posts, v); if (!p) return;
      show(`<h2>${p.id}번 질문</h2><p class="qt">${esc(p.nick)} · ${day(p.at)}</p><p class="qb">${text(p.body)}</p><form data-f="reply" data-v="${p.id}"><label>답변<textarea name="answer" rows="7" maxlength="3000" required>${esc(p.answer)}</textarea></label>${buttons(p.answer == null ? '답변 저장' : '답변 고치기', '<button type="button" class="btn bad" data-q="askrm">질문 지우기</button>')}</form><div class="qdel"></div>
        ${p.answer == null ? '' : `<button class="btn" data-q="publish" data-v="${p.id}">이 답변으로 공개 Q&amp;A 쓰기</button>`}`);
    },
    askrm() { const id = $('form').dataset.v; $('.qdel').innerHTML = `<p class="err">질문과 답변이 모두 지워지고 되돌릴 수 없어요.</p><button class="btn bad" data-q="rm" data-v="${id}">지우기</button>`; },
    async rm(v) { await admin('qna_admin_delete', { p_id: +v }); dlg.close(); return load(); },
    faq(v) { const f = find(Q.all?.faq, v) || {}; faqForm(f, f.id ? '공개 Q&amp;A 고치기' : '공개 Q&amp;A 쓰기'); },
    /* 비공개로 받은 질문은 그대로 공개하지 않는다. 답변만 옮기고 질문은 새로 쓰게 한다. */
    publish(v) { const p = find(Q.all?.posts, v); if (p) faqForm({ a: p.answer }, '공개 Q&amp;A 쓰기', `<p class="qt">받은 질문(방문자에게 안 보여요)</p><p class="qb">${text(p.body)}</p><p class="qt">비공개로 받은 글이니 질문은 새로 써 주세요. 답변에 개인적인 내용이 있으면 빼 주세요.</p>`); },
    askfaqrm() { const id = $('form').dataset.v; $('.qdel').innerHTML = `<p class="err">공개 Q&amp;A에서 지워지고 되돌릴 수 없어요.</p><button class="btn bad" data-q="faqrm" data-v="${id}">지우기</button>`; },
    async faqrm(v) { await admin('qna_admin_faq_delete', { p_id: +v }); dlg.close(); return load(); }
  };
  const faqForm = (f, title, top = '') => show(`<h2>${title}</h2>${top}<form data-f="faq" data-v="${f.id || ''}"><label>질문<input name="q" maxlength="300" value="${esc(f.q)}" required></label><label>답변<textarea name="a" rows="7" maxlength="3000" required>${esc(f.a)}</textarea></label>${buttons('모두에게 공개', f.id ? '<button type="button" class="btn bad" data-q="askfaqrm">지우기</button>' : '')}</form><div class="qdel"></div>`);

  const SEND = {
    async ask(d) {
      const { id } = await rpc('qna_ask', { p_nick: d.nick, p_pw: d.pw, p_body: d.body });
      keep(sessionStorage, DRAFT, null); keep(localStorage, MINE, [...mine(), id]);
      show(`<h2>질문을 남겼어요</h2><p>${id}번 질문이에요. 답변이 달리면 목록에 "답변 완료"로 바뀌어요. 그때 질문을 누르고 비밀번호를 넣어 주세요.</p><div class="bar"><button class="btn go" data-a="close">확인</button></div>`);
      load();
    },
    async open(d, v) {
      const p = await rpc('qna_open', { p_id: v, p_pw: d.pw }); Object.assign(OPEN, { id: v, pw: d.pw });
      if (!mine().includes(v)) { keep(localStorage, MINE, [...mine(), v]); draw(); }
      show(`<h2>${v}번 질문</h2><p class="qt">${esc(p.nick)} · ${day(p.at)}</p><p class="qb">${text(p.body)}</p><h3>픽맘 답변</h3>${p.answer == null ? '<p>아직 답변을 기다리고 있어요.</p>' : `<p class="qb an">${text(p.answer)}</p><p class="qt">${day(p.answered)}에 답변했어요.</p>`}<div class="bar"><button class="btn go" data-a="close">닫기</button><span class="sp"></span><button class="btn bad" data-q="askdel">질문 지우기</button></div><div class="qdel"></div>`);
    },
    async login(d) {
      saveLogin(await post('/auth/v1/token?grant_type=password', { email: d.email.trim(), password: d.pw }).catch(e => { throw e.status === 400 ? fail('login') : e; }));
      dlg.close(); Q.state = 'wait'; draw(); load();
    },
    async reply(d, v) { await admin('qna_admin_answer', { p_id: v, p_answer: d.answer }); dlg.close(); load(); },
    async faq(d, v) { await admin('qna_admin_faq', { p_id: v || null, p_q: d.q, p_a: d.a }); dlg.close(); load(); }
  };

  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-q]'); if (!b) return;
    b.disabled = true;
    try { await DO[b.dataset.q](b.dataset.v); } catch (x) { console.error(x); const p = dlg.open && dlg.querySelector('.qdel .err, .err'); if (p) p.textContent = x.say || SAY.net; else { Q.state = 'fail'; draw(); } }
    b.disabled = false;
  });
  /* app.js도 submit을 듣고 있으므로 여기서 멈춘다. */
  dlg.addEventListener('submit', async e => {
    const f = e.target.dataset.f; if (!f) return;
    e.preventDefault(); e.stopPropagation();
    const b = $('.btn.go'), err = $('.err'); b.disabled = true; err.textContent = '';
    try { await SEND[f](Object.fromEntries(new FormData(e.target)), +e.target.dataset.v); } catch (x) { console.error(x); err.textContent = x.say || SAY.net; }
    b.disabled = false;
  });
  /* 창을 닫거나 새 버전으로 다시 열려도 쓰던 질문이 남게 한다. 비밀번호는 남기지 않는다. */
  dlg.addEventListener('input', e => { const f = e.target.form; if (f?.dataset.f === 'ask') keep(sessionStorage, DRAFT, { nick: f.nick.value, body: f.body.value }); });
  dlg.addEventListener('close', () => { delete OPEN.pw; });

  let asked = false;
  return { view() { if (!asked) { asked = true; load(); } return view(); }, room, onDraw(f) { Q.draw = f; },
    esc, keep, rpc, admin, owner: () => !!Q.login, login: () => DO.login(), logout: () => DO.logout() };
})();
