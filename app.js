{
const L = Logic, $ = s => document.querySelector(s), main = $('#main'), dlg = $('#dlg');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const won = n => n == null ? '' : Math.round(n).toLocaleString('ko-KR');
const sign = n => (n > 0 ? '+' : '') + won(n) + '원', tone = n => n > 0 ? 'up' : n < 0 ? 'down' : '';
const md = s => s ? `${+s.slice(5, 7)}/${+s.slice(8)}(${'일월화수목금토'[L.dow(s)]})` : '';
const num = v => { const t = String(v ?? '').replace(/[,\s원]/g, ''); return t === '' ? null : /^\d+(\.\d+)?$/.test(t) ? +t : NaN; };
const VIEWS = ['calendar', 'ledger', 'stats', 'backup'], KIND = { sub: '청/', spac: '청/', off: '청/', refund: '환/', list: '상/' };
const S = { month: L.today().slice(0, 7), mode: innerWidth < 620 ? 'list' : 'grid', stocks: [], recs: [], set: {}, hol: {}, editor: false, uid: null, ok: false, recOk: false, q: '', owner: '', status: '', year: L.today().slice(0, 4), form: null };
const WHERE = Store.local ? '기록은 지금 쓰는 기기의 이 브라우저에만 저장되고, 사이트 운영자도 볼 수 없어요. 브라우저 데이터를 지우면 함께 사라지니 <a href="#backup">백업 파일</a>을 가끔 받아 두세요.' : '가계부는 본인에게만 보여요.';
const rate = () => ({ tax: S.set.tax ?? 0.2, fee: S.set.fee ?? 0.015 });
const isHol = s => L.holidayFn(S.hol)(s), stock = id => S.stocks.find(s => s.id === id);
const view = () => VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'calendar';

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
  const f = document.activeElement, id = main.contains(f) && f.id, pos = id && f.selectionStart, sc = $('.scroll')?.scrollLeft;
  main.innerHTML = { calendar, ledger, stats, backup }[v]();
  if (sc) { const x = $('.scroll'); if (x) x.scrollLeft = sc; }
  if (id) { const e = document.getElementById(id); e?.focus(); if (pos != null && e?.setSelectionRange && e.type !== 'date') try { e.setSelectionRange(pos, pos); } catch {} }
}
const evText = e => {
  const s = e.s; let t = KIND[e.kind] + esc(L.label(s));
  if (e.nth > 1) t += ` ${e.nth}일차`;
  if (e.kind === 'off') t += ' *철회*';
  if (e.kind === 'list' && s.price) t += ` <span class="${L.priceClass(s)}">${won(s.price)}</span>`;
  return t;
};
function calendar() {
  const [y, m] = S.month.split('-').map(Number), sum = L.summary(S.month, S.stocks), wks = L.layout(S.month, S.stocks, isHol), now = L.today();
  const tally = l => l.map(([b, n]) => esc(b) + (n > 1 ? n : '')).join(', ');
  const bar = `<div class="bar"><button class="btn" data-a="mon" data-v="-1" aria-label="이전 달">이전 달</button><button class="btn" data-a="mon" data-v="0">이번 달</button><button class="btn" data-a="mon" data-v="1" aria-label="다음 달">다음 달</button>
  <div class="seg" role="group" aria-label="보기 방식"><button class="btn" data-a="mode" data-v="grid" aria-pressed="${S.mode === 'grid'}">달력</button><button class="btn" data-a="mode" data-v="list" aria-pressed="${S.mode === 'list'}">목록</button></div><span class="sp"></span>${S.editor ? '<button class="btn go" data-a="newstock">일정 추가</button>' : ''}</div>`;
  const head = `<div class="ttl"><i></i><h1>${y}년 ${m}월 공모주</h1><span>${sum.updated ? `${+sum.updated.slice(5, 7)}/${+sum.updated.slice(8)} 업데이트` : ''}</span></div>`;
  const cnt = `<b>일반공모청약 ${sum.gen}종목</b><b>스팩공모청약 ${sum.spac}종목</b>`;
  let body;
  if (S.mode === 'grid') {
    body = `<div class="scroll"><div class="sheet">${head}<div class="cnt">${cnt}</div><div class="dow">${['월', '화', '수', '목', '금'].map(d => `<span>${d}요일</span>`).join('')}</div>` + wks.map((w, i) => {
      const lead = w.days.filter(d => !d).length, rows = Math.max(w.rows, 3);
      return `<div class="wk" style="grid-template-rows:28px repeat(${rows},minmax(26px,auto)) 12px">` +
        w.days.map((d, c) => `<div class="cell" style="grid-column:${c + 1}"></div>` + (d ? `<${S.editor ? 'button data-a="day" data-v="' + d + '"' : 'span'} class="day${isHol(d) ? ' hol' : ''}${d === now ? ' now' : ''}" style="grid-column:${c + 1}" ${S.editor ? `aria-label="${+d.slice(5, 7)}월 ${+d.slice(8)}일 메뉴"` : ''}>${d.slice(8)}</${S.editor ? 'button' : 'span'}>` : '')).join('') +
        (i === 0 && lead ? `<img class="mark" src="logo.png" alt="" style="grid-column:1/${lead + 1}">` : '') +
        w.ev.map(e => `<button class="ev ${e.kind}" data-a="stock" data-v="${esc(e.s.id)}" style="grid-column:${e.col + 1}/span ${e.span};grid-row:${e.row + 2}">${evText(e)}</button>` + (e.band ? `<div class="band" style="grid-column:${e.col + 1};grid-row:${e.row + 3}">${won(e.s.low)}-${won(e.s.high)}</div>` : '')).join('') + '</div>';
    }).join('') + '</div></div>';
  } else {
    const days = wks.flatMap(w => w.days.map((d, c) => ({ d, ev: w.ev.filter(e => c >= e.col && c < e.col + e.span).map(e => ({ ...e, nth: e.nth ? e.nth + c - e.col : 0 })) }))).filter(x => x.d?.startsWith(S.month) && (x.ev.length || isHol(x.d)));
    body = head + `<div class="cnt" style="grid-template-columns:1fr 1fr">${cnt.replace('<b>', '<b style="grid-column:1">')}</div>` + (days.map(x => `<div class="ag"><b class="${isHol(x.d) ? 'up' : ''}">${+x.d.slice(8)}<small>${'일월화수목금토'[L.dow(x.d)]}요일${x.d === now ? ' 오늘' : ''}</small></b><div>${x.ev.map(e => `<button class="ev ${e.kind}" data-a="stock" data-v="${esc(e.s.id)}"><span>${evText(e)}</span>${e.nth === 1 && e.s.low ? `<span>${won(e.s.low)}-${won(e.s.high)}</span>` : ''}</button>`).join('') || esc(L.HOLIDAYS[x.d] || '휴일')}</div></div>`).join('') || '<div class="empty" style="margin-top:14px"><p>이 달에 등록된 일정이 없어요.</p></div>');
  }
  const none = S.ok && S.mode === 'grid' && !wks.some(w => w.ev.length) ? `<p class="soft">이 달에 등록된 일정이 없어요.</p>` : '';
  const box = sum.brokers.length + sum.spacBrokers.length ? `<div class="box">&lt;증권사&gt;<b>${tally(sum.brokers)}</b>${sum.spacBrokers.length ? `<b>스팩 : ${tally(sum.spacBrokers)}</b>` : ''}</div>` : '';
  return bar + body + `<div class="foot"><p class="soft">청 청약 · 환 환불 · 상 상장. 종목을 누르면 자세한 내용이 나와요.${S.editor ? '<br>날짜를 누르면 일정을 넣거나 휴일로 표시할 수 있어요.' : ''}${Store.local ? '<br>일정은 바뀔 수 있으니 청약 전에 증권사 공지를 확인해 주세요.<br><a href="https://blog.naver.com/raphaelmom_22" target="_blank" rel="noopener">자산메이커 블로그</a>' : ''}</p>${none}${box}</div>`;
}

const recs = () => S.recs.map(r => ({ r, c: L.calc(r) })).sort((a, b) => (b.r.subEnd || b.r.created || '').localeCompare(a.r.subEnd || a.r.created || '') || (b.r.seq || 0) - (a.r.seq || 0));
const uniq = k => [...new Set(S.recs.map(r => r[k]).filter(Boolean))].sort();
function ledger() {
  if (!S.recOk) return '<p class="soft">기록을 불러오는 중이에요.</p>';
  const all = recs(), sts = ['배정 대기', '보유 중', '일부 매도', '매도 완료', '미배정'];
  const q = S.q.trim().toLowerCase(), l = all.filter(({ r, c }) => (!q || [r.name, r.owner, r.broker, r.note].join(' ').toLowerCase().includes(q)) && (!S.owner || r.owner === S.owner) && (!S.status || c.status === S.status));
  const net = l.reduce((a, x) => a + x.c.net, 0), hold = l.reduce((a, x) => a + x.c.left * (x.r.offer || 0), 0);
  const top = `<div class="bar"><h1>가계부</h1><span class="sp"></span><button class="btn go" data-a="newrec">기록 추가</button></div>`;
  if (!all.length) return top + `<div class="empty"><p>아직 기록이 없어요. 청약한 종목과 계좌를 적어 두면 순수익을 계산해 드려요.</p><button class="btn" data-a="newrec">첫 기록 쓰기</button></div><p class="soft" style="margin-top:12px">${WHERE}</p>`;
  const opt = (a, v, t) => `<option value="">${t}</option>` + a.map(x => `<option${x === v ? ' selected' : ''}>${esc(x)}</option>`).join('');
  return top + `<div class="fig"><div><span>순수익</span><b class="${tone(net)}">${sign(net)}</b></div><div><span>보유 중 (공모가 기준)</span><b>${won(hold)}원</b></div><div><span>기록</span><b>${l.length}건</b></div></div>
  <div class="bar"><input id="q" type="search" placeholder="종목, 계좌, 메모 찾기" aria-label="기록 찾기" value="${esc(S.q)}"><select id="owner" aria-label="계좌 주인">${opt(uniq('owner'), S.owner, '모든 계좌')}</select><select id="status" aria-label="상태">${opt(sts, S.status, '모든 상태')}</select></div>` +
  (l.length ? `<table class="stack"><thead><tr><th>종목<th>계좌<th class="n">청약 / 배정<th class="n">공모가<th>매도<th class="n">순수익<th></tr></thead><tbody>${l.map(({ r, c }) => `<tr><td><button class="lk" data-a="rec" data-v="${esc(r.id)}">${esc(r.name)}</button><small>${c.status}${r.listing ? ` · 상장 ${md(r.listing)}` : ''}</small></td><td data-l="계좌"><span>${esc(r.owner || '')}<small>${esc(r.broker || '')}</small></span></td><td class="n" data-l="청약/배정"><span>${r.qty == null ? '-' : won(r.qty)} / ${r.alloc == null ? '-' : won(r.alloc)}주${c.deposit ? `<small>증거금 ${won(c.deposit)}원</small>` : ''}</span></td><td class="n" data-l="공모가"><span>${r.offer ? won(r.offer) + '원' : '-'}</span></td><td data-l="매도"><span>${(r.sells || []).map(x => `${md(x.date)} ${won(x.price)}원 × ${won(x.qty)}주`).join('<br>') || '-'}${c.cost ? `<small>세금·수수료 ${won(c.cost)}원</small>` : ''}</span></td><td class="n" data-l="순수익"><span>${c.events.length ? `<b class="${tone(c.net)}">${sign(c.net)}</b>${c.pct == null ? '' : `<small>${c.pct > 0 ? '+' : ''}${c.pct.toFixed(1)}%</small>`}` : '-'}</span></td><td><span><button class="btn" data-a="copyrec" data-v="${esc(r.id)}">다른 계좌로 복제</button></span></td></tr>`).join('')}</tbody></table>` : '<div class="empty"><p>조건에 맞는 기록이 없어요.</p></div>') + (Store.local ? `<p class="soft" style="margin-top:14px">${WHERE}</p>` : '');
}

function bars(rows) {
  const hi = Math.max(0, ...rows.map(r => r[1])), lo = Math.min(0, ...rows.map(r => r[1])), sp = hi - lo || 1, z = -lo / sp * 100;
  return rows.map(([k, v]) => `<div class="hb"><span>${esc(k)}</span><div class="t"><u style="left:${z}%"></u>${v ? `<i class="${v < 0 ? 'm' : ''}" style="left:${v < 0 ? z - -v / sp * 100 : z}%;width:${Math.abs(v) / sp * 100}%"></i>` : ''}</div><span class="n ${tone(v)}">${v ? sign(v) : '<span class="soft">-</span>'}</span></div>`).join('');
}
function stats() {
  if (!S.recOk) return '<p class="soft">기록을 불러오는 중이에요.</p>';
  const t = L.stats(S.recs, S.year), ys = [...new Set([L.today().slice(0, 4), S.year, ...Object.keys(t.years)])].sort().reverse(), by = o => Object.entries(o).sort((a, b) => b[1] - a[1]);
  const top = `<div class="bar"><h1>${S.year}년 수익</h1><span class="sp"></span><select id="year" aria-label="연도">${ys.map(y => `<option value="${y}"${y === S.year ? ' selected' : ''}>${y}년</option>`).join('')}</select></div>`;
  if (!Object.keys(t.years).length) return top + '<div class="empty"><p>매도 내역을 적으면 월별, 계좌별, 증권사별 수익이 여기에 나와요.</p><a class="btn" style="display:inline-block;text-decoration:none" href="#ledger">가계부로 가기</a></div>';
  return top + `<div class="fig"><div><span>순수익</span><b class="${tone(t.net)}">${sign(t.net)}</b></div><div><span>수익률 (공모가 기준)</span><b>${t.basis ? (t.net / t.basis * 100).toFixed(1) + '%' : '-'}</b></div><div><span>수익 낸 기록</span><b>${t.done ? `${t.done}건 중 ${t.win}건` : '-'}</b></div></div>
  <div class="two"><section><h2>월별 순수익</h2>${bars(t.months.map((v, i) => [`${i + 1}월`, v]))}</section><div class="grp" style="display:grid;gap:28px;align-content:start"><section><h2>계좌별</h2>${bars(by(t.owner)) || '<p class="soft">이 해의 기록이 없어요.</p>'}</section><section><h2>증권사별</h2>${bars(by(t.broker)) || '<p class="soft">이 해의 기록이 없어요.</p>'}</section><section><h2>연도별</h2>${bars(Object.entries(t.years).sort().map(([y, v]) => [y + '년', v]))}</section></div></div>
  <p class="soft" style="margin-top:20px">매도한 날짜를 기준으로 세금, 수수료, 청약 수수료를 뺀 금액이에요.</p>`;
}
function backup() {
  const r = rate();
  return `<div class="bar"><h1>백업·설정</h1></div><div class="two"><section><h2>내려받기</h2><p>가계부 기록 ${S.recs.length}건과 일정 ${S.stocks.length}종목을 파일로 보관해요.</p><div class="bar"><button class="btn" data-a="json">백업 파일 받기</button><button class="btn" data-a="csv">엑셀용 파일 받기</button></div></section>
  <section><h2>되살리기</h2><p>백업 파일을 고르면 그 안의 기록을 지금 기록에 합쳐요. 같은 기록은 백업 내용으로 바뀌어요.${Store.local ? ' 휴대폰과 PC 사이에서 기록을 옮길 때도 이렇게 하면 돼요.' : ''}</p>${S.editor ? '<label class="ck"><input type="checkbox" id="withs">공모주 일정도 백업 내용으로 되돌리기</label>' : ''}<label class="soft">백업 파일<br><input type="file" id="file" accept=".json,application/json"></label></section>
  <section><h2>세금과 수수료</h2><p>새 기록에 처음 채워지는 값이에요. 이미 쓴 기록은 바뀌지 않아요. 매도 수수료는 증권사마다 다르니 쓰시는 곳에 맞춰 고쳐 주세요.</p><form id="rates" class="f" style="max-width:420px"><label>거래세 (%)<input id="r-tax" inputmode="decimal" value="${r.tax}"></label><label>매도 수수료 (%)<input id="r-fee" inputmode="decimal" value="${r.fee}"></label><button class="btn w">저장</button></form></section>${S.editor ? '<section><h2>공개 사이트에 일정 올리기</h2><p>공개 사이트가 읽는 일정 파일이에요. 종목 일정과 휴일만 들어 있고 가계부 기록은 들어가지 않아요. 종목 메모는 함께 공개돼요.</p><button class="btn" data-a="sched">일정 파일 받기</button></section>' : ''}</div>`;
}

/* ---------- 종목 상세, 날짜 메뉴 ---------- */
function openHTML(h) { S.form = null; dlg.innerHTML = h; if (!dlg.open) dlg.showModal(); }
function showStock(id) {
  const s = stock(id); if (!s) return;
  const mine = recs().filter(x => x.r.stockId === id), row = (k, v) => v ? `<dt>${k}</dt><dd>${v}</dd>` : '';
  const q = encodeURIComponent(s.name + ' 공모주');
  openHTML(`<h2>${esc(s.name)}</h2><p class="soft">${s.spac ? '스팩' : '일반공모'}${s.withdrawn ? ' · 철회' : ''}</p><dl>${row('증권사', esc(L.brokers(s).join(', ')))}${row('청약', s.subStart ? md(s.subStart) + (s.subEnd && s.subEnd !== s.subStart ? ` ~ ${md(s.subEnd)}` : '') : '')}${s.withdrawn ? '' : row('환불', md(s.refund)) + row('상장', md(s.listing))}${row('희망가', s.low ? `${won(s.low)} ~ ${won(s.high)}원` : '')}${row('확정가', s.price ? `<span class="${L.priceClass(s)}">${won(s.price)}원</span>` : '')}${row('메모', esc(s.memo))}${row('내 기록', mine.map(({ r, c }) => `<button class="lk" data-a="rec" data-v="${esc(r.id)}">${esc([r.owner, r.broker].filter(Boolean).join(' ') || '계좌 미입력')}</button> ${c.status}`).join('<br>'))}</dl>
  <p><a href="https://search.naver.com/search.naver?where=news&query=${q}" target="_blank" rel="noopener">네이버 뉴스 보기</a> · <a href="https://dart.fss.or.kr/" target="_blank" rel="noopener">DART에서 회사명으로 공시 찾기</a></p>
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
    ${d.sells.map((x, i) => `<div class="sell"><label>매도일<input type="date" id="f-s${i}-date" data-s="${i}" data-k="date" value="${esc(x.date)}"></label>${[['price', '매도가'], ['qty', '수량'], ['cost', '비용 (비우면 자동)']].map(([k, l]) => `<label>${l}<input id="f-s${i}-${k}" data-s="${i}" data-k="${k}" data-t="num" inputmode="numeric" autocomplete="off" value="${esc(x[k])}"></label>`).join('')}<button type="button" class="btn" data-a="delsell" data-v="${i}">빼기</button></div>`).join('')}
    <button type="button" class="btn w" data-a="addsell">매도 추가</button>${fld(['tax', '거래세 (%)', 'rate'], d)}${fld(['fee', '매도 수수료 (%)', 'rate'], d)}${fld(['note', '메모', 'text', 'w'], d)}<div class="sum" id="sum"></div>`;
  }
  dlg.innerHTML = h + `<p class="err w" id="err" role="alert">${esc(F.err)}</p><div class="bar w" style="margin:0"><button class="btn go" id="save">저장</button><button type="button" class="btn" data-a="cancel">취소</button><span class="sp"></span>${F.isNew ? '' : `<button type="button" class="btn bad" data-a="del">지우기</button>`}</div></form>`;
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
async function download(filename, text, type) {
  if (Store.local) {
    const a = document.createElement('a'), u = URL.createObjectURL(new Blob([text], { type }));
    a.href = u; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); return;
  }
  const d = globalThis.claude?.use && await claude.use('downloads').catch(() => null);
  if (!d) return toast('이 화면에서는 파일을 받을 수 없어요. claude.ai에서 페이지를 열어 주세요.');
  try { await d.save({ filename, data: new Blob([text], { type }) }); } catch (e) { console.error(e); toast('파일을 받지 못했어요.'); }
}
const cell = v => { v = String(v ?? ''); if (/^[=+\-@]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
function csv() {
  const out = [['종목', '계좌', '증권사', '상태', '청약 마감일', '환불일', '상장일', '공모가', '청약 수량', '증거금', '배정 수량', '청약 수수료', '매도일', '매도가', '매도 수량', '세금·수수료', '매도 손익', '기록 순수익', '메모']];
  for (const { r, c } of recs()) (r.sells?.length ? r.sells : [null]).forEach((x, i) => out.push([r.name, r.owner, r.broker, c.status, r.subEnd, r.refund, r.listing, r.offer, r.qty, c.deposit, r.alloc, r.subFee, x?.date, x?.price, x?.qty, x && c.rows[i].cost, x && c.rows[i].net, i || !c.events.length ? '' : c.net, r.note]));
  return '\ufeff' + out.map(r => r.map(cell).join(',')).join('\r\n');
}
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
  mode(v) { S.mode = v; render(); },
  stock: showStock, day: showDay, close: shut, cancel,
  newstock(v) { const e = v ? L.nextBiz(v, 1, isHol) : ''; openForm('stock', { subStart: v || '', subEnd: e }, true); },
  editstock(v) { const s = stock(v); s && openForm('stock', s); },
  newrec(v) { const s = stock(v); openForm('rec', s ? { stockId: s.id, offer: s.price, broker: L.brokers(s).length === 1 ? L.brokers(s)[0] : '' } : {}, true); },
  rec(v) { const r = S.recs.find(r => r.id === v); r && openForm('rec', r); },
  copyrec(v) { const r = S.recs.find(r => r.id === v); if (!r) return; openForm('rec', { ...r, id: null, owner: '', alloc: null, sells: [] }, true); toast('계좌 주인을 바꾸고 저장해 주세요.'); },
  addsell() { const d = S.form.d, left = (num(d.alloc) || 0) - d.sells.reduce((a, x) => a + (num(x.qty) || 0), 0); d.sells.push({ date: stock(d.stockId)?.listing || d.listing || L.today(), price: '', qty: left > 0 ? won(left) : '', cost: '' }); S.form.dirty = true; drawForm(); $(`#f-s${d.sells.length - 1}-price`).focus(); },
  delsell(v) { S.form.d.sells.splice(+v, 1); S.form.dirty = true; drawForm(); },
  async del() {
    const F = S.form, st = F.kind === 'stock', o = st ? stock(F.id) : S.recs.find(r => r.id === F.id); if (!o) return shut();
    if (await tryDo(() => st ? Store.delStock(o.id) : Store.delRec(o.id), `${o.name} ${st ? '일정을' : '기록을'} 지웠어요.`, () => tryDo(() => st ? Store.saveStock(o) : Store.saveRec(o), '되돌렸어요.'))) shut();
  },
  async hol(v) { if (await tryDo(() => Store.saveHolidays({ ...S.hol, [v]: !isHol(v) }), '바꿨어요.')) shut(); },
  json() { download(`공모주백업_${L.today()}.json`, JSON.stringify({ app: 'gongmoju', v: 1, saved: L.today(), records: S.recs, stocks: S.stocks, settings: S.set }, null, 1), 'application/json'); },
  sched() { download('schedule.json', JSON.stringify({ saved: L.today(), stocks: S.stocks.map(cleanStock).filter(Boolean), holidays: S.hol }, null, 1), 'application/json'); },
  csv() { download(`공모주가계부_${L.today()}.csv`, csv(), 'text/csv'); }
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
main.addEventListener('change', e => { const t = e.target; if (['owner', 'status', 'year'].includes(t.id)) { S[t.id] = t.value; render(); } if (t.id === 'file' && t.files[0]) { restore(t.files[0]); t.value = ''; } });
addEventListener('hashchange', () => { render(); scrollTo(0, 0); });

const typing = () => ['r-tax', 'r-fee'].includes(document.activeElement?.id);
const upd = o => { Object.assign(S, o); if (!typing()) render(); };
function start(saved) {
  const keep = ['month', 'mode', 'q', 'owner', 'status', 'year', 'form'];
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
