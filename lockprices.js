/* 보호예수 해제일 앞뒤 시세. 종목 창의 '보호예수 해제'를 펼쳤을 때만 lock-prices.json을 받는다. 공개 사이트에서만 쓴다.
   등락률은 종가로 셈한다. 무상증자나 액면분할로 거래소가 기준가를 바꾼 날(factor)은 그 비율을 나눠서 뺀다. */
const LockPrices = (() => {
  const L = Logic, AFTER = 10, esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), won = n => Math.round(n).toLocaleString('ko-KR');
  const key = s => String(s.name).replace(/기업인수목적/g, '스팩').replace(/주식회사|\(주\)|㈜|\s/g, '').toLowerCase();
  const md = s => `${+s.slice(5, 7)}/${+s.slice(8)}`, big = n => n >= 1e8 ? (n / 1e8).toFixed(1) + '억' : n >= 1e4 ? won(n / 1e4) + '만' : won(n);
  const within = u => u.after === '15일' || /^[1-6]개월$/.test(u.after);
  const pct = r => r == null ? '-' : `<span class="${r > 0 ? 'up' : r < 0 ? 'down' : ''}">${r > 0 ? '+' : ''}${r.toFixed(Math.abs(r) < 100 ? 1 : 0)}%</span>`;
  let data = null, job = null, failed = false, stock = null, picked = '';

  const ok = r => Array.isArray(r?.dates) && r.dates.length && r.dates.every(L.isDate) && ['close', 'volume', 'open'].every(k => r[k]?.length === r.dates.length) && r.close.every(v => v > 0) && r.at >= 0 && r.at < r.dates.length;
  /* 날짜마다 { date, close, volume, halt, r: 첫날 대비 %, m: 같은 기간 지수 % }. 첫날은 해제 5거래일 전이다. */
  function days(r, index) {
    let f = 1;
    const m0 = index?.[r.dates[0]];
    return r.dates.map((date, i) => {
      if (i && r.factor?.[i]) f *= r.factor[i];
      const m = index?.[date];
      return { date, close: r.close[i], adj: r.close[i] / f, volume: r.volume[i], halt: r.open[i] == null, r: (r.close[i] / f / r.close[0] - 1) * 100, m: m0 && m ? (m / m0 - 1) * 100 : null };
    });
  }
  const find = s => { const p = data?.stocks?.find(p => p.listing === s.listing && key(p) === key(s)); return p ? { ...p, releases: (p.releases || []).filter(r => ok(r) && s.lockups.some(u => u.after === r.after && u.date === r.release)) } : null; };

  function chart(l, at, name, me = '이 종목') {
    const vals = l.flatMap(d => [d.r, d.m ?? 0]), hi = Math.max(...vals, 0), lo = Math.min(...vals, 0), H = 170, P = 14, W = 500, n = at + AFTER;
    const x = i => 8 + i / n * (W - 16), y = v => P + (hi === lo ? .5 : (hi - v) / (hi - lo)) * (H - P * 2), path = k => l.map((d, i) => d[k] == null ? '' : `L${x(i).toFixed(1)} ${y(d[k]).toFixed(1)}`).join('').replace('L', 'M');
    const at100 = i => `${(x(i) / W * 100).toFixed(2)}%`, has = l.some(d => d.m != null);
    return `<div class="lk-g"><b class="k1">${me}</b>${has ? `<b class="k2">${name}</b>` : ''}</div>
    <div class="lk-c" data-n="${n}" tabindex="0" role="img" aria-label="해제 5거래일 전 종가를 0%로 둔 등락률 선 그래프. 숫자는 아래 표에 있어요."><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path class="z" d="M0 ${y(0)}H${W}"/><path class="rel" d="M${x(at)} 0V${H}"/>${has ? `<path class="mk" d="${path('m')}"/>` : ''}<path class="me" d="${path('r')}"/><path class="cur" d="" hidden/></svg><span style="left:${at100(at)}">해제일</span></div>
    <p class="lk-r" aria-live="polite">그래프를 누르면 그날 숫자가 나와요.</p>`;
  }

  function panel(p) {
    const l0 = p.releases, r = l0.find(r => r.after === picked) || l0.at(-1), kospi = p.market === 'KOSPI', name = kospi ? '코스피' : '코스닥';
    const l = days(r, data.index?.[kospi ? 'KOSPI' : 'KOSDAQ']), at = r.at, has = l.some(d => d.m != null), cols = [0, at, at + 5, at + AFTER];
    const head = [`${at}일 전`, '해제일', '5일 후', '10일 후'], row = (t, f) => `<tr><th scope="row">${t}</th>${cols.map(i => `<td>${l[i] ? f(l[i], i) : ''}</td>`).join('')}</tr>`;
    const cut = Object.keys(r.factor || {}).filter(i => +i > 0), rolled = r.dates[at] !== r.release;
    picked = r.after;
    return `<div class="seg" role="group" aria-label="해제 시점">${l0.map(x => `<button class="btn" data-lk="${esc(x.after)}" aria-pressed="${x === r}">${esc(x.after)}</button>`).join('')}</div>
    ${chart(l, at, name)}
    <table><thead><tr><td></td>${cols.map((i, k) => `<th scope="col">${head[k]}<small>${l[i] ? md(l[i].date) : ''}</small></th>`).join('')}</tr></thead><tbody>
    ${row('장마감', d => `<b>${won(d.close)}</b>`)}${row(`${at}일 전 대비`, (d, i) => i ? pct(d.r) : '')}${row('해제일 대비', (d, i) => i > at ? pct((d.adj / l[at].adj - 1) * 100) : '')}${has ? row(`${name}<br>(${at}일 전 대비)`, (d, i) => i ? pct(d.m) : '') : ''}${row('거래량', d => d.halt ? '-' : big(d.volume))}</tbody></table>
    ${cut.length ? `<p><b>${cut.map(i => md(r.dates[i])).join(', ')}에 무상증자, 액면분할 같은 일로 기준가가 바뀌었어요.</b> 장마감은 그날의 실제 가격이고, 등락률은 바뀐 만큼 맞춰서 계산했어요.</p>` : ''}
    <details class="lk-all"><summary>날짜별로 모두 보기</summary><table><thead><tr><th scope="col">날짜</th><th scope="col">장마감</th><th scope="col">${at}일 전 대비</th><th scope="col">거래량</th></tr></thead><tbody>${l.map((d, i) => `<tr${i === at ? ' class="on"' : ''}><th scope="row">${md(d.date)}${i === at ? ' 해제일' : ''}</th><td>${won(d.close)}</td><td>${i ? pct(d.r) : ''}</td><td>${d.halt ? '-' : big(d.volume)}</td></tr>`).join('')}</tbody></table></details>
    <p class="soft">날짜는 모두 거래일로 셌어요.${rolled ? ` ${md(r.release)}은 장이 쉬어서 다음 거래일 ${md(r.dates[at])}을 해제일로 봤어요.` : ''}${l.length <= at + AFTER ? ` ${md(l.at(-1).date)}까지 나왔어요.` : ''}${l.some(d => d.halt) ? ' 거래량 -는 거래가 없던 날이고, 가격은 그 전 가격이에요.' : ''} 가격은 원, 거래량은 주 단위예요. 하루 단위 주가이고 다음 영업일 오후에 올라와요. 출처: <a href="https://www.data.go.kr/data/15094808/openapi.do" target="_blank" rel="noopener">금융위원회 주식시세정보</a>${has ? ', <a href="https://www.data.go.kr/data/15094807/openapi.do" target="_blank" rel="noopener">지수시세정보</a>' : ''} (공공데이터포털, 공공누리 제1유형)</p>`;
  }

  function body(s) {
    if (failed) return '<p class="soft">주가를 불러오지 못했어요. 인터넷 연결을 확인하고 다시 열어 주세요.</p>';
    if (!data) return '<p class="soft">주가를 불러오는 중이에요.</p>';
    const p = find(s);
    if (p?.releases.length) return panel(p);
    return `<p class="soft">${s.lockups.some(u => within(u) && u.date && u.date < L.add(L.today(), -4)) ? '이 종목의 해제 전후 주가는 자료에서 찾지 못했어요.' : '첫 해제일이 지나면 다음 영업일 오후부터 나와요.'}</p>`;
  }
  /* 그래프에서 고른 날을 세로선으로 표시하고, 마우스·손가락·화살표 키로 고른 순번을 show에 넘긴다. 보호예수 통계(lockstats.js)도 함께 쓴다. */
  const cursor = (c, k) => { const cur = c.querySelector('.cur'); c.dataset.i = k; cur.removeAttribute('hidden'); cur.setAttribute('d', `M${8 + k / +c.dataset.n * 484} 0V170`); };
  function point(inside, show) {
    const chartOf = e => { const c = e.target.closest?.('.lk-c'); return c?.closest(inside) ? c : null; };
    const move = e => { const c = chartOf(e); if (!c) return; const b = c.getBoundingClientRect(); show(c, Math.round(((e.clientX - b.left) / b.width * 500 - 8) / 484 * +c.dataset.n)); };
    document.addEventListener('pointermove', move); document.addEventListener('pointerdown', move);
    document.addEventListener('keydown', e => { const c = chartOf(e), s = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (c && s) { e.preventDefault(); show(c, c.dataset.i == null ? 0 : +c.dataset.i + s); } });
  }
  const el = () => document.querySelector('.lkp > div'), draw = () => { const e = el(); if (e && stock) e.innerHTML = body(stock); };
  const load = () => job ??= fetch('lock-prices.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(j => { data = j; failed = false; }, e => { console.error(e); failed = true; job = null; });
  const html = s => {
    if (s.withdrawn || !s.listing || !s.lockups?.some(within)) return '';
    stock = s; picked = '';
    return '<section class="lkp px"><h4>해제 전후 주가</h4><div></div></section>';
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('toggle', e => { if (e.target.open && e.target.matches?.('details.rs') && e.target.querySelector('.lkp')) { failed = false; draw(); load().then(draw); } }, true);
    document.addEventListener('click', e => { const b = e.target.closest?.('[data-lk]'); if (!b) return; picked = b.dataset.lk; draw(); document.querySelector('.lkp [aria-pressed=true]')?.focus(); });
    point('.lkp', (c, i) => {
      const p = find(stock), r = p?.releases.find(r => r.after === picked); if (!r) return;
      const l = days(r, data.index?.[p.market === 'KOSPI' ? 'KOSPI' : 'KOSDAQ']), k = Math.max(0, Math.min(l.length - 1, i)), d = l[k], gap = k - r.at;
      cursor(c, k);
      c.nextElementSibling.innerHTML = `<b>${md(d.date)} ${gap ? `(${Math.abs(gap)}일 ${gap < 0 ? '전' : '후'})` : '(해제일)'}</b> ${won(d.close)}원 ${k ? pct(d.r) : ''}${k && d.m != null ? ` · ${p.market === 'KOSPI' ? '코스피' : '코스닥'} ${pct(d.m)}` : ''}`;
    });
  }
  return { html, days, chart, cursor, point, load, data: () => data, state: () => data ? 'ok' : failed ? 'fail' : 'wait' };
})();
globalThis.LockPrices = LockPrices;
if (typeof module !== 'undefined') module.exports = LockPrices;
