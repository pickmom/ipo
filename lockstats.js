/* 통계 탭 '공모주 통계'의 보호예수 주제. 보호예수 해제 5거래일 전부터 10거래일 후까지의 주가를 모아 견준다. 공개 사이트에서만 쓴다.
   시세는 lock-prices.json(lockprices.js가 받는다), 해제 물량과 수요예측·발행실적 결과는 일정 자료에서 온다.
   모든 숫자는 중앙값이다. 몇 종목이 크게 올라 평균과 중앙값의 부호가 다른 때가 있어서다. */
const LockStats = (() => {
  const AFTER = 10, FEW = 5, LIKE = 10, SOON = 30, FIRST = 30;
  const X = { stocks: () => [], draw: null, asked: false, after: '1개월', net: false, by: 'pct', open: false, sort: 'new', all: false, more: false };
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), won = n => Math.round(n).toLocaleString('ko-KR');
  const key = s => String(s.name).replace(/기업인수목적/g, '스팩').replace(/주식회사|\(주\)|㈜|\s/g, '').toLowerCase();
  const months = a => a === '15일' ? .5 : parseInt(a, 10);
  const isN = v => typeof v === 'number' && isFinite(v);
  const median = a => { const l = a.filter(isN).sort((x, y) => x - y), n = l.length; return n ? (l[(n - 1) >> 1] + l[n >> 1]) / 2 : null; };

  /* 해제 한 건씩. 16거래일이 다 차고 물량이 공시에 있는 일반 공모주만. path와 mpath는 첫날(5거래일 전) 대비 %다. */
  function cases(stocks, lock, base = () => null) {
    const by = new Map(lock.stocks.map(p => [key(p) + p.listing, p])), out = [];
    for (const s of stocks) {
      const p = !s.withdrawn && !s.spac && s.listing && by.get(key(s) + s.listing); if (!p) continue;
      for (const r of p.releases) {
        const u = (s.lockups || []).find(u => u.after === r.after && u.date === r.release), at = r.at;
        if (!u || !at || r.dates.length - at <= AFTER) continue;
        let f = r.since || 1; const adj = r.close.map((c, i) => c / (f *= r.factor?.[i] || 1));   // 상장일 가격에 맞춘 값이라 공모가와 바로 견준다
        const ix = r.dates.map(d => lock.index?.[p.market]?.[d]), go = (l, a, b) => l[a] && l[b] ? (l[b] / l[a] - 1) * 100 : null;
        const offer = s.price || base(s), locks = s.result?.locks;
        out.push({
          id: s.id, name: s.name, after: r.after, date: r.dates[at], pct: isN(u.pct) && !s.lockPartial ? u.pct : null,
          pre: go(adj, 0, at), post: go(adj, at, at + AFTER), mpre: go(ix, 0, at), mpost: go(ix, at, at + AFTER),
          path: at === 5 ? adj.map((_, i) => go(adj, 0, i)) : null, mpath: at === 5 ? ix.map((_, i) => go(ix, 0, i)) : null,
          pos: offer ? (adj[at - 1] / offer - 1) * 100 : null, rate: s.check?.rate > 0 ? s.check.rate : null,
          held: Array.isArray(locks) && locks.length ? locks.filter(l => l.after !== '없음' && isN(l.pct)).reduce((t, l) => t + l.pct, 0) : null
        });
      }
    }
    return out;
  }
  /* 한 묶음의 숫자. net이면 같은 기간 자기 시장 지수의 등락률을 종목마다 뺀 값으로 셈한다. 너무 적은 묶음은 건수만 낸다. */
  function sum(l, net = false) {
    const pre = l.map(x => net ? isN(x.mpre) ? x.pre - x.mpre : null : x.pre).filter(isN), post = l.map(x => net ? isN(x.mpost) ? x.post - x.mpost : null : x.post).filter(isN), few = l.length < FEW;
    return { n: l.length, pre: few ? null : median(pre), post: few ? null : median(post), up: few || !post.length ? null : post.filter(v => v > 0).length / post.length * 100 };
  }
  const band = (k, cuts, names) => names.map((name, i) => ({ name, has: x => isN(x[k]) && x[k] >= (cuts[i - 1] ?? -Infinity) && x[k] < (cuts[i] ?? Infinity) }));
  const strong = x => (x.rate >= 1000) + (x.held >= 40), both = x => isN(x.rate) && isN(x.held);
  const SPLIT = {
    pct: { name: '풀리는 물량', head: '전체 주식 중<br>풀린 비율', out: '풀리는 물량을 공시에서 다 확인하지 못해', bands: band('pct', [1, 5, 10], ['1% 미만', '1~5%', '5~10%', '10% 이상']) },
    pos: { name: '공모가 대비 주가', head: '해제 전날<br>공모가 대비', out: '공모가를 몰라', bands: band('pos', [0, 50, 100], ['공모가 아래', '0~50% 위', '50~100% 위', '100% 넘게 위']) },
    rate: { name: '기관 경쟁률', head: '수요예측<br>기관 경쟁률', out: '기관 경쟁률을 확인하지 못해', bands: band('rate', [500, 1000], ['500 미만', '500~1,000', '1,000 이상']) },
    held: { name: '기관 확약', head: '배정 물량 중<br>확약 비율', out: '확약 비율을 확인하지 못해', bands: band('held', [10, 40], ['10% 미만', '10~40%', '40% 이상']) },
    good: { name: '경쟁률과 확약 함께', head: '1,000 이상,<br>40% 이상', out: '경쟁률이나 확약 비율을 확인하지 못해', bands: [['둘 다 해당', 2], ['하나만 해당', 1], ['둘 다 아님', 0]].map(([name, n]) => ({ name, has: x => both(x) && strong(x) === n })) }
  };
  /* 날마다의 중앙값. chart에 맞춰 { r, m }으로 낸다. */
  const flow = l => { const p = l.filter(x => x.path); return p.length ? p[0].path.map((_, i) => ({ r: median(p.map(x => x.path[i])), m: median(p.map(x => x.mpath[i])) })) : []; };
  /* 앞으로 풀릴 종목. 시점과 물량 구간이 같은 과거 사례를 붙이고, 그 사례가 LIKE건보다 적거나 물량을 모르면 시점만 같은 사례를 쓴다. */
  function upcoming(stocks, done, today, days = SOON) {
    const end = Logic.add(today, days), out = [];
    for (const s of stocks) {
      if (s.withdrawn || s.spac || !s.listing) continue;
      for (const u of s.lockups || []) {
        if (!u.date || u.date < today || u.date > end) continue;
        const same = done.filter(x => x.after === u.after), b = isN(u.pct) && !s.lockPartial ? SPLIT.pct.bands.find(b => b.has(u)) : null, near = b ? same.filter(b.has) : [], use = near.length >= LIKE;
        out.push({ id: s.id, name: s.name, date: u.date, after: u.after, pct: isN(u.pct) ? u.pct : null, part: !!s.lockPartial, band: use ? b.name : '', like: use ? near : same });
      }
    }
    return out.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name, 'ko'));
  }

  /* ---------- 화면 ---------- */
  const md = d => `${+d.slice(5, 7)}/${+d.slice(8)}(${'일월화수목금토'[Logic.dow(d)]})`, ymd = d => d.slice(2).replace(/-/g, '.');
  const text = v => { const t = v.toFixed(1), n = +t; return (n > 0 ? '+' : '') + (n ? t : '0.0'); };
  const td = v => isN(v) ? `<td class="n ${+v.toFixed(1) > 0 ? 'up' : +v.toFixed(1) < 0 ? 'down' : ''}">${text(v)}</td>` : '<td class="n">-</td>';
  const press = (k, v, on, t) => `<button class="btn" id="lks-${k}-${esc(v)}" data-ls="${k}" data-v="${esc(v)}" aria-pressed="${on}">${t}</button>`;
  const share = p => `${p < .1 ? '0.1% 미만' : p.toFixed(1).replace(/\.0$/, '') + '%'}`;
  const heads = first => `<thead><tr><th scope="col">${first}</th><th scope="col">건수</th><th scope="col">5일 전<br>→ 해제일</th><th scope="col">해제일<br>→ 10일 후</th><th scope="col">${X.net ? '지수보다<br>오른 비율' : '10일 후<br>오른 비율'}</th></tr></thead>`;
  const line = (name, t, cls = '') => `<tr${cls}><th scope="row">${name}</th><td class="n">${t.n}</td>${td(t.pre)}${td(t.post)}<td class="n">${t.up == null ? '-' : Math.round(t.up) + '%'}</td></tr>`;

  function soon(l) {
    if (!l.length) return '';
    const show = X.more ? l : l.slice(0, 10);
    return `<section class="lks"><h3>앞으로 ${SOON}일 안에 풀리는 종목 <span>${l.length}건</span></h3><p>오른쪽 숫자는 그 종목의 전망이 아니라, 해제 시점과 풀리는 물량이 비슷했던 <b>지난 사례의 중앙값</b>이에요.</p><p class="unit">%, ${X.net ? '지수를 뺀 값' : '주가 그대로'}</p>
    <table class="sct"><thead><tr><th scope="col">종목</th><th scope="col">지난<br>사례</th><th scope="col">5일 전<br>→ 해제일</th><th scope="col">해제일<br>→ 10일 후</th></tr></thead><tbody>${show.map(x => { const t = sum(x.like, X.net); return `<tr><th scope="row"><button class="lk" data-a="stock" data-v="${esc(x.id)}">${esc(x.name)}</button><small>${md(x.date)} · 상장 ${esc(x.after)}${x.pct == null ? '' : ` · ${share(x.pct)}${x.part ? ' (기관만)' : ''}`}</small></th><td class="n">${t.n ? `${t.n}건${x.band ? '' : '*'}` : '-'}</td>${td(t.pre)}${td(t.post)}</tr>`; }).join('')}</tbody></table>
    ${l.length > show.length ? `<div class="bar"><button class="btn go" id="lks-more" data-ls="more" data-v="1">나머지 ${l.length - show.length}건 더 보기</button></div>` : ''}
    <p class="more2">종목 이름 아래는 해제일, 해제 시점, 전체 주식 중 풀리는 비율이에요.${show.some(x => x.like.length && !x.band) ? ` *는 물량까지 비슷한 사례가 ${LIKE}건보다 적거나 물량을 몰라서, 해제 시점만 같은 사례를 모두 모은 거예요.` : ''}${show.some(x => !x.like.length) ? ' -는 견줄 지난 사례가 없는 해제예요. 상장 6개월 뒤까지만 모으고 있어요.' : ''}</p></section>`;
  }
  const ORDER = { new: ['최근 해제순', (a, b) => b.date.localeCompare(a.date)], up: ['10일 후 높은순', (a, b) => b.post - a.post], down: ['10일 후 낮은순', (a, b) => a.post - b.post] };
  function each(l) {
    if (!X.open) return `<div class="each"><button class="btn go" id="lks-open" data-ls="open" data-v="1">${esc(X.after)} 해제 종목별로 보기 (${l.length}건)</button></div>`;
    const all = [...l].sort((a, b) => ORDER[X.sort][1](a, b) || a.name.localeCompare(b.name, 'ko')), show = X.all ? all : all.slice(0, FIRST);
    return `<section class="lks" id="lks-each"><h3>${esc(X.after)} 해제 종목 <span>${l.length}건</span></h3><label class="sort" for="lkssort">순서<select id="lkssort">${Object.entries(ORDER).map(([v, [t]]) => `<option value="${v}"${v === X.sort ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
    <p class="unit">%, 주가 그대로</p><table class="sct"><thead><tr><th scope="col">종목</th><th scope="col">5일 전<br>→ 해제일</th><th scope="col">해제일<br>→ 10일 후</th><th scope="col">같은 때<br>지수</th></tr></thead><tbody>${show.map(x => `<tr><th scope="row"><button class="lk" data-a="stock" data-v="${esc(x.id)}">${esc(x.name)}</button><small>${ymd(x.date)} 해제${x.pct == null ? '' : ` · ${share(x.pct)}`}${x.pos == null ? '' : ` · 전날 공모가 대비 ${text(x.pos)}%`}</small></th>${td(x.pre)}${td(x.post)}${td(x.mpost)}</tr>`).join('')}</tbody></table>
    <p class="more2">같은 때 지수는 해제일부터 10일 후까지 코스피 종목은 코스피, 코스닥 종목은 코스닥의 등락률이에요.</p><div class="bar">${show.length < all.length ? `<button class="btn go" id="lks-all" data-ls="all" data-v="1">나머지 ${all.length - show.length}건 더 보기</button>` : ''}<button class="btn" id="lks-shut" data-ls="open" data-v="">종목 목록 접기</button></div></section>`;
  }

  let memo = null;
  function view(stocks) {
    const P = globalThis.LockPrices, wrap = h => `<section class="ret">${h}</section>`, head = '<h2 class="vh">보호예수</h2>';
    if (!X.asked) { X.asked = true; P.load().then(() => X.draw?.()); }
    if (P.state() === 'fail') { X.asked = false; return wrap(head + '<p>자료를 불러오지 못했어요. 인터넷 연결을 확인하고 새로 고침 해 주세요.</p>'); }
    if (!stocks.length || P.state() === 'wait' || Prices.state() === 'wait') return wrap(head + '<p>자료를 불러오는 중이에요.</p>');
    if (memo?.stocks !== stocks || memo.data !== P.data()) memo = { stocks, data: P.data(), l: cases(stocks, P.data(), s => { const b = Prices.find(s)?.base; return b > 0 ? b : null; }) };
    const l = memo.l, kinds = [...new Set(l.map(x => x.after))].sort((a, b) => months(a) - months(b)).filter(a => l.filter(x => x.after === a).length >= FEW), main = kinds.filter(a => l.filter(x => x.after === a).length >= 50);
    if (!main.length) return wrap(head + '<p>아직 모인 자료가 없어요.</p>');
    if (!main.includes(X.after)) X.after = main[0];
    const now = l.filter(x => x.after === X.after), cut = SPLIT[X.by], groups = cut.bands.map(b => [b.name, sum(now.filter(b.has), X.net)]), left = now.length - groups.reduce((t, [, g]) => t + g.n, 0), f = flow(now), names = new Set(l.map(x => x.id)).size;
    return wrap(`${head}<p>2024년부터 상장한 일반 공모주 ${names}종목이 보호예수가 풀릴 때 앞뒤로 어떻게 움직였는지 모았어요. 모두 ${l.length}건이에요.</p>
    <p class="tell">숫자는 모두 중앙값이에요. 순서대로 줄을 세웠을 때 한가운데 있는 종목의 값이라, 절반은 이보다 높고 절반은 낮았어요. 지난 기록이고 앞으로도 같다는 뜻은 아니에요.</p>
    <div class="seg lks-net" role="group" aria-label="지수와 견주기">${press('net', '', !X.net, '주가 그대로')}${press('net', '1', X.net, '지수를 뺀 값')}</div>
    <section><h3>해제 시점별</h3><p class="unit">%, ${X.net ? '같은 기간 지수 등락률을 뺀 값' : '주가 그대로'}</p><table class="sct">${heads('상장 뒤')}<tbody>${kinds.map(a => line(a, sum(l.filter(x => x.after === a), X.net))).join('')}</tbody></table>
    <p class="more2">15일은 상장한 지 얼마 안 된 때라, 보호예수와 관계없이 상장 직후 주가가 내려가는 시기와 겹쳐요.</p></section>
    <section class="lks"><h3>시점을 골라 자세히 보기</h3><div class="seg" role="group" aria-label="해제 시점">${main.map(a => press('after', a, a === X.after, a)).join('')}</div>
    <h4>날마다의 흐름${X.net ? ' (주가 그대로)' : ''}</h4><div class="px lks-c">${P.chart(f, 5, '지수', `${X.after} 해제 종목`)}</div>
    <details class="lk-all"><summary>날짜별 숫자 보기</summary><table class="sct"><thead><tr><th scope="col">거래일</th><th scope="col">종목</th><th scope="col">지수</th></tr></thead><tbody>${f.map((d, i) => `<tr><th scope="row">${i === 5 ? '해제일' : `${Math.abs(i - 5)}일 ${i < 5 ? '전' : '후'}`}</th>${i ? td(d.r) + td(d.m) : '<td class="n">0</td><td class="n">0</td>'}</tr>`).join('')}</tbody></table></details>
    <h4>조건별로 나눠 보기</h4><div class="seg" role="group" aria-label="나누는 조건">${Object.entries(SPLIT).map(([k, v]) => press('by', k, k === X.by, v.name)).join('')}</div>
    <p class="unit">%, ${X.net ? '지수를 뺀 값' : '주가 그대로'}</p><table class="sct">${heads(cut.head)}<tbody>${line(`${esc(X.after)} 전체`, sum(now, X.net), ' class="avg"')}${groups.map(([n, g]) => line(n, g)).join('')}</tbody></table>
    <p class="more2">${X.by === 'good' ? '기관 경쟁률이 1,000 대 1 이상인지, 기관이 배정받은 물량 중 의무보유 확약이 40% 이상인지로 나눴어요. ' : ''}건수가 적은 줄은 한두 종목에 숫자가 크게 달라져요.${groups.some(([, g]) => g.n < FEW) ? ` ${FEW}건보다 적으면 -로 두었어요.` : ''}${left ? ` ${cut.out} 뺀 종목이 ${left}건 있어요.` : ''}</p></section>
    ${each(now)}${soon(upcoming(stocks, l, Logic.today()))}
    <section class="base"><h3>이렇게 계산했어요</h3><ul>
    <li><b>5일 전 → 해제일</b>은 해제 5거래일 전 장마감에서 해제일 장마감까지, <b>해제일 → 10일 후</b>는 해제일 장마감에서 10거래일 후 장마감까지의 등락률이에요.</li>
    <li><b>지수를 뺀 값</b>은 종목마다 같은 기간의 지수 등락률을 뺀 값이에요. 코스피 종목은 코스피, 코스닥 종목은 코스닥과 견줘요. 0보다 낮으면 지수보다 더 내렸거나 덜 오른 거예요.</li>
    <li>한 종목이 15일, 1개월, 3개월처럼 여러 번 풀리면 시점마다 따로 셌어요.</li>
    <li>해제일은 상장일에 기간을 더해 계산했고, 그날 장이 쉬면 다음 거래일로 봤어요.</li>
    <li>무상증자나 액면분할로 바뀐 가격은 맞춰서 계산했어요.</li>
    <li>스팩, 해제 물량이 공시에서 확인되지 않은 종목, 해제 뒤 10거래일이 아직 지나지 않은 해제는 뺐어요. 상장 6개월 뒤까지의 해제만 모았어요.</li>
    <li>주가가 움직인 까닭이 보호예수 때문인지는 이 숫자만으로 알 수 없어요.</li>
    </ul><p>출처: <a href="https://www.data.go.kr/data/15094808/openapi.do" target="_blank" rel="noopener">금융위원회 주식시세정보</a>, <a href="https://www.data.go.kr/data/15094807/openapi.do" target="_blank" rel="noopener">지수시세정보</a>(공공데이터포털), 금융감독원 DART. 새 해제는 자동으로 더해져요.</p></section>`);
  }

  const DO = {
    net: v => { X.net = !!v; }, after: v => { X.after = v; X.all = false; }, by: v => { X.by = v; }, all: () => { X.all = true; }, more: () => { X.more = true; },
    open: v => { X.open = !!v; X.all = false; }
  };
  function on(o) {
    Object.assign(X, o);
    document.addEventListener('click', e => { const b = e.target.closest('button[data-ls]'); if (!b) return; DO[b.dataset.ls]?.(b.dataset.v); X.draw?.(); if (b.dataset.ls === 'open') document.querySelector(X.open ? '#lks-each' : '#lks-open')?.scrollIntoView({ block: X.open ? 'start' : 'center' }); });
    document.addEventListener('change', e => { if (e.target.id === 'lkssort') { X.sort = e.target.value; X.draw?.(); } });
    const show = (c, i) => {
      const l = flow(memo.l.filter(x => x.after === X.after)), k = Math.max(0, Math.min(l.length - 1, i)), d = l[k], g = k - 5; if (!d) return;
      LockPrices.cursor(c, k); c.nextElementSibling.innerHTML = `<b>${g ? `${Math.abs(g)}일 ${g < 0 ? '전' : '후'}` : '해제일'}</b> 종목 ${k ? text(d.r) : 0}%${d.m == null ? '' : ` · 지수 ${k ? text(d.m) : 0}%`}`;
    };
    LockPrices.point('.lks-c', show);
  }
  return { on, view, cases, sum, flow, upcoming, median, SPLIT };
})();
globalThis.LockStats = LockStats;
if (typeof module !== 'undefined') module.exports = LockStats;
