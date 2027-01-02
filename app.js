{
const L = Logic, $ = s => document.querySelector(s), main = $('#main'), dlg = $('#dlg');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const won = n => n == null ? '' : Math.round(n).toLocaleString('ko-KR');
const sign = n => (n > 0 ? '+' : '') + won(n) + '원', tone = n => n > 0 ? 'up' : n < 0 ? 'down' : '';
const md = s => s ? `${+s.slice(5, 7)}/${+s.slice(8)}(${'일월화수목금토'[L.dow(s)]})` : '';
const num = v => { const t = String(v ?? '').replace(/[,\s원]/g, ''); return t === '' ? null : /^\d+(\.\d+)?$/.test(t) ? +t : NaN; };
const VIEWS = ['home', 'calendar', 'plan', 'ledger', 'stats', ...(globalThis.Qna ? ['qna'] : []), ...(globalThis.Guide ? ['guide'] : []), ...(globalThis.News ? ['news'] : [])], KIND = { sub: '청/', spac: '청/', off: '청/', refund: '환/', list: '상/', put: '환매/', lock: '보/', sell: '매/', rights: '실권/' };
/* 달력에서 켜고 끄는 일정 종류. my는 내 매도와 내가 기록한 종목의 보호예수 해제다. 고른 내용은 이 브라우저에 남는다. */
const KINDS = [['sub', '청약'], ['refund', '환불'], ['list', '상장'], ['put', '환매'], ['lock', '보호예수'], ['my', '내 일정'], ['rights', '실권/일반공모']], BASE = ['sub', 'refund', 'list', 'put', 'my'], KEEP = 'gongmoju.kinds';
/* v2: '환매'가 생긴 뒤에 고른 것이라는 표시. 그 전에 저장한 분에게는 환매를 켜서 보여 준다. */
const kindsNow = () => { try { const l = JSON.parse(localStorage.getItem(KEEP)); if (Array.isArray(l)) return KINDS.map(x => x[0]).filter(k => l.includes(k) || (k === 'put' && l.length && !l.includes('v2'))); } catch {} return [...BASE]; };
const setKinds = l => { S.kinds = l; try { localStorage.setItem(KEEP, JSON.stringify([...l, 'v2'])); } catch {} };
const S = { month: L.today().slice(0, 7), kinds: kindsNow(), mine: false, demo: null, stocks: [], extra: [], recs: [], set: {}, setOk: false, checked: null, hol: {}, editor: false, uid: null, ok: false, recOk: false, q: '', ly: '', owner: '', broker: '', ret: { year: '', old: false, one: false, open: false, spac: false, sort: 'new', all: false }, form: null };
const WHERE = Store.local ? '기록은 지금 쓰는 기기의 이 브라우저에만 저장되고, 사이트 운영자도 볼 수 없어요. 브라우저 데이터를 지우면 함께 사라지니 백업 파일을 가끔 받아 두세요.' : '투자기록은 본인에게만 보여요.';
/* 기록을 적는 화면마다 짧게 보여 주는 저장 안내. 백업 버튼이 있는 곳으로 바로 간다. */
const PLACE = () => APP.on ? '이 앱' : '이 브라우저';
const SAVED = what => Store.local ? `<p class="keep"><span><span aria-hidden="true">💾</span> ${what} ${PLACE()}에만 저장돼요. 백업 파일을 가끔 받아 두세요.</span> <a href="#backup">백업하러 가기</a></p>` : '';
/* 일정을 DART에서 확인한 시각. 모르면 비워 둔다. */
const asOf = (month = '') => { const c = S.checked; return c ? L.when(month && c.from && month < c.from ? c.past : c.at) : ''; };
const rate = () => ({ tax: S.set.tax ?? 0.2, fee: S.set.fee ?? 0.015 });
const isHol = s => L.holidayFn(S.hol)(s), stock = id => S.stocks.find(s => s.id === id);
const view = () => { const h = location.hash.slice(1); return h === 'backup' || h === 'holding' ? 'ledger' : h.split('/')[0] === 'mystats' || globalThis.Returns?.has(h) || globalThis.Report?.has(h) ? 'stats' : globalThis.Guide?.has(h) ? 'guide' : globalThis.News?.has(h) ? 'news' : VIEWS.includes(h) ? h : 'home'; };

/* ---------- 알림 ---------- */
let tt;
function toast(msg, undo, ms = undo ? 8000 : 3500) {
  const t = $('#toast'); t.replaceChildren(msg);
  if (undo) { const b = document.createElement('button'); b.textContent = '되돌리기'; b.onclick = () => { t.hidePopover(); undo(); }; t.append(b); }
  if (t.matches(':popover-open')) t.hidePopover();
  t.showPopover(); clearTimeout(tt); tt = setTimeout(() => t.matches(':popover-open') && t.hidePopover(), ms);
}
const tryDo = async (fn, ok, undo) => { try { await fn(); if (ok) toast(ok, undo); return true; } catch (e) { console.error(e); toast('저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.'); return false; } };

/* ---------- 화면 ---------- */
/* 휴대폰 달력: 칸마다 높이를 글자에 맞추고 위에서부터 빈틈없이 쌓는다. 표의 줄을 함께 쓰면 옆 칸이 높을 때 같이 늘어나기 때문이다. 넓은 화면에서는 원래 줄로 되돌린다. */
const PHONE = matchMedia('(max-width:600px)');
function pack() {
  const wks = [...main.querySelectorAll('.wk')].map(w => ({ w, ev: [...w.querySelectorAll('.ev')] }));
  if (!wks.length || (!PHONE.matches && !wks[0].w.dataset.rows)) return;
  for (const { w, ev } of wks) {
    w.dataset.rows ||= w.style.gridTemplateRows;
    w.style.gridTemplateRows = PHONE.matches ? '28px minmax(52px,auto) 8px' : w.dataset.rows;
    for (const e of ev) { e.dataset.row ||= e.style.gridRowStart; e.style.gridRow = PHONE.matches ? 2 : e.dataset.row; e.style.marginTop = ''; }
  }
  if (!PHONE.matches) return;
  for (const x of wks) x.h = x.ev.map(e => e.offsetHeight);
  for (const { ev, h } of wks) {
    const top = [0, 0, 0, 0, 0];
    ev.map((e, i) => ({ e, h: h[i], row: +e.dataset.row, c: parseInt(e.style.gridColumnStart) - 1, n: parseInt(e.style.gridColumnEnd.replace('span', '')) || 1 })).sort((a, b) => a.row - b.row || a.c - b.c).forEach(({ e, h, c, n }) => {
      const y = Math.max(...top.slice(c, c + n)); e.style.marginTop = y + 'px'; top.fill(y + h + 2, c, c + n);
    });
  }
}
addEventListener('resize', pack); document.fonts?.ready.then(pack);
function render() {
  const v = view();
  document.querySelectorAll('nav a').forEach(a => a.hash === '#' + (v === 'news' ? 'home' : v) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  const f = document.activeElement, id = main.contains(f) && f.id, pos = id && f.selectionStart;
  main.innerHTML = { home, calendar, plan, ledger, stats, qna: () => Qna.view(), guide: () => Guide.view(location.hash.slice(1)), news: () => News.view() }[v]();
  pack();
  $('#demo').hidden = !S.demo || v === 'plan' || v === 'qna' || v === 'guide' || v === 'news';
  if (id) { const e = document.getElementById(id); e?.focus(); if (pos != null && e?.setSelectionRange && e.type !== 'date') try { e.setSelectionRange(pos, pos); } catch {} }
}
const evText = e => {
  const s = e.s, b = !s.spac && L.brokers(s).join('/'); let t = (s.more && e.kind === 'list' ? '신주/' : s.more && e.kind !== 'refund' ? (s.more === 'pub' ? '일반/' : '실권/') : KIND[e.kind]) + esc(s.name) + (b ? `<span class="bk">(${esc(b)})</span>` : '');
  if (e.kind === 'sub' && e.nth === 1) { const g = L.tags(s); if (g.length) t += `<span class="tg">${g.map((x, i) => `<span${x.startsWith('환매') ? ' class="pt"' : ''}>${i ? '' : '*\u2060'}${esc(x)}${i < g.length - 1 ? '·' : '*'}</span>`).join('<wbr>')}</span>`; }
  if (e.kind === 'sell') t += ` ${won(e.qty)}주`;
  if (e.nth > 1) t += ` <span class="evn">${e.nth}일차</span>`;
  if (e.kind === 'lock') return KIND.lock + esc(s.name) + ` ${esc(e.after)}`;
  if (e.kind === 'off') t += ' <span class="evn">*철회*</span>';
  if (e.kind === 'rights' && e.nth === 1 && exPrice(s)) t += ` <span class="evn">${exPrice(s).replace('원', '').replace(' 확정', '')}</span>`;
  if (e.kind === 'rights' && s.hold && e.nth === 1) t += ' <span class="evn">*변경 가능*</span>';
  if ((e.kind === 'list' || e.kind === 'put') && s.price && (!s.more || s.fixed)) t += ` <span class="${L.priceClass(s)}">${won(s.price)}</span>`;
  return t;
};
/* 청약이 끝났는데 확정가를 확인하지 못한 종목은 예정 가격이 실제와 다를 수 있어 달력과 목록에 적지 않는다. */
const exPrice = s => s.price && (s.fixed || s.subEnd >= L.today()) ? `${won(s.price)}원 ${s.fixed ? '확정' : '예정'}` : '';
/* 종목 한 줄: 종목명, 날짜(종목명과 같은 크기), 공모가, 증권사. 좁으면 글씨를 줄이지 않고 다음 줄로 넘긴다. */
/* 블로그 글이 있는 종목은 종목명 옆에 📝를 붙인다(posts.js, 공개 사이트만). */
const post = (s, k) => globalThis.Posts?.html(s, k) ?? '', memoMark = s => globalThis.Posts?.mark(s) ?? '';
/* 섹터 이름(sectors.js, 공개 사이트만) */
const sector = s => globalThis.Sectors?.tag(s) ?? '';
const lineUp = (s, date) => `<strong>${esc(s.name)}${memoMark(s)}</strong>${date ? `<span class="d">${date}</span>` : ''}<span class="g">${s.price ? `<span class="p"><span class="vh">공모가 </span><i class="${L.priceClass(s)}">${won(s.price)}원</i></span>` : s.low ? `<span class="p"><span class="vh">희망가 </span>${won(s.low)}~${won(s.high)}원</span>` : ''}${s.brokers ? `<span class="k">${esc(L.brokers(s).join(', '))}</span>` : ''}${sector(s)}</span>`;
/* 종목을 눌러 보도록 알려 주는 안내. 주가와 공시 자료는 공개 사이트에만 있다. */
const TIP = () => `<p class="tip">${globalThis.Prices ? '종목을 누르면 기관 경쟁률, 수요예측·최종 의무보유확약률, 유통 물량, 상장 후 주가를 볼 수 있어요.' : '종목을 누르면 자세한 내용을 볼 수 있어요.'}${globalThis.Posts?.any() ? ' 📝 표시는 픽맘의 블로그 글이 있는 종목이에요.' : ''}</p>`;
const MORE = '<span class="more">자세히</span>';
/* 목록에 미리 보여 주는 숫자 하나. 자료가 없으면 비워 둔다. */
function keyFig(k, s) {
  if (s.withdrawn) return '';
  if (k === 'sub') return isN(s.check?.rate) && s.check.rate > 0 ? `기관 경쟁률 <b>${s.check.rate.toLocaleString('ko-KR', { maximumFractionDigits: 2 })} 대 1</b>` : '';
  const d = k === 'list' && globalThis.Prices?.first?.(s); if (!d) return '';
  return `첫날 종가, 공모가 대비 <b>${d.pct > 0 ? '+' : ''}${d.pct.toFixed(1)}%</b>`;
}
/* ---------- 메인 ---------- */
/* 사이트 이름은 index.html의 <title> 한 곳에서만 바꾼다. */
const SITE = document.title;
/* 첫 화면 맨 위의 설치 안내. PC에서는 휴대폰으로 찍는 QR이 나온다. 설치한 앱에서 열었거나, 설치했거나, 한 번 닫았으면 나오지 않는다. */
const instBar = () => Store.local && !APP.on && !seen() ? '<div id="inst"><button data-a="install"><span aria-hidden="true">📲</span> <b>휴대폰에 앱처럼 설치하기</b></button><button data-a="noinstall" aria-label="설치 안내 닫기">✕</button></div>' : '';
function home() {
  const now = L.today(), up = L.upcoming(S.stocks, now, 5);
  const left = d => { const n = L.daysTo(d, now); return n > 1 ? `${n}일 뒤` : n === 1 ? '내일' : n === 0 ? '오늘' : ''; };
  const list = (k, t, o, f, none) => `<section class="${k}"><h2><span>${t}</span><button class="lk" data-a="goto" data-v="${f === 'subStart' ? 'sub' : 'list'}">달력에서 보기</button></h2>${o.first.length ? `<ul class="rows">${[...o.first, ...o.later].slice(0, 5).map(s => `<li><button data-a="stock" data-v="${esc(s.id)}"><b class="${f === 'listing' ? 'list' : s.spac ? 'spac' : 'sub'}">${+s[f].slice(5, 7)}/${+s[f].slice(8)}<small>${'일월화수목금토'[L.dow(s[f])]}요일</small></b><span><span class="ln">${lineUp(s, f === 'subStart' && s.subEnd && s.subEnd !== s.subStart ? `~ ${md(s.subEnd)}` : '')}</span>${s.opinion ? `<small class="op"><b>픽맘 의견</b> ${esc(s.opinion)}</small>` : ''}</span><em>${f === 'subStart' && s.subStart <= now ? '청약 중' : left(s[f])}</em></button></li>`).join('')}</ul>` : `<p>${S.ok ? none : '일정을 불러오는 중이에요.'}</p>`}</section>`;
  const tab = (h, t, d, li, pic) => `<li><a href="#${h}"><h3>${t}</h3><div class="pic" aria-hidden="true">${pic}</div><p>${d}</p></a><ul>${li.map(x => `<li>${x}</li>`).join('')}</ul></li>`;
  return `${instBar()}<section class="hero"><div><h1>${esc(SITE)}</h1><p>청약 일정을 확인하고, 가족 계좌까지 기록하고, 세금과 수수료를 뺀 진짜 수익을 봐요.</p><div class="bar"><a class="btn go" href="#calendar">달력 보기</a><button class="btn" data-a="newrec">기록 추가</button>${Store.local ? '<button class="btn" data-a="backup">백업하기</button>' : ''}</div>${Store.local ? `<p class="hk"><b class="nk">[안내]</b> 기록은 <b>${PLACE()}에만</b> 저장돼요.</p>` : ''}<a class="who" href="https://blog.naver.com/raphaelmom_22" target="_blank" rel="noopener" aria-label="자산메이커 픽맘 블로그, 새 창"><img src="profile.png" width="408" height="408" alt=""><span>내 손으로 뚝딱 비상금 캐는<br><b>자산메이커 픽맘!</b> <em>블로그 가기</em></span></a></div><img class="cover" src="cover.png" width="534" height="512" alt=""></section>
  ${asOf() ? `<p class="asof">일정 기준: ${asOf()}<br>출처: 금융감독원 DART, 픽맘 정리</p>` : ''}${globalThis.News?.line() ?? ''}${up.sub.first.length || up.list.first.length ? TIP() : ''}<div class="next soon">${list('n-sub', '다가오는 청약', up.sub, 'subStart', '아직 등록된 청약 일정이 없어요. 새 일정이 나오면 여기에 보여 드려요.')}${list('n-list', '다가오는 상장', up.list, 'listing', '아직 등록된 상장 일정이 없어요.')}</div>
  ${globalThis.Qna?.room() ?? ''}<section class="use"><h2>이렇게 써 보세요</h2>${globalThis.Guide ? '<p><a class="btn" href="#guide">📖 그림으로 보는 사용 설명서</a></p>' : ''}<ol>${[
    ['일정 확인', '달력에서 다가오는 청약을 보고, 계획에 넣어 증거금을 맞춰 봐요.', '<a href="#calendar">달력 보기</a> <a href="#plan">계획 세우기</a>'],
    ['수요예측 결과', '확정 공모가, 기관 경쟁률, 수요예측 의무보유확약률을 확인해요.', '<button class="lk" data-a="goto" data-v="sub">청약 종목 보기</button>'],
    ['청약하기', '계좌와 청약 수량을 적어요.', '<button class="lk" data-a="newrec">기록 추가</button>'],
    ['배정 확인', '배정받은 수량을 적어요. 못 받았으면 0을 적어요.', '<a href="#ledger">투자기록 열기</a>'],
    ['발행실적 확인', '최종 의무보유확약률과 유통 가능 물량을 보고 매도 계획을 세워요.', '<button class="lk" data-a="goto" data-v="list">상장 종목 보기</button>'],
    ['상장일 손익', '매도가와 수량을 적으면 순수익이 계산돼요.', '<a href="#ledger">투자기록 열기</a>'],
    ['통계로 돌아보기', '월별, 계좌별 수익을 확인해요.', '<a href="#mystats">통계 보기</a>']
  ].map(([t, d, go]) => `<li><h3>${t}</h3><p>${d}</p><p class="go2">${go}</p></li>`).join('')}</ol></section>
  <section class="tabs3"><h2>탭마다 하는 일</h2><ul>${tab('calendar', '1. 달력', '한 달의 공모주 일정을 한 장으로 봐요.', ['청약은 초록, 스팩은 하늘, 환불은 회색, 상장은 살구색, 환매청구권 마지막 날은 분홍이에요.', '원하는 달로 바로 가고, 청약, 환불, 상장을 각각 켜고 끌 수 있어요.', '한 달 달력을 이미지 한 장으로 받을 수 있어요.'], '<i class="sub" style="grid-area:1/1/2/3"></i><i class="list" style="grid-area:1/4/2/5"></i><i class="spac" style="grid-area:2/2/3/4"></i><i class="refund" style="grid-area:2/5/3/6"></i><i class="sub" style="grid-area:3/3/4/5"></i><i class="list" style="grid-area:3/1/4/2"></i>')}${tab('plan', '2. 계획', '가족 계좌의 증거금을 미리 맞춰 봐요.', ['계좌마다 나가는 날과 돌려받는 날을 이어서 계산해요.', '다음 청약에 쓸 돈이 모자라면 얼마인지 알려 줘요.', '청약한 뒤에는 투자기록으로 바로 옮겨요.'], '<p><span>청약</span><b>-400,000원</b></p><p><span>환불</span><b>+400,000원</b></p><p><span>다음 청약</span><b class="okc">가능</b></p>')}${tab('ledger', '3. 투자기록', '계좌마다 청약부터 매도까지 적어요.', ['달마다 묶어서 소계를 보여 줘요.', '연도, 계좌, 증권사로 찾아볼 수 있어요.', '엑셀용 파일과 백업 파일로 내려받아요.'], '<p><span>본인</span><b class="up">+38,000원</b></p><p><span>배우자</span><b class="up">+21,500원</b></p><p><span>자녀</span><b class="down">-2,000원</b></p>')}${tab('stats', '4. 통계', '얼마나 벌었는지 한눈에 봐요.', ['월별 수익과 해마다 쌓인 수익이 나와요.', '당첨 횟수와 수익 낸 매도 횟수를 세어 줘요.', '종목, 계좌, 증권사별 탭과 균등 당첨률 같은 재미있는 기록이 있어요.', ...(globalThis.Returns ? ['상장한 공모주의 균등 배정 수익률과 월별 추이도 볼 수 있어요.'] : [])], [35, 60, 22, 80, 48, 95].map(h => `<i style="height:${h}%"></i>`).join(''))}${globalThis.Qna ? tab('qna', '5. Q&amp;A', '궁금한 점을 픽맘에게 물어봐요.', ['내가 남긴 질문은 나와 픽맘만 볼 수 있어요.', '질문할 때 정한 비밀번호로 열면 답변이 보여요.', '자주 묻는 질문은 누구나 볼 수 있어요.'], '<p><span>🔒 비공개 질문</span><b>답변 완료</b></p><p><span>🔒 비공개 질문</span><b>답변 완료</b></p><p><span>🔒 비공개 질문</span><b>답변 대기</b></p>') : ''}</ul></section>
  <section class="know"><h2>알아두세요</h2><ul>${Store.local && !APP.on ? '<li>휴대폰에서는 <b>먼저 설치하고, 설치한 앱에서 기록을 적어 주세요.</b> <button class="lk" data-a="install">설치 방법 보기</button></li>' : ''}<li>${WHERE}${globalThis.Guide ? ' <button class="lk" data-a="tosave">자세히 보기</button>' : ''}</li><li>투자기록이 어떻게 보이는지 궁금하면 <button class="lk" data-a="tour">예시로 둘러보세요</button>.</li></ul></section>`;
}

/* 지금 화면에 쓰는 기록. 예시를 둘러보는 동안에는 저장된 기록 대신 예시를 보여 준다. */
const R = () => S.demo || S.recs;
function calendar() {
  const [y, m] = S.month.split('-').map(Number), now = L.today(), mineIds = new Set(R().map(r => r.stockId).filter(Boolean));
  const stocks = S.mine ? S.stocks.filter(s => mineIds.has(s.id)) : S.stocks, sum = L.summary(S.month, stocks);
  const sells = R().flatMap(r => (r.sells || []).map(x => ({ id: r.id, name: r.name, date: x.date, qty: x.qty, price: x.price, owner: r.owner })));
  const on = k => S.kinds.includes(k), hasLock = S.stocks.some(s => s.lockups?.length), lockOn = s => on('lock') || mineIds.has(s.id);
  /* 상장사의 실권주·일반공모. 켠 분에게만 보이고, 종목 수와 증권사 집계에는 넣지 않는다. */
  const extra = on('rights') && !S.mine ? S.extra : [];
  const wks = L.layout(S.month, [...stocks, ...extra], isHol, { kinds: [...S.kinds, ...(on('my') ? ['sell', 'lock'] : [])], sells, locks: lockOn });
  /* 다음 청약 | 다음 상장 */
  const up = L.upcoming(S.stocks, now), when = s => md(s.subStart) + (s.subEnd && s.subEnd !== s.subStart ? ` ~ ${md(s.subEnd)}` : '');
  const panel = (k, t, o, date, live) => `<section class="${k}"><h2>${t}${o.first.length ? ` <b>${o.days === 1 ? '내일' : o.days ? o.days + '일 뒤' : live}</b>` : ''}</h2>${o.first.map(s => `<button data-a="stock" data-v="${esc(s.id)}"><span class="ln">${lineUp(s, date(s))}</span></button>`).join('') || '<p>아직 등록된 일정이 없어요.</p>'}${o.later.length ? `<ul>${o.later.map(s => `<li><button data-a="stock" data-v="${esc(s.id)}"><span class="ln">${lineUp(s, date(s))}</span></button></li>`).join('')}</ul>` : ''}</section>`;
  const next = !S.ok ? '' : `<div class="next">${panel('n-sub', '다음 청약', up.sub, when, '지금 청약 중')}${panel('n-list', '다음 상장', up.list, s => md(s.listing), '오늘')}</div>`;
  const tabs = KINDS.filter(([k]) => k === 'lock' ? hasLock : k !== 'rights' || S.extra.length);
  const bar = `<div class="bar"><div class="tabs" role="group" aria-label="달력에 보일 일정">${tabs.map(([k, t]) => `<button class="btn ${k}" id="kind-${k}" data-a="kind" data-v="${k}" aria-pressed="${on(k)}">${t}</button>`).join('')}</div><label class="ck"><input type="checkbox" id="mine"${S.mine ? ' checked' : ''}>내가 기록한 종목만 보기</label><span class="sp"></span><button class="btn" data-a="image">이미지로 저장</button>${S.editor ? '<button class="btn" data-a="newstock">일정 추가</button>' : ''}</div>`;
  /* 달력 */
  const tally = l => l.map(([b, n]) => esc(b) + (n > 1 ? n : '')).join(', ');
  const spot = L.logoSpot(wks);
  const sheet = `<div class="sheet"><div class="ttl"><button class="btn now" data-a="mon" data-v="0">오늘</button><div class="mv"><button class="btn" data-a="mon" data-v="-1">이전 달</button><h1><button class="btn" data-a="months" aria-haspopup="dialog" title="연도와 달 고르기">${y}년 ${m}월</button><span> 공모주</span></h1><button class="btn" data-a="mon" data-v="1">다음 달</button></div><span>${asOf(S.month) ? `${asOf(S.month)} 기준<br>출처: 금융감독원 DART, 픽맘 정리` : sum.updated ? `${+sum.updated.slice(5, 7)}/${+sum.updated.slice(8)} 업데이트` : ''}</span></div><div class="cnt"><b>일반공모청약 ${sum.gen}종목</b><b>스팩공모청약 ${sum.spac}종목</b></div><div class="dow">${['월', '화', '수', '목', '금'].map(d => `<span>${d}<i>요일</i></span>`).join('')}</div><div class="wks">` + wks.map((w, i) => {
    const rows = Math.max(w.rows, 3);
    return `<div class="wk" style="grid-template-rows:28px repeat(${rows},minmax(var(--row),auto)) 12px">` +
      w.days.map((d, c) => `<div class="cell" style="grid-column:${c + 1}"></div>` + (d ? `<${S.editor ? 'button data-a="day" data-v="' + d + '"' : 'span'} class="day${isHol(d) ? ' hol' : ''}${d === now ? ' now' : ''}" style="grid-column:${c + 1}" ${S.editor ? `aria-label="${+d.slice(5, 7)}월 ${+d.slice(8)}일 메뉴"` : ''}>${d.slice(8)}</${S.editor ? 'button' : 'span'}>` : '')).join('') +
      (spot?.week === i ? `<img class="mark${spot.dated ? ' in' : ''}" src="logo.png" alt="" style="grid-column:${spot.col + 1}/span ${spot.span}">` : '') +
      w.ev.map(e => `<button class="ev ${e.s.more && e.kind === 'list' ? 'fresh' : e.kind}" data-a="${e.rec ? 'rec' : e.s.more ? 'extra' : 'stock'}" data-v="${esc(e.rec || e.s.id)}" style="grid-column:${e.col + 1}/span ${e.span};grid-row:${e.row + 2}">${evText(e)}</button>` + (e.band ? `<div class="band" style="grid-column:${e.col + 1};grid-row:${e.row + 3}">${won(e.s.low)}-${won(e.s.high)}</div>` : '')).join('') + '</div>';
  }).join('') + '</div></div>';
  const box = sum.brokers.length + sum.spacBrokers.length ? `<div class="box">&lt;증권사&gt;<b>${tally(sum.brokers)}</b>${sum.spacBrokers.length ? `<b>스팩 : ${tally(sum.spacBrokers)}</b>` : ''}</div>` : '';
  /* 이달 목록 */
  const price = s => s.price ? `<span class="${L.priceClass(s)}">${won(s.price)}원</span> 확정` : s.low ? `희망가 ${won(s.low)}~${won(s.high)}원` : '';
  const line = (d, k, a, id, name, sub, key) => `<li><button data-a="${a}" data-v="${esc(id)}"><b class="${k}">${+d.slice(8)}<small>${'일월화수목금토'[L.dow(d)]}요일</small></b><span><strong>${esc(name)}${a === 'stock' ? memoMark(stock(id)) : ''}</strong><small>${sub}</small>${key ? `<small class="key">${key}</small>` : ''}</span>${a === 'stock' ? MORE : ''}</button></li>`;
  const group = (k, f, t) => { const l = stocks.filter(s => s[f]?.startsWith(S.month) && (k === 'sub' || !s.withdrawn)).sort((a, b) => a[f] < b[f] ? -1 : a[f] > b[f] ? 1 : (a.seq || 0) - (b.seq || 0)); return part(`이달 ${t} 종목`, l.map(s => line(s[f], s.withdrawn ? 'off' : k === 'sub' && s.spac ? 'spac' : k, 'stock', s.id, s.name, [s.withdrawn ? '공모 철회' : price(s), esc(L.brokers(s).join(', '))].filter(Boolean).join(' · ') + (k === 'sub' ? ' ' + sector(s) : ''), keyFig(k, s)))); };
  const part = (t, l) => `<section><h2>${t} <small>${l.length}</small></h2>${l.length ? `<ul class="rows">${l.join('')}</ul>` : `<p class="soft">${S.ok ? '이 달에는 없어요.' : '불러오는 중이에요.'}</p>`}</section>`;
  const byDay = l => l.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0).map(x => x.h);
  const locks = f => stocks.filter(s => !s.withdrawn && f(s)).flatMap(s => (s.lockups || []).filter(u => u.date?.startsWith(S.month)).map(u => ({ d: u.date, h: line(u.date, 'lock', 'stock', s.id, s.name, lockText(u)) })));
  /* 내 일정: 보호예수를 켜 두었으면 해제일은 그 목록에 이미 있으니 매도만 적는다. 기록이 없는 분에게 빈 목록을 보이지 않는다. */
  const my = () => { const l = byDay([...sells.filter(x => x.date.startsWith(S.month)).map(x => ({ d: x.date, h: line(x.date, 'sell', 'rec', x.id, x.name, [solo() ? '' : esc(x.owner), `${won(x.price)}원 × ${won(x.qty)}주`].filter(Boolean).join(' · ')) })), ...(on('lock') ? [] : locks(s => mineIds.has(s.id)))]); return l.length || S.kinds.length === 1 ? part('이달 내 일정', l) : ''; };
  const puts = () => { const l = stocks.map(s => ({ s, p: L.putback(s, now, isHol) })).filter(x => x.p?.day.startsWith(S.month)); return l.length || S.kinds.length === 1 ? part('이달 환매청구권이 끝나는 종목', byDay(l.map(({ s, p }) => ({ d: p.day, h: line(p.day, 'put', 'stock', s.id, s.name, [price(s), esc(L.brokers(s).join(', '))].filter(Boolean).join(' · '), `<span class="pb on">환매청구권 ${ymdk(p.end)}까지</span>${p.price ? `, 공모가의 ${p.rate}%` : ''}`) })))) : ''; };
  const LIST = { sub: () => group('sub', 'subStart', '청약'), list: () => group('list', 'listing', '상장'), refund: () => group('refund', 'refund', '환불'), put: puts, lock: () => hasLock ? part('이달 보호예수 해제', byDay(locks(() => true))) : '', my, rights: () => S.extra.length && !S.mine ? part('이달 실권/일반공모 청약', byDay(extra.filter(s => s.subStart.startsWith(S.month)).map(s => ({ d: s.subStart, h: line(s.subStart, s.withdrawn ? 'off' : 'rights', 'extra', s.id, s.name, [s.more === 'pub' ? '일반공모' : '실권주', s.withdrawn ? '철회' : exPrice(s), esc(L.brokers(s).join(', '))].filter(Boolean).join(' · '), !s.withdrawn && s.hold ? '일정 변경 가능' : '') })))) : '' };
  const lists = Object.keys(LIST).filter(on).map(k => LIST[k]()).join('');
  const none = tabs.some(([k]) => on(k)) ? '' : '<div class="off0"><p>일정을 모두 꺼 두었어요. 위에서 보고 싶은 일정을 눌러 켜 주세요.</p><button class="btn go" data-a="kinds0">청약, 환불, 상장 모두 켜기</button></div>';
  const legend = `<ul class="lgd" aria-label="달력 색과 줄임말">${[['sub', '청', '일반 청약'], ['spac', '청', '스팩 청약'], ['refund', '환', '환불'], ['list', '상', '상장'], ['put', '환매', '환매청구권 마지막 날'], ...(hasLock ? [['lock', '보', '보호예수 해제']] : []), ['sell', '매', '내 매도'], ...(on('rights') && S.extra.length ? [['rights', '실권/일반공모', '청약'], ['fresh', '신주', '실권/일반공모 상장']] : [])].map(([k, a, t]) => `<li><b class="${k}">${a}</b>${t}</li>`).join('')}</ul>`;
  return next + bar + none + legend + sheet + `<div class="foot"><p class="soft">내 일정은 내 매도${hasLock ? '와 내가 기록한 종목의 보호예수 해제' : ''}예요.${S.editor ? '<br>날짜를 누르면 일정을 넣거나 휴일로 표시할 수 있어요.' : ''}</p>${box}</div>${lists.includes('data-a="stock"') ? TIP() : ''}<div class="two lists">${lists}</div>`;
}

/* ---------- 투자기록 ---------- */
const recs = () => R().map(r => ({ r, c: L.calc(r) })).sort((a, b) => (b.c.events.at(-1)?.date || b.r.subEnd || b.r.created || '').localeCompare(a.c.events.at(-1)?.date || a.r.subEnd || a.r.created || '') || (b.r.seq || 0) - (a.r.seq || 0));
const uniq = k => [...new Set(R().map(r => r[k]).filter(Boolean))].sort();
/* 기록에 나온 계좌 이름. 계좌 설정에 적은 순서를 먼저 따르고, 설정에 없는 이름은 뒤에 둔다. */
const byAcc = l => { const o = S.demo ? [] : L.cleanAccounts(S.set.accounts)?.names || [], at = n => { const i = o.indexOf(n); return i < 0 ? o.length : i; }; return l.sort((a, b) => at(a) - at(b)); };
const ownNames = () => byAcc(uniq('owner'));
const totalBox = () => { const now = L.today(), t = L.totals(R(), now), c = (l, v, k = '') => `<div class="${k}"><span>${l}</span><b class="${tone(v)}">${v ? sign(v) : '0원'}</b></div>`; return `<div class="fig">${c('누적 수익', t.all, 'main')}${c('이번 달 수익', t.month)}${c(`${now.slice(0, 4)}년 수익`, t.year)}</div>`; };
function ledger() {
  if (!S.recOk) return '<p class="soft">기록을 불러오는 중이에요.</p>';
  const all = recs(), hold = location.hash === '#holding', kinds = new Set(all.filter(x => x.c.left).map(x => holdInfo(x.r)).filter(i => !i.wait && !(i.listing > L.today())).map(i => i.key)).size; let body;
  const seg = all.length ? `<div class="seg which"><a class="btn" href="#ledger"${hold ? '' : ' aria-current="true"'}>모든 기록</a><a class="btn" href="#holding"${hold ? ' aria-current="true"' : ''}>보유 중 ${kinds}종목</a></div>` : '';
  if (hold && all.length) return accBox() + seg + holding() + tools();
  if (!all.length) body = `<div class="empty"><h2>아직 기록이 없어요</h2><p>청약한 종목과 계좌를 적어 두면 세금과 수수료를 뺀 순수익을 달마다 모아 드려요.</p><button class="btn go" data-a="newrec">기록 추가</button> <button class="btn" data-a="demo">예시로 둘러보기</button></div>`;
  else {
    const q = S.q.trim().toLowerCase(), l = all.map(x => ({ ...x, m: L.monthOf(x.r, x.c) })).filter(({ r, m }) => (!q || [r.name, r.owner, r.broker, r.note].join(' ').toLowerCase().includes(q)) && (!S.ly || m.startsWith(S.ly)) && (!S.owner || r.owner === S.owner) && (!S.broker || r.broker === S.broker));
    const opt = (a, v, t, f = esc) => `<option value="">${t}</option>` + a.map(x => `<option value="${esc(x)}"${x === v ? ' selected' : ''}>${f(x)}</option>`).join('');
    const years = [...new Set(all.map(x => L.monthOf(x.r, x.c).slice(0, 4)))].sort().reverse(), months = [...new Set(l.map(x => x.m))].sort().reverse();
    body = `<div class="bar fil"><select id="ly" aria-label="연도">${opt(years, S.ly, '전체 연도', y => y + '년')}</select>${solo() ? '' : `<select id="owner" aria-label="계좌">${opt(ownNames(), S.owner, '모든 계좌')}</select>`}<select id="broker" aria-label="증권사">${opt(uniq('broker'), S.broker, '모든 증권사')}</select><input id="q" type="search" placeholder="종목, 메모 찾기" aria-label="종목, 메모 찾기" value="${esc(S.q)}"></div>` +
      (months.map(m => { const g = l.filter(x => x.m === m), n = g.reduce((a, x) => a + x.c.net, 0); return `<section class="mon"><h2><span>${m.slice(0, 4)}년 ${+m.slice(5)}월</span><span class="${tone(n)}">${n ? sign(n) : '0원'}</span></h2><ul class="rows">${g.map(row).join('')}</ul></section>`; }).join('') || '<div class="empty"><p>조건에 맞는 기록이 없어요.</p></div>');
  }
  return `<h1 class="vh">투자기록</h1>` + accBox() + seg + (all.length ? totalBox() : '') + body + tools();
}
/* 환매청구권. 배정받은 기록이면 이미 팔았어도 기간을 알려 준다. */
const ymdk = d => `${d.slice(0, 4)}년\u00a0${+d.slice(5, 7)}월\u00a0${+d.slice(8)}일`;
const putLine = r => { const p = r.alloc ? r.put || L.putback(stock(r.stockId), L.today(), isHol) : null, left = p && L.calc(r).left; return p ? `<small><span class="pb${p.on ? ' on' : ''}">환매청구권 ${!p.end ? '있음 (기간 미확인)' : ymdk(p.end) + (p.over ? '에 끝남' : '까지')}</span>${!p.on || left ? '' : ' (판 주식에는 쓸 수 없음)'}</small>` : ''; };
function putBox(g) {
  const s = stock(g.rows[0].r.stockId), p = g.rows[0].r.put || L.putback(s, L.today(), isHol); if (!p) return '';
  const u = s?.demand?.url || s?.url || '', link = /^https:\/\/dart\.fss\.or\.kr\//.test(u) ? ` <a href="${esc(u)}" target="_blank" rel="noopener">공시 보기</a>` : '';
  const k = g.rows[0].r.idx || globalThis.Recent?.kosdaq(g.listing), now = k ? L.putPrice(p.price, k.pct) : p.price, cut = now !== p.price;
  return p.over ? `<p class="hn">환매청구권은 ${ymdk(p.end)}에 끝났어요.</p>` : `<div class="pbx"><h4>환매청구권 <b>${p.end ? ymdk(p.end) + '까지' : '있음'}</b>${p.on ? `<small>${p.left ? p.left + '일 남음' : '오늘까지'}</small>` : ''}</h4><p>${p.price ? p.on && cut ? `청약한 증권사에 한 주 <b>약 ${won(now)}원</b>에 되팔 수 있어요. 공모가의 ${p.rate}%인 ${won(p.price)}원이었는데, 코스닥지수가 상장 직전보다 ${Math.abs(k.pct).toFixed(1)}% 내려서 낮아진 가격이에요 (${+k.date.slice(5, 7)}/${+k.date.slice(8)} 지수 기준).` : `청약한 증권사에 한 주 <b>${won(p.price)}원</b>(공모가의 ${p.rate}%)에 되팔 수 있어요.${p.on && k ? ` 코스닥지수가 상장 직전보다 10% 넘게 내리면 이 가격도 낮아져요. ${+k.date.slice(5, 7)}/${+k.date.slice(8)} 기준 ${k.pct > 0 ? '+' : ''}${k.pct.toFixed(1)}%예요.` : ''}` : ''}${p.end ? '' : ' 기간은 공시에서 확인하지 못했어요.'}${link}</p></div>`;
}
/* 보유 중: 기록에서 저절로 모은다. 따로 저장하는 것은 없다. 최근 주가(recent.js)는 공개 사이트에만 있다. */
function holdInfo(r) {
  const s = stock(r.stockId), listing = r.listing || s?.listing || '', p = r.px || globalThis.Recent?.find({ name: s?.name || r.name, listing });
  /* 공모가를 직접 고쳐 적은 기록은 늘어난 주식 수에 이미 맞춘 것으로 보고 비율을 쓰지 않는다. */
  return { key: s?.id || r.name.replace(/\s/g, ''), listing, wait: !listing && !!s, spac: s ? s.spac : /스팩/.test(r.name), price: p ? { ...p, factor: s?.price && r.offer && r.offer !== s.price ? 1 : p.factor || 1 } : null };
}
function holding() {
  globalThis.Recent?.load();
  const now = L.today(), owners = ownNames(), h = L.holdings(R().filter(r => !S.owner || r.owner === S.owner), now, holdInfo), px = !!globalThis.Recent || !!S.demo, dt = d => `${+d.slice(5, 7)}/${+d.slice(8)}`;
  const box = (l, v, k = '', c = '') => `<div class="${k}"><span>${l}</span><b class="${c}">${v}</b></div>`;
  const top = h.held.length ? `<div class="fig">${h.priced ? box('아직 팔지 않은 손익 (평가손익)', h.gain ? sign(h.gain) : '0원', 'main', tone(Math.round(h.gain))) : ''}${box('공모가로 산 금액', won(h.cost) + '원')}${h.priced && h.priced === h.held.length ? box('최근 주가로 본 금액', won(h.value) + '원') : ''}</div>
    ${h.priced ? `<p class="hn">판 것이 아니라서 <b>누적 수익과 통계에는 들어가지 않아요.</b> 세금과 수수료를 빼기 전 금액이에요.${h.priced < h.held.length ? ` 손익은 최근 주가가 있는 ${h.priced}종목만 더했어요.` : ''}</p>` : ''}` : '';
  const acc = ({ r, left }) => `<li><span><b>${[solo() ? '' : r.owner, r.broker].filter(Boolean).map(esc).join(' · ') || (solo() ? '증권사 미입력' : '계좌 미입력')}</b>${left < r.alloc ? `<small>${won(r.alloc)}주 중 ${won(r.alloc - left)}주 매도</small>` : ''}${r.note ? `<small>${esc(r.note)}</small>` : ''}</span><b class="n">${won(left)}주</b>`;
  const card = g => {
    const s = stock(g.rows[0].r.stockId), p = g.price, lock = !g.wait && s?.lockups?.find(u => u.date >= now), split = p && !p.old && p.factor && Math.abs(p.factor - 1) > .005;
    const when = g.wait ? (g.listing ? `${md(g.listing)} 상장 예정` : '상장일 미정') : g.days == null ? '' : g.days ? `상장한 지 ${won(g.days)}일` : '오늘 상장';
    const price = g.wait || !px ? '' : p ? `<div><dt>${p.old ? '마지막 주가' : '최근 주가'}</dt><dd>${won(p.close)}원 <small>${p.old ? p.date.slice(0, 4) + '/' : ''}${dt(p.date)} 장마감${p.halt ? ', 거래정지' : ''}</small></dd></div>` : `<div><dt>최근 주가</dt><dd><small>${globalThis.Recent?.wait() ? '불러오는 중이에요' : g.days != null && g.days < 6 ? '다음 영업일 오후에 나와요' : '자료가 없어요'}</small></dd></div>`;
    return `<li class="hc"><div class="hh"><h3>${s ? `<button class="lk" data-a="stock" data-v="${esc(s.id)}">${esc(g.name)}</button>` : esc(g.name)}<small>${when}</small></h3>${g.gain == null ? '' : `<p class="${tone(Math.round(g.gain))}"><b>${Math.round(g.gain) ? sign(g.gain) : '0원'}</b><span>${g.pct > 0 ? '+' : ''}${g.pct.toFixed(1)}%</span></p>`}</div>
    <dl><div><dt>${g.wait ? '배정' : '남은 수량'}</dt><dd>${won(g.left)}주</dd></div><div><dt>공모가</dt><dd>${g.offer ? won(g.offer) + '원' : '미입력'}</dd></div>${price}</dl>
    ${putBox(g)}${split ? '<p class="hn">상장 뒤 무상증자나 액면분할 같은 일이 있어, 바뀐 주식 수에 맞춰 손익을 계산했어요.</p>' : ''}${lock ? `<p class="hn">다음 보호예수 해제는 ${md(lock.date)}, 상장 ${esc(lock.after)} 뒤예요.</p>` : ''}
    <ul>${g.rows.map(x => acc(x) + (g.wait ? '</li>' : `<button class="btn" data-a="sold" data-v="${esc(x.r.id)}" aria-label="${esc([g.name, solo() ? '' : x.r.owner].filter(Boolean).join(' '))} 매도 적기">매도 적기</button></li>`)).join('')}</ul></li>`;
  };
  const part = (t, l) => l.length ? `<section class="hold"><h2>${t} <small>${l.length}종목</small></h2><ul>${l.map(card).join('')}</ul></section>` : '';
  return `<h1 class="vh">보유 중인 종목</h1>${owners.length > 1 ? `<div class="bar"><select id="owner" aria-label="계좌"><option value="">모든 계좌</option>${owners.map(o => `<option${o === S.owner ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></div>` : ''}${top}${part('일반 공모주', h.held.filter(g => !g.spac))}${part('스팩', h.held.filter(g => g.spac))}${part('상장을 기다리는 종목', h.wait)}
  ${[...h.held, ...h.wait].some(g => { const p = g.rows[0].r.put || L.putback(stock(g.rows[0].r.stockId), now, isHol); return p && !p.over; }) ? '<p class="hn"><b>환매청구권은 청약해서 배정받은 계좌에 그대로 있는 주식에만 쓸 수 있어요.</b> 판 주식이나 다른 계좌로 옮긴 주식에는 남지 않아요. 코스닥지수가 상장 직전보다 10% 넘게 내리면 되파는 가격도 낮아져요. 신청 방법과 마감 시간은 청약한 증권사에 확인해 주세요.</p>' : ''}${h.held.length + h.wait.length ? `<p class="soft">배정 수량보다 매도 수량이 적은 기록이 여기에 저절로 모이고, 매도를 다 적으면 빠져요.${h.priced && !S.demo ? ' 주가는 실시간이 아닌 하루 단위 장마감 가격이고, 다음 영업일 오후에 올라와요. 출처: <a href="https://www.data.go.kr/data/15094808/openapi.do" target="_blank" rel="noopener">금융위원회 주식시세정보</a> (공공데이터포털, 공공누리 제1유형)' : ''}</p>` : '<div class="empty"><h2>보유 중인 종목이 없어요</h2><p>배정받고 아직 팔지 않은 기록이 있으면 여기에 저절로 모여요.</p></div>'}`;
}
const row = ({ r, c }) => `<li><button data-a="rec" data-v="${esc(r.id)}"><span><strong>${esc(r.name)}</strong><small>${[solo() ? '' : r.owner, r.broker].filter(Boolean).map(esc).join(' · ') || (solo() ? '증권사 미입력' : '계좌 미입력')}</small><small>${[c.status, r.offer ? `공모가 ${won(r.offer)}원` : '', r.alloc ? `배정 ${won(r.alloc)}주` : r.alloc == null && r.qty ? `청약 ${won(r.qty)}주` : '', ...(r.sells || []).map(x => `매도 ${md(x.date)}${x.time ? ' ' + esc(x.time) : ''} ${won(x.price)}원×${won(x.qty)}`), c.loan ? `대출비용 ${won(c.loan)}원` : ''].filter(Boolean).join(' · ')}</small>${putLine(r)}</span><span class="n">${c.events.length ? `<b class="${tone(c.net)}">${sign(c.net)}</b>${c.pct == null ? '' : `<small>${c.pct > 0 ? '+' : ''}${c.pct.toFixed(1)}%</small>`}` : ''}</span></button></li>`;

function tools() {
  const r = rate();
  return `<section class="tools"><h2>거래세와 매도 수수료 기본값</h2>
  <form id="rates" class="bar"><label>거래세 %<input id="r-tax" inputmode="decimal" value="${r.tax}"></label><label>매도 수수료 %<input id="r-fee" inputmode="decimal" value="${r.fee}"></label><button class="btn">저장</button></form><p class="soft">새 기록에 처음 채워지는 값이에요. 수수료는 증권사마다 다르니 쓰시는 곳에 맞춰 고쳐 주세요. 이미 쓴 기록은 바뀌지 않아요.</p>
  ${S.editor ? '<h2>공개 사이트용 일정 파일</h2><p>종목 일정과 휴일만 들어 있고 투자기록은 들어가지 않아요. 종목 메모와 한 줄 의견은 함께 공개돼요.</p><button class="btn" data-a="sched">일정 파일 받기</button>' : ''}</section>`;
}

/* ---------- 통계 ---------- */
/* 가로 막대의 자리와 길이(%). 손실이 섞이면 가운데 0을 두고 손실은 왼쪽, 이익은 오른쪽으로 뻗는다. */
const barFit = vs => { const lo = Math.max(0, ...vs.map(v => -v)), all = lo + Math.max(0, ...vs) || 1; return v => { const w = Math.max(Math.abs(v) / all * 100, 1); return `margin-left:${Math.min(v < 0 ? (lo + v) / all * 100 : lo / all * 100, 99)}%;width:${w}%`; }; };
/* n줄까지만 보이고 나머지는 접어 둔다. key: 펼친 상태를 기억할 이름, unit: 접힌 줄을 세는 말 */
function bars(o, n = Infinity, key = '', unit = '곳') {
  const l = Object.entries(o).sort((a, b) => b[1] - a[1]), cutAt = l.length > n + 1 ? n : l.length, rest = l.slice(cutAt);
  /* 손실이 접힌 줄에만 있으면 보이는 막대가 떠 보이지 않게 모두 왼쪽에서 시작한다. */
  const flat = rest.length && l[cutAt - 1][1] >= 0, all = barFit(l.map(x => flat ? Math.abs(x[1]) : x[1])), fit = v => all(flat ? Math.abs(v) : v);
  const line = ([k, v]) => `<div class="hb"><span>${esc(k)}</span><div class="t"><i class="${v < 0 ? 'm' : ''}" style="${fit(v)}"></i></div><span class="n ${tone(v)}">${zero(v)}</span></div>`;
  return (l.slice(0, cutAt).map(line).join('') || '<p class="soft">이 해의 수익 기록이 없어요.</p>') + (rest.length ? `<details class="hmore" data-g="${esc(key)}"${OPEN.has(key) ? ' open' : ''}><summary>나머지 ${rest.length}${unit} <b>${zero(rest.reduce((a, x) => a + x[1], 0))}</b></summary>${rest.map(line).join('')}</details>` : '');
}
/* 비율을 보여 주는 고리. of가 0이면 빈 고리. */
function ring(label, part, of, unit) {
  const c = 2 * Math.PI * 42, p = of ? part / of : 0;
  return `<div class="rg"><svg viewBox="0 0 104 104" aria-hidden="true"><circle cx="52" cy="52" r="42"/>${p ? `<circle class="on" cx="52" cy="52" r="42" stroke-dasharray="${p * c} ${c}" transform="rotate(-90 52 52)"/>` : ''}<text x="52" y="60">${of ? Math.round(p * 100) + '%' : '-'}</text></svg><p><b>${label}</b><span>${of ? `${won(of)}${unit} 중 ${won(part)}${unit}` : '없음'}</span></p></div>`;
}
/* 계좌마다 색을 하나씩 정해 두어 어느 화면에서나 같은 색으로 보인다. 색은 여섯 개까지이고, 그 뒤 계좌는 회색 '그 외'로 묶는다. */
const hue = name => { const i = [...ownNames(), '이름 없음'].indexOf(name); return i >= 0 && i < 6 ? `var(--c${i + 1})` : 'var(--c0)'; };
const dot = name => `<i class="dot" style="background:${hue(name)}"></i>`;
/* 계좌별 몫을 나누는 원형 그래프. l: [{ name, net }]. 손실 난 계좌가 있거나 번 계좌가 하나뿐이면 몫을 나눌 수 없어 빈 값을 준다. */
function donut(l) {
  const won2 = l.filter(g => g.net > 0), sum = won2.reduce((a, g) => a + g.net, 0);
  if (won2.length < 2 || l.some(g => g.net < 0)) return '';
  const order = [...ownNames(), '이름 없음'], parts = []; let etc = 0;
  for (const g of [...won2].sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name))) hue(g.name) === 'var(--c0)' ? etc += g.net : parts.push([g.name, g.net, hue(g.name)]);
  if (etc) parts.push(['그 외', etc, 'var(--c0)']);
  const X = 190, Y = 145, at = (r, a) => `${(X + r * Math.sin(a)).toFixed(2)} ${(Y - r * Math.cos(a)).toFixed(2)}`; let a = 0;
  const pie = parts.map(([n, v, c]) => {
    const b = a + v / sum * 2 * Math.PI, big = b - a > Math.PI ? 1 : 0, mid = (a + b) / 2, side = Math.sin(mid), far = 106 + 17 * Math.abs(Math.cos(mid)), x = X + far * side, y = Y - far * Math.cos(mid), p = share(v, sum);
    const o = `<path d="M${at(96, a)}A96 96 0 ${big} 1 ${at(96, b)}L${at(56, b)}A56 56 0 ${big} 0 ${at(56, a)}Z" style="fill:${c}"><title>${esc(n)} ${p}, ${won(v)}원</title></path>${v / sum < .06 ? '' : `<text x="${x.toFixed(1)}" y="${(y - 2).toFixed(1)}" text-anchor="${side > .25 ? 'start' : side < -.25 ? 'end' : 'middle'}">${esc(n.length > 5 ? n.slice(0, 4) + '…' : n)}<tspan x="${x.toFixed(1)}" dy="17">${p}</tspan></text>`}`;
    a = b; return o;
  }).join('');
  return `<svg class="dn" viewBox="0 0 380 290" role="img" aria-label="${parts.map(([n, v]) => `${esc(n)} ${share(v, sum)}`).join(', ')}">${pie}<text class="c" x="${X}" y="${Y - 6}" text-anchor="middle">합계<tspan class="big" x="${X}" dy="25">${short(sum)}원</tspan></text></svg>`;
}
const share = (v, sum) => (v / sum * 100).toFixed(1) + '%';
const NOPIE = '<p class="soft">손실이 난 계좌가 있으면 원으로 나눌 수 없어서 막대로 보여 드려요. 왼쪽 파랑이 손실, 오른쪽 빨강이 이익이에요.</p>';
/* 스팩인지: 일정에 있는 종목은 일정 값을, 없으면 이름을 본다. */
const spacRec = r => stock(r.stockId)?.spac ?? /스팩|기업인수목적/.test(r.name);
const pairs = l => Object.fromEntries(l.map(g => [g.name, g.net]));
const short = n => Math.abs(n) < 1e4 ? won(n) : (n / 1e4).toFixed(Math.abs(n) < 1e5 ? 1 : 0).replace(/\.0$/, '') + '만';
/* 세로 막대. l: [{ name, v, to }], 누르면 to 주소로 간다(#mystats/2026은 한 해, #mystats/2026-12는 한 달). */
function chart(l, label, on = '') {
  const ms = l.map(x => x.v), hi = Math.max(0, ...ms), lo = Math.min(0, ...ms), H = 190, k = H / (hi - lo || 1), z = hi * k;
  return `<div class="vc" style="--n:${l.length}"><div class="vb" style="height:${H + 48}px" role="group" aria-label="${label}">${l.map(({ name, v, to }) => `<a href="${statTo(to, '')}"${to === on ? ' aria-current="true"' : ''} aria-label="${name} ${won(v)}원, 자세히 보기">${v ? `<i class="${v < 0 ? 'm' : ''}" style="top:${22 + (v > 0 ? z - v * k : z)}px;height:${Math.max(Math.abs(v) * k, 2)}px"></i><b style="top:${v > 0 ? 22 + z - v * k - 20 : 22 + z - v * k + 2}px">${short(v)}</b>` : ''}</a>`).join('')}<u style="top:${22 + z}px"></u></div><div class="vx">${l.map(x => `<span>${x.name.replace('월', '<i>월</i>')}</span>`).join('')}</div></div>`;
}
/* 공개 사이트의 통계 탭은 셋으로 나뉜다. #returns처럼 주제 이름이 붙은 주소는 사이트가 주는 공모주 통계, #report는 월간·연간 결산(report.js), #mystats는 내 기록의 통계다.
   #stats로 들어오면 기록이 있는 사람에게는 내 통계를, 없는 사람에게는 공모주 통계를 먼저 보여 준다. */
function stats() {
  if (!globalThis.Returns) return myStats();
  const h = location.hash.slice(1), rep = !!globalThis.Report?.has(h), ipo = !rep && (Returns.has(h) || (h.split('/')[0] !== 'mystats' && !R().length)), on = v => v ? ' aria-current="true"' : '';
  return `<div class="seg which"><a class="btn" href="#returns"${on(ipo)}>공모주 통계</a>${globalThis.Report ? `<a class="btn" href="#report"${on(rep)}>결산</a>` : ''}<a class="btn" href="#mystats"${on(!ipo && !rep)}>내 통계</a></div>${rep ? '<h1 class="vh">결산</h1>' + Report.view(S.stocks, h.split('/')[1]) : ipo ? '<h1 class="vh">공모주 통계</h1>' + Returns.view(h, S.stocks, S.ret, asOf()) : myStats()}`;
}
/* 내 통계의 탭. 주소의 세 번째 칸(#mystats/2026-12/stock)이 탭이라, 해나 달을 바꿔도 보던 탭이 남는다. 색은 style.css의 .topics .t1~t5. */
const TABS = [['', '👀', '한눈에'], ['stock', '📈', '종목별'], ['account', '👪', '계좌별'], ['broker', '🏦', '증권사별'], ['fun', '🎉', '재미있는 기록']];
const tabNow = () => { const t = location.hash.split('/')[2] || ''; return TABS.some(x => x[0] === t) && !(t === 'account' && solo()) ? t : ''; }, statTo = (at, tab = tabNow()) => `#mystats/${at}${tab ? '/' + tab : ''}`;
const tabRow = at => `<div class="topics" role="group" aria-label="내 통계 주제">${TABS.map(([id, e, t], i) => id === 'account' && solo() ? '' : `<a class="t${i + 1}" href="${statTo(at, id)}"${id === tabNow() ? ' aria-current="true"' : ''}><i aria-hidden="true">${e}</i>${t}</a>`).join('')}</div>`;
/* 내 통계는 연도와 월을 따로 고른다. #mystats는 기록이 있는 가장 가까운 해, #mystats/2026은 한 해, #mystats/2026-12는 한 달, #mystats/all은 해끼리 비교. */
const monthsOf = y => Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, '0')}`);
function statYears() {
  const ys = new Set(); for (const r of R()) { const c = L.calc(r); c.events.forEach(e => ys.add(e.date.slice(0, 4))); if (r.alloc != null && r.subEnd) ys.add(r.subEnd.slice(0, 4)); }
  return ys.size ? [...ys].sort() : [L.today().slice(0, 4)];
}
function picker(years, y, m) {
  const t = L.stats(R(), y).months, i = years.indexOf(y), go = (k, l) => years.includes(k.slice(0, 4)) ? `<a class="btn" href="${statTo(k)}">${l}</a>` : `<button class="btn" disabled>${l}</button>`;
  return `<div class="bar pk"><label>연도<select id="sy">${[...years].reverse().map(x => `<option value="${x}"${x === y ? ' selected' : ''}>${x}년</option>`).join('')}${years.length > 1 ? `<option value="all"${y === 'all' ? ' selected' : ''}>전체 연도 비교</option>` : ''}</select></label>${y === 'all' ? '' : `<label>월<select id="sm"><option value="">1년 전체</option>${monthsOf(y).map((k, j) => `<option value="${k}"${k === m ? ' selected' : ''}>${j + 1}월${t[j] ? ` (${t[j] > 0 ? '+' : ''}${short(t[j])})` : ''}</option>`).join('')}</select></label>`}${m ? `<span class="two-b">${go(near(m, -1), '이전 달')} ${go(near(m, 1), '다음 달')}</span>` : ''}</div>`;
}
function myStats() {
  if (!S.recOk) return '<p class="soft">기록을 불러오는 중이에요.</p>';
  if (!R().length) return '<h1 class="vh">내 통계</h1><div class="empty"><h2>아직 기록이 없어요</h2><p>청약과 매도를 기록하면 월별 수익, 계좌별 수익, 당첨률이 여기에 저절로 채워져요.</p><button class="btn go" data-a="newrec">기록 추가</button> <button class="btn" data-a="demo">예시로 둘러보기</button></div>' + SAVED('기록은');
  const at = location.hash.split('/')[1] || '', years = statYears(), m = /^\d{4}-(0[1-9]|1[0-2])$/.test(at) ? at : '', all = at === 'all' && years.length > 1, tab = tabNow();
  const now = L.today().slice(0, 4), y = all ? 'all' : m.slice(0, 4) || (/^\d{4}$/.test(at) ? at : years.includes(now) ? now : years.at(-1));
  if (!all && !years.includes(y)) { years.push(y); years.sort(); }
  /* span은 기록을 고르는 앞글자: 달이면 '2026-12', 해면 '2026', 전체 연도면 '' */
  const span = all ? '' : m || y, name = all ? '전체 연도' : m ? ymText(m) : `${y}년`, q = L.monthStats(R(), span);
  const head = `<h1 class="vh">${name} 내 통계</h1>${tabRow(all ? 'all' : m || y)}${picker(years, y, m)}`;
  if (!tab) return head + (S.demo ? '' : SAVED('기록은')) + (all ? yearsView(years) : m ? monthView(m, q) : yearView(y, q));
  if (!q.items.length) return head + `<div class="empty"><p>${m ? '이 달' : '이 해'}에는 매도한 기록이 없어요.</p></div>`;
  return head + { stock: stockTab, account: accountTab, broker: brokerTab, fun: funTab }[tab](q, { span, name, m, all, years });
}
const MONTHS = (y, on) => { const t = L.stats(R(), y); return chart(monthsOf(y).map((k, i) => ({ name: `${i + 1}월`, v: t.months[i], to: k })), '월별 수익', on); };
/* 한눈에: 한 해 */
function yearView(y, q) {
  const t = L.stats(R(), y), tot = L.totals(R(), L.today()), some = t.months.some(Boolean), c = (l, v, k = '') => `<div class="${k}"><span>${l}</span><b class="${tone(v)}">${zero(v)}</b></div>`;
  return `<div class="sfig"><div class="fig">${c('누적 수익', tot.all, 'main')}${c('이번 달 수익', tot.month)}${c(`${y}년 수익`, t.net)}</div><section class="rk"><h2>${y}년 성적</h2><div>${ring('당첨', t.got, t.tried, '번')}${ring('이익 본 매도', t.win, t.done, '건')}<div class="rt"><b class="${tone(t.net)}">${pct(t) || '-'}</b><p><b>수익률</b><span>공모가 합계 대비</span></p></div></div></section></div>
  <section><h2>${y}년 월별 수익</h2>${some ? '<p class="tip mtip">막대를 누르면 그 달만 모아서 볼 수 있어요.</p>' : ''}${MONTHS(y)}<p class="soft">${some ? '매도한 달을 기준으로 세금과 수수료를 뺀 금액이에요. 청약 수수료와 대출비용은 첫 매도 달에 함께 빼요.' : '이 해의 수익 기록이 없어요. 매도를 기록하면 채워져요.'}</p></section>`;
}
/* 한눈에: 한 달 */
function monthView(m, t) {
  const last = near(m, -1), diff = t.net - L.monthStats(R(), last).net, sold = L.groupBy(t.items.filter(x => x.sells.length), r => r.name);
  const c = (l, v, sub = '', k = '', tn = '') => `<div class="${k}"><span>${l}</span><b class="${tn}">${v}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
  return `<div class="sfig"><div class="fig mfig">${c(`${ymText(m)} 수익`, zero(t.net), diff && t.items.length ? `${+last.slice(5)}월보다 ${won(Math.abs(diff))}원 ${diff > 0 ? '늘었어요' : '줄었어요'}` : '', 'main', tone(t.net))}${c('수익률', pct(t) || '없음', t.basis ? `공모가 합계 ${won(t.basis)}원` : '', '', tone(t.basis ? t.net : 0))}${c('뺀 비용', `${won(t.fees)}원`, '세금, 수수료, 대출비용')}</div><section class="rk"><h2>${+m.slice(5)}월 성적</h2><div>${ring('이달 청약 당첨', t.got, t.tried, '번')}${ring('이익 본 종목', sold.filter(g => g.net > 0).length, sold.length, '개')}</div></section></div>
  <section><h2>${m.slice(0, 4)}년 월별 수익</h2><p class="tip mtip">위쪽 탭을 누르면 ${+m.slice(5)}월의 종목, ${solo() ? '' : '계좌, '}증권사를 자세히 볼 수 있어요.</p>${MONTHS(m.slice(0, 4), m)}<p class="soft">매도한 달을 기준으로 세금과 수수료를 뺀 금액이에요. 청약 수수료와 대출비용은 첫 매도 달에, 배정을 못 받았으면 환불한 달에 빼요.</p></section>`;
}
/* 한눈에: 해끼리 비교. 기록이 두 해 이상일 때만 고를 수 있다. */
function yearsView(years) {
  const l = years.map(y => ({ y, t: L.stats(R(), y) })); let run = 0;
  const sum = l.map(({ y, t }) => `<li><a href="#mystats/${y}"><b>${y}년</b><span><strong class="${tone(t.net)}">${zero(t.net)}</strong><small>${[t.basis ? `수익률 ${pct(t)}` : '', t.tried ? `청약 ${t.tried}번 중 당첨 ${t.got}번` : ''].filter(Boolean).join('<br>')}</small></span><span class="n">${zero(run += t.net)}<small>여기까지 누적</small></span></a></li>`).reverse().join('');
  const cell = n => `<td class="n ${tone(n)}">${n ? (n > 0 ? '+' : '') + short(n) : '-'}</td>`;
  return `${totalBox()}<section><h2>연도별 수익</h2><p class="tip mtip">막대를 누르면 그 해의 월별 수익을 볼 수 있어요.</p>${chart(l.map(({ y, t }) => ({ name: `${y}년`, v: t.net, to: y })), '연도별 수익')}</section>
  <div class="two st"><section><h2>해마다 쌓인 수익</h2><ul class="ysum">${sum}</ul></section><section><h2>같은 달끼리 비교</h2><div class="ycmp"><table><thead><tr><th scope="col">월</th>${years.map(y => `<th scope="col" class="n">${y}년</th>`).join('')}</tr></thead><tbody>${Array.from({ length: 12 }, (_, i) => `<tr><th scope="row">${i + 1}월</th>${l.map(({ t }) => cell(t.months[i])).join('')}</tr>`).join('')}</tbody></table></div></section></div>`;
}
/* 이름을 누르면 매도 내역이 펼쳐지는 목록(한 달 화면). pie가 있으면 막대 대신 몫을 적는다. */
const OPENTIP = t => `<p class="tip mtip">${t} 누르면 매도 내역이 펼쳐져요. 내역을 누르면 기록을 고칠 수 있어요.</p>`;
function folds(m, k, l, sub, name, pie = '') {
  const fit = barFit(l.map(g => g.net)), sum = l.reduce((a, g) => a + g.net, 0), when = x => x.sells.length ? x.sells.map(s => `${md(s.date)} ${won(s.price)}원×${won(s.qty)}주`).join('<br>') : '배정 0주, 청약 수수료';
  return `<div class="mgr">${l.map(g => { const id = `${m} ${k} ${g.name}`; return `<details data-g="${esc(id)}"${OPEN.has(id) ? ' open' : ''}><summary><span class="nm"><strong>${k === '계좌' ? dot(g.name) : ''}${esc(g.name)}</strong><small>${sub(g)}</small></span><span class="n"><b class="${tone(g.net)}">${zero(g.net)}</b><small>${pie ? `전체의 ${share(g.net, sum)}` : pct(g)}</small></span>${pie ? '' : `<span class="t"><i class="${g.net < 0 ? 'm' : ''}" style="${fit(g.net)}"></i></span>`}</summary><ul>${g.items.map(x => `<li><button data-a="rec" data-v="${esc(x.r.id)}"><span><strong>${esc(name(x.r))}</strong><small>${when(x)}</small></span><b class="n ${tone(x.net)}">${zero(x.net)}</b></button></li>`).join('')}</ul></details>`; }).join('')}</div>`;
}
const stocksIn = g => `종목 ${new Set(g.items.map(x => x.r.name)).size}개`, card = (t, body) => `<section><h3>${t}</h3>${body}</section>`;
/* 종목별 탭: 수익과 손실이 큰 종목 셋, 일반 종목과 스팩 */
function stockTab(q, { span, m }) {
  const l = L.groupBy(q.items, r => r.name), up = l.filter(g => g.net > 0).slice(0, 3), down = l.filter(g => g.net < 0 && g.basis), low = down.slice(-3).reverse();
  const line = (mark, g) => `<li>${mark}<span>${esc(g.name)}<small>${pct(g)}</small></span><b class="${tone(g.net)}">${sign(g.net)}</b></li>`;
  const days = g => { const d = [...new Set(g.items.flatMap(x => x.sells.map(s => s.date)))].sort(); return !d.length ? '배정 0주' : d.length === 1 ? `${md(d[0])} 매도` : `${md(d[0])} ~ ${md(d.at(-1))} 매도`; };
  const kinds = [['일반 종목', false], ['스팩', true]].map(([t, sp]) => {
    const g = L.groupBy(q.items.filter(x => !!spacRec(x.r) === sp), r => r.name), n = g.reduce((a, x) => a + x.net, 0);
    return g.length ? `<section class="by-stk"><h2 class="kd">${t} <small>${g.length}개</small><b class="${tone(n)}">${zero(n)}</b></h2>${m ? folds(m, '종목', g, g => solo() ? days(g) : `${days(g)} · 계좌 ${new Set(g.items.map(x => owned(x.r))).size}개`, r => [solo() ? '' : owned(r), solo() ? brokered(r) : r.broker].filter(Boolean).join(' · ')) : bars(pairs(g), 10, `${span} ${t}`, '종목')}</section>` : '';
  }).join('');
  return `<div class="funs">${card('🏆 수익 TOP 3', up.length ? `<ol>${up.map((g, i) => line(`<i aria-hidden="true">${['🥇', '🥈', '🥉'][i]}</i>`, g)).join('')}</ol>` : '<p>수익이 난 종목이 아직 없어요.</p>')}${card('💧 손실 TOP 3', low.length ? `<ol>${low.map((g, i) => line(`<i class="no">${i + 1}</i>`, g)).join('')}</ol>${low.length < 3 ? `<p class="soft">판 종목 중에서 손실은 ${low.length}개뿐이에요.</p>` : ''}` : '<p>손실을 보고 판 종목이 없어요. 🎉</p>')}</div>${m ? OPENTIP('종목을') : ''}<div class="two st">${kinds}</div>`;
}
/* 계좌별 탭: 계좌마다 번 몫, 달(전체 연도면 해)마다 계좌별 수익 */
function accountTab(q, { span, m, all, years }) {
  const own = L.groupBy(q.items, owned), pie = donut(own), sum = own.reduce((a, g) => a + g.net, 0), why = !pie && own.length > 1 && own.some(g => g.net < 0) ? NOPIE : '';
  if (m) return OPENTIP('계좌를') + `<div class="${pie ? 'two ' : ''}st by-own">${pie ? `<section><h2>계좌마다 번 몫</h2>${pie}</section>` : ''}<section><h2>계좌별 <small>${own.length}</small></h2>${folds(m, '계좌', own, stocksIn, r => r.name, pie)}${why}</section></div>`;
  const list = pie ? `${pie}<ul class="lg">${own.map(g => `<li>${dot(g.name)}<span>${esc(g.name)}</span><small>${share(g.net, sum)}</small><b class="${tone(g.net)}">${zero(g.net)}</b></li>`).join('')}</ul>` : bars(pairs(own)) + why;
  return `<div class="two st"><section class="by-own"><h2>계좌마다 번 몫</h2>${list}</section>${own.length > 1 ? heat(all ? years.map(y => [y, `${y}년`]) : monthsOf(span).map((k, i) => [k, `${i + 1}월`]), own.map(g => g.name), all) : ''}</div>`;
}
/* 증권사별 탭 */
function brokerTab(q, { span, m }) {
  const l = L.groupBy(q.items, brokered);
  return (m ? OPENTIP('증권사를') : '') + `<div class="st"><section class="by-brk"><h2>증권사별 <small>${l.length}</small></h2>${m ? folds(m, '증권사', l, stocksIn, r => solo() ? r.name : `${r.name} · ${owned(r)}`) : bars(pairs(l), 12, `${span} 증권사`)}</section></div>`;
}
/* 재미있는 기록 탭: 균등 당첨률, 가장 많이 오른 매도, 시초가와 비교. */
const minQty = r => { const d = stock(r.stockId)?.demand; return d?.brokerQty?.find?.(b => b.broker === r.broker && b.min)?.min || d?.minQty || null; };
function funTab({ items }, { span }) {
  const out = [];
  /* 균등 당첨률: 최소 수량만 청약한 기록으로 센다 */
  const own = new Map(); let n = 0, hit = 0, unsure = 0;
  for (const r of R()) {
    if (r.alloc == null || !(r.subEnd || r.created || '').startsWith(span)) continue;
    const e = L.equalOnly(r, minQty(r)); if (e == null) { unsure++; continue; } if (!e) continue;
    const o = own.get(owned(r)) || { n: 0, hit: 0 }; own.set(owned(r), o); n++; o.n++; if (L.gotQty(r) > 0) { hit++; o.hit++; }
  }
  if (n) {
    const ls = [...own].map(([name, o]) => ({ name, ...o, p: o.hit / o.n })).sort((a, b) => b.p - a.p || b.n - a.n), best = Math.max(...ls.map(o => o.p)), lucky = ls.length > 1 && ls.some(o => o.p < best);
    out.push(card('🍀 균등 당첨률', `<p class="hero2"><b>${Math.round(hit / n * 100)}%</b> ${n}번 중 ${hit}번</p>${ls.length > 1 ? `<ul class="luck">${ls.slice(0, 6).map(o => `<li><span>${dot(o.name)}${esc(o.name)}${lucky && o.p === best ? ' 🍀' : ''}</span><u><i style="width:${o.p * 100}%"></i></u><b>${Math.round(o.p * 100)}%<small>${o.n}번 중 ${o.hit}번</small></b></li>`).join('')}</ul>` : ''}<p class="soft">최소 수량만 청약한 기록으로 셌어요.${unsure ? ` 최소 수량을 알 수 없는 ${unsure}건은 뺐어요.` : ''}</p>`));
  }
  /* 최고의 한 방과 시초가 비교. 옮겨 판 주식이 섞여도 바뀌지 않도록 한 방은 금액 대신 주가 상승률로 고른다. */
  const sells = items.flatMap(x => x.sells.map(s => ({ ...s, r: x.r, up: x.r.offer ? (s.price / x.r.offer - 1) * 100 : null }))), hot = sells.filter(x => x.up > 0).sort((a, b) => b.up - a.up)[0];
  let cnt = 0, diff = 0, better = 0;
  for (const x of sells) { const s = stock(x.r.stockId), d = s && globalThis.Prices?.find?.(s)?.days[0]; if (!d || d.halt || d.date !== s.listing || !(d.open > 0)) continue; cnt++; diff += (x.price - d.open) * x.qty; if (x.price > d.open) better++; }
  if (hot) out.push(card('🚀 최고의 한 방', `<p class="hero2"><b class="up">+${Math.round(hot.up)}%</b> ${esc(hot.r.name)}</p><p>${solo() ? '' : esc(owned(hot.r)) + ' · '}${md(hot.date)}<br>${won(hot.r.offer)}원 → ${won(hot.price)}원</p><p class="soft">공모가보다 가장 많이 오른 값에 판 매도예요.</p>`));
  if (cnt) out.push(card('⏰ 시초가에 다 팔았다면?', `<p class="hero2">${diff ? `<b>${won(Math.abs(diff))}원</b> ${diff > 0 ? '덜' : '더'} 벌었어요` : '지금과 같았어요'}</p><p class="soft">매도 ${cnt}건 중 ${better}건은 시초가보다 높게 팔았어요. 세금과 수수료는 빼지 않은 금액이에요.</p>`));
  return `<div class="funs">${out.join('') || card('아직 모으는 중이에요', '<p>매도와 배정 결과를 적으면 채워져요.</p>')}</div>`;
}
/* 달마다(또는 해마다) 계좌별 수익. 많이 번 칸일수록 진하다. keys: [['2026-12', '12월'], …] */
function heat(keys, names, all) {
  const rows = keys.map(([k, t]) => ({ k, t, by: new Map(L.groupBy(L.monthStats(R(), k).items, owned).map(g => [g.name, g.net])) })).filter(x => x.by.size), hi = Math.max(1, ...rows.flatMap(x => [...x.by.values()].map(Math.abs)));
  return `<section class="by-mon"><h2>${all ? '해' : '달'}마다 누가 벌었을까요?</h2><p class="soft">칸이 진할수록 금액이 커요. ${all ? '해를' : '달을'} 누르면 자세히 볼 수 있어요.</p><div class="ycmp ht"><table><thead><tr><th scope="col">${all ? '연도' : '월'}</th>${names.map(n => `<th scope="col">${dot(n)}${esc(n)}</th>`).join('')}</tr></thead><tbody>${rows.map(({ k, t, by }) => `<tr><th scope="row"><a href="${statTo(k)}">${t}</a></th>${names.map(n => { const v = by.get(n) || 0; return `<td${v ? ` style="background:color-mix(in srgb,var(--${v < 0 ? 'down' : 'up'}) ${Math.round(6 + Math.abs(v) / hi * 44)}%,transparent)"` : ''}>${v ? (v > 0 ? '+' : '') + short(v) : '-'}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div></section>`;
}
const owned = r => r.owner || '이름 없음', brokered = r => r.broker || '증권사 없음', pct = g => g.basis ? `${g.net > 0 ? '+' : ''}${(g.net / g.basis * 100).toFixed(1)}%` : '';
const zero = n => n ? sign(n) : '0원', ymText = m => `${m.slice(0, 4)}년 ${+m.slice(5)}월`, near = (m, n) => L.ymd(new Date(+m.slice(0, 4), +m.slice(5) - 1 + n, 1)).slice(0, 7);
/* 펼쳐 둔 줄. 기록을 고쳐 화면을 다시 그려도 접히지 않게 기억한다. */
const OPEN = new Set();
main.addEventListener('toggle', e => { const g = e.target.dataset?.g; if (g) OPEN[e.target.open ? 'add' : 'delete'](g); }, true);
/* 예시 기록. 화면에만 보이고 저장하지 않는다. */
function sample() {
  const y = +L.today().slice(0, 4), f = (i, name, owner, broker, d, offer, alloc, price, yy = y) => ({ id: 'demo' + i, name: '예시 ' + name, owner, broker, subEnd: `${yy}-${d}`, created: `${yy}-${d}`, offer, qty: alloc > 10 ? 500 : 10, alloc, subFee: 2000, tax: 0.2, fee: 0.015, note: '', sells: price ? [{ date: `${yy}-${d}`, price, qty: alloc, cost: null }] : [] });
  return [f(1, '우주항공', '본인', '미래', '09-09', 12000, 4, 21500, y - 1), f(2, '제약', '배우자', 'KB', '11-18', 24000, 2, 22000, y - 1), f(3, '로봇부품', '본인', '삼성', '01-20', 18000, 3, 43000), f(4, '로봇부품', '배우자', '삼성', '01-20', 18000, 2, 41500), f(5, '식품', '본인', 'NH', '02-11', 9000, 5, 8100), f(6, '전지소재', '본인', '한국', '03-17', 31000, 1, 58000), f(7, '게임', '배우자', '대신', '04-14', 15000, 0, 0), f(8, '스팩', '본인', '신영', '05-12', 2000, 30, 2240), ...[['본인', 3], ['배우자', 2]].map(([o, n], i) => ({ ...f(9 + i, '센서', o, 'KB', '05-12', 14000, n, 0), subEnd: L.add(L.today(), -50), listing: L.add(L.today(), -42), px: { date: L.add(L.today(), -1), close: 12600 }, put: { end: L.add(L.today(), 50), rate: 90, price: 12600, on: true, over: false, left: 50 } }))];
}

/* ---------- 종목 상세, 날짜 메뉴 ---------- */
function openHTML(h) { S.form = A = null; dlg.innerHTML = h; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; }
/* 최소 청약 수량과 증거금. 증권사마다 수량이 다르면 증권사별로 적고, 수량을 모르면 10주 기준으로 적는다. */
const least = s => {
  const p = s.price || s.high, m = s.demand || {}, each = isN(m.minQty) ? [] : (Array.isArray(m.brokerQty) ? m.brokerQty : []).filter(x => isN(x.min));
  if (!p) return '';
  const note = ` <small class="soft">증거금률 50%${s.price ? '' : ', 희망가 상단'}</small>`, one = n => `${won(n * p / 2)}원`;
  const v = each.length ? each.map(x => `${esc(x.broker)} ${won(x.min)}주, ${one(x.min)}`).join('<br>') + '<br>' + note.trim() : isN(m.minQty) ? `${won(m.minQty)}주, ${one(m.minQty)}${note}` : one(10) + note;
  return `<dt>${each.length || isN(m.minQty) ? '최소 청약' : '10주 증거금'}</dt><dd>${v}</dd>`;
};
/* 상장사의 실권주·일반공모 창. 공시에 적힌 날짜와 값만 보여 준다. */
function showExtra(id) {
  const s = S.extra.find(x => x.id === id); if (!s) return;
  const row = (k, v) => v ? `<dt>${k}</dt><dd>${v}</dd>` : '', pub = s.more === 'pub';
  openHTML(`<h2>${esc(s.name)} <small>${pub ? '일반공모' : '실권주'}</small></h2>${s.withdrawn ? '<p class="warn">회사가 이 공모를 철회했어요.</p>' : s.hold ? '<p class="warn">금융감독원이 신고서를 고쳐 내라고 한 상태라 일정이 바뀔 수 있어요.</p>' : ''}<p>${pub ? '이미 상장한 회사가 새 주식을 누구에게나 파는 청약이에요.' : '이미 상장한 회사가 새 주식을 기존 주주에게 먼저 팔고, 남은 주식을 누구에게나 파는 청약이에요. 기존 주주가 모두 사면 이 청약은 열리지 않아요.'}</p><dl>${row('청약', s.subStart && md(s.subStart) + (s.subEnd !== s.subStart ? ` ~ ${md(s.subEnd)}` : ''))}${row(s.fixed ? '확정 가격' : '예정 가격', s.price && `${won(s.price)}원${s.fixed ? '' : ' <small>확정되면 바뀔 수 있어요</small>'}`)}${row('증권사', esc(L.brokers(s).join(', ')))}${row('환불', md(s.refund))}${row('신주 상장', s.listing ? md(s.listing) : '공시에서 확인하지 못했어요')}${row('파는 주식', s.shares && `${won(s.shares)}주${pub ? '' : ' <small>기존 주주 몫 포함</small>'}`)}</dl><p class="soft">청약하기 전에 증권사 공지에서 날짜와 가격을 한 번 더 확인해 주세요.</p>${/^[0-9A-Z]{6}$/.test(s.code) ? `<p><a href="https://finance.naver.com/item/main.naver?code=${s.code}" target="_blank" rel="noopener">지금 주가 보기 (네이버 금융)</a></p>` : ''}${src(s)}<div class="bar" style="margin:0"><button class="btn" data-a="close">닫기</button></div>`);
}
function showStock(id) {
  const s = stock(id); if (!s) return;
  const mine = recs().filter(x => x.r.stockId === id), row = (k, v) => v ? `<dt>${k}</dt><dd>${v}</dd>` : '';
  const q = encodeURIComponent(s.name + ' 공모주');
  openHTML(`<h2>${esc(s.name)}</h2><p class="soft">${s.spac ? '스팩' : '일반공모'}${s.withdrawn ? ' · 철회' : ''}</p>${globalThis.Sectors?.html(s) ?? ''}${opinion(s)}${post(s, 'about')}<dl>${row('증권사', L.brokers(s).map(b => { const q = s.demand?.brokerQty?.find(x => x.broker === b)?.qty; return esc(b) + (isN(q) ? ` <small class="soft">일반 ${won(q)}주</small>` : ''); }).join('<br>'))}${row('온라인 계좌', esc(s.account))}${row('청약', s.subStart ? md(s.subStart) + (s.subEnd && s.subEnd !== s.subStart ? ` ~ ${md(s.subEnd)}` : '') : '')}${s.withdrawn ? '' : row('환불', md(s.refund)) + row('상장', md(s.listing))}${has(s) ? '' : row('희망가', s.low ? `${won(s.low)} ~ ${won(s.high)}원` : '')}${has(s) ? '' : row('확정가', s.price ? `<span class="${L.priceClass(s)}">${won(s.price)}원</span>` : '')}${s.withdrawn ? '' : least(s)}${row('메모', esc(s.memo))}${row('내 기록', mine.map(({ r, c }) => `<button class="lk" data-a="rec" data-v="${esc(r.id)}">${esc([r.owner, r.broker].filter(Boolean).join(' ') || '계좌 미입력')}</button> ${c.status}`).join('<br>'))}</dl>${demand(s) || post(s, 'demand')}${issue(s) || post(s, 'result')}${locks(s)}${globalThis.Prices?.html(s) ?? ''}
  <p><a href="https://search.naver.com/search.naver?where=news&query=${q}" target="_blank" rel="noopener">네이버 뉴스 보기</a> · ${/^https:\/\/dart\.fss\.or\.kr\//.test(s.url || '') ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">DART 공시 보기</a>` : '<a href="https://dart.fss.or.kr/" target="_blank" rel="noopener">DART에서 회사명으로 공시 찾기</a>'}</p>
  <div class="bar" style="margin:0"><button class="btn go" data-a="newrec" data-v="${esc(id)}">기록 추가</button>${!s.withdrawn && (s.subEnd || s.subStart || '') >= L.today() ? `<button class="btn" data-a="newplan" data-v="${esc(id)}">계획 추가</button>` : ''}${S.editor ? `<button class="btn" data-a="editstock" data-v="${esc(id)}">일정 고치기</button>` : ''}${globalThis.Posts?.button(s) ?? ''}${globalThis.Sectors?.button(s) ?? ''}<span class="sp"></span><button class="btn" data-a="close">닫기</button></div>`);
}
/* 보호예수 한 건: { date, after, qty, pct } */
const lockText = u => ['상장 ' + esc(u.after) + ' 뒤', typeof u.qty === 'number' ? won(u.qty) + '주' : '', typeof u.pct === 'number' ? `전체의 ${pc(u.pct)}` : '', typeof u.inst === 'number' ? `그중 기관 확약 ${won(u.inst)}주` : ''].filter(Boolean).join(' · ');
/* 운영자가 적은 의견. 방문자는 읽기만 한다. */
const postUrl = v => { const t = String(v ?? '').trim(), u = !t || /^https?:\/\//i.test(t) ? t : 'https://' + t; if (!u) return ''; try { const x = new URL(u); return x.hostname.includes('.') && !/\s/.test(t) ? x.href.replace(/^http:/, 'https:') : null; } catch { return null; } };
const opinion = s => { const u = globalThis.Posts?.has(s, s.post) ? '' : postUrl(s.post); return s.opinion || u ? `<section class="say"><h3>픽맘의 한 줄 의견</h3>${s.opinion ? `<p>${esc(s.opinion)}</p>` : ''}${u ? `<p><a href="${esc(u)}" target="_blank" rel="noopener">블로그 글 보기</a></p>` : ''}<p class="soft">자산메이커 픽맘 개인의 의견이에요. 투자 판단은 직접 해 주세요.</p></section>` : ''; };
/* ---------- 수요예측 결과, 발행실적 결과 ---------- */
/* 공시에서 확인된 값만 보여 주고, 없는 칸은 숨긴다. 금액과 할인율은 공모가로 직접 계산한다. */
const isN = v => typeof v === 'number' && isFinite(v), pc = v => (v && Math.abs(v) < .1 ? v.toLocaleString('ko-KR', { maximumSignificantDigits: 2, maximumFractionDigits: 20 }) : v > 99.9 && v < 100 ? v.toFixed(3) : v.toLocaleString('ko-KR', { maximumFractionDigits: 2 })) + '%', eok = v => v >= 1e12 ? `${(v / 1e12).toFixed(2)}조원` : v >= 1e8 ? `${won(v / 1e8)}억원` : `${won(v / 1e4)}만원`;
const fig = (k, v, sub) => v ? `<div><span>${k}</span><b>${v}</b>${sub ? `<small>${sub}</small>` : ''}</div>` : '';
const meter = (t, l) => l.length ? `<h4>${t}</h4><ul class="mt">${l.map(([k, p, x]) => `<li><span>${k}</span><div><i style="width:${Math.min(Math.max(p, .6), 100)}%"></i></div><b>${pc(p)}${x ? `<small>${x}</small>` : ''}</b></li>`).join('')}</ul>` : '';
const src = c => { const u = /^https:\/\/dart\.fss\.or\.kr\//.test(c.url || ''); return L.isDate(c.asOf) || u ? `<p class="soft">${L.isDate(c.asOf) ? `${md(c.asOf)} 공시 기준 ` : ''}${u ? `<a href="${esc(c.url)}" target="_blank" rel="noopener">근거 공시 보기</a>` : ''}</p>` : ''; };
const period = l => (Array.isArray(l) ? l : []).filter(x => isN(x.pct)).map(x => [x.after === '없음' ? '확약 없음' : esc(x.after), x.pct, isN(x.qty) ? `${won(x.qty)}주` : '']);
/* 확약한 물량의 합계 */
const locked = l => { const a = (Array.isArray(l) ? l : []).filter(x => x.after !== '없음' && isN(x.pct)); return a.length ? { pct: a.reduce((t, x) => t + x.pct, 0), qty: a.every(x => isN(x.qty)) ? a.reduce((t, x) => t + x.qty, 0) : null } : null; };
const AT = { over: '상단 초과', top: '상단', mid: '밴드 안', low: '하단', under: '하단 미만', none: '가격 미제시' };
const where = s => !s.price || !s.low ? '' : s.price > s.high ? '희망가 상단 초과' : s.price === s.high ? '희망가 상단' : s.price < s.low ? '희망가 하단 미만' : s.price === s.low ? '희망가 하단' : '희망가 범위 안';
/* 유통 가능 비율과 금액을 같은 크기로 나란히 적는다. 자리가 모자라면 금액이 통째로 다음 줄로 내려가고, 그때 사이의 빗금은 칸 밖으로 나가 보이지 않는다(style.css의 .fg i). */
const float = (c, amt) => [isN(c.floatPct) ? pc(c.floatPct) : isN(c.floatQty) ? `${won(c.floatQty)}주` : '', amt ? eok(amt).replace('원', '') : ''].filter(Boolean).map(t => `<i>${t}</i>`).join(' ');
const has = s => ['rate', 'lockPct', 'floatPct', 'floatQty'].some(k => isN(s.check?.[k])) || !!s.demand;
function demand(s) {
  if (!has(s)) return '';
  const c = s.check || {}, m = s.demand || {}, done = isN(c.rate) || isN(c.lockPct) || isN(m.count) || !!m.prices?.length, amt = isN(c.floatQty) && (s.price || s.high) ? c.floatQty * (s.price || s.high) : null;
  const dist = (Array.isArray(m.prices) ? m.prices : []).filter(x => AT[x.k] && x.pct > 0).map(x => [AT[x.k], x.pct, isN(x.n) ? `${won(x.n)}건` : '']);
  const figs = fig('공모가', s.price ? `<em class="${L.priceClass(s)}">${won(s.price)}원</em>` : s.low ? `${won(s.low)}~<wbr>${won(s.high)}원` : '', s.price ? [where(s), s.low ? `${won(s.low)}~${won(s.high)}원` : ''].filter(Boolean).join('<br>') : '확정 전 희망가') +
    fig('기관 경쟁률', isN(c.rate) && `${c.rate.toLocaleString('ko-KR', { maximumFractionDigits: 2 })} 대 1`, isN(m.count) && `${won(m.count)}건 참여`) +
    fig('수요예측 의무보유확약률', isN(c.lockPct) && pc(c.lockPct), '기관이 신청한 물량 중') +
    fig('상장일 유통 가능', float(c, amt), [amt && !s.price && '희망가 상단 기준', isN(c.floatPct) && isN(c.floatQty) && `${won(c.floatQty)}주`].filter(Boolean).join('<br>'));
  return `<section class="rs"><h3>${done ? '수요예측 결과' : '청약 전 체크'}</h3>${post(s, 'demand')}<div class="fg">${figs}</div>${meter('기관이 써낸 가격 <small>신청 수량 기준</small>', dist)}${meter('기간별 의무보유확약 신청', period(m.locks))}${company(s)}${src(m.url ? m : c)}</section>`;
}
function company(s) {
  const c = s.demand || {}, p = s.price || s.high, row = (k, v) => v ? `<dt>${k}</dt><dd>${v}</dd>` : '';
  const off = isN(c.value) && c.value > 0 && s.price ? (1 - s.price / c.value) * 100 : null;
  const r = row('주당 평가액', isN(c.value) && c.value > 0 && `${won(c.value)}원${off == null ? '' : ` <small>${off >= 0 ? `공모가는 ${off.toFixed(2)}% 할인` : `공모가가 ${(-off).toFixed(2)}% 높음`}</small>`}`) +
    row('시가총액', isN(c.listed) && p && `${eok(c.listed * p)} <small>${won(c.listed)}주 상장${s.price ? '' : ', 희망가 상단 기준'}</small>`) +
    row('순이익률', (Array.isArray(c.margins) ? c.margins : []).filter(m => isN(m.pct)).map(m => `${esc(m.year)}년 ${pc(m.pct)}${m.est ? ' <small>예상</small>' : ''}`).join('<br>')) +
    row('환매청구권', c.putback === true ? `있음${isN(c.putbackMonths) ? ` <small>상장 후 ${c.putbackMonths}개월</small>` : ''}${L.putback(s, L.today(), isHol)?.end ? `<br><span class="pb${L.putback(s, L.today(), isHol).over ? '' : ' on'}">${ymdk(L.putback(s, L.today(), isHol).end)}${L.putback(s, L.today(), isHol).over ? '에 끝남' : '까지'}</span>` : ''}` : c.putback === false ? '없음' : '') +
    row('특례상장', typeof c.special === 'string' ? esc(c.special) || '아님' : '') + row('비교회사', (Array.isArray(c.peers) ? c.peers : []).map(esc).join(', '));
  return r ? `<h4>기업 가치와 조건</h4><dl>${r}</dl>` : '';
}
function issue(s) {
  const c = s.result; if (!c || s.withdrawn) return '';
  const k = locked(c.locks);
  const amt = isN(c.floatQty) && s.price ? c.floatQty * s.price : null;
  const figs = fig('일반 청약 경쟁률', isN(c.rate) && `${c.rate.toLocaleString('ko-KR', { maximumFractionDigits: 2 })} 대 1`, [isN(c.count) && `${won(c.count)}건 청약`, isN(c.equalAvg) && `균등 평균 ${c.equalAvg.toLocaleString('ko-KR', { maximumFractionDigits: 2 })}주`].filter(Boolean).join('<br>')) +
    fig('최종 의무보유확약률', k && pc(k.pct), ['기관이 배정받은 물량 중', k && k.qty != null && `${won(k.qty)}주`].filter(Boolean).join('<br>')) +
    fig('최종 유통 가능', float(c, amt), [isN(c.floatPct) && isN(c.floatQty) && `${won(c.floatQty)}주`].filter(Boolean).join('<br>')) +
    fig('기존 주주 물량', isN(c.holdPct) && pc(c.holdPct), [c.holdBase === 'float' ? '상장일 유통 물량 중' : c.holdBase === 'listed' ? '전체 상장 주식 중' : '', isN(c.holdQty) && `${won(c.holdQty)}주`].filter(Boolean).join('<br>'));
  const groups = (Array.isArray(c.alloc) ? c.alloc : []).filter(g => isN(g.pct)).map(g => [esc(g.who), g.pct, isN(g.qty) ? `${won(g.qty)}주` : '']);
  const body = (figs ? `<div class="fg">${figs}</div>` : '') + meter('기간별 최종 의무보유확약', period(c.locks)) + meter('투자자별 배정', groups);
  return body ? `<section class="rs"><h3>발행실적 결과</h3>${post(s, 'result')}${body}${isN(c.floatQty) ? `<p class="soft">최종 유통 가능 물량은 공시의 유통 가능 주식에서 기관이 의무보유를 약속하고 받은 주식을 빼고, 최종 배정 결과에 맞춰 계산한 값이에요.${isN(c.holdQty) ? ' 기존 주주 물량은 그중 기존 주주가 가진 주식이에요.' : ''}</p>` : ''}${src(c)}</section>` : '';
}
/* 보호예수. 줄이 많아 접어 두고, 가장 가까운 해제일만 먼저 보여 준다. */
function locks(s) {
  if (s.withdrawn || !s.lockups?.length) return '';
  const now = L.today(), next = s.lockups.find(u => u.date >= now), inst = s.lockups.some(u => isN(u.inst)), d = v => v ? (v.slice(0, 4) === now.slice(0, 4) ? '' : `${v.slice(0, 4)}년 `) + md(v) : '상장일 미정';
  return `<details class="rs"><summary><h3>보호예수 해제${s.lockPartial ? ' (기관 물량만)' : ''}</h3><span>${next ? `다음 ${d(next.date)}` : s.lockups.some(u => u.date) ? '모두 지났어요' : '상장일이 정해지면 계산해요'}</span></summary><ul class="lkup">${s.lockups.map(u => `<li><b>${d(u.date)}</b><span>${lockText(u)}</span></li>`).join('')}</ul><p class="soft">${s.lockPartial ? '기관 물량만 확인됐어요. 최대주주 등 다른 주주의 해제 일정은 공시에서 읽지 못해 빠져 있어요. ' : ''}상장일 기준으로 계산한 날짜예요.${inst || s.lockPartial ? '' : ' 기관이 의무보유를 약속한 물량은 들어 있지 않아요.'}</p>${globalThis.LockPrices?.html(s) ?? ''}</details>`;
}
/* 연도를 고르고 달을 고른다. 일정이 있는 첫 달부터 마지막 달까지 누를 수 있다. */
function showMonths(v) {
  const now = L.today().slice(0, 7), all = [now, S.month], add = d => d && all.push(d.slice(0, 7));
  for (const s of S.stocks) { add(s.subStart); add(s.refund); add(s.listing); }
  all.sort(); const lo = all[0], hi = all.at(-1), years = [], yr = /^\d{4}$/.test(v || '') ? +v : +S.month.slice(0, 4);
  for (let y = +lo.slice(0, 4); y <= +hi.slice(0, 4); y++) years.push(y);
  openHTML(`<h2>연도와 달 고르기</h2><div class="yg" role="group" aria-label="연도">${years.map(y => `<button class="btn" data-a="months" data-v="${y}" aria-pressed="${y === yr}">${y}년</button>`).join('')}</div><div class="mg" role="group" aria-label="${yr}년의 달">${Array.from({ length: 12 }, (_, i) => { const k = `${yr}-${String(i + 1).padStart(2, '0')}`; return `<button class="btn${k === now ? ' now' : ''}" data-a="month" data-v="${k}" aria-label="${yr}년 ${i + 1}월${k === now ? ', 이번 달' : ''}"${k === S.month ? ' aria-current="date"' : ''}${k < lo || k > hi ? ' disabled' : ''}>${i + 1}월</button>`; }).join('')}</div><div class="bar" style="margin:16px 0 0"><span class="sp"></span><button class="btn" data-a="close">닫기</button></div>`);
  dlg.querySelector(v ? '.yg [aria-pressed=true]' : '[aria-current]')?.focus();
}
function showDay(d) {
  openHTML(`<h2>${md(d)}</h2><div class="bar" style="margin:14px 0 0"><button class="btn go" data-a="newstock" data-v="${d}">이 날 시작하는 청약 추가</button><button class="btn" data-a="hol" data-v="${d}">${isHol(d) ? '휴일 표시 지우기' : '휴일로 표시'}</button><button class="btn" data-a="close">닫기</button></div>`);
}

/* ---------- 입력창 ---------- */
const STOCK = [['name', '종목명', 'text', 'w'], ['spac', '스팩', 'check'], ['withdrawn', '공모 철회', 'check'], ['brokers', '증권사 (여러 곳이면 / 로 구분)', 'text', 'w'], ['subStart', '청약 시작일', 'date'], ['subEnd', '청약 마감일', 'date'], ['refund', '환불일', 'date'], ['listing', '상장일', 'date'], ['low', '희망가 하단 (원)', 'num'], ['high', '희망가 상단 (원)', 'num'], ['price', '확정 공모가 (원)', 'num', 'w'], ['account', '온라인 계좌개설 (예: 청약 기간에도 개설 가능)', 'text', 'w'], ['memo', '메모', 'text', 'w'], ['opinion', '픽맘의 한 줄 의견 (방문자에게 보여요)', 'text', 'w'], ['post', '블로그 글 주소', 'text', 'w']];
const show = (t, v) => t === 'num' ? won(v) : v ?? '';
const fld = ([k, l, t, c], d) => t === 'check' ? `<label class="ck"><input type="checkbox" id="f-${k}" data-k="${k}"${d[k] ? ' checked' : ''}>${l}</label>` : `<label class="${c || ''}">${l}<input id="f-${k}" data-k="${k}" data-t="${t}" type="${t === 'date' ? 'date' : 'text'}" ${t === 'num' ? 'inputmode="numeric"' : t === 'rate' ? 'inputmode="decimal"' : ''} ${k === 'owner' || k === 'broker' ? `list="l-${k}"` : ''} autocomplete="off" value="${esc(d[k])}"></label>`;
function openForm(kind, o, isNew) {
  const d = {};
  if (kind === 'stock') STOCK.forEach(([k, , t]) => d[k] = t === 'check' ? !!o[k] : String(show(t, o[k])));
  else if (kind === 'plan') {
    for (const k of ['stockId', 'name', 'owner', 'broker', 'date', 'refund']) d[k] = o[k] || '';
    for (const k of ['qty', 'offer', 'fee', 'alloc']) d[k] = won(o[k]);
    d.day = o.day || 'last'; d.rate = String(o.rate ?? 50);
  } else {
    for (const k of ['stockId', 'name', 'owner', 'broker', 'subEnd', 'refund', 'listing', 'note']) d[k] = o[k] || '';
    for (const k of ['offer', 'qty', 'deposit', 'alloc', 'subFee']) d[k] = won(o[k]);
    d.loan = won(o.loan); d.loanRate = String(o.loanRate ?? ''); d.loanDays = String(o.loanDays ?? '');
    d.tax = String(o.tax ?? rate().tax); d.fee = String(o.fee ?? rate().fee);
    /* 세금과 수수료를 금액으로 적은 기록(cost)은 금액 칸으로, 나머지는 비율 칸으로 연다. 합계만 저장된 예전 기록(one)은 합계 한 칸으로 보여 준다. */
    d.sells = (o.sells || []).map(x => ({ date: x.date, time: x.time || '', price: won(x.price), qty: won(x.qty), cost: won(x.cost), one: x.cost != null && x.taxAmt == null, taxAmt: won(x.taxAmt), feeAmt: x.taxAmt == null ? '' : won(x.cost - x.taxAmt) }));
    if (!d.sells.length) d.sells.push(newSell());
    d.feeMode = d.sells.some(x => x.cost !== '') ? 'won' : 'pct';
    const s = stock(d.stockId); if (s) { d.subEnd ||= lastDay(s); d.listing ||= s.listing || ''; }
  }
  if (kind !== 'stock' && isNew && !d.owner) d.owner = autoOwner();
  S.form = { kind, id: o.id || null, isNew: !!isNew, d, dirty: false, err: '' }; drawForm();
}
const lastDay = s => s?.subEnd || s?.subStart || '';
/* 투자기록 창에서 종목을 고르면 날짜, 공모가, 증권사를 채운다. 다시 그리지 않아야 종목을 찾던 글자가 남는다. */
function choose(id) {
  const d = S.form.d, was = stock(d.stockId), s = stock(id), auto = x => ({ subEnd: lastDay(x), listing: x?.listing || '', offer: won(x?.price), broker: x && L.brokers(x).length === 1 ? L.brokers(x)[0] : '' });
  const a = auto(was), b = auto(s);
  for (const k in b) { if (s || (was && d[k] === a[k])) d[k] = b[k]; $('#f-' + k).value = d[k]; }
  d.stockId = s ? s.id : ''; S.form.dirty = true;
  $('#f-stockId').value = d.stockId; $('#noname').hidden = !!s; $('#l-broker').innerHTML = brokerList(s); sumUp();
}
const opts = a => [...new Set(a)].map(x => `<option value="${esc(x)}">`).join(''), brokerList = s => opts([...(s ? L.brokers(s) : []), ...uniq('broker')]);
function dateHint(d) {
  const s = stock(d.stockId); if (!s) return '';
  const diff = [['청약 마감일', lastDay(s), d.subEnd], ['상장일', s.listing, d.listing]].filter(x => x[1] && x[1] !== x[2]);
  return diff.length ? `일정에는 ${diff.map(x => `${x[0]}이 ${md(x[1])}`).join(', ')}로 되어 있어요.` : s.listing ? '일정에서 가져온 날짜예요. 다르면 고쳐 주세요.' : '상장일은 아직 정해지지 않았어요. 나중에 적어도 돼요.';
}
/* 매도 칸은 처음부터 하나 보인다. 아무것도 적지 않은 칸은 아직 안 판 것으로 보고 저장하지 않는다. */
const newSell = () => ({ date: '', time: '', price: '', qty: '', cost: '', one: false, taxAmt: '', feeAmt: '', auto: '' });
const half = (i, k) => !!$(`#f-s${i}-${k}`)?.validity.badInput;
const untouched = (d, x, i) => !x.date && !x.time && !x.price && (!x.qty || x.qty === x.auto) && !(d.feeMode === 'won' && (x.cost || x.taxAmt || x.feeAmt)) && !half(i, 'date') && !half(i, 'time');
const sellName = (d, i) => { const x = d.sells[i]; return `매도 ${i + 1}` + (x.date || x.qty ? ` (${[x.date && md(x.date), x.qty && x.qty + '주'].filter(Boolean).join(', ')})` : ''); };
const sec = (c, id, h, body) => `<section class="sec ${c} w" aria-labelledby="${id}"><h3 id="${id}">${h}</h3><div class="f">${body}</div></section>`;
/* 수수료 반영: 청약 수수료, 그리고 거래세와 매도 수수료를 비율이나 금액 가운데 하나로. 대출비용은 원금, 이자율, 일수로 계산해 보여 준다. */
function feeBox(d) {
  const amt = (i, k, l) => `<label>${l}<input id="f-s${i}-${k}" data-s="${i}" data-k="${k}" data-t="num" inputmode="numeric" autocomplete="off" value="${esc(d.sells[i][k])}"></label>`;
  return sec('s-fee', 'feeh', '수수료 반영', `
    <h4 class="w">1) 청약 수수료</h4>${fld(['subFee', '청약할 때 낸 수수료 (원)', 'num', 'w'], d)}
    <h4 class="w" id="feew">2) 거래세와 매도 수수료</h4><div class="way w" role="radiogroup" aria-labelledby="feew">${[['pct', '비율(%)로 적기'], ['won', '금액(원)으로 적기']].map(([v, l]) => `<label><input type="radio" name="feeMode" id="f-fee-${v}" data-k="feeMode" value="${v}"${d.feeMode === v ? ' checked' : ''}>${l}</label>`).join('')}</div>
    ${d.feeMode === 'pct' ? fld(['tax', '거래세 (%)', 'rate'], d) + fld(['fee', '매도 수수료 (%)', 'rate'], d) + '<p class="soft w">수수료는 증권사마다 달라요. 다르면 고쳐 주세요.</p>'
      : d.sells.map((x, i) => `${d.sells.length > 1 ? `<b class="w" id="f-n${i}"></b>` : ''}${x.one ? amt(i, 'cost', '거래세와 수수료 합계 (원)').replace('<label', '<label class="w"') : amt(i, 'taxAmt', '거래세 (원)') + amt(i, 'feeAmt', '매도 수수료 (원)')}`).join('') + `<p class="soft w">증권사 거래 내역에 나온 금액을 적어 주세요. 비워 두면 거래세 ${esc(d.tax || 0)}%, 수수료 ${esc(d.fee || 0)}%로 계산해요.</p>`}
    <h4 class="w">3) 대출비용 (선택)</h4><p class="soft w">비례 청약 때문에 대출을 받았을 때만 적어 주세요.</p>
    ${fld(['loan', '대출 원금 (원)', 'num', 'w'], d)}${fld(['loanRate', '이자율 (연 %)', 'rate'], d)}${fld(['loanDays', '빌린 일수 (일)', 'num'], d)}<div class="w loan"><span>대출비용</span><output id="loanout" for="f-loan f-loanRate f-loanDays"></output></div>`);
}
/* 종목 목록. 최근 종목부터 달마다 묶는다. */
const found = (l, q) => { const f = x => x.replace(/\s/g, '').toLowerCase(), t = f(q); return l.filter(s => f(s.name).includes(t)); };
function pick(l, id, q = '') {
  const t = q.trim(), hit = found(l, q), g = new Map();
  for (const s of hit) { const k = (s.subStart || s.listing || '').slice(0, 7); g.set(k, [...(g.get(k) || []), s]); }
  return `<option value="">${t ? hit.length ? `${hit.length}종목 찾음, 여기서 고르세요` : '찾는 종목이 없어요, 직접 입력' : '목록에 없음, 직접 입력'}</option>` + [...g].map(([k, a]) => `<optgroup label="${k ? `${k.slice(0, 4)}년 ${+k.slice(5)}월` : '날짜 미정'}">${a.map(s => `<option value="${esc(s.id)}"${s.id === id ? ' selected' : ''}>${esc(L.label(s))}</option>`).join('')}</optgroup>`).join('');
}
const pickable = id => S.stocks.filter(s => !s.withdrawn || s.id === id).sort((a, b) => (b.subStart || b.listing || '').localeCompare(a.subStart || a.listing || ''));
function drawForm() {
  const F = S.form, d = F.d; let h;
  if (F.kind === 'stock') h = `<h2>${F.isNew ? '일정 추가' : '일정 고치기'}</h2><form class="f" id="form" novalidate>${STOCK.map(x => fld(x, d)).join('')}`;
  else if (F.kind === 'plan') h = planForm(F, d);
  else {
    const st = pickable(d.stockId);
    const list = (id, o) => `<datalist id="l-${id}">${o}</datalist>`, s = stock(d.stockId);
    h = `<h2>${F.isNew ? '기록 추가' : '기록 고치기'}</h2>${Store.local && F.isNew && !S.recs.length ? `<p class="keep"><span><span aria-hidden="true">💾</span> 기록은 ${PLACE()}에만 저장돼요. 적은 뒤에 백업 파일을 받아 두세요.</span> <button type="button" class="lk" data-a="tobackup">백업하는 곳 보기</button></p>` : ''}<form class="f" id="form" novalidate>${list('broker', brokerList(s))}${sec('s-stock', 'stockh', '종목과 청약', `${st.length > 20 ? `<label class="w">종목 찾기<input id="f-find" type="search" autocomplete="off" placeholder="종목명을 적어 주세요"></label>` : ''}<label class="w">종목<select id="f-stockId" data-k="stockId">${pick(st, d.stockId)}</select></label>
    <div class="w" id="noname"${s ? ' hidden' : ''}>${fld(['name', '종목명', 'text'], d)}</div>${fld(['subEnd', '청약 마감일', 'date'], d)}${fld(['listing', '상장일', 'date'], d)}<p class="soft w" id="dhint"></p>
    ${fld(['offer', '공모가 (원)', 'num'], d)}${fld(['broker', '증권사', 'text'], d)}${fld(['qty', '청약 수량 (주)', 'num'], d)}${fld(['deposit', '증거금 (비우면 50%로 계산)', 'num'], d)}${fld(['alloc', '배정 수량 (주, 미배정은 0)', 'num', 'w'], d)}`)}
    ${sec('s-sell', 'sellh', '매도', `${ownerFld(d)}<p class="soft w">아직 팔지 않았으면 아래 칸은 비워 두세요.</p>
    ${d.sells.map((x, i) => `<div class="srow">${d.sells.length > 1 ? `<b>매도 ${i + 1}</b><button type="button" class="btn" data-a="delsell" data-v="${i}">빼기</button>` : ''}${[['date', '매도일', 'date'], ['time', '매도 시간 (선택)', 'time'], ['price', '매도가 (원)'], ['qty', '매도 수량 (주)']].map(([k, l, ty]) => `<label>${l}<input id="f-s${i}-${k}" data-s="${i}" data-k="${k}" ${ty ? `type="${ty}"` : 'data-t="num" inputmode="numeric" autocomplete="off"'} value="${esc(x[k])}"></label>`).join('')}</div>`).join('')}
    <button type="button" class="btn w" data-a="addsell">나누어 팔았으면 매도 추가</button>${d.sells.length === 1 && !F.isNew && !untouched(d, d.sells[0], 0) ? '<button type="button" class="btn w" data-a="delsell" data-v="0">매도 내역 비우기</button>' : ''}`)}
    ${feeBox(d)}${fld(['note', '메모', 'text', 'w'], d)}<div class="sum" id="sum"></div>`;
  }
  dlg.innerHTML = h + `<p class="err w" id="err" role="alert">${esc(F.err)}</p><div class="bar w" style="margin:0"><button class="btn go" id="save">저장</button><button type="button" class="btn" data-a="cancel">취소</button><span class="sp"></span>${F.isNew ? '' : `${F.kind === 'plan' ? `<button type="button" class="btn" data-a="copyplan" data-v="${esc(F.id)}"${one() ? ' hidden' : ''}>다른 계좌로 복사</button><button type="button" class="btn" data-a="toledger" data-v="${esc(F.id)}">청약했어요, 투자기록으로</button>` : ''}${F.kind === 'rec' && !one() ? `<button type="button" class="btn" data-a="copyrec" data-v="${esc(F.id)}">다른 계좌로 복사</button>` : ''}<button type="button" class="btn bad" data-a="del">지우기</button>`}</div></form>`;
  if (!dlg.open) dlg.showModal(); sumUp();
}
const LOAN = ['loan', 'loanRate', 'loanDays'];
function readRec() {
  const F = S.form, d = F.d, old = S.recs.find(r => r.id === F.id) || {}, s = stock(d.stockId), n = {}, bad = [];
  for (const [k, l] of [['offer', '공모가'], ['qty', '청약 수량'], ['deposit', '증거금'], ['alloc', '배정 수량'], ['subFee', '청약 수수료'], ['tax', '거래세'], ['fee', '매도 수수료'], ['loan', '대출 원금'], ['loanRate', '대출 이자율'], ['loanDays', '대출 일수']]) { n[k] = num(d[k]); if (Number.isNaN(n[k])) { bad.push((l + '는 숫자로 적어 주세요.').replace(/(금|율)는/, '$1은')); n[k] = null; } }
  const loanMiss = [['loan', '원금'], ['loanRate', '이자율'], ['loanDays', '일수']].filter(([k]) => n[k] == null).map(x => x[1]);
  if (loanMiss.length === 1 || loanMiss.length === 2) bad.push(`대출비용을 계산하려면 ${loanMiss.join(', ')}도 적어 주세요. 대출을 받지 않았으면 세 칸을 모두 비워 주세요.`);
  if (n.loanRate >= 100) bad.push('대출 이자율은 1년 이자율(%)로 적어 주세요.');
  if (n.loanDays % 1) bad.push('대출 일수는 소수점 없이 적어 주세요.');
  const sells = d.sells.flatMap((x, i) => {
    if (untouched(d, x, i)) return [];
    const no = d.sells.length > 1 ? `매도 ${i + 1}번: ` : '', ta = num(x.taxAmt), fa = num(x.feeAmt), o = { date: x.date, price: num(x.price), qty: num(x.qty), cost: null };
    if (x.time) o.time = x.time;
    if (d.feeMode === 'won') { if (x.one) o.cost = num(x.cost); else if (ta != null || fa != null) { o.cost = (ta ?? 0) + (fa ?? 0); o.taxAmt = ta ?? 0; } }
    const miss = [!L.isDate(o.date) && '매도일', !(o.price > 0) && '매도가', !(o.qty > 0) && '매도 수량'].filter(Boolean);
    if (miss.length) bad.push(`${no}주황색 칸의 ${miss.join(', ')}을 적어 주세요. 아직 팔지 않았으면 매도 칸을 모두 비워 주세요.`.replace('매도가을', '매도가를'));
    if (half(i, 'time')) bad.push(`${no}매도 시간을 오전, 오후까지 모두 적거나 비워 주세요.`);
    if (Number.isNaN(o.cost)) bad.push(`${no}파란색 칸의 거래세와 수수료는 숫자로 적어 주세요.`);
    return [o];
  });
  const r = { ...old, ...n, id: F.id, stockId: s ? s.id : '', name: s ? s.name : d.name.trim(), owner: d.owner.trim(), broker: d.broker.trim(), note: d.note.trim(), subEnd: d.subEnd || '', refund: s?.refund || (s ? '' : d.refund), listing: d.listing || '', sells, tax: n.tax ?? 0, fee: n.fee ?? 0 };
  for (const k of LOAN) if (r[k] == null) delete r[k];
  if (!r.name) bad.unshift('종목을 고르거나 종목명을 적어 주세요.');
  if (F.isNew && !r.owner && acc().multi) bad.push('주황색 칸의 계좌를 골라 주세요.');
  const sold = sells.reduce((a, x) => a + (x.qty || 0), 0);
  if (sells.length && !r.offer) bad.push('순수익을 계산하려면 공모가가 필요해요.');
  if (sells.length && r.alloc != null && sold > r.alloc) bad.push(`매도 수량 ${won(sold)}주가 배정 수량 ${won(r.alloc)}주보다 많아요.`);
  if (sells.length && r.alloc == null) bad.push('연두색 칸의 배정 수량을 적어 주세요.');
  return { r, bad };
}
function sumUp() {
  const o = $('#sum'); if (!o) return;
  if (S.form.kind === 'plan') { const { p } = readPlan(), x = L.planItem(p, find(p)); o.innerHTML = x.deposit ? `증거금 <b>${won(x.deposit)}원</b>${p.fee ? ` + 수수료 ${won(p.fee)}원` : ''}<br><span class="soft">${x.date ? md(x.date) + '에 나가고 ' : ''}${x.refund ? md(x.refund) + '에 돌려받아요.' : '환불일은 아직 몰라요.'}${x.est ? ' 확정가 전이라 희망가 상단으로 계산했어요.' : ''}</span>` : '<span class="soft">종목과 청약 수량을 넣으면 증거금이 나와요.</span>'; return; }
  $('#dhint').textContent = dateHint(S.form.d);
  S.form.d.sells.forEach((x, i) => { const e = $('#f-n' + i); if (e) e.textContent = sellName(S.form.d, i); });
  const { r } = readRec(), ok = r.sells.filter(x => x.price > 0 && x.qty > 0 && !Number.isNaN(x.cost)), c = L.calc({ ...r, sells: ok, created: L.today() });
  const full = LOAN.every(k => r[k] != null);
  $('#loanout').innerHTML = full ? `<b>${won(c.loan)}원</b><small>${won(r.loan)}원 × ${r.loanRate}% × ${won(r.loanDays)}일 ÷ 365일</small>` : '<small>세 칸을 적으면 자동으로 계산돼요.</small>';
  o.innerHTML = ok.length && r.offer ? `순수익 <b class="${tone(c.net)}">${sign(c.net)}</b> (${c.pct.toFixed(1)}%)<br><span class="soft">세금·수수료 ${won(c.cost)}원${r.subFee ? `, 청약 수수료 ${won(r.subFee)}원` : ''}${c.loan ? `, 대출비용 ${won(c.loan)}원` : ''} 뺀 금액</span>` : `<span class="soft">${c.deposit ? `증거금 ${won(c.deposit)}원. ` : ''}매도 내역을 넣으면 순수익이 나와요.</span>`;
}
function readStock() {
  const F = S.form, d = F.d, s = { ...(stock(F.id) || {}), id: F.id }, bad = [];
  for (const [k, l, t] of STOCK) {
    if (t === 'num') { s[k] = num(d[k]); if (Number.isNaN(s[k])) bad.push(l + '는 숫자로 적어 주세요.'); }
    else if (t === 'date') { s[k] = d[k] || ''; if (s[k] && !L.isDate(s[k])) bad.push(l + ' 날짜를 확인해 주세요.'); else if (s[k] && (L.weekend(s[k]) || isHol(s[k]))) bad.push(`${l} ${md(s[k])}은 휴일이에요.`); }
    else s[k] = t === 'check' ? !!d[k] : d[k].trim();
  }
  if (!s.name) bad.unshift('종목명을 적어 주세요.');
  if (s.opinion.length > 120) bad.push(`한 줄 의견은 120자까지 적을 수 있어요. 지금 ${s.opinion.length}자예요.`);
  if (postUrl(s.post) === null) bad.push('블로그 글 주소를 확인해 주세요.'); else s.post = postUrl(s.post);
  if (!s.subStart && !s.listing && !s.refund) bad.push('청약일이나 상장일을 하나는 넣어 주세요.');
  if (s.subEnd && !s.subStart) bad.push('청약 시작일도 넣어 주세요.');
  if (s.subStart && !s.subEnd) s.subEnd = s.subStart;
  const seq = [['청약 시작일', s.subStart], ['청약 마감일', s.subEnd], ['환불일', s.refund], ['상장일', s.listing]].filter(x => x[1]);
  for (let i = 1; i < seq.length; i++) if (seq[i][1] < seq[i - 1][1]) bad.push(`${seq[i][0]}이 ${seq[i - 1][0]}보다 빨라요.`);
  if (!!s.low !== !!s.high) bad.push('희망가는 하단과 상단을 함께 넣어 주세요.'); else if (s.low > s.high) bad.push('희망가 하단이 상단보다 높아요.');
  return { s, bad };
}
async function save() {
  if (S.form.kind === 'plan') return savePlan();
  const F = S.form, { r, s, bad } = F.kind === 'stock' ? readStock() : readRec(), o = s || r;
  if (bad.length) { $('#err').textContent = bad[0]; return; }
  const b = $('#save'); b.disabled = true;
  if (F.isNew) { o.id ||= Store.newId(F.kind === 'stock' ? 's' : 'r'); o.seq = Date.now(); o.created = L.today(); }
  if (s) s.updated = L.today();
  const was = s && { ...stock(s.id) };
  const ok = await tryDo(async () => {
    await (s ? Store.saveStock(s) : Store.saveRec(r));
    if (F.plan) await putPlan(p => { p.items = p.items.filter(x => x.id !== F.plan); });
    /* 일정이 바뀌면 연결된 내 기록의 날짜도 맞춘다. 직접 고친 날짜는 두고, 공모가는 비어 있을 때만 채운다. */
    if (s) for (const x of S.recs.filter(x => x.stockId === s.id)) {
      const own = k => x[k] && x[k] !== was[k] ? x[k] : s[k], y = { ...x, name: s.name, subEnd: own('subEnd'), refund: own('refund'), listing: own('listing'), offer: x.offer || s.price };
      if (JSON.stringify(x) !== JSON.stringify(y)) await Store.saveRec(y);
    }
  }, '저장했어요.');
  if (S.form !== F) return;
  if (ok) shut(); else b.disabled = false;
}
function shut() { S.form = A = null; dlg.close(); dlg.innerHTML = ''; }
function cancel() {
  if (A) return backAcc();
  if (S.form?.dirty) { $('#err').innerHTML = '저장하지 않은 내용이 있어요. <button type="button" class="btn bad" data-a="close">버리고 닫기</button>'; $('#err').scrollIntoView({ block: 'nearest' }); } else shut();
}

/* ---------- 청약 계획 ---------- */
/* 계획은 설정과 함께 저장한다: settings.plan = { cash: [{ owner, amount, asOf }], items: [{ id, stockId, name, owner, broker, qty, rate, offer, fee, alloc, day, date, refund }] } */
const P = () => ({ cash: S.set.plan?.cash || [], items: S.set.plan?.items || [] });
const find = it => it.stockId ? stock(it.stockId) || S.stocks.find(s => s.name === it.name) : null;
async function putPlan(f) { if (!S.setOk) throw new Error('settings not loaded'); const p = structuredClone(P()); f(p); await Store.saveSettings({ ...S.set, plan: p }); }
const owners = () => byAcc([...new Set([...P().cash, ...P().items, ...S.recs].map(x => x.owner).filter(Boolean))].sort());
function plan() {
  if (!S.setOk || !S.recOk) return `<p class="soft">계획을 불러오는 중이에요.</p>`;
  const p = P(), now = L.today(), all = L.cashPlan(p.items.map(it => L.planItem(it, find(it))), S.recs, p.cash, now), order = byAcc(all.map(o => o.owner).sort((a, b) => a.localeCompare(b)));
  all.sort((a, b) => order.indexOf(a.owner) - order.indexOf(b.owner));
  const head = `<div class="bar"><h1>청약 계획</h1><span class="sp"></span><button class="btn go" data-a="newplan">계획 추가</button></div>` + SAVED('계획은');
  if (!all.length) return head + `<div class="empty"><h2>아직 계획이 없어요</h2><p>청약할 종목과 수량을 계좌마다 넣으면, 증거금이 나가는 날과 돌려받는 날을 이어서 다음 청약까지 돈이 되는지 알려 드려요.</p><button class="btn go" data-a="newplan">계획 추가</button></div>` + how();
  const why = { off: '공모가 철회됐어요', date: '청약일을 아직 몰라요', price: '공모가나 청약 수량이 없어 증거금을 계산하지 못했어요', past: '청약일이 지났어요. 청약했다면 투자기록으로 옮겨 주세요' };
  const say = o => {
    const f = o.rows.find(x => x.state === o.state && x.kind === 'out');
    if (!o.rows.some(x => x.kind === 'out')) return o.rows.length ? '앞으로 나갈 증거금은 없고, 돌려받을 돈만 있어요.' : '앞으로 나갈 증거금이 없어요.';
    if (o.state === '') return `모두 청약하려면 <b>${won(o.need)}원</b>이 필요해요. 지금 쓸 수 있는 돈을 적으면 날짜마다 되는지 알려 드려요.`;
    if (o.state === 'ok') return `<b class="okc">모두 청약할 수 있어요.</b> 가장 적게 남는 때에도 ${won(o.min)}원이 남아요.`;
    if (o.state === 'same') return `<b>${md(f.date)} ${esc(f.name)}</b> 청약은 같은 날 환불금이 먼저 들어와야 할 수 있어요. 환불금이 들어오는 시각은 증권사에 확인해 주세요. ${won(-f.bal)}원을 더 준비하면 기다리지 않아도 돼요.`;
    return `<b class="up">${md(f.date)} ${esc(f.name)} 청약에 ${won(f.lack)}원이 모자라요.</b>`;
  };
  const line = (x, o) => `<li><button data-a="${x.rec ? 'rec' : 'editplan'}" data-v="${esc(x.rec ? x.rec.id : x.it.id)}"><b class="${x.kind === 'in' ? 'refund' : 'sub'}">${+x.date.slice(5, 7)}/${+x.date.slice(8)}<small>${'일월화수목금토'[L.dow(x.date)]}요일</small></b><span><strong>${esc(x.name)} ${x.kind === 'in' ? '환불' : '청약'}</strong><small>${[esc((x.rec || x.it).broker), x.kind === 'out' ? `${won((x.rec || x.it).qty)}주` : '', x.rec ? '투자기록' : '', x.it?.est ? '희망가 상단 기준' : '', x.kind === 'out' && !(x.rec || x.it).refund ? '환불일 미정, 돌려받는 돈은 빼고 계산' : ''].filter(Boolean).join(' · ')}</small></span><span class="n"><b>${x.kind === 'in' ? sign(x.amt) : '-' + won(x.amt) + '원'}</b>${o.cash == null ? '' : `<small class="${x.state === 'short' ? 'up' : ''}">${x.state === 'short' ? `${won(x.lack)}원 모자람` : x.state === 'same' ? '당일 환불금 필요' : x.bal < 0 ? `${won(-x.bal)}원 모자람` : `남는 돈 ${won(x.bal)}원`}</small>`}</span></button></li>`;
  const twice = o => { const seen = new Set(), dup = new Set(); for (const x of o.rows) if (x.kind === 'out') seen.has(x.name) ? dup.add(x.name) : seen.add(x.name); return dup.size ? `<p class="warn">${esc([...dup].join(', '))}을(를) 한 사람 이름으로 두 번 넣었어요. 같은 종목은 한 사람이 한 증권사에서만 청약할 수 있어요.</p>` : ''; };
  return head + all.map((o, i) => `<section class="own"><h2>${solo() ? '내 계좌' : esc(o.owner) || '계좌 미입력'}</h2><form class="bar cash" data-o="${esc(o.owner)}"><label>지금 쓸 수 있는 돈 (원)<input id="cash-${i}" inputmode="numeric" autocomplete="off" value="${won(o.cash)}"></label><button class="btn">저장</button>${o.cash == null ? '' : `<span class="soft">${md(o.from)}에 적은 금액이에요.</span>`}</form><p class="verd">${say(o)}</p>${twice(o)}${o.rows.length ? `<ul class="rows">${o.rows.map(x => line(x, o)).join('')}</ul>` : ''}${o.bad.length ? `<h3>계산에서 뺀 계획</h3><ul class="rows">${o.bad.map(({ it, why: w }) => `<li><button data-a="editplan" data-v="${esc(it.id)}"><span><strong>${esc(it.name)}</strong><small>${why[w]}</small></span></button></li>`).join('')}</ul>` : ''}</section>`).join('') + how();
}
const how = () => `<section class="know"><h2>이렇게 계산해요</h2><ul><li>증거금은 공모가 × 수량 × 증거금률이에요. 증거금률은 50%로 채워 두었지만 증권사와 청약 방식에 따라 다를 수 있으니 공지를 보고 고쳐 주세요.</li><li>돌려받는 돈은 예상 배정 수량을 비우면 한 주도 배정받지 않은 것으로 봐요. 배정받으면 그만큼 덜 돌아와요.</li><li>같은 날 청약과 환불이 겹치면 청약하는 돈이 먼저 나가는 것으로 계산해요.</li><li>주식을 판 돈과 계좌끼리 옮긴 돈은 넣지 않아요. 돈이 바뀌면 "지금 쓸 수 있는 돈"을 다시 적어 주세요.</li>${Store.local ? '' : '<li>계획은 본인에게만 보여요.</li>'}</ul></section>`;
function planForm(F, d) {
  const now = L.today(), st = S.stocks.filter(s => s.id === d.stockId || (!s.withdrawn && (s.subEnd || s.subStart || '') >= now)).sort((a, b) => (a.subStart || '').localeCompare(b.subStart || '')), s = stock(d.stockId);
  const dl = (id, a) => `<datalist id="l-${id}">${[...new Set(a)].map(x => `<option value="${esc(x)}">`).join('')}</datalist>`, two = s && s.subEnd && s.subEnd !== s.subStart;
  return `<h2>${F.isNew ? '계획 추가' : '계획 고치기'}</h2><form class="f" id="form" novalidate><label class="w">종목<select id="f-stockId" data-k="stockId"><option value="">목록에 없음, 직접 입력</option>${st.map(s => `<option value="${esc(s.id)}"${s.id === d.stockId ? ' selected' : ''}>${esc(L.label(s))} ${md(s.subStart)}</option>`).join('')}</select></label>
  ${s ? two ? `<label class="w">청약하는 날<select id="f-day" data-k="day"><option value="first"${d.day === 'first' ? ' selected' : ''}>첫날 ${md(s.subStart)}</option><option value="last"${d.day === 'first' ? '' : ' selected'}>마감일 ${md(s.subEnd)}</option></select></label>` : '' : fld(['name', '종목명', 'text', 'w'], d) + fld(['date', '청약하는 날', 'date'], d) + fld(['refund', '환불일', 'date'], d)}
  ${ownerFld(d)}${fld(['broker', '증권사', 'text'], d)}${dl('broker', [...(s ? L.brokers(s) : []), ...uniq('broker')])}
  ${fld(['qty', '청약 수량 (주)', 'num'], d)}${fld(['rate', '증거금률 (%)', 'rate'], d)}${fld(['offer', s ? '공모가 (비우면 일정의 가격)' : '공모가 (원)', 'num'], d)}${fld(['fee', '청약 수수료 (원)', 'num'], d)}${fld(['alloc', '예상 배정 수량 (모르면 비워 두세요)', 'num'], d)}<div class="sum" id="sum"></div>`;
}
function readPlan() {
  const F = S.form, d = F.d, s = stock(d.stockId), n = {}, bad = [];
  for (const [k, l] of [['qty', '청약 수량'], ['rate', '증거금률'], ['offer', '공모가'], ['fee', '청약 수수료'], ['alloc', '예상 배정 수량']]) { n[k] = num(d[k]); if (Number.isNaN(n[k])) { bad.push(l + '는 숫자로 적어 주세요.'); n[k] = null; } }
  const p = { id: F.id, stockId: s ? s.id : '', name: s ? s.name : d.name.trim(), owner: d.owner.trim(), broker: d.broker.trim(), ...n, rate: n.rate ?? 50, day: d.day, date: s ? '' : d.date, refund: s ? '' : d.refund };
  if (!p.name) bad.unshift('종목을 고르거나 종목명을 적어 주세요.');
  if (!s && !L.isDate(p.date)) bad.push('청약하는 날을 넣어 주세요.');
  if (!s && p.refund && p.refund < p.date) bad.push('환불일이 청약일보다 빨라요.');
  if (!p.owner) bad.push(acc().multi ? '계좌를 골라 주세요.' : '계좌 주인을 적어 주세요.');
  if (!(p.qty > 0)) bad.push('청약 수량을 적어 주세요.');
  if (!(p.rate > 0 && p.rate <= 100)) bad.push('증거금률은 0보다 크고 100 이하로 적어 주세요.');
  if (!L.planItem(p, s).offer) bad.push('공모가를 적어 주세요.');
  if (p.alloc > p.qty) bad.push('예상 배정 수량이 청약 수량보다 많아요.');
  return { p, bad };
}
async function savePlan() {
  const F = S.form, { p, bad } = readPlan();
  if (bad.length) { $('#err').textContent = bad[0]; return; }
  const b = $('#save'); b.disabled = true; p.id ||= Store.newId('p');
  const ok = await tryDo(() => putPlan(o => { const i = o.items.findIndex(x => x.id === p.id); i < 0 ? o.items.push(p) : o.items[i] = p; }), '저장했어요.');
  if (S.form !== F) return;
  if (ok) { shut(); if (view() !== 'plan') location.hash = 'plan'; } else b.disabled = false;
}
function cleanPlan(p) {
  if (!p || typeof p !== 'object') return null;
  const cash = (Array.isArray(p.cash) ? p.cash : []).map(c => ({ owner: T(c?.owner), amount: N(c?.amount), asOf: DT(c?.asOf) || L.today() })).filter(c => c.amount != null);
  const items = (Array.isArray(p.items) ? p.items : []).filter(x => okId(x?.id) && T(x.name)).map(x => ({ id: x.id, ...Object.fromEntries([...['stockId', 'name', 'owner', 'broker'].map(k => [k, T(x[k])]), ...['date', 'refund'].map(k => [k, DT(x[k])]), ...['qty', 'rate', 'offer', 'fee', 'alloc'].map(k => [k, N(x[k])])]), day: x.day === 'first' ? 'first' : 'last' }));
  return cash.length || items.length ? { cash, items } : null;
}

/* ---------- 계좌 설정 ---------- */
/* settings.accounts = { multi, names }. multi가 false면 계좌 하나만 쓰는 사람이라 이름(names[0])을 화면에 보이지 않는다.
   기록과 계획은 계좌를 이름(owner)으로 가리킨다. 아직 정하지 않은 사람은 기록에 나온 이름이 둘 이상이면 그 이름들을 쓴다. */
const acc = () => L.accountsOf(S.set.accounts, owners()), one = () => { const a = acc(); return !a.multi && !a.ask; };
/* 계좌 이름을 감춰도 되는지. 하나만 쓴다고 했어도 지난 기록에 다른 이름이 있으면 보여 준다. */
let was = {};
const solo = () => {
  if (S.demo || S.set.accounts?.multi !== false) return false;
  /* 목록의 줄마다 부르므로, 기록과 설정이 그대로면 앞서 센 답을 쓴다. */
  if (was.recs !== S.recs || was.set !== S.set) was = { recs: S.recs, set: S.set, yes: one() && owners().every(n => n === acc().names[0]) };
  return was.yes;
};
const askAcc = () => S.setOk && S.recOk && acc().ask, autoOwner = () => { const a = acc(); return !a.ask && a.names.length === 1 ? a.names[0] : ''; };
function ownerFld(d) {
  const a = acc();
  if (a.ask) return fld(['owner', '계좌 (나, 배우자 등)', 'text', 'w'], d);
  if (!a.multi && (!d.owner || d.owner === a.names[0])) return '';
  const l = [...new Set([...a.names, ...(d.owner ? [d.owner] : [])])];
  return `<div class="w ownf"><label>계좌<select id="f-owner" data-k="owner"><option value="">계좌를 골라 주세요</option>${l.map(n => `<option${n === d.owner ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label><button type="button" class="btn" data-a="accts">계좌 설정</button></div>`;
}
function accBox() {
  if (S.demo || !S.setOk) return '';
  const a = acc();
  return `<section id="accounts" aria-label="계좌 설정"><p>${a.ask ? '가족 계좌도 쓰시나요?' : a.multi ? `<b>계좌 ${a.names.length}개</b> ${a.names.map(esc).join(', ')}` : '계좌 하나만 써요'}</p><button class="btn" data-a="accts">계좌 설정</button><button class="btn" data-a="backup" data-v="all">백업</button></section>`;
}
/* A: 설정 창의 상태. rows의 was는 고치기 전 이름, next는 저장한 뒤 이어 할 일, back은 잠시 접어 둔 입력창. */
let A = null;
function openAcc(next) {
  const a = acc(), back = S.form, used = owners();
  const rows = (a.ask ? used : a.names).map(n => ({ was: n, name: n })); while (rows.length < 2) rows.push({ was: '', name: '' });
  S.form = null; A = { next, back, rows, multi: a.ask ? null : a.multi, main: a.multi || a.ask ? used[0] : a.names[0] }; drawAcc(); dlg.scrollTop = 0;
}
function drawAcc() {
  const used = owners(), cnt = n => S.recs.filter(r => r.owner === n).length, n = A.rows.length, gone = used.filter(x => !A.rows.some(r => r.was === x || r.name.trim() === x));
  const pick = (v, t, s) => `<label><input type="radio" name="multi" id="acc-${v}" value="${v}"${A.multi === !!v ? ' checked' : ''}><span>${t}<small>${s}</small></span></label>`;
  const many = () => `<label class="w">계좌가 몇 개인가요?<select id="acc-n">${Array.from({ length: Math.max(20, n) - 1 }, (_, i) => i + 2).map(i => `<option value="${i}"${i === n ? ' selected' : ''}>${i}개</option>`).join('')}</select></label>
    <div class="w accs"><h3>닉네임 정하기</h3>${A.rows.map((r, i) => `<div><label>계좌 ${i + 1}${r.was && cnt(r.was) ? ` <small class="soft">기록 ${cnt(r.was)}건</small>` : ''}<input id="acc-r${i}" data-n="${i}" maxlength="20" autocomplete="off" placeholder="${['예: 나', '예: 배우자', '예: 첫째', '예: 둘째', '예: 엄마', '예: 아빠'][i] || '닉네임'}" value="${esc(r.name)}"></label>${n > 2 ? `<button type="button" class="btn" data-a="accdel" data-v="${i}" aria-label="계좌 ${i + 1} 빼기">빼기</button>` : ''}</div>`).join('')}</div>
    <p class="soft w">${A.rows.some(r => cnt(r.was)) || gone.length ? '닉네임을 고치면 지난 기록과 계획에도 새 이름으로 나와요. 계좌를 빼도 지난 기록은 지워지지 않아요.' : '비워 두면 계좌 1, 계좌 2처럼 적혀요.'}</p>
    ${gone.length ? `<div class="w gone"><b>지난 기록에만 있는 계좌</b>${gone.map(x => `<p><span>${esc(x)}</span><button type="button" class="btn" data-a="accadd" data-v="${esc(x)}">다시 넣기</button></p>`).join('')}</div>` : ''}`;
  const single = () => used.length > 1 ? `<label class="w">앞으로 쓸 계좌<select id="acc-main">${used.map(x => `<option${x === A.main ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label><p class="soft w">지난 기록의 계좌 이름은 그대로 남아요.</p>` : '<p class="soft w">기록할 때 계좌를 고르지 않아도 돼요.</p>';
  dlg.innerHTML = `<h2>계좌 설정</h2><form class="f" id="accform" novalidate>${A.next ? '<p class="w">처음 한 번만 정하면 돼요. 나중에 투자기록 위쪽에서 바꿀 수 있어요.</p>' : ''}
    <div class="way acw w" role="radiogroup" aria-label="여러 계좌를 쓰는지">${pick(0, '계좌 하나만 써요', '내 이름으로만 청약해요.')}${pick(1, '여러 계좌를 써요', '가족 계좌로도 청약해요.')}</div>
    <p class="soft w">한 사람을 계좌 하나로 세요. 증권사는 기록할 때 따로 적어요.</p>${A.multi == null ? '' : A.multi ? many() : single()}
    <p class="err w" id="err" role="alert"></p><div class="bar w" style="margin:0"><button class="btn go" id="save">${A.next ? '저장하고 계속' : '저장'}</button><button type="button" class="btn" data-a="cancel">취소</button></div></form>`;
  if (!dlg.open) dlg.showModal();
}
function changeAcc(t) {
  if (t.name === 'multi') { A.multi = t.value === '1'; drawAcc(); $('#acc-' + t.value).focus(); }
  if (t.id === 'acc-main') A.main = t.value;
  if (t.id === 'acc-n') {
    const n = +t.value, r = A.rows;
    while (r.length < n) r.push({ was: '', name: '' });
    /* 줄일 때는 빈 칸부터, 그다음은 뒤에서부터 뺀다. */
    while (r.length > n) { const i = r.findLastIndex(x => !x.was && !x.name.trim()); r.splice(i < 0 ? r.length - 1 : i, 1); }
    drawAcc(); $('#acc-n').focus();
  }
}
/* 설정 창을 닫고, 기록을 적던 중이었으면 그 입력창으로 돌아간다. */
function backAcc() { const F = A.back; A = null; if (F) { S.form = F; drawForm(); } else shut(); }
async function saveAcc() {
  const X = A, used = owners(), say = m => { $('#err').textContent = m; $('#err').scrollIntoView({ block: 'nearest' }); };
  if (X.multi == null) return say('둘 중 하나를 골라 주세요.');
  const res = X.multi ? L.namesOf(X.rows, X.moved ? [] : used) : { names: [used.length > 1 ? X.main : used[0] || X.rows[0].name.trim() || '내 계좌'], map: new Map() };
  if (res.bad) return say(res.bad);
  const { names, map } = res, to = o => map.get(o) ?? o, move = x => ({ ...x, owner: to(x.owner) || (X.multi ? '' : names[0]) }), diff = l => l.filter(x => (x.owner || '') !== move(x).owner);
  const b = $('#save'); b.disabled = true;
  const ok = await tryDo(async () => {
    if (!S.setOk) throw new Error('settings not loaded');
    const p = P(), set = { ...S.set, accounts: { multi: X.multi, names } };
    if (S.set.plan) set.plan = { ...S.set.plan, cash: p.cash.map(move), items: p.items.map(move) };
    /* 도중에 끊겨 다시 저장할 때는 이미 옮긴 이름을 겹친 이름으로 보지 않는다. */
    X.moved = true; await Store.saveRecs(diff(S.recs).map(move)); await Store.saveSettings(set);
  }, X.next ? '' : '계좌를 저장했어요.');
  if (A !== X) return;
  if (!ok) { b.disabled = false; return; }
  if (S.owner) { S.owner = to(S.owner); render(); }
  if (X.back) { const d = X.back.d; d.owner = to(d.owner); if (X.back.isNew && !names.includes(d.owner)) d.owner = autoOwner(); }
  A = null;
  if (X.next) X.next(); else if (X.back) { S.form = X.back; drawForm(); $('#f-owner')?.focus(); } else shut();
}

/* ---------- 백업 ---------- */
function table() {
  return csvRows().map(r => r.map(v => String(v ?? '').replace(/[\t\n]/g, ' ')).join('\t')).join('\n');
}
async function download(filename, text, type) {
  if (Store.local) {
    /* 아이폰 홈 화면 앱에서는 내려받기 대신 공유 창으로 '파일에 저장'한다. */
    const file = new File([text], filename, { type });
    if (APP.ios && APP.on && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name !== 'AbortError') toast('파일을 저장하지 못했어요.'); } return false; }
    const doubt = APP.inside && (APP.ios || APP.android); if (doubt) toast(`${APP.inside} 안에서는 파일이 저장되지 않을 수 있어요. ${APP.ios ? 'Safari' : 'Chrome'}에서 열어 주세요.`);
    const a = document.createElement('a'), u = URL.createObjectURL(new Blob([text], { type }));
    a.href = u; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); return !doubt;
  }
  const d = globalThis.claude?.use && await claude.use('downloads').catch(() => null);
  if (!d) return toast('이 화면에서는 파일을 받을 수 없어요. claude.ai에서 페이지를 열어 주세요.');
  try { await d.save({ filename, data: new Blob([text], { type }) }); return true; } catch (e) { console.error(e); toast('파일을 받지 못했어요.'); }
}
const cell = v => { v = String(v ?? ''); if (/^[=+\-@]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
function csvRows() {
  const out = [['종목', '계좌', '증권사', '상태', '청약 마감일', '환불일', '상장일', '공모가', '청약 수량', '증거금', '배정 수량', '청약 수수료', '대출 원금', '대출 이자율(%)', '대출 일수', '대출비용', '매도일', '매도 시간', '매도가', '매도 수량', '세금·수수료', '매도 손익', '기록 순수익', '메모']];
  for (const { r, c } of recs()) (r.sells?.length ? r.sells : [null]).forEach((x, i) => out.push([r.name, r.owner, r.broker, c.status, r.subEnd, r.refund, r.listing, r.offer, r.qty, c.deposit, r.alloc, r.subFee, r.loan, r.loanRate, r.loanDays, c.loan || '', x?.date, x?.time, x?.price, x?.qty, x && c.rows[i].cost, x && c.rows[i].net, i || !c.events.length ? '' : c.net, r.note]));
  return out;
}
const csv = () => '\ufeff' + csvRows().map(r => r.map(cell).join(',')).join('\r\n');
const okId = id => typeof id === 'string' && /^[\w-]{1,80}$/.test(id);
const N = v => typeof v === 'number' && isFinite(v) && v >= 0 ? v : null, T = v => typeof v === 'string' ? v.slice(0, 500) : '', DT = v => L.isDate(v) ? v : '';
function cleanRec(r) {
  if (!r || !okId(r.id) || !T(r.name)) return null;
  const o = { id: r.id, seq: N(r.seq) || 0, created: DT(r.created) || L.today() };
  for (const k of ['stockId', 'name', 'owner', 'broker', 'note']) o[k] = T(r[k]);
  for (const k of ['subEnd', 'refund', 'listing']) o[k] = DT(r[k]);
  for (const k of ['offer', 'qty', 'deposit', 'alloc', 'subFee', 'tax', 'fee']) o[k] = N(r[k]);
  for (const k of LOAN) if (N(r[k]) != null) o[k] = r[k];
  o.sells = (Array.isArray(r.sells) ? r.sells : []).map(x => ({ date: DT(x?.date), price: N(x?.price), qty: N(x?.qty), cost: N(x?.cost), ...(/^([01]\d|2[0-3]):[0-5]\d$/.test(x?.time) && { time: x.time }), ...(N(x?.cost) != null && N(x?.taxAmt) != null && x.taxAmt <= x.cost && { taxAmt: x.taxAmt }) })).filter(x => x.date && x.price && x.qty);
  return o;
}
function cleanStock(s) {
  if (!s || !okId(s.id) || !T(s.name)) return null;
  const o = { id: s.id, seq: N(s.seq) || 0, updated: DT(s.updated) || L.today() };
  if (/^https:\/\/dart\.fss\.or\.kr\//.test(s.url || '')) o.url = s.url;
  for (const k of ['check', 'demand', 'result']) if (s[k] && typeof s[k] === 'object') o[k] = s[k];
  if (s.lockPartial === true) o.lockPartial = true;
  if (Array.isArray(s.lockups)) o.lockups = s.lockups.map(u => ({ date: DT(u?.date), after: T(u?.after), ...(N(u?.inst) != null ? { inst: u.inst } : {}), qty: N(u?.qty), pct: N(u?.pct) }));
  STOCK.forEach(([k, , t]) => o[k] = t === 'check' ? !!s[k] : t === 'num' ? N(s[k]) : t === 'date' ? DT(s[k]) : T(s[k])); o.post = postUrl(o.post) || ''; return o;
}
/* 브라우저는 저장이 끝났는지 알려 주지 않으므로, 어디에서 확인하는지까지 적는다. 아이폰 홈 화면 앱은 고른 곳에 저장된다. */
const GOT = what => APP.ios && APP.on ? `${what}을 내보냈어요. 고른 곳에 있는지 확인해 주세요.` : `${what}을 내려받았어요. 다운로드 폴더에서 확인해 주세요.`;
/* 불러오기 결과는 짧은 알림 대신 닫을 때까지 남는 창으로 보여 준다. 파일을 고르고 돌아오는 사이에 알림을 놓치기 쉽다. */
const said = (ok, title, body, act = '') => { openHTML(`<div class="how rst${ok ? ' ok' : ''}" role="${ok ? 'status' : 'alert'}"><h2 class="big">${title}</h2>${body}</div><div class="bar" style="margin:18px 0 0">${act}<span class="sp"></span><button class="btn${ok ? ' go' : ''}" id="rstx" data-a="close">${ok ? '확인' : '닫기'}</button></div>`); $('#rstx').focus(); return ok; };
const AGAIN = '<button class="btn go" data-a="pick">다른 파일 고르기</button>', SAFE = () => S.recs.length ? '<p>지금 있는 기록은 그대로예요.</p>' : '';
/* 되살린 기록 수를 새것, 바뀐 것, 같은 것으로 나눈다. 같은 id의 기록은 파일의 내용으로 바뀐다. */
function tallyRecs(rs, now) {
  const old = new Map(now.map(r => [r.id, JSON.stringify(cleanRec(r))])), ids = new Map(rs.map(r => [r.id, r])), t = { add: 0, mod: 0, same: 0 };
  for (const [id, r] of ids) t[!old.has(id) ? 'add' : old.get(id) === JSON.stringify(r) ? 'same' : 'mod']++;
  return { ...t, n: ids.size, all: old.size + t.add };
}
/* bad가 있으면(붙여 넣기) 잘못된 내용을 창을 바꾸지 않고 그 자리에서 알린다. */
async function restore(file, bad) {
  const no = (title, body) => bad ? (bad(), false) : said(false, title, body + SAFE(), AGAIN);
  if (!S.recOk || !S.setOk) { toast('기록을 불러오는 중이에요. 잠시 뒤 다시 해 주세요.'); return false; }
  let j; try { j = JSON.parse((await file.text()).replace(/^\ufeff/, '')); } catch { return no('불러오지 못했어요', `<p>${file.name ? `<b>${esc(file.name)}</b> 파일은` : '고른 파일은'} 백업 파일이 아니거나 내용이 깨졌어요.</p><p>이름이 <b>공모주메이커_백업_날짜.json</b>인 파일을 골라 주세요. 엑셀용 파일(.csv)은 다시 불러올 수 없어요.</p>`); }
  if (j?.app !== 'gongmoju' || !Array.isArray(j.records)) return no('불러오지 못했어요', '<p>이 사이트에서 받은 백업 파일이 아니에요.</p><p>이름이 <b>공모주메이커_백업_날짜.json</b>인 파일을 골라 주세요.</p>');
  const rs = j.records.map(cleanRec).filter(Boolean), lost = j.records.length - rs.length, ss = $('#withs')?.checked && Array.isArray(j.stocks) ? j.stocks.map(cleanStock).filter(Boolean) : [];
  const pl = cleanPlan(j.settings?.plan), names = l => [...new Set(l.map(x => x.owner).filter(Boolean))], plans = pl ? pl.items.length : 0, cash = pl ? pl.cash.length : 0;
  const ac = L.mergeAccounts(L.cleanAccounts(S.set.accounts), L.cleanAccounts(j.settings?.accounts), owners(), names([...rs, ...(pl?.cash || []), ...(pl?.items || [])]));
  if (ac && !ac.multi) for (const r of rs) r.owner ||= ac.names[0];
  const t = tallyRecs(rs, S.recs);
  try {
    const set = { ...S.set }, p = P(); if (ac) set.accounts = ac; else delete set.accounts;
    if (pl) set.plan = { cash: [...p.cash.filter(c => !pl.cash.some(x => x.owner === c.owner)), ...pl.cash], items: [...p.items.filter(c => !pl.items.some(x => x.id === c.id)), ...pl.items] };
    await Store.saveRecs(rs); for (const s of ss) await Store.saveStock(s);
    if (pl || JSON.stringify(set.accounts) !== JSON.stringify(S.set.accounts)) await Store.saveSettings(set);
  } catch (e) { console.error(e); return said(false, '불러오기를 마치지 못했어요', '<p>이 기기에 저장하는 중에 멈췄어요. 원래 있던 기록은 지워지지 않았어요.</p><p>잠시 뒤 같은 파일로 한 번 더 불러와 주세요. 여러 번 불러와도 기록이 두 번 들어가지 않아요.</p>', AGAIN); }
  const warn = lost ? `<p>읽을 수 없는 기록 ${won(lost)}건은 빼고 불러왔어요.</p>` : '';
  if (!rs.length && !plans && !cash && !ss.length) return said(false, '불러올 기록이 없어요', `<p>백업 파일은 맞지만 안에 기록이 들어 있지 않아요.</p>${warn}${SAFE()}`, AGAIN);
  const li = (n, a, u = '건') => n ? `<li><span>${a}</span><b>${won(n)}${u}</b></li>` : '';
  return said(true, '<span aria-hidden="true">✅</span> 불러오기 완료!', `${t.n ? `<p>기록 <b>${won(t.n)}건</b>을 불러왔어요.${t.same === t.n ? ' 모두 이미 있던 기록과 같아서 달라진 것은 없어요.' : ''}</p>` : ''}
    <ul class="rsl">${t.same === t.n ? '' : li(t.add, '새로 더한 기록') + li(t.mod, '파일 내용으로 바꾼 기록') + li(t.same, '이미 있던 기록')}${li(plans, '청약 계획')}${li(cash, '계좌별 준비 금액')}${li(ss.length, '공모주 일정', '종목')}${t.all === t.add ? '' : li(t.all, '지금 투자기록 모두')}</ul>${warn}`, view() === 'ledger' ? '' : '<button class="btn" data-a="seerec">투자기록 보기</button>');
}

/* ---------- 동작 ---------- */
let IMG = null;
const ACT = {
  mon(v) { if (v === '0') S.month = L.today().slice(0, 7); else { const [y, m] = S.month.split('-').map(Number); S.month = L.ymd(new Date(y, m - 1 + +v, 1)).slice(0, 7); } render(); },
  months(v) { showMonths(v); }, month(v) { S.month = v; shut(); render(); },
  goto(v) { if (!S.kinds.includes(v)) setKinds([...S.kinds, v]); S.month = (L.upcoming(S.stocks, L.today())[v].first[0]?.[v === 'sub' ? 'subStart' : 'listing'] || L.today()).slice(0, 7); location.hash = 'calendar'; },
  tour() { ACT.demo(); location.hash = 'ledger'; },
  kind(v) { setKinds(S.kinds.includes(v) ? S.kinds.filter(k => k !== v) : [...S.kinds, v]); render(); },
  extra(v) { showExtra(v); },
  kinds0() { setKinds([...BASE]); render(); $('#kind-sub')?.focus(); },
  retyear(v) { S.ret.year = v; S.ret.all = false; render(); },
  retopen(v) { S.ret.open = !!v; S.ret.all = false; render(); (v ? $('#each') : $('#retopen-1'))?.scrollIntoView({ block: v ? 'start' : 'center' }); (v ? $('#retopen-0') : $('#retopen-1'))?.focus({ preventScroll: true }); },
  retkind(v) { S.ret.spac = !!v; S.ret.all = false; render(); },
  retold(v) { S.ret.old = !!v; render(); },
  retall() { S.ret.all = true; render(); },
  retqty(v) { S.ret.one = !!v; render(); },
  demo() { S.demo = sample(); S.ly = S.owner = S.broker = S.q = ''; render(); scrollTo(0, 0); },
  nodemo() { S.demo = null; S.ly = S.owner = S.broker = S.q = ''; render(); },
  pick() { FILE.click(); }, seerec() { shut(); location.hash = 'ledger'; },
  tobackup() { S.form?.dirty ? cancel() : ACT.backup('all'); },
  async copy() { try { await navigator.clipboard.writeText(table()); toast('복사했어요. 엑셀에 붙여 넣으면 돼요.'); } catch { toast('복사하지 못했어요. 엑셀용 파일로 받아 주세요.'); } },
  stock: showStock, day: showDay, close: shut, cancel,
  newstock(v) { const e = v ? L.nextBiz(v, 1, isHol) : ''; openForm('stock', { subStart: v || '', subEnd: e }, true); },
  editstock(v) { const s = stock(v); s && openForm('stock', s); },
  newrec(v) { if (S.demo) ACT.nodemo(); if (advise('newrec', v)) return; if (askAcc()) return openAcc(() => ACT.newrec(v)); const s = stock(v); openForm('rec', s ? { stockId: s.id, offer: s.price, broker: L.brokers(s).length === 1 ? L.brokers(s)[0] : '' } : {}, true); },
  rec(v) { if (S.demo) return toast('예시 기록이에요. 내 기록은 위의 기록 추가 버튼으로 적어 주세요.'); const r = S.recs.find(r => r.id === v); r && openForm('rec', r); },
  /* 보유 중 화면에서 바로 매도를 적는다. 남은 수량은 미리 채우되, 다른 칸이 비어 있으면 저장하지 않는다. */
  sold(v) { ACT.rec(v); const d = S.form?.d; if (!d) return; if (untouched(d, d.sells.at(-1), d.sells.length - 1)) { d.sells.at(-1).qty = d.sells.at(-1).auto = d.alloc; drawForm(); } else ACT.addsell(); S.form.dirty = false; $('.s-sell')?.scrollIntoView({ block: 'start' }); $(`#f-s${d.sells.length - 1}-date`)?.focus({ preventScroll: true }); },
  accts() { if (S.demo) return toast('예시를 닫은 뒤 정해 주세요.'); openAcc(); },
  accdel(v) { A.rows.splice(+v, 1); drawAcc(); $('#acc-n').focus(); },
  accadd(v) { const i = A.rows.findIndex(x => !x.was && !x.name.trim()), o = { was: v, name: v }; i < 0 ? A.rows.push(o) : A.rows[i] = o; drawAcc(); $('#acc-n').focus(); },
  copyrec(v) { const r = S.recs.find(r => r.id === v); if (!r) return; openForm('rec', { ...r, id: null, owner: '', alloc: null, sells: [] }, true); toast('계좌를 고르고 저장해 주세요.'); },
  newplan(v) { if (advise('newplan', v)) return; if (askAcc()) return openAcc(() => ACT.newplan(v)); const s = stock(v); openForm('plan', s ? { stockId: s.id, broker: L.brokers(s).length === 1 ? L.brokers(s)[0] : '' } : {}, true); },
  editplan(v) { const p = P().items.find(x => x.id === v); p && openForm('plan', p); },
  copyplan(v) { const p = P().items.find(x => x.id === v); if (!p) return; openForm('plan', { ...p, id: null, owner: '' }, true); toast('계좌를 고르고 저장해 주세요.'); },
  toledger(v) { const it = P().items.find(x => x.id === v); if (!it) return; const s = find(it), x = L.planItem(it, s); openForm('rec', { stockId: s?.id || '', name: x.name, subEnd: s ? lastDay(s) : x.date, refund: x.refund, offer: x.est ? null : x.offer, owner: x.owner, broker: x.broker, qty: x.qty, deposit: x.deposit, subFee: x.fee }, true); S.form.plan = v; toast('내용을 확인하고 저장하면 계획에서 투자기록으로 옮겨져요.'); },
  async image() {
    const [y, m] = S.month.split('-').map(Number), name = `공모주달력_${S.month}.png`;
    openHTML('<p class="soft">이미지를 만드는 중이에요.</p>');
    try {
      const c = await Picture.draw(S.month, S.stocks, isHol, 'By 자산메이커 (https://blog.naver.com/raphaelmom_22)', `출처: 자산메이커 픽맘 · ${SITE}  https://pickmom.github.io/ipo/`, S.kinds.includes('rights') ? S.extra : []), url = c.toDataURL('image/png');
      IMG = { name, blob: await new Promise(r => c.toBlob(r, 'image/png')) };
      if (!dlg.open) return;
      openHTML(`<h2>${y}년 ${m}월 달력 이미지</h2><img class="shot" src="${url}" alt="${y}년 ${m}월 공모주 달력"><p class="soft">${['sub', 'refund', 'list', 'put'].every(k => S.kinds.includes(k)) ? '' : '이미지에는 꺼 둔 일정까지 청약, 환불, 상장, 환매가 모두 들어가요. '}내 기록은 들어가지 않아요. 휴대폰에서는 이미지를 길게 눌러 저장할 수도 있어요.</p><div class="bar" style="margin:0"><button class="btn go" data-a="saveimg">이미지 받기</button><button class="btn" data-a="copyimg">이미지 복사</button><span class="sp"></span><button class="btn" data-a="close">닫기</button></div>`);
    } catch (e) { console.error(e); shut(); toast('이미지를 만들지 못했어요. 잠시 뒤 다시 시도해 주세요.'); }
  },
  saveimg() { IMG && download(IMG.name, IMG.blob, 'image/png'); },
  async copyimg() { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': IMG.blob })]); toast('복사했어요. 블로그 글에 붙여 넣으면 돼요.'); } catch { toast('복사하지 못했어요. 이미지 받기로 저장해 주세요.'); } },
  addsell() { const d = S.form.d, left = (num(d.alloc) || 0) - d.sells.reduce((a, x) => a + (num(x.qty) || 0), 0); const q = d.sells.some(x => x.qty) && left > 0 ? won(left) : ''; d.sells.push({ ...newSell(), qty: q, auto: q }); S.form.dirty = true; drawForm(); $(`#f-s${d.sells.length - 1}-date`).focus(); },
  delsell(v) { const l = S.form.d.sells; l.splice(+v, 1); if (!l.length) l.push(newSell()); S.form.dirty = true; drawForm(); },
  async del() {
    const F = S.form;
    if (F.kind === 'plan') { const it = P().items.find(x => x.id === F.id); if (await tryDo(() => putPlan(p => { p.items = p.items.filter(x => x.id !== F.id); }), '계획을 지웠어요.', () => it && tryDo(() => putPlan(p => { p.items.push(it); }), '되돌렸어요.'))) shut(); return; }
    const st = F.kind === 'stock', o = st ? stock(F.id) : S.recs.find(r => r.id === F.id); if (!o) return shut();
    if (await tryDo(() => st ? Store.delStock(o.id) : Store.delRec(o.id), `${o.name} ${st ? '일정을' : '기록을'} 지웠어요.`, () => tryDo(() => st ? Store.saveStock(o) : Store.saveRec(o), '되돌렸어요.'))) shut();
  },
  async hol(v) { if (await tryDo(() => Store.saveHolidays({ ...S.hol, [v]: !isHol(v) }), '바꿨어요.')) shut(); },
  async json() { if (S.demo) return toast('예시를 닫은 뒤 받아 주세요.'); if (await download(`공모주메이커_백업_${L.today()}.json`, JSON.stringify({ app: 'gongmoju', v: 1, saved: L.today(), records: S.recs, stocks: S.stocks, settings: S.set }, null, 1), 'application/json')) toast(GOT('백업 파일'), null, 7000); },
  sched() { download('schedule.json', JSON.stringify({ saved: L.today(), stocks: S.stocks.map(cleanStock).filter(Boolean), holidays: S.hol }, null, 1), 'application/json'); },
  async csv() { if (S.demo) return toast('예시를 닫은 뒤 받아 주세요.'); if (await download(`공모주메이커_투자기록_${L.today()}.csv`, csv(), 'text/csv')) toast(GOT('엑셀용 파일'), null, 7000); }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) ACT[b.dataset.a](b.dataset.v); });
dlg.addEventListener('cancel', e => { e.preventDefault(); cancel(); });
document.addEventListener('submit', async e => {
  e.preventDefault();
  if (e.target.id === 'form') return save();
  if (e.target.id === 'accform') return saveAcc();
  if (e.target.matches('.cash')) {
    const v = num(e.target.querySelector('input').value), owner = e.target.dataset.o; if (Number.isNaN(v)) return toast('금액은 숫자로 적어 주세요.');
    document.activeElement?.blur();
    return tryDo(() => putPlan(p => { p.cash = p.cash.filter(c => c.owner !== owner); if (v != null) p.cash.push({ owner, amount: v, asOf: L.today() }); }), v == null ? '금액을 지웠어요.' : '저장했어요.');
  }
  const tax = num($('#r-tax').value), fee = num($('#r-fee').value);
  if (!(tax >= 0 && tax < 100 && fee >= 0 && fee < 100) || tax == null || fee == null) return toast('세율은 숫자로 적어 주세요.');
  tryDo(() => Store.saveSettings({ ...S.set, tax, fee }), '저장했어요.');
});
dlg.addEventListener('input', e => {
  if (e.target.id === 'f-find' && S.form) {
    const F = S.form, q = e.target.value, l = pickable(F.d.stockId), hit = found(l, q);
    $('#f-stockId').innerHTML = pick(l, F.d.stockId, q);
    /* 두 글자 이상 적어 한 종목만 남으면 바로 고른다. 글자를 더 적어 달라지면 고른 것을 물린다. */
    if (F.kind === 'rec') {
      const one = q.trim().length > 1 && hit.length === 1 ? hit[0].id : '';
      if (one && one !== F.d.stockId) { choose(one); F.auto = one; } else if (F.auto && F.auto === F.d.stockId && !hit.some(s => s.id === F.auto)) { choose(''); F.auto = ''; $('#f-stockId').innerHTML = pick(l, '', q); }
    }
    return;
  }
  if (A && e.target.dataset.n) { A.rows[e.target.dataset.n].name = e.target.value; $('#err').textContent = ''; return; }
  const F = S.form, t = e.target, k = t.dataset.k; if (!F || !k) return;
  (t.dataset.s ? F.d.sells[t.dataset.s] : F.d)[k] = t.type === 'checkbox' ? t.checked : t.value; F.dirty = true; $('#err').textContent = ''; sumUp();
});
dlg.addEventListener('change', e => {
  if (A) return changeAcc(e.target);
  const F = S.form, t = e.target, k = t.dataset.k; if (!F || !k) return;
  if (t.dataset.t === 'num') { const n = num(t.value); if (n != null && !Number.isNaN(n)) { t.value = won(n); (t.dataset.s ? F.d.sells[t.dataset.s] : F.d)[k] = t.value; } }
  if (k === 'feeMode') { drawForm(); $('#f-fee-' + t.value).focus(); }
  if (k === 'stockId' && F.kind === 'rec') { F.auto = ''; choose(t.value); }
  else if (k === 'stockId') { const s = stock(t.value); if (s) { const b = L.brokers(s); F.d.broker = b.length === 1 ? b[0] : ''; } drawForm(); $('#f-stockId').focus(); }
  if (F.kind === 'stock' && k === 'subStart' && L.isDate(t.value) && !F.d.subEnd) $('#f-subEnd').value = F.d.subEnd = L.nextBiz(t.value, 1, isHol);
});
main.addEventListener('input', e => { if (e.target.id === 'q') { S.q = e.target.value; if (!e.isComposing) render(); } });
main.addEventListener('compositionend', e => { if (e.target.id === 'q') { S.q = e.target.value; render(); } });
main.addEventListener('change', e => { const t = e.target; if (['ly', 'owner', 'broker'].includes(t.id)) { S[t.id] = t.value; render(); } if (t.id === 'sy' || t.id === 'sm') { const m = $('#sm')?.value; location.hash = statTo(t.id === 'sm' ? t.value || $('#sy').value : t.value !== 'all' && m ? t.value + m.slice(4) : t.value); } if (t.id === 'retsort') { S.ret.sort = t.value === 'new' ? 'new' : +t.value; S.ret.all = false; render(); } if (t.id === 'mine') { S.mine = t.checked; render(); } });
/* 파일을 고르는 동안 화면을 다시 그려도 고른 파일을 놓치지 않도록, 고르는 칸은 본문 밖에 하나만 둔다. */
const FILE = Object.assign(document.createElement('input'), { type: 'file', id: 'file', accept: '.json,application/json', hidden: true });
document.body.append(FILE); FILE.addEventListener('change', () => { const f = FILE.files[0]; if (f) restore(f).finally(() => { FILE.value = ''; }); });
addEventListener('recent', () => { if (location.hash === '#holding') render(); });
/* 백업하러 가기 링크(#backup): 투자기록을 열고 백업 창을 띄운다. 기록을 다 읽은 뒤에 연다. */
const toBackup = () => { if (location.hash !== '#backup' || !S.recOk || !S.setOk) return; history.replaceState(null, '', '#ledger'); ACT.backup('all'); };
addEventListener('hashchange', () => { render(); scrollTo(0, 0); toBackup(); });

/* ---------- 홈 화면 앱 (공개 사이트에서만) ---------- */
const APP = {
  on: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
  ios: /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
  android: /Android/.test(navigator.userAgent), ask: null, born: Date.now(),
  /* 카카오톡, 네이버처럼 다른 앱 안에서 열린 화면. 여기서는 설치도 파일 저장도 되지 않는다. */
  inside: (u => /KAKAOTALK/i.test(u) ? '카카오톡' : /NAVER\(inapp/i.test(u) ? '네이버 앱' : /Instagram|FBAN|FBAV|FB_IAB|\bLine\/|DaumApps|DaumCafe|\bBAND\/|; wv\)/i.test(u) ? '다른 앱' : '')(navigator.userAgent)
};
const seen = v => { try { return v ? localStorage.setItem('gongmoju.install', v) : localStorage.getItem('gongmoju.install'); } catch { return '1'; } };
const MOB = () => APP.ios || APP.android;
/* 설치 안내(https://pickmom.github.io/ipo/#install)를 여는 QR. 한 줄이 16진수 하나. 주소를 바꾸면 새로 만들어야 한다. */
const INSTQR = '1fdf457f 10465c41 175ffd5d 1741cc5d 1747445d 10594141 1fd5557f 41500 1467e225 dbd3b63 18f5e30d 9092498 743e561 885bb63 186e3301 218b5c0 10d69261 8a73b67 1aedee19 5914490 1b48d1fa 16f51d 1fd82d51 1048a311 174cb3f9 1744ab1d 17512193 1046b5c8 1fd395b1'.split(' ').map(h => parseInt(h, 16));
const instQr = () => { const n = INSTQR.length, d = INSTQR.map((r, y) => Array.from({ length: n }, (_, x) => r >> (n - 1 - x) & 1 ? `M${x} ${y}h1v1h-1z` : '').join('')).join(''); return `<svg viewBox="-3 -3 ${n + 6} ${n + 6}" role="img" aria-label="휴대폰 설치 안내 QR 코드" shape-rendering="crispEdges"><path fill="#fff" d="M-3-3h${n + 6}v${n + 6}h-${n + 6}z"/><path fill="#000" d="${d}"/></svg>`; };
ACT.install = async () => {
  if (APP.ask && MOB()) { const p = APP.ask; APP.ask = null; p.prompt(); if ((await p.userChoice).outcome === 'accepted') ACT.noinstall(); return; }
  if (APP.inside && (APP.ios || APP.android)) return leave('설치할 수 없어요.');
  const ios = `<section><h2>아이폰</h2><ol><li><b>Safari</b>에서 이 사이트를 열어요. 네이버나 카카오톡 안에서 열렸다면 주소를 복사해 Safari에 붙여 넣어요.</li><li><b>공유</b>를 눌러요. 아이폰마다 자리가 달라요.<ul><li>주소창 왼쪽에 줄 세 개가 있으면 그것을 누르고 <b>공유</b> (최신 iOS 27)</li><li>주소창 옆에 점 세 개가 있으면 그것을 누르고 <b>공유</b></li><li>네모에 위쪽 화살표가 보이면 바로 누르기</li></ul></li><li>목록을 내려 <b>홈 화면에 추가</b>를 눌러요. 안 보이면 <b>더 보기</b>를 먼저 눌러 보세요. 끝까지 없으면 맨 아래 <b>동작 편집</b>에서 넣을 수 있어요.</li><li><b>웹 앱으로 열기</b>가 보이면 켜고 <b>추가</b>를 눌러요.</li><li>홈 화면에 생긴 아이콘으로 열어 기록을 적어요.</li></ol><p class="sum">아이폰은 Safari와 홈 화면 앱의 기록을 <b>따로 저장</b>해요. 그래서 먼저 설치하고, 기록은 설치한 앱에서 적어 주세요. Safari에 쓴 기록이 있다면 투자기록 위쪽 "백업"에서 백업 파일을 받은 뒤, 홈 화면 앱에서 "백업 불러오기"로 옮겨 주세요.</p></section>`;
  const and = `<section><h2>안드로이드</h2><ol><li><b>Chrome</b>에서 이 사이트를 열어요. 네이버나 카카오톡 안에서 열렸다면 주소를 복사해 Chrome에 붙여 넣어요.</li><li>오른쪽 위 <b>⋮</b> 메뉴를 눌러요.</li><li><b>설치 및 바로가기 만들기</b>를 눌러요. <b>홈 화면에 추가</b>나 <b>앱 설치</b>라고 나오기도 해요.</li><li><b>설치</b>를 눌러요. 확인 창이 나오면 한 번 더 눌러요.</li><li>홈 화면에 생긴 아이콘으로 열어 기록을 적어요.</li></ol><p class="soft">Chrome에 쓴 기록은 설치한 앱에서도 그대로 보여요.</p></section>`;
  openHTML(`<div class="how"><h2 class="big">휴대폰에 앱처럼 설치하기</h2>${MOB() ? '' : `<div class="iqr">${instQr()}<p><b>휴대폰 카메라로 QR을 찍어 주세요.</b><br>휴대폰에서 사이트가 열리면서 설치 방법이 나와요. PC에서는 설치하지 않고 지금처럼 쓰시면 돼요.</p></div>`}${APP.ios ? ios : APP.android ? and : `<details><summary>QR을 찍을 수 없다면 설치 순서 보기</summary>${and + ios}</details>`}<p>휴대폰 앱과 PC의 기록은 서로 이어지지 않아요. <button class="lk" data-a="tosave">기록 저장 안내 자세히 보기</button></p></div><div class="bar" style="margin:14px 0 0"><button class="btn" data-a="link">사이트 주소 복사</button><span class="sp"></span><button class="btn go" data-a="close">닫기</button></div>`);
};
/* 다른 앱 안에서 열었을 때: 먼저 Chrome이나 Safari로 옮겨 가게 한다. 주소 끝의 #install 덕분에 새로 열린 곳에서는 설치 방법이 바로 나온다. */
const HERE = () => location.origin + location.pathname + '#install';
function leave(why) {
  const kakao = APP.inside === '카카오톡', to = APP.ios ? 'Safari' : 'Chrome', n = S.recs.length, plan = S.set.plan?.items?.length || S.set.plan?.cash?.length;
  const menu = !kakao ? [`화면 위나 아래에서 <b>⋮</b>, <b>…</b>, <b>공유</b> 가운데 하나를 눌러요.`, `<b>다른 브라우저로 열기</b>나 <b>${to}</b>를 골라요.`]
    : APP.ios ? ['화면 <b>오른쪽 아래 공유 버튼</b>을 눌러요.', '목록에서 <b>Safari</b>를 골라요. 안 보이면 <b>더 보기</b>를 눌러 보세요.'] : ['화면 <b>오른쪽 아래 ⋮</b>를 눌러요.', '<b>다른 브라우저로 열기</b>를 눌러요. 고르는 창이 나오면 <b>Chrome</b>을 골라요.'];
  const back = location.hash; history.replaceState(null, '', '#install'); dlg.addEventListener('close', () => { if (location.hash === '#install') history.replaceState(null, '', back || '#home'); }, { once: true });
  openHTML(`<div class="how"><h2 class="big">먼저 ${to}에서 열기</h2><p>지금은 ${APP.inside} 안에서 열려 있어서 ${why} ${to}에서 열면 설치 방법이 이어서 나와요. <b>기록은 설치한 앱을 열어 그 안에서 적어 주세요.</b></p>${kakao || APP.android ? `<p><button class="btn go" data-a="goout">${to === 'Chrome' ? 'Chrome으로 열기' : '다른 브라우저로 열기'}</button></p>` : ''}<section><h2>${kakao || APP.android ? '버튼이 안 되면' : '여는 방법'}</h2><ol>${menu.map(x => `<li>${x}</li>`).join('')}<li>그래도 안 되면 아래 <b>사이트 주소 복사</b>를 누르고, ${to}를 열어 주소창에 붙여 넣어요.</li></ol></section>${n || plan ? `<section class="keep"><p><b>여기에 적은 ${n ? `기록 ${n}건` : '계획'}은 따로 옮겨야 해요.</b> 설치를 마친 뒤 이 화면으로 돌아와 <b>내 기록 복사</b>를 눌러요. 그다음 설치한 앱의 <b>투자기록</b> 위쪽 <b>백업</b>에서 <b>복사한 기록 붙여 넣기</b>를 누르면 돼요.</p><button class="btn" data-a="recout">내 기록 복사</button></section>` : ''}</div><div class="bar" style="margin:14px 0 0"><button class="btn" data-a="link">사이트 주소 복사</button><span class="sp"></span><button class="btn" data-a="close">닫기</button></div>`);
}
/* 다른 앱 안에서 기록이나 계획을 처음 추가할 때 한 번만, 설치부터 하도록 권한다. 원하면 그대로 적을 수 있다. */
let advised = false;
function advise(act, v) {
  if (!Store.local || APP.on || !APP.inside || !(APP.ios || APP.android) || advised) return false;
  advised = true;
  try { if (localStorage.getItem('gongmoju.advised')) return false; localStorage.setItem('gongmoju.advised', '1'); } catch { /* 저장이 막혀 있으면 이번에만 묻는다 */ }
  openHTML(`<div class="how"><h2 class="big">먼저 설치하고 적어 주세요</h2><p>지금은 ${APP.inside} 안에서 열려 있어요. 여기에 적은 ${act === 'newplan' ? '계획' : '기록'}은 <b>설치한 앱에서 보이지 않아요.</b></p><p>휴대폰에 앱처럼 설치한 다음, 그 앱에서 적는 것을 권해 드려요.</p></div><div class="bar" style="margin:14px 0 0"><button class="btn go" data-a="install">설치 방법 보기</button><button class="btn" id="goon">그냥 여기에 적기</button></div>`);
  $('#goon').onclick = () => { shut(); ACT[act](v); };
  return true;
}
/* 안드로이드는 Chrome을 바로 부르고, 카카오톡에서는 그래도 화면이 그대로면 카카오톡의 바깥 브라우저 열기를 한 번 더 써 본다. */
ACT.goout = () => {
  const talk = () => { location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(HERE()); }, kakao = APP.inside === '카카오톡';
  const late = f => setTimeout(() => { if (!document.hidden && dlg.open) f(); }, 1500), tell = () => toast('열리지 않으면 아래에 적힌 순서대로 해 주세요.');
  if (APP.android) { location.href = `intent://${location.host}${location.pathname}?install#Intent;scheme=https;package=com.android.chrome;end`; late(() => { if (kakao) { talk(); late(tell); } else tell(); }); } else { talk(); late(tell); }
};
async function clip(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 앱 안의 화면에서는 막힐 수 있어 예전 방식으로 한 번 더 해 본다 */ }
  const t = document.createElement('textarea'); t.value = text; t.readOnly = true; t.style.cssText = 'position:fixed;top:0;opacity:0'; (dlg.open ? dlg : document.body).append(t); t.select(); t.setSelectionRange(0, text.length);
  let ok = false; try { ok = document.execCommand('copy'); } catch { /* 아래에서 알린다 */ } t.remove(); return ok;
}
/* 파일을 받을 수 없는 곳에서 기록을 글자로 옮긴다. 내용은 일정만 뺀 백업 파일과 같다. */
ACT.recout = async () => toast(await clip(JSON.stringify({ app: 'gongmoju', v: 1, saved: L.today(), records: S.recs, settings: S.set })) ? '기록을 복사했어요. 이제 설치한 앱에서 붙여 넣어 주세요.' : '복사하지 못했어요. 기록은 그대로 있어요.');
ACT.recin = () => openHTML('<h2>복사한 기록 붙여 넣기</h2><p>카카오톡 같은 앱 안에서 <b>내 기록 복사</b>를 누른 뒤, 아래 칸을 길게 눌러 붙여 넣어 주세요. 지금 있는 기록은 그대로 두고 더해요.</p><textarea id="recin" rows="5" aria-label="복사한 기록" style="width:100%"></textarea><p class="err" id="err" role="alert"></p><div class="bar" style="margin:14px 0 0"><button class="btn go" data-a="recput">기록 옮기기</button><span class="sp"></span><button class="btn" data-a="close">닫기</button></div>');
ACT.recput = () => { const v = $('#recin').value.trim(), say = m => { $('#err').textContent = m; }; if (!v) return say('복사한 기록을 먼저 붙여 넣어 주세요.'); return restore({ text: async () => v }, () => say('붙여 넣은 내용이 기록이 아니에요. 카카오톡 화면에서 내 기록 복사를 다시 눌러 주세요.')); };
/* 백업 창. 첫 화면의 백업하기와 투자기록 위쪽의 백업이 함께 쓴다. 다른 앱 안에서는 파일을 받을 수 없어, 첫 화면에서는 옮기는 방법을 먼저 보여 준다. */
ACT.backup = v => {
  if (S.demo) ACT.nodemo();
  if (!S.recOk || !S.setOk) return toast('기록을 불러오는 중이에요. 잠시 뒤 다시 눌러 주세요.');
  if (v !== 'all' && APP.inside && MOB() && !APP.on) return leave('백업 파일이 저장되지 않을 수 있어요.');
  const n = S.recs.length, plan = (S.set.plan?.items?.length || 0) + (S.set.plan?.cash?.length || 0), any = n || plan;
  const has = n ? `<b>기록 ${won(n)}건</b>${plan ? '과 계획' : ''}` : '<b>계획</b>', list = l => `<ul class="does">${l.map(([a, t, d, k]) => `<li><button class="btn${k ? ' go' : ''}" data-a="${a}">${t}</button><span>${d}</span></li>`).join('')}</ul>`;
  openHTML(`<div class="how bkw"><h2 class="big">백업</h2><p>${!any ? `아직 적은 기록이 없어요. 받아 둔 백업 파일이 있으면 불러와 주세요.` : Store.local ? `지금까지 적은 ${has}은 ${PLACE()}에만 있어요. 휴대폰을 바꾸거나 기록이 지워져도 되살릴 수 있게 가끔 파일로 받아 두세요.` : `지금까지 적은 ${has}을 파일로 보관할 수 있어요.`}</p>
  ${list([...(any ? [['json', '백업 파일 받기', `기록과 계획을 파일 하나로 저장해요.${APP.ios && APP.on ? ' 창이 나오면 <b>파일에 저장</b>을 골라 주세요.' : ''}`, 1]] : []), ['pick', '백업 불러오기', `받아 둔 백업 파일로 기록을 되살려요.${any ? ' 지금 있는 기록에 더해져요.' : ''}`, !any]])}
  ${S.editor ? '<label class="ck"><input type="checkbox" id="withs">백업을 불러올 때 공모주 일정도 되돌리기</label>' : ''}
  ${n ? `<h3>엑셀로 보기</h3>${list([['csv', '엑셀용 파일 받기', '엑셀에서 열어 보는 파일이에요. 다시 불러올 수는 없어요.'], ['copy', '표 복사', '열어 둔 엑셀에 바로 붙여 넣어요.']])}` : ''}
  ${Store.local ? `<h3>카카오톡 안에서 적은 기록</h3>${list([['recin', '복사한 기록 붙여 넣기', '카카오톡에서 연 화면에 적은 기록을 옮겨 와요.']])}` : ''}</div><div class="bar" style="margin:16px 0 0">${any ? '' : '<button class="btn" data-a="newrec">기록 추가</button>'}<span class="sp"></span><button class="btn" data-a="close">닫기</button></div>`);
};
ACT.tosave = () => { shut(); location.hash = 'guide-help'; };
ACT.noinstall = () => { seen('1'); $('#inst')?.remove(); };
ACT.link = async () => { const u = APP.inside ? HERE() : location.origin + location.pathname; toast(await clip(u) ? '주소를 복사했어요.' : u); };
if (Store.local) {
  $('#getapp').hidden = APP.on;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); APP.ask = e; });
  addEventListener('appinstalled', () => ACT.noinstall());
  if (/^\?install\b/.test(location.search)) history.replaceState(null, '', location.pathname + '#install');
  const guide = () => location.hash === '#install' && !APP.on && ACT.install();
  addEventListener('hashchange', guide); setTimeout(guide);
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', e => { if (!('offline' in (e.data || {}))) return; const d = new Date(e.data.offline || NaN); $('#note').hidden = false; $('#note p').textContent = `인터넷에 연결되지 않아 ${isNaN(d) ? '예전에' : md(L.ymd(d)) + '에'} 받아 둔 일정을 보여 드려요. 그 뒤에 바뀐 일정이 있을 수 있어요.`; });
    navigator.serviceWorker.startMessages(); navigator.serviceWorker.register('sw.js').catch(e => console.error(e));
  }
  /* 앱은 며칠씩 켜져 있기 쉬우므로, 30분 넘게 지나 다시 열면 일정을 새로 받는다. */
  /* 새 버전이 올라오면 화면으로 돌아올 때나 다른 탭으로 옮길 때 새로 연다. 입력하는 중에는 건드리지 않는다. */
  const mine = $('script[src*="app.js"]').getAttribute('src'), busy = () => dlg.open || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
  let asked = Date.now(), stale = false;
  const check = async () => {
    if (stale || !navigator.onLine || Date.now() - asked < 6e4) return; asked = Date.now();
    try { const r = await fetch('./', { cache: 'no-cache' }), v = r.ok && (await r.text()).match(/app\.js\?v=[\w-]+/)?.[0]; stale = !!v && v !== mine; } catch { /* 다음에 다시 확인한다 */ }
  };
  document.addEventListener('visibilitychange', async () => { if (document.hidden) return; await check(); if ((stale || Date.now() - APP.born > 18e5) && navigator.onLine && !busy()) location.reload(); });
  addEventListener('hashchange', () => { if (stale && navigator.onLine && !busy()) location.reload(); });
  setInterval(() => { if (!document.hidden) check(); }, 3e5);
}

const typing = () => /^(r-tax|r-fee|cash-\d+)$/.test(document.activeElement?.id || '');
globalThis.Qna?.onDraw(render); globalThis.News?.onDraw(render); globalThis.Posts?.on({ stocks: () => S.stocks, draw: () => { if (S.stocks.length) upd({}); }, show: showStock });
globalThis.Report?.on({ draw: () => { if (S.stocks.length) upd({}); } });
globalThis.LockStats?.on({ stocks: () => S.stocks, draw: () => { if (S.stocks.length) upd({}); } });
globalThis.Sectors?.on({ stocks: () => S.stocks, draw: () => { if (S.stocks.length) upd({}); }, show: showStock });
globalThis.Prices?.load?.then(() => { if (S.stocks.length) upd({}); });
const upd = o => { Object.assign(S, o); if (!typing()) render(); toBackup(); };
function start(saved) {
  const keep = ['month', 'kinds', 'mine', 'q', 'ly', 'owner', 'broker', 'form'];
  for (const k of keep) if (saved?.[k] != null) S[k] = saved[k];
  globalThis.claude?.hot?.snapshot?.(() => Object.fromEntries(keep.map(k => [k, S[k]])));
  render(); if (S.form) drawForm();
  Store.open({
    fail(m) { $('#note').hidden = !m; $('#note p').textContent = m; },
    who: upd, holidays: hol => upd({ hol }), settings: set => upd({ set, setOk: true }),
    checked: c => { S.checked = c; }, extra: extra => upd({ extra }), stocks: (stocks, fresh) => upd({ stocks, ok: S.ok || fresh }), records: (r, fresh) => upd({ recs: r, recOk: S.recOk || fresh || r.length > 0 })
  });
}
const hot = globalThis.claude?.hot;
hot?.ready ? hot.ready(start) : start(hot?.data ?? {});
}
