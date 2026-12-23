{
const L = Logic, $ = s => document.querySelector(s), main = $('#main'), dlg = $('#dlg');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const won = n => n == null ? '' : Math.round(n).toLocaleString('ko-KR');
const sign = n => (n > 0 ? '+' : '') + won(n) + '원', tone = n => n > 0 ? 'up' : n < 0 ? 'down' : '';
const md = s => s ? `${+s.slice(5, 7)}/${+s.slice(8)}(${'일월화수목금토'[L.dow(s)]})` : '';
const num = v => { const t = String(v ?? '').replace(/[,\s원]/g, ''); return t === '' ? null : /^\d+(\.\d+)?$/.test(t) ? +t : NaN; };
const VIEWS = ['home', 'calendar', 'ledger', 'stats'], KIND = { sub: '청/', spac: '청/', off: '청/', refund: '환/', list: '상/', sell: '매/' };
const S = { month: L.today().slice(0, 7), only: '', mine: false, demo: null, stocks: [], recs: [], set: {}, hol: {}, editor: false, uid: null, ok: false, recOk: false, q: '', ly: '', owner: '', broker: '', year: L.today().slice(0, 4), form: null };
const WHERE = Store.local ? '기록은 지금 쓰는 기기의 이 브라우저에만 저장되고, 사이트 운영자도 볼 수 없어요. 브라우저 데이터를 지우면 함께 사라지니 백업 파일을 가끔 받아 두세요.' : '가계부는 본인에게만 보여요.';
const rate = () => ({ tax: S.set.tax ?? 0.2, fee: S.set.fee ?? 0.015 });
const isHol = s => L.holidayFn(S.hol)(s), stock = id => S.stocks.find(s => s.id === id);
const view = () => { const h = location.hash.slice(1); return h === 'backup' ? 'ledger' : VIEWS.includes(h) ? h : 'home'; };

/* ---------- 알림 ---------- */
let tt;
function toast(msg, undo) {
  const t = $('#toast'); t.replaceChildren(msg);
  if (undo) { const b = document.createElement('button'); b.textContent = '되돌리기'; b.onclick = () => { t.hidePopover(); undo(); }; t.append(b); }
  if (t.matches(':popover-open')) t.hidePopover();
  t.showPopover(); clearTimeout(tt); tt = setTimeout(() => t.matches(':popover-open') && t.hidePopover(), undo ? 8000 : 3500);
}
const tryDo = async (fn, ok, undo) => { try { await fn(); if (ok) toast(ok, undo); return true; } catch (e) { console.error(e); toast('저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.'); return false; } };

/* ---------- 화면 ---------- */
function render() {
  const v = view();
  document.querySelectorAll('nav a').forEach(a => a.hash === '#' + v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  const f = document.activeElement, id = main.contains(f) && f.id, pos = id && f.selectionStart;
  main.innerHTML = { home, calendar, ledger, stats }[v]();
  $('#demo').hidden = !S.demo;
  if (id) { const e = document.getElementById(id); e?.focus(); if (pos != null && e?.setSelectionRange && e.type !== 'date') try { e.setSelectionRange(pos, pos); } catch {} }
}
const evText = e => {
  const s = e.s, b = !s.spac && L.brokers(s).join('/'); let t = KIND[e.kind] + esc(s.name) + (b ? `<span class="bk">(${esc(b)})</span>` : '');
  if (e.kind === 'sell') t += ` ${won(e.qty)}주`;
  if (e.nth > 1) t += ` ${e.nth}일차`;
  if (e.kind === 'off') t += ' *철회*';
  if (e.kind === 'list' && s.price) t += ` <span class="${L.priceClass(s)}">${won(s.price)}</span>`;
  return t;
};
/* ---------- 메인 ---------- */
/* 사이트 이름은 index.html의 <title> 한 곳에서만 바꾼다. */
const SITE = document.title;
function home() {
  const now = L.today(), up = L.upcoming(S.stocks, now, 5);
  const cost = s => s.price ? `공모가 ${won(s.price)}원` : s.low ? `희망가 ${won(s.low)}~${won(s.high)}원` : '';
  const left = d => { const n = L.daysTo(d, now); return n > 1 ? `${n}일 뒤` : n === 1 ? '내일' : n === 0 ? '오늘' : ''; };
  const list = (k, t, o, f, none) => `<section class="${k}"><h2><span>${t}</span><button class="lk" data-a="goto" data-v="${f === 'subStart' ? 'sub' : 'list'}">달력에서 보기</button></h2>${o.first.length ? `<ul class="rows">${[...o.first, ...o.later].slice(0, 5).map(s => `<li><button data-a="stock" data-v="${esc(s.id)}"><b class="${f === 'listing' ? 'list' : s.spac ? 'spac' : 'sub'}">${+s[f].slice(5, 7)}/${+s[f].slice(8)}<small>${'일월화수목금토'[L.dow(s[f])]}요일</small></b><span><strong>${esc(s.name)}</strong><small>${[f === 'subStart' && s.subEnd && s.subEnd !== s.subStart ? `${md(s.subEnd)}까지` : '', cost(s), esc(L.brokers(s).join(', '))].filter(Boolean).join(' · ')}</small></span><em>${f === 'subStart' && s.subStart <= now ? '청약 중' : left(s[f])}</em></button></li>`).join('')}</ul>` : `<p>${S.ok ? none : '일정을 불러오는 중이에요.'}</p>`}</section>`;
  const tab = (h, t, d, li, pic) => `<li><a href="#${h}"><div class="pic" aria-hidden="true">${pic}</div><h3>${t}</h3><p>${d}</p></a><ul>${li.map(x => `<li>${x}</li>`).join('')}</ul></li>`;
  return `<section class="hero"><div><h1>${esc(SITE)}</h1><p>청약 일정을 확인하고, 가족 계좌까지 기록하고, 세금과 수수료를 뺀 진짜 수익을 봐요.</p><div class="bar"><a class="btn go" href="#calendar">달력 보기</a><button class="btn" data-a="newrec">내 청약 기록하기</button></div></div><img src="walk.png" width="457" height="513" alt=""></section>
  <div class="next up">${list('n-sub', '다가오는 청약', up.sub, 'subStart', '아직 등록된 청약 일정이 없어요. 새 일정이 나오면 여기에 보여 드려요.')}${list('n-list', '다가오는 상장', up.list, 'listing', '아직 등록된 상장 일정이 없어요.')}</div>
  <section class="use"><h2>이렇게 써 보세요</h2><ol><li><h3>청약 전</h3><p>달력에서 청약일과 희망가, 증권사를 확인해요. 종목을 누르면 10주 증거금과 관련 뉴스도 볼 수 있어요.</p></li><li><h3>청약한 날</h3><p>종목 창에서 "내 기록 추가"를 눌러 계좌와 청약 수량을 적어요. 가족 계좌는 복제해서 한 번에 적을 수 있어요.</p></li><li><h3>배정 후</h3><p>배정받은 수량을 적어요. 받지 못했으면 0을 적으면 당첨 횟수까지 정리돼요.</p></li><li><h3>상장 후</h3><p>매도가와 수량을 적으면 세금과 수수료를 뺀 순수익을 바로 계산해요.</p></li></ol></section>
  <section class="tabs3"><h2>탭마다 하는 일</h2><ul>${tab('calendar', '달력', '한 달의 공모주 일정을 한 장으로 봐요.', ['청약은 초록, 스팩은 하늘, 환불은 회색, 상장은 살구색이에요.', '청약, 환불, 상장, 내 매도만 골라 볼 수 있어요.', '내가 기록한 종목만 모아 볼 수도 있어요.'], '<i class="sub" style="grid-area:1/1/2/3"></i><i class="list" style="grid-area:1/4/2/5"></i><i class="spac" style="grid-area:2/2/3/4"></i><i class="refund" style="grid-area:2/5/3/6"></i><i class="sub" style="grid-area:3/3/4/5"></i><i class="list" style="grid-area:3/1/4/2"></i>')}${tab('ledger', '가계부', '계좌마다 청약부터 매도까지 적어요.', ['달마다 묶어서 소계를 보여 줘요.', '연도, 계좌, 증권사로 찾아볼 수 있어요.', '엑셀용 파일과 백업 파일로 내려받아요.'], '<p><span>본인</span><b class="up">+38,000원</b></p><p><span>배우자</span><b class="up">+21,500원</b></p><p><span>자녀</span><b class="down">-2,000원</b></p>')}${tab('stats', '통계', '얼마나 벌었는지 한눈에 봐요.', ['월별 수익과 해마다 쌓인 수익이 나와요.', '당첨 횟수와 수익 낸 매도 횟수를 세어 줘요.', '증권사, 계좌, 종목별로 비교해요.'], [35, 60, 22, 80, 48, 95].map(h => `<i style="height:${h}%"></i>`).join(''))}</ul></section>
  <section class="know"><h2>알아두세요</h2><ul><li>${WHERE}</li>${Store.local && !APP.on ? '<li>휴대폰 홈 화면에 추가하면 앱처럼 열 수 있어요. <button class="lk" data-a="install">설치 방법 보기</button></li>' : ''}<li>가계부가 어떻게 보이는지 궁금하면 <button class="lk" data-a="tour">예시로 둘러보세요</button>.</li></ul></section>`;
}

/* 지금 화면에 쓰는 기록. 예시를 둘러보는 동안에는 저장된 기록 대신 예시를 보여 준다. */
const R = () => S.demo || S.recs;
function calendar() {
  const [y, m] = S.month.split('-').map(Number), now = L.today(), mineIds = new Set(R().map(r => r.stockId).filter(Boolean));
  const stocks = S.mine ? S.stocks.filter(s => mineIds.has(s.id)) : S.stocks, sum = L.summary(S.month, stocks);
  const sells = R().flatMap(r => (r.sells || []).map(x => ({ id: r.id, name: r.name, date: x.date, qty: x.qty, price: x.price, owner: r.owner })));
  const wks = L.layout(S.month, stocks, isHol, { only: S.only, sells });
  /* 다음 청약 | 다음 상장 */
  const up = L.upcoming(S.stocks, now), when = s => md(s.subStart) + (s.subEnd && s.subEnd !== s.subStart ? ` ~ ${md(s.subEnd)}` : '');
  const cost = s => s.price ? `공모가 ${won(s.price)}원` : s.low ? `희망가 ${won(s.low)}~${won(s.high)}원` : '';
  const panel = (k, t, o, date, live) => `<section class="${k}"><h2>${t}${o.first.length ? ` <b>${o.days === 1 ? '내일' : o.days ? o.days + '일 뒤' : live}</b>` : ''}</h2>${o.first.map(s => `<button data-a="stock" data-v="${esc(s.id)}"><strong>${esc(s.name)}</strong><span>${date(s)}</span><small>${[cost(s), esc(L.brokers(s).join(', '))].filter(Boolean).join(' · ')}</small></button>`).join('') || '<p>아직 등록된 일정이 없어요.</p>'}${o.later.length ? `<ul>${o.later.map(s => `<li><button data-a="stock" data-v="${esc(s.id)}"><span>${md(k === 'n-sub' ? s.subStart : s.listing)}</span> ${esc(s.name)}</button></li>`).join('')}</ul>` : ''}</section>`;
  const next = !S.ok ? '' : `<div class="next">${panel('n-sub', '다음 청약', up.sub, when, '지금 청약 중')}${panel('n-list', '다음 상장', up.list, s => md(s.listing), '오늘')}</div>`;
  const tabs = [['sub', '청약'], ['refund', '환불'], ['list', '상장'], ['sell', '내 매도']];
  const bar = `<div class="bar"><button class="btn" data-a="mon" data-v="-1">이전 달</button><button class="btn" data-a="mon" data-v="0">오늘</button><button class="btn" data-a="mon" data-v="1">다음 달</button><span class="sp"></span>${S.editor ? '<button class="btn" data-a="newstock">일정 추가</button>' : ''}</div>
  <div class="bar"><div class="tabs" role="group" aria-label="일정 종류">${tabs.map(([k, t]) => `<button class="btn ${k}" data-a="only" data-v="${k}" aria-pressed="${S.only === k}">${t}</button>`).join('')}</div><label class="ck"><input type="checkbox" id="mine"${S.mine ? ' checked' : ''}>내가 기록한 종목만 보기</label></div>`;
  /* 달력 */
  const tally = l => l.map(([b, n]) => esc(b) + (n > 1 ? n : '')).join(', ');
  const sheet = `<div class="sheet"><div class="ttl"><i></i><h1>${y}년 ${m}월 공모주</h1><span>${sum.updated ? `${+sum.updated.slice(5, 7)}/${+sum.updated.slice(8)} 업데이트` : ''}</span></div><div class="cnt"><b>일반공모청약 ${sum.gen}종목</b><b>스팩공모청약 ${sum.spac}종목</b></div><div class="dow">${['월', '화', '수', '목', '금'].map(d => `<span>${d}<i>요일</i></span>`).join('')}</div>` + wks.map((w, i) => {
    const lead = w.days.filter(d => !d).length, rows = Math.max(w.rows, 3);
    return `<div class="wk" style="grid-template-rows:28px repeat(${rows},minmax(var(--row),auto)) 12px">` +
      w.days.map((d, c) => `<div class="cell" style="grid-column:${c + 1}"></div>` + (d ? `<${S.editor ? 'button data-a="day" data-v="' + d + '"' : 'span'} class="day${isHol(d) ? ' hol' : ''}${d === now ? ' now' : ''}" style="grid-column:${c + 1}" ${S.editor ? `aria-label="${+d.slice(5, 7)}월 ${+d.slice(8)}일 메뉴"` : ''}>${d.slice(8)}</${S.editor ? 'button' : 'span'}>` : '')).join('') +
      (i === 0 && lead ? `<img class="mark" src="logo.png" alt="" style="grid-column:1/${lead + 1}">` : '') +
      w.ev.map(e => `<button class="ev ${e.kind}" data-a="${e.rec ? 'rec' : 'stock'}" data-v="${esc(e.rec || e.s.id)}" style="grid-column:${e.col + 1}/span ${e.span};grid-row:${e.row + 2}">${evText(e)}</button>` + (e.band ? `<div class="band" style="grid-column:${e.col + 1};grid-row:${e.row + 3}">${won(e.s.low)}-${won(e.s.high)}</div>` : '')).join('') + '</div>';
  }).join('') + '</div>';
  const box = sum.brokers.length + sum.spacBrokers.length ? `<div class="box">&lt;증권사&gt;<b>${tally(sum.brokers)}</b>${sum.spacBrokers.length ? `<b>스팩 : ${tally(sum.spacBrokers)}</b>` : ''}</div>` : '';
  /* 이달 목록 */
  const price = s => s.price ? `<span class="${L.priceClass(s)}">${won(s.price)}원</span> 확정` : s.low ? `희망가 ${won(s.low)}~${won(s.high)}원` : '';
  const line = (d, k, a, id, name, sub) => `<li><button data-a="${a}" data-v="${esc(id)}"><b class="${k}">${+d.slice(8)}<small>${'일월화수목금토'[L.dow(d)]}요일</small></b><span><strong>${esc(name)}</strong><small>${sub}</small></span></button></li>`;
  const group = (k, f, t) => { const l = stocks.filter(s => s[f]?.startsWith(S.month) && (k === 'sub' || !s.withdrawn)).sort((a, b) => a[f] < b[f] ? -1 : a[f] > b[f] ? 1 : (a.seq || 0) - (b.seq || 0)); return part(`이달 ${t} 종목`, l.map(s => line(s[f], s.withdrawn ? 'off' : k === 'sub' && s.spac ? 'spac' : k, 'stock', s.id, s.name, [s.withdrawn ? '공모 철회' : price(s), esc(L.brokers(s).join(', '))].filter(Boolean).join(' · ')))); };
  const part = (t, l) => `<section><h2>${t} <small>${l.length}</small></h2>${l.length ? `<ul class="rows">${l.join('')}</ul>` : `<p class="soft">${S.ok ? '이 달에는 없어요.' : '불러오는 중이에요.'}</p>`}</section>`;
  const mySells = () => part('이달 내 매도', sells.filter(x => x.date.startsWith(S.month)).sort((a, b) => a.date < b.date ? -1 : 1).map(x => line(x.date, 'sell', 'rec', x.id, x.name, [esc(x.owner), `${won(x.price)}원 × ${won(x.qty)}주`].filter(Boolean).join(' · '))));
  const lists = { '': () => group('sub', 'subStart', '청약') + group('list', 'listing', '상장'), sub: () => group('sub', 'subStart', '청약'), refund: () => group('refund', 'refund', '환불'), list: () => group('list', 'listing', '상장'), sell: mySells }[S.only]();
  return next + bar + sheet + `<div class="foot"><p class="soft">청 청약 · 환 환불 · 상 상장 · 매 내 매도. 종목을 누르면 자세한 내용이 나와요.${S.editor ? '<br>날짜를 누르면 일정을 넣거나 휴일로 표시할 수 있어요.' : ''}</p>${box}</div><div class="two lists">${lists}</div>`;
}

/* ---------- 가계부 ---------- */
const recs = () => R().map(r => ({ r, c: L.calc(r) })).sort((a, b) => (b.c.events.at(-1)?.date || b.r.subEnd || b.r.created || '').localeCompare(a.c.events.at(-1)?.date || a.r.subEnd || a.r.created || '') || (b.r.seq || 0) - (a.r.seq || 0));
const uniq = k => [...new Set(R().map(r => r[k]).filter(Boolean))].sort();
const totalBox = () => { const now = L.today(), t = L.totals(R(), now), c = (l, v, k = '') => `<div class="${k}"><span>${l}</span><b class="${tone(v)}">${v ? sign(v) : '0원'}</b></div>`; return `<div class="fig">${c('누적 수익', t.all, 'main')}${c('이번 달 수익', t.month)}${c(`${now.slice(0, 4)}년 수익`, t.year)}</div>`; };
function ledger() {
  if (!S.recOk) return '<p class="soft">기록을 불러오는 중이에요.</p>';
  const all = recs(); let body;
  if (!all.length) body = `<div class="empty"><h2>아직 기록이 없어요</h2><p>청약한 종목과 계좌를 적어 두면 세금과 수수료를 뺀 순수익을 달마다 모아 드려요.</p><button class="btn go" data-a="newrec">첫 기록 쓰기</button> <button class="btn" data-a="demo">예시로 둘러보기</button></div>`;
  else {
    const q = S.q.trim().toLowerCase(), l = all.map(x => ({ ...x, m: L.monthOf(x.r, x.c) })).filter(({ r, m }) => (!q || [r.name, r.owner, r.broker, r.note].join(' ').toLowerCase().includes(q)) && (!S.ly || m.startsWith(S.ly)) && (!S.owner || r.owner === S.owner) && (!S.broker || r.broker === S.broker));
    const opt = (a, v, t, f = esc) => `<option value="">${t}</option>` + a.map(x => `<option value="${esc(x)}"${x === v ? ' selected' : ''}>${f(x)}</option>`).join('');
    const years = [...new Set(all.map(x => L.monthOf(x.r, x.c).slice(0, 4)))].sort().reverse(), months = [...new Set(l.map(x => x.m))].sort().reverse();
    body = `<div class="bar fil"><select id="ly" aria-label="연도">${opt(years, S.ly, '전체 연도', y => y + '년')}</select><select id="owner" aria-label="계좌">${opt(uniq('owner'), S.owner, '모든 계좌')}</select><select id="broker" aria-label="증권사">${opt(uniq('broker'), S.broker, '모든 증권사')}</select><input id="q" type="search" placeholder="종목, 메모 찾기" aria-label="종목, 메모 찾기" value="${esc(S.q)}"></div>` +
      (months.map(m => { const g = l.filter(x => x.m === m), n = g.reduce((a, x) => a + x.c.net, 0); return `<section class="mon"><h2><span>${m.slice(0, 4)}년 ${+m.slice(5)}월</span><span class="${tone(n)}">${n ? sign(n) : '0원'}</span></h2><ul class="rows">${g.map(row).join('')}</ul></section>`; }).join('') || '<div class="empty"><p>조건에 맞는 기록이 없어요.</p></div>');
  }
  return `<h1 class="vh">가계부</h1>` + totalBox() + body + tools();
}
const row = ({ r, c }) => `<li><button data-a="rec" data-v="${esc(r.id)}"><span><strong>${esc(r.name)}</strong><small>${[r.owner, r.broker].filter(Boolean).map(esc).join(' · ') || '계좌 미입력'}</small><small>${[c.status, r.offer ? `공모가 ${won(r.offer)}원` : '', r.alloc ? `배정 ${won(r.alloc)}주` : r.alloc == null && r.qty ? `청약 ${won(r.qty)}주` : '', ...(r.sells || []).map(x => `매도 ${md(x.date)} ${won(x.price)}원×${won(x.qty)}`)].filter(Boolean).join(' · ')}</small></span><span class="n">${c.events.length ? `<b class="${tone(c.net)}">${sign(c.net)}</b>${c.pct == null ? '' : `<small>${c.pct > 0 ? '+' : ''}${c.pct.toFixed(1)}%</small>`}` : ''}</span></button></li>`;

function tools() {
  const r = rate();
  return `<section id="backup" class="tools"><h2>백업과 내보내기</h2><p>엑셀에서 열 파일로 받거나, 백업 파일로 휴대폰과 PC 사이에 기록을 옮길 수 있어요. ${WHERE}</p>
  <div class="bar"><button class="btn" data-a="csv">엑셀용 파일 받기</button><button class="btn" data-a="json">백업 파일 받기</button><button class="btn" data-a="copy">표 복사</button><button class="btn" data-a="pick">백업 불러오기</button><input type="file" id="file" accept=".json,application/json" hidden></div>${S.editor ? '<label class="ck"><input type="checkbox" id="withs">백업을 불러올 때 공모주 일정도 되돌리기</label>' : ''}
  <form id="rates" class="bar"><label>거래세 %<input id="r-tax" inputmode="decimal" value="${r.tax}"></label><label>매도 수수료 %<input id="r-fee" inputmode="decimal" value="${r.fee}"></label><button class="btn">저장</button></form><p class="soft">새 기록에 처음 채워지는 값이에요. 수수료는 증권사마다 다르니 쓰시는 곳에 맞춰 고쳐 주세요. 이미 쓴 기록은 바뀌지 않아요.</p>
  ${S.editor ? '<h2>공개 사이트용 일정 파일</h2><p>종목 일정과 휴일만 들어 있고 가계부 기록은 들어가지 않아요. 종목 메모는 함께 공개돼요.</p><button class="btn" data-a="sched">일정 파일 받기</button>' : ''}</section>`;
}

/* ---------- 통계 ---------- */
function bars(o) {
  const l = Object.entries(o).sort((a, b) => b[1] - a[1]), hi = Math.max(1, ...l.map(x => Math.abs(x[1])));
  return l.map(([k, v]) => `<div class="hb"><span>${esc(k)}</span><div class="t"><i class="${v < 0 ? 'm' : ''}" style="width:${Math.max(Math.abs(v) / hi * 100, 1)}%"></i></div><span class="n ${tone(v)}">${v ? sign(v) : '0원'}</span></div>`).join('') || '<p class="soft">이 해의 수익 기록이 없어요.</p>';
}
const short = n => Math.abs(n) < 1e4 ? won(n) : (n / 1e4).toFixed(Math.abs(n) < 1e5 ? 1 : 0).replace(/\.0$/, '') + '만';
function chart(ms) {
  const hi = Math.max(0, ...ms), lo = Math.min(0, ...ms), H = 190, k = H / (hi - lo || 1), z = hi * k;
  return `<div class="vb" style="height:${H + 48}px" role="img" aria-label="${ms.map((v, i) => `${i + 1}월 ${won(v)}원`).join(', ')}">${ms.map((v, i) => `<div>${v ? `<i class="${v < 0 ? 'm' : ''}" style="top:${22 + (v > 0 ? z - v * k : z)}px;height:${Math.max(Math.abs(v) * k, 2)}px"></i><b style="top:${v > 0 ? 22 + z - v * k - 20 : 22 + z - v * k + 2}px">${short(v)}</b>` : ''}</div>`).join('')}<u style="top:${22 + z}px"></u></div><div class="vx">${ms.map((_, i) => `<span>${i + 1}<i>월</i></span>`).join('')}</div>`;
}
function stats() {
  if (!S.recOk) return '<p class="soft">기록을 불러오는 중이에요.</p>';
  const t = L.stats(R(), S.year); let run = 0;
  const cum = Object.entries(t.years).sort().map(([y, v]) => `<tr><th scope="row">${y}년</th><td class="n ${tone(v)}">${sign(v)}</td><td class="n">누적 ${sign(run += v)}</td></tr>`).join('');
  return `<h1 class="vh">통계</h1>${totalBox()}<section><div class="bar"><h2>${S.year}년 월별 수익</h2><span class="sp"></span><button class="btn" data-a="yr" data-v="-1">이전 해</button><button class="btn" data-a="yr" data-v="1">다음 해</button></div>${chart(t.months)}<p class="soft">${t.months.some(Boolean) ? '매도한 달을 기준으로 세금과 수수료를 뺀 금액이에요. 청약 수수료는 첫 매도 달에 함께 빼요.' : '이 해의 수익 기록이 없어요. 매도를 기록하면 채워져요.'}</p>${R().length ? '' : '<button class="btn" data-a="demo">예시로 둘러보기</button>'}</section>
  <div class="two st"><section><h2>${S.year}년 성적</h2><dl><dt>당첨</dt><dd>${t.tried}번 중 ${t.got}번</dd><dt>수익 매도</dt><dd>${t.done}건 중 ${t.win}건</dd><dt>연 수익</dt><dd class="${tone(t.net)}">${t.net ? sign(t.net) : '0원'}</dd>${t.basis ? `<dt>수익률</dt><dd>${(t.net / t.basis * 100).toFixed(1)}%</dd>` : ''}</dl></section><section><h2>해마다 쌓인 수익</h2>${cum ? `<table><tbody>${cum}</tbody></table>` : '<p class="soft">아직 기록이 없어요.</p>'}</section><section><h2>증권사별</h2>${bars(t.broker)}</section><section><h2>계좌별</h2>${bars(t.owner)}</section><section><h2>종목별</h2>${bars(t.name)}</section></div>`;
}
/* 예시 기록. 화면에만 보이고 저장하지 않는다. */
function sample() {
  const y = +L.today().slice(0, 4), f = (i, name, owner, broker, d, offer, alloc, price, yy = y) => ({ id: 'demo' + i, name: '예시 ' + name, owner, broker, subEnd: `${yy}-${d}`, created: `${yy}-${d}`, offer, qty: 20, alloc, subFee: 2000, tax: 0.2, fee: 0.015, note: '', sells: price ? [{ date: `${yy}-${d}`, price, qty: alloc, cost: null }] : [] });
  return [f(1, '우주항공', '본인', '미래', '09-09', 12000, 4, 21500, y - 1), f(2, '제약', '배우자', 'KB', '11-18', 24000, 2, 22000, y - 1), f(3, '로봇부품', '본인', '삼성', '01-20', 18000, 3, 43000), f(4, '로봇부품', '배우자', '삼성', '01-20', 18000, 2, 41500), f(5, '식품', '본인', 'NH', '02-11', 9000, 5, 8100), f(6, '전지소재', '본인', '한국', '03-17', 31000, 1, 58000), f(7, '게임', '배우자', '대신', '04-14', 15000, 0, 0), f(8, '스팩', '본인', '신영', '05-12', 2000, 30, 2240)];
}

/* ---------- 종목 상세, 날짜 메뉴 ---------- */
function openHTML(h) { S.form = null; dlg.innerHTML = h; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; }
function showStock(id) {
  const s = stock(id); if (!s) return;
  const mine = recs().filter(x => x.r.stockId === id), row = (k, v) => v ? `<dt>${k}</dt><dd>${v}</dd>` : '';
  const q = encodeURIComponent(s.name + ' 공모주');
  openHTML(`<h2>${esc(s.name)}</h2><p class="soft">${s.spac ? '스팩' : '일반공모'}${s.withdrawn ? ' · 철회' : ''}</p><dl>${row('증권사', esc(L.brokers(s).join(', ')))}${row('청약', s.subStart ? md(s.subStart) + (s.subEnd && s.subEnd !== s.subStart ? ` ~ ${md(s.subEnd)}` : '') : '')}${s.withdrawn ? '' : row('환불', md(s.refund)) + row('상장', md(s.listing))}${row('희망가', s.low ? `${won(s.low)} ~ ${won(s.high)}원` : '')}${row('확정가', s.price ? `<span class="${L.priceClass(s)}">${won(s.price)}원</span>` : '')}${s.withdrawn ? '' : row('10주 증거금', (s.price || s.high) ? `${won((s.price || s.high) * 5)}원 <small class="soft">증거금률 50%${s.price ? '' : ', 희망가 상단'} 기준</small>` : '')}${row('메모', esc(s.memo))}${row('내 기록', mine.map(({ r, c }) => `<button class="lk" data-a="rec" data-v="${esc(r.id)}">${esc([r.owner, r.broker].filter(Boolean).join(' ') || '계좌 미입력')}</button> ${c.status}`).join('<br>'))}</dl>${globalThis.Prices?.html(s) ?? ''}
  <p><a href="https://search.naver.com/search.naver?where=news&query=${q}" target="_blank" rel="noopener">네이버 뉴스 보기</a> · ${/^https:\/\/dart\.fss\.or\.kr\//.test(s.url || '') ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">DART 공시 보기</a>` : '<a href="https://dart.fss.or.kr/" target="_blank" rel="noopener">DART에서 회사명으로 공시 찾기</a>'}</p>
  <div class="bar" style="margin:0"><button class="btn go" data-a="newrec" data-v="${esc(id)}">내 기록 추가</button>${S.editor ? `<button class="btn" data-a="editstock" data-v="${esc(id)}">일정 고치기</button>` : ''}<span class="sp"></span><button class="btn" data-a="close">닫기</button></div>`);
}
function showDay(d) {
  openHTML(`<h2>${md(d)}</h2><div class="bar" style="margin:14px 0 0"><button class="btn go" data-a="newstock" data-v="${d}">이 날 시작하는 청약 추가</button><button class="btn" data-a="hol" data-v="${d}">${isHol(d) ? '휴일 표시 지우기' : '휴일로 표시'}</button><button class="btn" data-a="close">닫기</button></div>`);
}

/* ---------- 입력창 ---------- */
const STOCK = [['name', '종목명', 'text', 'w'], ['spac', '스팩', 'check'], ['withdrawn', '공모 철회', 'check'], ['brokers', '증권사 (여러 곳이면 / 로 구분)', 'text', 'w'], ['subStart', '청약 시작일', 'date'], ['subEnd', '청약 마감일', 'date'], ['refund', '환불일', 'date'], ['listing', '상장일', 'date'], ['low', '희망가 하단 (원)', 'num'], ['high', '희망가 상단 (원)', 'num'], ['price', '확정 공모가 (원)', 'num', 'w'], ['memo', '메모', 'text', 'w']];
const show = (t, v) => t === 'num' ? won(v) : v ?? '';
const fld = ([k, l, t, c], d) => t === 'check' ? `<label class="ck"><input type="checkbox" id="f-${k}" data-k="${k}"${d[k] ? ' checked' : ''}>${l}</label>` : `<label class="${c || ''}">${l}<input id="f-${k}" data-k="${k}" data-t="${t}" type="${t === 'date' ? 'date' : 'text'}" ${t === 'num' ? 'inputmode="numeric"' : t === 'rate' ? 'inputmode="decimal"' : ''} ${k === 'owner' || k === 'broker' ? `list="l-${k}"` : ''} autocomplete="off" value="${esc(d[k])}"></label>`;
function openForm(kind, o, isNew) {
  const d = {};
  if (kind === 'stock') STOCK.forEach(([k, , t]) => d[k] = t === 'check' ? !!o[k] : String(show(t, o[k])));
  else {
    for (const k of ['stockId', 'name', 'owner', 'broker', 'subEnd', 'refund', 'listing', 'note']) d[k] = o[k] || '';
    for (const k of ['offer', 'qty', 'deposit', 'alloc', 'subFee']) d[k] = won(o[k]);
    d.tax = String(o.tax ?? rate().tax); d.fee = String(o.fee ?? rate().fee);
    d.sells = (o.sells || []).map(x => ({ date: x.date, price: won(x.price), qty: won(x.qty), cost: won(x.cost) }));
  }
  S.form = { kind, id: o.id || null, isNew: !!isNew, d, dirty: false, err: '' }; drawForm();
}
function drawForm() {
  const F = S.form, d = F.d; let h;
  if (F.kind === 'stock') h = `<h2>${F.isNew ? '일정 추가' : '일정 고치기'}</h2><form class="f" id="form" novalidate>${STOCK.map(x => fld(x, d)).join('')}`;
  else {
    const st = [...S.stocks].filter(s => !s.withdrawn || s.id === d.stockId).sort((a, b) => (b.subStart || b.listing || '').localeCompare(a.subStart || a.listing || ''));
    const list = (id, a) => `<datalist id="l-${id}">${[...new Set(a)].map(x => `<option value="${esc(x)}">`).join('')}</datalist>`, s = stock(d.stockId);
    h = `<h2>${F.isNew ? '기록 추가' : '기록 고치기'}</h2><form class="f" id="form" novalidate><label class="w">종목<select id="f-stockId" data-k="stockId"><option value="">목록에 없음, 직접 입력</option>${st.map(s => `<option value="${esc(s.id)}"${s.id === d.stockId ? ' selected' : ''}>${esc(L.label(s))}</option>`).join('')}</select></label>
    ${s ? '' : fld(['name', '종목명', 'text', 'w'], d) + fld(['subEnd', '청약 마감일', 'date'], d) + fld(['listing', '상장일', 'date'], d)}
    ${fld(['owner', '계좌 주인 (본인, 배우자 등)', 'text'], d)}${fld(['broker', '증권사', 'text'], d)}${list('owner', uniq('owner'))}${list('broker', [...(s ? L.brokers(s) : []), ...uniq('broker')])}
    ${fld(['offer', '공모가 (원)', 'num'], d)}${fld(['qty', '청약 수량 (주)', 'num'], d)}${fld(['deposit', '증거금 (비우면 50%로 계산)', 'num'], d)}${fld(['alloc', '배정 수량 (미배정은 0)', 'num'], d)}${fld(['subFee', '청약 수수료 (원)', 'num', 'w'], d)}
    ${d.sells.map((x, i) => `<div class="srow"><label>매도일<input type="date" id="f-s${i}-date" data-s="${i}" data-k="date" value="${esc(x.date)}"></label>${[['price', '매도가'], ['qty', '수량'], ['cost', '비용 (비우면 자동)']].map(([k, l]) => `<label>${l}<input id="f-s${i}-${k}" data-s="${i}" data-k="${k}" data-t="num" inputmode="numeric" autocomplete="off" value="${esc(x[k])}"></label>`).join('')}<button type="button" class="btn" data-a="delsell" data-v="${i}">빼기</button></div>`).join('')}
    <button type="button" class="btn w" data-a="addsell">매도 추가</button>${fld(['tax', '거래세 (%)', 'rate'], d)}${fld(['fee', '매도 수수료 (%)', 'rate'], d)}${fld(['note', '메모', 'text', 'w'], d)}<div class="sum" id="sum"></div>`;
  }
  dlg.innerHTML = h + `<p class="err w" id="err" role="alert">${esc(F.err)}</p><div class="bar w" style="margin:0"><button class="btn go" id="save">저장</button><button type="button" class="btn" data-a="cancel">취소</button><span class="sp"></span>${F.isNew ? '' : `${F.kind === 'rec' ? `<button type="button" class="btn" data-a="copyrec" data-v="${esc(F.id)}">다른 계좌로 복제</button>` : ''}<button type="button" class="btn bad" data-a="del">지우기</button>`}</div></form>`;
  if (!dlg.open) dlg.showModal(); sumUp();
}
function readRec() {
  const F = S.form, d = F.d, old = S.recs.find(r => r.id === F.id) || {}, s = stock(d.stockId), n = {}, bad = [];
  for (const [k, l] of [['offer', '공모가'], ['qty', '청약 수량'], ['deposit', '증거금'], ['alloc', '배정 수량'], ['subFee', '청약 수수료'], ['tax', '거래세'], ['fee', '매도 수수료']]) { n[k] = num(d[k]); if (Number.isNaN(n[k])) { bad.push(l + '는 숫자로 적어 주세요.'); n[k] = null; } }
  const sells = d.sells.map((x, i) => {
    const o = { date: x.date, price: num(x.price), qty: num(x.qty), cost: num(x.cost) };
    if (!L.isDate(o.date) || !(o.price > 0) || !(o.qty > 0) || Number.isNaN(o.cost)) bad.push(`매도 ${i + 1}번의 날짜, 매도가, 수량을 확인해 주세요.`);
    return o;
  });
  const r = { ...old, ...n, id: F.id, stockId: s ? s.id : '', name: s ? s.name : d.name.trim(), owner: d.owner.trim(), broker: d.broker.trim(), note: d.note.trim(), subEnd: (s ? s.subEnd || s.subStart : d.subEnd) || '', refund: s?.refund || (s ? '' : d.refund), listing: (s ? s.listing : d.listing) || '', sells, tax: n.tax ?? 0, fee: n.fee ?? 0 };
  if (!r.name) bad.unshift('종목을 고르거나 종목명을 적어 주세요.');
  const sold = sells.reduce((a, x) => a + (x.qty || 0), 0);
  if (sells.length && !r.offer) bad.push('순수익을 계산하려면 공모가가 필요해요.');
  if (sells.length && r.alloc != null && sold > r.alloc) bad.push(`매도 수량 ${won(sold)}주가 배정 수량 ${won(r.alloc)}주보다 많아요.`);
  if (sells.length && r.alloc == null) bad.push('배정 수량을 적어 주세요.');
  return { r, bad };
}
function sumUp() {
  const o = $('#sum'); if (!o) return;
  const { r } = readRec(), ok = r.sells.filter(x => x.price > 0 && x.qty > 0 && L.isDate(x.date) && !Number.isNaN(x.cost)), c = L.calc({ ...r, sells: ok, created: L.today() });
  o.innerHTML = ok.length && r.offer ? `순수익 <b class="${tone(c.net)}">${sign(c.net)}</b> (${c.pct.toFixed(1)}%)<br><span class="soft">세금·수수료 ${won(c.cost)}원${r.subFee ? `, 청약 수수료 ${won(r.subFee)}원` : ''} 뺀 금액</span>` : `<span class="soft">${c.deposit ? `증거금 ${won(c.deposit)}원. ` : ''}매도 내역을 넣으면 순수익이 나와요.</span>`;
}
function readStock() {
  const F = S.form, d = F.d, s = { ...(stock(F.id) || {}), id: F.id }, bad = [];
  for (const [k, l, t] of STOCK) {
    if (t === 'num') { s[k] = num(d[k]); if (Number.isNaN(s[k])) bad.push(l + '는 숫자로 적어 주세요.'); }
    else if (t === 'date') { s[k] = d[k] || ''; if (s[k] && !L.isDate(s[k])) bad.push(l + ' 날짜를 확인해 주세요.'); else if (s[k] && (L.weekend(s[k]) || isHol(s[k]))) bad.push(`${l} ${md(s[k])}은 휴일이에요.`); }
    else s[k] = t === 'check' ? !!d[k] : d[k].trim();
  }
  if (!s.name) bad.unshift('종목명을 적어 주세요.');
  if (!s.subStart && !s.listing && !s.refund) bad.push('청약일이나 상장일을 하나는 넣어 주세요.');
  if (s.subEnd && !s.subStart) bad.push('청약 시작일도 넣어 주세요.');
  if (s.subStart && !s.subEnd) s.subEnd = s.subStart;
  const seq = [['청약 시작일', s.subStart], ['청약 마감일', s.subEnd], ['환불일', s.refund], ['상장일', s.listing]].filter(x => x[1]);
  for (let i = 1; i < seq.length; i++) if (seq[i][1] < seq[i - 1][1]) bad.push(`${seq[i][0]}이 ${seq[i - 1][0]}보다 빨라요.`);
  if (!!s.low !== !!s.high) bad.push('희망가는 하단과 상단을 함께 넣어 주세요.'); else if (s.low > s.high) bad.push('희망가 하단이 상단보다 높아요.');
  return { s, bad };
}
async function save() {
  const F = S.form, { r, s, bad } = F.kind === 'stock' ? readStock() : readRec(), o = s || r;
  if (bad.length) { $('#err').textContent = bad[0]; return; }
  const b = $('#save'); b.disabled = true;
  if (F.isNew) { o.id ||= Store.newId(F.kind === 'stock' ? 's' : 'r'); o.seq = Date.now(); o.created = L.today(); }
  if (s) s.updated = L.today();
  const ok = await tryDo(async () => {
    await (s ? Store.saveStock(s) : Store.saveRec(r));
    /* 일정이 바뀌면 연결된 내 기록의 날짜도 맞춘다. 공모가는 비어 있을 때만 채운다. */
    if (s) for (const x of S.recs.filter(x => x.stockId === s.id)) {
      const y = { ...x, name: s.name, subEnd: s.subEnd, refund: s.refund, listing: s.listing, offer: x.offer || s.price };
      if (JSON.stringify(x) !== JSON.stringify(y)) await Store.saveRec(y);
    }
  }, '저장했어요.');
  if (S.form !== F) return;
  if (ok) shut(); else b.disabled = false;
}
function shut() { S.form = null; dlg.close(); dlg.innerHTML = ''; }
function cancel() {
  if (S.form?.dirty) { $('#err').innerHTML = '저장하지 않은 내용이 있어요. <button type="button" class="btn bad" data-a="close">버리고 닫기</button>'; $('#err').scrollIntoView({ block: 'nearest' }); } else shut();
}

/* ---------- 백업 ---------- */
function table() {
  return csvRows().map(r => r.map(v => String(v ?? '').replace(/[\t\n]/g, ' ')).join('\t')).join('\n');
}
async function download(filename, text, type) {
  if (Store.local) {
    /* 아이폰 홈 화면 앱에서는 내려받기 대신 공유 창으로 '파일에 저장'한다. */
    const file = new File([text], filename, { type });
    if (APP.ios && APP.on && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); } catch (e) { if (e.name !== 'AbortError') toast('파일을 저장하지 못했어요.'); } return; }
    const a = document.createElement('a'), u = URL.createObjectURL(new Blob([text], { type }));
    a.href = u; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); return;
  }
  const d = globalThis.claude?.use && await claude.use('downloads').catch(() => null);
  if (!d) return toast('이 화면에서는 파일을 받을 수 없어요. claude.ai에서 페이지를 열어 주세요.');
  try { await d.save({ filename, data: new Blob([text], { type }) }); } catch (e) { console.error(e); toast('파일을 받지 못했어요.'); }
}
const cell = v => { v = String(v ?? ''); if (/^[=+\-@]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
function csvRows() {
  const out = [['종목', '계좌', '증권사', '상태', '청약 마감일', '환불일', '상장일', '공모가', '청약 수량', '증거금', '배정 수량', '청약 수수료', '매도일', '매도가', '매도 수량', '세금·수수료', '매도 손익', '기록 순수익', '메모']];
  for (const { r, c } of recs()) (r.sells?.length ? r.sells : [null]).forEach((x, i) => out.push([r.name, r.owner, r.broker, c.status, r.subEnd, r.refund, r.listing, r.offer, r.qty, c.deposit, r.alloc, r.subFee, x?.date, x?.price, x?.qty, x && c.rows[i].cost, x && c.rows[i].net, i || !c.events.length ? '' : c.net, r.note]));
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
  o.sells = (Array.isArray(r.sells) ? r.sells : []).map(x => ({ date: DT(x?.date), price: N(x?.price), qty: N(x?.qty), cost: N(x?.cost) })).filter(x => x.date && x.price && x.qty);
  return o;
}
function cleanStock(s) {
  if (!s || !okId(s.id) || !T(s.name)) return null;
  const o = { id: s.id, seq: N(s.seq) || 0, updated: DT(s.updated) || L.today() };
  if (/^https:\/\/dart\.fss\.or\.kr\//.test(s.url || '')) o.url = s.url;
  STOCK.forEach(([k, , t]) => o[k] = t === 'check' ? !!s[k] : t === 'num' ? N(s[k]) : t === 'date' ? DT(s[k]) : T(s[k])); return o;
}
async function restore(file) {
  let j; try { j = JSON.parse(await file.text()); } catch { return toast('백업 파일을 읽을 수 없어요.'); }
  if (j?.app !== 'gongmoju' || !Array.isArray(j.records)) return toast('이 사이트에서 받은 백업 파일이 아니에요.');
  const rs = j.records.map(cleanRec).filter(Boolean), ss = $('#withs')?.checked && Array.isArray(j.stocks) ? j.stocks.map(cleanStock).filter(Boolean) : [];
  toast('되살리는 중이에요.');
  await tryDo(async () => { for (const r of rs) await Store.saveRec(r); for (const s of ss) await Store.saveStock(s); }, `기록 ${rs.length}건${ss.length ? `과 일정 ${ss.length}종목` : ''}을 되살렸어요.`);
}

/* ---------- 동작 ---------- */
const ACT = {
  mon(v) { if (v === '0') S.month = L.today().slice(0, 7); else { const [y, m] = S.month.split('-').map(Number); S.month = L.ymd(new Date(y, m - 1 + +v, 1)).slice(0, 7); } render(); },
  goto(v) { S.only = v; S.month = (L.upcoming(S.stocks, L.today())[v].first[0]?.[v === 'sub' ? 'subStart' : 'listing'] || L.today()).slice(0, 7); location.hash = 'calendar'; },
  tour() { ACT.demo(); location.hash = 'ledger'; },
  only(v) { S.only = S.only === v ? '' : v; render(); },
  yr(v) { S.year = String(+S.year + +v); render(); },
  demo() { S.demo = sample(); S.ly = S.owner = S.broker = S.q = ''; render(); scrollTo(0, 0); },
  nodemo() { S.demo = null; S.ly = S.owner = S.broker = S.q = ''; render(); },
  pick() { $('#file').click(); },
  async copy() { try { await navigator.clipboard.writeText(table()); toast('복사했어요. 엑셀에 붙여 넣으면 돼요.'); } catch { toast('복사하지 못했어요. 엑셀용 파일로 받아 주세요.'); } },
  stock: showStock, day: showDay, close: shut, cancel,
  newstock(v) { const e = v ? L.nextBiz(v, 1, isHol) : ''; openForm('stock', { subStart: v || '', subEnd: e }, true); },
  editstock(v) { const s = stock(v); s && openForm('stock', s); },
  newrec(v) { if (S.demo) ACT.nodemo(); const s = stock(v); openForm('rec', s ? { stockId: s.id, offer: s.price, broker: L.brokers(s).length === 1 ? L.brokers(s)[0] : '' } : {}, true); },
  rec(v) { if (S.demo) return toast('예시 기록이에요. 내 기록은 위의 기록 추가 버튼으로 적어 주세요.'); const r = S.recs.find(r => r.id === v); r && openForm('rec', r); },
  copyrec(v) { const r = S.recs.find(r => r.id === v); if (!r) return; openForm('rec', { ...r, id: null, owner: '', alloc: null, sells: [] }, true); toast('계좌 주인을 바꾸고 저장해 주세요.'); },
  addsell() { const d = S.form.d, left = (num(d.alloc) || 0) - d.sells.reduce((a, x) => a + (num(x.qty) || 0), 0); d.sells.push({ date: stock(d.stockId)?.listing || d.listing || L.today(), price: '', qty: left > 0 ? won(left) : '', cost: '' }); S.form.dirty = true; drawForm(); $(`#f-s${d.sells.length - 1}-price`).focus(); },
  delsell(v) { S.form.d.sells.splice(+v, 1); S.form.dirty = true; drawForm(); },
  async del() {
    const F = S.form, st = F.kind === 'stock', o = st ? stock(F.id) : S.recs.find(r => r.id === F.id); if (!o) return shut();
    if (await tryDo(() => st ? Store.delStock(o.id) : Store.delRec(o.id), `${o.name} ${st ? '일정을' : '기록을'} 지웠어요.`, () => tryDo(() => st ? Store.saveStock(o) : Store.saveRec(o), '되돌렸어요.'))) shut();
  },
  async hol(v) { if (await tryDo(() => Store.saveHolidays({ ...S.hol, [v]: !isHol(v) }), '바꿨어요.')) shut(); },
  json() { if (S.demo) return toast('예시를 닫은 뒤 받아 주세요.'); download(`공모주백업_${L.today()}.json`, JSON.stringify({ app: 'gongmoju', v: 1, saved: L.today(), records: S.recs, stocks: S.stocks, settings: S.set }, null, 1), 'application/json'); },
  sched() { download('schedule.json', JSON.stringify({ saved: L.today(), stocks: S.stocks.map(cleanStock).filter(Boolean), holidays: S.hol }, null, 1), 'application/json'); },
  csv() { if (S.demo) return toast('예시를 닫은 뒤 받아 주세요.'); download(`공모주가계부_${L.today()}.csv`, csv(), 'text/csv'); }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) ACT[b.dataset.a](b.dataset.v); });
dlg.addEventListener('cancel', e => { e.preventDefault(); cancel(); });
document.addEventListener('submit', async e => {
  e.preventDefault();
  if (e.target.id === 'form') return save();
  const tax = num($('#r-tax').value), fee = num($('#r-fee').value);
  if (!(tax >= 0 && tax < 100 && fee >= 0 && fee < 100) || tax == null || fee == null) return toast('세율은 숫자로 적어 주세요.');
  tryDo(() => Store.saveSettings({ ...S.set, tax, fee }), '저장했어요.');
});
dlg.addEventListener('input', e => {
  const F = S.form, t = e.target, k = t.dataset.k; if (!F || !k) return;
  (t.dataset.s ? F.d.sells[t.dataset.s] : F.d)[k] = t.type === 'checkbox' ? t.checked : t.value; F.dirty = true; sumUp();
});
dlg.addEventListener('change', e => {
  const F = S.form, t = e.target, k = t.dataset.k; if (!F || !k) return;
  if (t.dataset.t === 'num') { const n = num(t.value); if (n != null && !Number.isNaN(n)) { t.value = won(n); (t.dataset.s ? F.d.sells[t.dataset.s] : F.d)[k] = t.value; } }
  if (k === 'stockId') { const s = stock(t.value); if (s) { F.d.offer = won(s.price); const b = L.brokers(s); F.d.broker = b.length === 1 ? b[0] : ''; } drawForm(); $('#f-stockId').focus(); }
  if (F.kind === 'stock' && k === 'subStart' && L.isDate(t.value) && !F.d.subEnd) $('#f-subEnd').value = F.d.subEnd = L.nextBiz(t.value, 1, isHol);
});
main.addEventListener('input', e => { if (e.target.id === 'q') { S.q = e.target.value; if (!e.isComposing) render(); } });
main.addEventListener('compositionend', e => { if (e.target.id === 'q') { S.q = e.target.value; render(); } });
main.addEventListener('change', e => { const t = e.target; if (['ly', 'owner', 'broker'].includes(t.id)) { S[t.id] = t.value; render(); } if (t.id === 'mine') { S.mine = t.checked; render(); } if (t.id === 'file' && t.files[0]) { restore(t.files[0]); t.value = ''; } });
addEventListener('hashchange', () => { render(); location.hash === '#backup' ? $('#backup')?.scrollIntoView() : scrollTo(0, 0); });

/* ---------- 홈 화면 앱 (공개 사이트에서만) ---------- */
const APP = {
  on: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
  ios: /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
  android: /Android/.test(navigator.userAgent), ask: null, born: Date.now()
};
const seen = v => { try { return v ? localStorage.setItem('gongmoju.install', v) : localStorage.getItem('gongmoju.install'); } catch { return '1'; } };
ACT.install = async () => {
  if (APP.ask) { const p = APP.ask; APP.ask = null; p.prompt(); if ((await p.userChoice).outcome === 'accepted') ACT.noinstall(); return; }
  const ios = `<section><h2>아이폰</h2><ol><li><b>Safari</b>에서 이 사이트를 열어요. 네이버나 카카오톡 안에서 열렸다면 주소를 복사해 Safari에 붙여 넣어요.</li><li><b>공유</b> 버튼(네모에 위쪽 화살표)을 눌러요. 안 보이면 <b>···</b> 메뉴 안에 있어요.</li><li><b>홈 화면에 추가</b>를 누르고 <b>추가</b>를 눌러요. "웹 앱으로 열기"가 보이면 켜 두세요.</li></ol><p class="sum">아이폰은 Safari와 홈 화면 앱의 기록을 <b>따로 저장</b>해요. Safari에 쓴 기록이 있다면 가계부 아래 "백업 파일 받기"로 저장한 뒤, 홈 화면 앱에서 "백업 불러오기"로 옮겨 주세요.</p></section>`;
  const and = `<section><h2>안드로이드</h2><ol><li><b>Chrome</b>에서 이 사이트를 열어요. 네이버나 카카오톡 안에서 열렸다면 주소를 복사해 Chrome에 붙여 넣어요.</li><li>오른쪽 위 <b>⋮</b> 메뉴를 눌러요.</li><li><b>홈 화면에 추가</b> 또는 <b>앱 설치</b>를 누르고 <b>설치</b>를 눌러요.</li></ol><p class="soft">Chrome에 쓴 기록은 설치한 앱에서도 그대로 보여요.</p></section>`;
  openHTML(`<div class="how"><h2 class="big">휴대폰에 앱처럼 설치하기</h2>${APP.ios ? ios : APP.android ? and : and + ios}</div><div class="bar" style="margin:14px 0 0"><button class="btn" data-a="link">사이트 주소 복사</button><span class="sp"></span><button class="btn go" data-a="close">닫기</button></div>`);
};
ACT.noinstall = () => { seen('1'); $('#inst').hidden = true; };
ACT.link = async () => { const u = location.origin + location.pathname; try { await navigator.clipboard.writeText(u); toast('주소를 복사했어요.'); } catch { toast(u); } };
if (Store.local) {
  $('#getapp').hidden = APP.on; $('#inst').hidden = APP.on || !(APP.ios || APP.android) || !!seen();
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); APP.ask = e; });
  addEventListener('appinstalled', () => ACT.noinstall());
  const guide = () => location.hash === '#install' && !APP.on && ACT.install();
  addEventListener('hashchange', guide); setTimeout(guide);
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', e => { if (!('offline' in (e.data || {}))) return; const d = new Date(e.data.offline || NaN); $('#note').hidden = false; $('#note p').textContent = `인터넷에 연결되지 않아 ${isNaN(d) ? '예전에' : md(L.ymd(d)) + '에'} 받아 둔 일정을 보여 드려요. 그 뒤에 바뀐 일정이 있을 수 있어요.`; });
    navigator.serviceWorker.startMessages(); navigator.serviceWorker.register('sw.js').catch(e => console.error(e));
  }
  /* 앱은 며칠씩 켜져 있기 쉬우므로, 30분 넘게 지나 다시 열면 일정을 새로 받는다. */
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - APP.born > 18e5 && navigator.onLine && !dlg.open) location.reload(); });
}

const typing = () => ['r-tax', 'r-fee'].includes(document.activeElement?.id);
const upd = o => { Object.assign(S, o); if (!typing()) render(); };
function start(saved) {
  const keep = ['month', 'only', 'mine', 'q', 'ly', 'owner', 'broker', 'year', 'form'];
  for (const k of keep) if (saved?.[k] != null) S[k] = saved[k];
  globalThis.claude?.hot?.snapshot?.(() => Object.fromEntries(keep.map(k => [k, S[k]])));
  render(); if (S.form) drawForm();
  Store.open({
    fail(m) { $('#note').hidden = !m; $('#note p').textContent = m; },
    who: upd, holidays: hol => upd({ hol }), settings: set => upd({ set }),
    stocks: (stocks, fresh) => upd({ stocks, ok: S.ok || fresh }), records: (r, fresh) => upd({ recs: r, recOk: S.recOk || fresh || r.length > 0 })
  });
}
const hot = globalThis.claude?.hot;
hot?.ready ? hot.ready(start) : start(hot?.data ?? {});
}
