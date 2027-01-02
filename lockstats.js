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
        let f = r.since || 1; const cum = r.close.map((_, i) => f *= r.factor?.[i] || 1), adj = r.close.map((c, i) => c / cum[i]);   // 상장일 가격에 맞춘 값이라 공모가와 바로 견준다
        const ix = r.dates.map(d => lock.index?.[p.market]?.[d]), go = (l, a, b) => l[a] && l[b] ? (l[b] / l[a] - 1) * 100 : null;
        const offer = s.price || base(s), locks = s.result?.locks;
        out.push({
          id: s.id, name: s.name, after: r.after, date: r.dates[at], pct: isN(u.pct) && !s.lockPartial ? u.pct : null,
          pre: go(adj, 0, at), post: go(adj, at, at + AFTER), mpre: go(ix, 0, at), mpost: go(ix, at, at + AFTER),
          dates: r.dates, close: r.close, day: adj.map((_, i) => i ? go(adj, i - 1, i) : null), mday: ix.map((_, i) => i ? go(ix, i - 1, i) : null), from: adj.map((_, i) => go(adj, 0, i)), at,
          path: at === 5 ? adj.map((_, i) => go(adj, 0, i)) : null, mpath: at === 5 ? ix.map((_, i) => go(ix, 0, i)) : null,
          /* 그날 실제로 거래된 가격. 무상증자 등이 있었으면 공모가도 해제 전날 기준으로 맞춘 값(fit)을 함께 둔다. moved는 이 기간 안에 기준가가 바뀐 것. */
          won: [r.close[0], r.close[at], r.close[at + AFTER]], offer: offer || null, fit: offer && Math.abs(cum[at - 1] - 1) > .005 ? offer * cum[at - 1] : null, moved: cum[at + AFTER] !== cum[0],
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
    held: { name: '최종 의무보유확약률', head: '최종<br>의무보유<br>확약률', out: '최종 의무보유확약률을 확인하지 못해', bands: band('held', [10, 40], ['10% 미만', '10~40%', '40% 이상']) },
    good: { name: '기관 경쟁률과 최종 의무보유확약률', head: '1,000 이상,<br>40% 이상', out: '기관 경쟁률이나 최종 의무보유확약률을 확인하지 못해', bands: [['둘 다 해당', 2], ['하나만 해당', 1], ['둘 다 아님', 0]].map(([name, n]) => ({ name, has: x => both(x) && strong(x) === n })) }
  };
  /* 날마다의 중앙값. chart에 맞춰 { r, m }으로 낸다. */
  const flow = l => { const p = l.filter(x => x.path); return p.length ? p[0].path.map((_, i) => ({ r: median(p.map(x => x.path[i])), m: median(p.map(x => x.mpath[i])) })) : []; };
  /* 거래일마다 { n: 해제일에서 떨어진 날수, day: 전날 대비 중앙값, cum: 5일 전 대비 중앙값, down: 전날보다 내린 비율, m: 지수의 5일 전 대비 중앙값 }. net이면 지수를 뺀 값으로 셈한다. */
  function daily(l, net = false) {
    const p = l.filter(x => x.path), less = (a, b) => net ? isN(a) && isN(b) ? a - b : null : a;
    return p.length ? p[0].path.map((_, i) => {
      const d = i ? p.map(x => less(x.day[i], x.mday[i])).filter(isN) : [];
      return { n: i - 5, day: median(d), cum: i ? median(p.map(x => less(x.path[i], x.mpath[i]))) : 0, down: d.length ? d.filter(v => v < 0).length / d.length * 100 : null, m: i ? median(p.map(x => x.mpath[i])) : 0 };
    }) : [];
  }
  /* 앞으로 풀릴 종목. 시점과 물량 구간이 같은 과거 사례를 붙이고, 그 사례가 LIKE건보다 적거나 물량을 모르면 시점만 같은 사례를 쓴다. */
  function upcoming(stocks, done, today, { days = SOON, lock, base = () => null } = {}) {
    const end = Logic.add(today, days), by = new Map((lock?.stocks || []).map(p => [key(p) + p.listing, p])), last = new Map((lock?.last || []).map(p => [key(p) + p.listing, p])), out = [];
    /* 최근 주가가 있으면 그날까지, 없으면 지난 해제 때까지 모은 시세에서 무상증자 등으로 바뀐 비율. 공모가의 조정 값에 쓴다. */
    const scale = s => { const r = by.get(key(s) + s.listing)?.releases.at(-1); return r ? Object.values(r.factor || {}).reduce((t, f) => t * f, r.since || 1) : 1; };
    for (const s of stocks) {
      if (s.withdrawn || s.spac || !s.listing) continue;
      const offer = s.price || base(s), now = last.get(key(s) + s.listing), k = now ? now.factor || 1 : scale(s);
      for (const u of s.lockups || []) {
        if (!u.date || u.date < today || u.date > end) continue;
        const same = done.filter(x => x.after === u.after), b = isN(u.pct) && !s.lockPartial ? SPLIT.pct.bands.find(b => b.has(u)) : null, near = b ? same.filter(b.has) : [], use = near.length >= LIKE;
        out.push({ id: s.id, name: s.name, offer: offer || null, fit: offer && Math.abs(k - 1) > .005 ? offer * k : null, now: now ? { date: now.date, close: now.close, halt: !!now.halt, pos: offer ? (now.close / (offer * k) - 1) * 100 : null } : null, date: u.date, after: u.after, pct: isN(u.pct) ? u.pct : null, part: !!s.lockPartial, band: use ? b.name : '', like: use ? near : same });
      }
    }
    return out.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name, 'ko'));
  }

  /* ---------- 화면 ---------- */
  const md = d => `${+d.slice(5, 7)}/${+d.slice(8)}(${'일월화수목금토'[Logic.dow(d)]})`, ymd = d => d.slice(2).replace(/-/g, '.');
  const text = v => { const t = v.toFixed(1), n = +t; return (n > 0 ? '+' : '') + (n ? t : '0.0'); };
  const td = v => isN(v) ? `<td class="n ${+v.toFixed(1) > 0 ? 'up' : +v.toFixed(1) < 0 ? 'down' : ''}">${text(v)}</td>` : '<td class="n">-</td>';
  /* 가격과 그 아래 등락률 */
  const at = (price, v) => `<td class="n">${price == null ? '' : `<b>${won(price)}</b>`}${v === undefined ? '' : isN(v) ? `<span class="${+v.toFixed(1) > 0 ? 'up' : +v.toFixed(1) < 0 ? 'down' : ''}">${text(v)}%</span>` : '-'}</td>`;
  const offer = x => x.offer ? `<span>공모가 ${won(x.offer)}원${x.fit ? ` (조정 ${won(x.fit)}원)` : ''}</span>` : '';
  const press = (k, v, on, t) => `<button class="btn" id="lks-${k}-${esc(v)}" data-ls="${k}" data-v="${esc(v)}" aria-pressed="${on}">${t}</button>`;
  const share = p => `${p < .1 ? '0.1% 미만' : p.toFixed(1).replace(/\.0$/, '') + '%'}`;
  const heads = first => `<thead><tr><th scope="col">${first}</th><th scope="col">건수</th><th scope="col">5일 전<br>→ 해제일</th><th scope="col">해제일<br>→ 10일 후</th><th scope="col">${X.net ? '지수보다<br>오른 비율' : '10일 후<br>오른 비율'}</th></tr></thead>`;
  /* 건수를 누르면 그 숫자에 들어간 종목을 창으로 보여 준다. 화면을 그릴 때마다 LISTS에 목록을 올려 둔다. */
  const LISTS = new Map(), D = { id: '', sort: 'new', all: false, top: 0 };
  function count(id, list, title, sub, by = '', unit = '') {
    if (!list.length) return unit ? '-' : '0';
    LISTS.set(id, { list, title, sub, by });
    return `<button class="lk ct" id="lks-ct-${esc(id)}" data-ls="cases" data-v="${esc(id)}" aria-label="${esc(title)} ${list.length}건 종목 보기">${list.length}${unit}</button>`;
  }
  const line = (name, t, n, cls = '') => `<tr${cls}><th scope="row">${name}</th><td class="n">${n}</td>${td(t.pre)}${td(t.post)}<td class="n">${t.up == null ? '-' : Math.round(t.up) + '%'}</td></tr>`;

  function soon(l) {
    if (!l.length) return '';
    const show = X.more ? l : l.slice(0, 10), asOf = l.reduce((d, x) => x.now && x.now.date > d ? x.now.date : d, '');
    const recent = x => x.now ? `<span class="lks-n">최근 ${won(x.now.close)}원${isN(x.now.pos) ? ` <i class="${+x.now.pos.toFixed(1) > 0 ? 'up' : +x.now.pos.toFixed(1) < 0 ? 'down' : ''}">${text(x.now.pos)}%</i>` : ''}${x.now.halt ? ' (거래정지)' : x.now.date < asOf ? ` (${+x.now.date.slice(5, 7)}/${+x.now.date.slice(8)} 주가)` : ''}</span>` : '';
    return `<section class="lks"><h3>앞으로 ${SOON}일 안에 풀리는 종목 <span>${l.length}건</span></h3>${asOf ? `<p><b>최근</b>은 ${md(asOf)} 장마감 주가이고, 옆의 %는 공모가와 비교한 값이에요.</p>` : ''}<p>오른쪽 등락률은 그 종목의 전망이 아니라 해제 시점과 풀리는 물량이 비슷했던 <b>다른 종목들의 지난 기록</b>이에요. <b>건수를 누르면</b> 그 사례의 종목과 주가가 나와요.</p><p class="unit">%, ${X.net ? '지수를 뺀 값' : '주가 그대로'}</p>
    <table class="sct lks-p lks-u"><thead><tr><td></td><th colspan="3" scope="colgroup">비슷한 지난 사례의 중앙값</th></tr><tr><th scope="col">종목</th><th scope="col">사례</th><th scope="col">5일 전<br>→ 해제일</th><th scope="col">해제일<br>→ 10일 후</th></tr></thead><tbody>${show.map(x => { const t = sum(x.like, X.net); return `<tr><th scope="row"><button class="lk" data-a="stock" data-v="${esc(x.id)}">${esc(x.name)}</button>${offer(x)}${recent(x)}<small>${md(x.date)} · 상장 ${esc(x.after)}${x.pct == null ? '' : ` · ${share(x.pct)}${x.part ? ' (기관만)' : ''}`}</small></th><td class="n">${count(`u-${x.id}-${x.after}`, x.like, `${x.name}과 비슷한 지난 사례`.replace(/(.)과 /, (_, c) => c + ((c.charCodeAt(0) - 44032) % 28 ? '과 ' : '와 ')), x.band ? `상장 ${x.after} 뒤에 전체 주식의 ${x.band}가 풀린 종목이에요.` : `상장 ${x.after} 뒤에 풀린 종목 전체예요. 물량은 서로 달라요.`, '', x.band ? '건' : '건*')}</td>${td(t.pre)}${td(t.post)}</tr>`; }).join('')}</tbody></table>
    ${l.length > show.length ? `<div class="bar"><button class="btn go" id="lks-more" data-ls="more" data-v="1">나머지 ${l.length - show.length}건 더 보기</button></div>` : ''}
    <p class="more2">종목 이름 아래는 해제일, 해제 시점, 전체 주식 중 풀리는 비율이에요.${show.some(x => x.fit) ? ' 공모가 옆의 조정은 상장 뒤 무상증자나 액면분할이 있어, 공모가를 지금 주식 수에 맞춰 바꾼 값이에요.' : ''}${show.some(x => x.like.length && !x.band) ? ` *는 물량까지 비슷한 사례가 ${LIKE}건보다 적거나 물량을 몰라서, 해제 시점만 같은 사례를 모두 모은 거예요.` : ''}${show.some(x => !x.like.length) ? ' -는 견줄 지난 사례가 없는 해제예요. 상장 6개월 뒤까지만 모으고 있어요.' : ''}</p></section>`;
  }
  const ORDER = { new: ['최근 해제순', (a, b) => b.date.localeCompare(a.date)], up: ['10일 후 높은순', (a, b) => b.post - a.post], down: ['10일 후 낮은순', (a, b) => a.post - b.post] };
  function each(l) {
    if (!X.open) return `<div class="each"><button class="btn go" id="lks-open" data-ls="open" data-v="1">${esc(X.after)} 해제 종목별로 보기 (${l.length}건)</button></div>`;
    return `<section class="lks" id="lks-each"><h3>${esc(X.after)} 해제 종목 <span>${l.length}건</span></h3>${table(l, X.sort, X.all, 'lkssort', 'all', X.by)}<button class="btn" id="lks-shut" data-ls="open" data-v="">종목 목록 접기</button></div></section>`;
  }
  /* 종목 하나의 날짜별 주가. 펼친 종목은 OPEN에 기억한다. */
  const OPEN = new Set(), mark = v => isN(v) ? `<div role="cell" class="${+v.toFixed(1) > 0 ? 'up' : +v.toFixed(1) < 0 ? 'down' : ''}">${text(v)}%</div>` : '<div role="cell"></div>';
  const each16 = x => `<tr class="dy"><td colspan="5"><div role="table" aria-label="${esc(x.name)} 날짜별 주가"><div role="row" class="h"><div role="columnheader">거래일</div><div role="columnheader">장마감</div><div role="columnheader">전날<br>대비</div><div role="columnheader">5일 전<br>대비</div></div>${x.dates.map((d, i) => `<div role="row"${i === x.at ? ' class="on"' : ''}><div role="rowheader">${when(i - x.at)}<small>${+d.slice(5, 7)}/${+d.slice(8)}</small></div><div role="cell"><b>${won(x.close[i])}</b></div>${mark(x.day[i])}${mark(i ? x.from[i] : null)}</div>`).join('')}</div></td></tr>`;
  /* 종목마다 공모가, 세 시점의 주가, 등락률. 맨 끝의 버튼 줄(.bar)은 부르는 쪽에서 닫는다. by로 나눈 값이 기본 줄에 없으면 덧붙인다. */
  function table(l, sort, whole, pick, more, by) {
    const all = [...l].sort((a, b) => ORDER[sort][1](a, b) || a.name.localeCompare(b.name, 'ko')), show = whole ? all : all.slice(0, FIRST);
    const extra = x => [['rate', 'good'].includes(by) && x.rate != null && `경쟁률 ${won(x.rate)}`, ['held', 'good'].includes(by) && x.held != null && `최종 의무보유확약률 ${+x.held.toFixed(1)}%`].filter(Boolean).map(t => ` · <i>${t}</i>`).join('');
    return `<label class="sort" for="${pick}">순서<select id="${pick}">${Object.entries(ORDER).map(([v, [t]]) => `<option value="${v}"${v === sort ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
    <p>해제일의 등락률은 5일 전과, 10일 후의 등락률은 해제일과 비교한 값이에요.</p>
    <p class="unit">주가는 장마감, 원</p><table class="sct lks-p"><thead><tr><th scope="col">종목</th><th scope="col">5일 전</th><th scope="col">해제일</th><th scope="col">10일 후</th><th scope="col">지수</th></tr></thead><tbody>${show.map(x => `<tr><th scope="row"><button class="lk" data-a="stock" data-v="${esc(x.id)}">${esc(x.name)}</button>${offer(x)}<small>${ymd(x.date)} 해제${x.pct == null ? '' : ` · <i>${share(x.pct)} 풀림</i>`}${x.pos == null ? '' : ` · <i>전날 공모가 대비 ${text(x.pos)}%</i>`}${extra(x)}${x.moved ? '<br>이 기간에 무상증자 등이 있어 등락률은 맞춰서 계산했어요.' : ''}</small><button class="lk ct dyb" id="${pick}-${esc(x.id)}-${esc(x.after)}" data-ls="days" data-v="${esc(x.id)}/${esc(x.after)}" aria-expanded="${OPEN.has(`${x.id}/${x.after}`)}">${OPEN.has(`${x.id}/${x.after}`) ? '날짜별 주가 접기' : '날짜별 주가 보기'}</button></th>${at(x.won[0])}${at(x.won[1], x.pre)}${at(x.won[2], x.post)}${at(null, x.mpost)}</tr>${OPEN.has(`${x.id}/${x.after}`) ? each16(x) : ''}`).join('')}</tbody></table>
    <p class="more2">지수는 해제일부터 10일 후까지의 등락률이에요. 코스피 종목은 코스피, 코스닥 종목은 코스닥이에요.${show.some(x => x.fit) ? ' 공모가 옆의 조정은 상장 뒤 무상증자나 액면분할이 있어, 공모가를 해제 전날 주식 수에 맞춰 바꾼 값이에요.' : ''}</p><div class="bar">${show.length < all.length ? `<button class="btn go" id="lks-${more}" data-ls="${more}" data-v="1">나머지 ${all.length - show.length}건 더 보기</button>` : ''}`;
  }

  const when = n => n ? `${Math.abs(n)}일 ${n < 0 ? '전' : '후'}` : '해제일';
  function days(l) {
    const all = daily(l, X.net), show = X.long ? all : all.filter(d => d.n <= 5);
    return `<p class="unit">%, 중앙값, ${X.net ? '지수를 뺀 값' : '주가 그대로'}</p><table class="sct"><thead><tr><th scope="col">거래일</th><th scope="col">전날<br>대비</th><th scope="col">5일 전<br>대비</th><th scope="col">${X.net ? '지수보다<br>내린 비율' : '전날보다<br>내린 비율'}</th>${X.net ? '' : '<th scope="col">지수<br>(5일 전 대비)</th>'}</tr></thead><tbody>${show.map(d => `<tr${d.n ? '' : ' class="avg"'}><th scope="row">${when(d.n)}</th>${d.n === -5 ? '<td class="n">기준</td><td class="n">0.0</td><td class="n">-</td>' : `${td(d.day)}${td(d.cum)}<td class="n">${d.down == null ? '-' : Math.round(d.down) + '%'}</td>`}${X.net ? '' : d.n === -5 ? '<td class="n">0.0</td>' : td(d.m)}</tr>`).join('')}</tbody></table>
    <div class="bar"><button class="btn" id="lks-long" data-ls="long" data-v="${X.long ? '' : '1'}">${X.long ? '5일 후까지만 보기' : '10일 후까지 모두 보기'}</button></div>
    <p class="more2">전날 대비를 모두 더해도 5일 전 대비와 같지 않아요. 날마다 한가운데 있는 종목이 달라서예요.</p>`;
  }
  const WHAT = { pct: '전체 주식 가운데 그때 풀린 비율로 나눈 종목이에요.', pos: '해제 전날 주가가 공모가보다 얼마나 높거나 낮았는지로 나눈 종목이에요.', rate: '수요예측 때 기관 경쟁률로 나눈 종목이에요.', held: '기관이 배정받은 물량으로 계산한 최종 의무보유확약률로 나눈 종목이에요.', good: '기관 경쟁률 1,000 대 1 이상, 최종 의무보유확약률 40% 이상에 해당하는지로 나눈 종목이에요.' };
  function casebox() {
    const o = LISTS.get(D.id), d = document.querySelector('#dlg'); if (!o) return;
    const t = sum(o.list), say = v => isN(v) ? `<b class="${v > 0 ? 'up' : v < 0 ? 'down' : ''}">${text(v)}%</b>` : '-';
    d.innerHTML = `<div class="ret lks-d"><h2>${esc(o.title)}</h2><p>${esc(o.sub)} 모두 ${o.list.length}건이에요.</p>${t.pre == null ? '' : `<p>중앙값(주가 그대로)은 5일 전에서 해제일까지 ${say(t.pre)}, 해제일에서 10일 후까지 ${say(t.post)}예요.</p>`}${table(o.list, D.sort, D.all, 'lksdsort', 'dall', o.by)}<button class="btn" data-a="close">닫기</button></div></div>`;
    if (!d.open) d.showModal();
  }

  let memo = null;
  const base = s => { const b = Prices.find(s)?.base; return b > 0 ? b : null; };
  function view(stocks) {
    const P = globalThis.LockPrices, wrap = h => `<section class="ret">${h}</section>`, head = '<h2 class="vh">보호예수</h2>';
    if (!X.asked) { X.asked = true; P.load().then(() => X.draw?.()); }
    if (P.state() === 'fail') { X.asked = false; return wrap(head + '<p>자료를 불러오지 못했어요. 인터넷 연결을 확인하고 새로 고침 해 주세요.</p>'); }
    if (!stocks.length || P.state() === 'wait' || Prices.state() === 'wait') return wrap(head + '<p>자료를 불러오는 중이에요.</p>');
    if (memo?.stocks !== stocks || memo.data !== P.data()) memo = { stocks, data: P.data(), l: cases(stocks, P.data(), base) };
    LISTS.clear();
    const l = memo.l, kinds = [...new Set(l.map(x => x.after))].sort((a, b) => months(a) - months(b)).filter(a => l.filter(x => x.after === a).length >= FEW), main = kinds.filter(a => l.filter(x => x.after === a).length >= 50);
    if (!main.length) return wrap(head + '<p>아직 모인 자료가 없어요.</p>');
    if (!main.includes(X.after)) X.after = main[0];
    const now = l.filter(x => x.after === X.after), cut = SPLIT[X.by], groups = cut.bands.map(b => [b.name, sum(now.filter(b.has), X.net), now.filter(b.has)]), left = now.length - groups.reduce((t, [, g]) => t + g.n, 0), f = flow(now), names = new Set(l.map(x => x.id)).size;
    return wrap(`${head}<p>2024년부터 상장한 일반 공모주 ${names}종목이 보호예수가 풀릴 때 앞뒤로 어떻게 움직였는지 모았어요. 모두 ${l.length}건이에요.</p>
    <p class="tell">숫자는 모두 중앙값이에요. 순서대로 줄을 세웠을 때 한가운데 있는 종목의 값이라, 절반은 이보다 높고 절반은 낮았어요. 지난 기록이고 앞으로도 같다는 뜻은 아니에요.</p>
    <div class="seg lks-net" role="group" aria-label="지수와 비교하기">${press('net', '', !X.net, '주가 그대로')}${press('net', '1', X.net, '지수를 뺀 값')}</div>
    <section><h3>해제 시점별</h3><p class="unit">%, ${X.net ? '같은 기간 지수 등락률을 뺀 값' : '주가 그대로'}</p><table class="sct">${heads('상장 뒤')}<tbody>${kinds.map(a => { const g = l.filter(x => x.after === a); return line(a, sum(g, X.net), count(`p-${a}`, g, `상장 ${a} 해제`, '이 시점에 보호예수가 풀린 종목 전체예요.')); }).join('')}</tbody></table>
    <p class="more2"><b>건수를 누르면</b> 그 숫자에 들어간 종목의 공모가와 주가가 나와요. 15일은 상장한 지 얼마 안 된 때라, 보호예수와 관계없이 상장 직후 주가가 내려가는 시기와 겹쳐요.</p></section>
    <section class="lks"><h3>시점을 골라 자세히 보기</h3><div class="seg" role="group" aria-label="해제 시점">${main.map(a => press('after', a, a === X.after, a)).join('')}</div>
    <h4>날마다의 흐름${X.net ? ' (주가 그대로)' : ''}</h4><div class="px lks-c">${P.chart(f, 5, '지수', `${X.after} 해제 종목`)}</div>
    ${days(now)}
    <h4>조건별로 나눠 보기</h4><div class="seg" role="group" aria-label="나누는 조건">${Object.entries(SPLIT).map(([k, v]) => press('by', k, k === X.by, v.name)).join('')}</div>
    <p class="unit">%, ${X.net ? '지수를 뺀 값' : '주가 그대로'}</p><table class="sct">${heads(cut.head)}<tbody>${line(`${esc(X.after)} 전체`, sum(now, X.net), count('c-all', now, `상장 ${X.after} 해제`, '이 시점에 보호예수가 풀린 종목 전체예요.', X.by), ' class="avg"')}${groups.map(([n, g, on], i) => line(n, g, count(`c-${i}`, on, `상장 ${X.after} 해제 · ${cut.name}: ${n}`, WHAT[X.by], X.by))).join('')}</tbody></table>
    <p class="more2">${X.by === 'good' ? '기관 경쟁률이 1,000 대 1 이상인지, 최종 의무보유확약률이 40% 이상인지로 나눴어요. ' : ''}건수가 적은 줄은 한두 종목에 숫자가 크게 달라져요.${groups.some(([, g]) => g.n < FEW) ? ` ${FEW}건보다 적으면 -로 두었어요.` : ''}${left ? ` ${cut.out} 뺀 종목이 ${left}건 있어요.` : ''}</p></section>
    ${each(now)}${soon(upcoming(stocks, l, Logic.today(), { lock: P.data(), base }))}
    <section class="base"><h3>이렇게 계산했어요</h3><ul>
    <li><b>5일 전 → 해제일</b>은 해제 5거래일 전 장마감에서 해제일 장마감까지, <b>해제일 → 10일 후</b>는 해제일 장마감에서 10거래일 후 장마감까지의 등락률이에요.</li>
    <li><b>지수를 뺀 값</b>은 종목마다 같은 기간의 지수 등락률을 뺀 값이에요. 코스피 종목은 코스피, 코스닥 종목은 코스닥과 비교해요. 0보다 낮으면 지수보다 더 내렸거나 덜 오른 거예요.</li>
    <li>한 종목이 15일, 1개월, 3개월처럼 여러 번 풀리면 시점마다 따로 셌어요.</li>
    <li>해제일은 상장일에 기간을 더해 계산했고, 그날 장이 쉬면 다음 거래일로 봤어요.</li>
    <li>무상증자나 액면분할로 바뀐 가격은 맞춰서 계산했어요.</li>
    <li>스팩, 해제 물량이 공시에서 확인되지 않은 종목, 해제 뒤 10거래일이 아직 지나지 않은 해제는 뺐어요. 상장 6개월 뒤까지의 해제만 모았어요.</li>
    <li>주가가 움직인 까닭이 보호예수 때문인지는 이 숫자만으로 알 수 없어요.</li>
    </ul><p>출처: <a href="https://www.data.go.kr/data/15094808/openapi.do" target="_blank" rel="noopener">금융위원회 주식시세정보</a>, <a href="https://www.data.go.kr/data/15094807/openapi.do" target="_blank" rel="noopener">지수시세정보</a>(공공데이터포털), 금융감독원 DART. 새 해제는 자동으로 더해져요.</p></section>`);
  }

  const DO = {
    long: v => { X.long = !!v; },
    net: v => { X.net = !!v; }, after: v => { X.after = v; X.all = false; }, by: v => { X.by = v; }, all: () => { X.all = true; }, more: () => { X.more = true; },
    open: v => { X.open = !!v; X.all = false; }
  };
  function on(o) {
    Object.assign(X, o);
    const dlg = document.querySelector('#dlg'), BOX = {
      cases: v => { Object.assign(D, { id: v, sort: 'new', all: false }); casebox(); dlg.scrollTop = 0; },
      dall: () => { const y = dlg.scrollTop; D.all = true; casebox(); dlg.scrollTop = y; },
      back: () => { casebox(); dlg.scrollTop = D.top; }
    };
    /* 사례 창에서 종목을 열면 돌아오는 버튼을 붙인다. 종목 창은 app.js가 그리므로 그 전에 자리를 기억한다. */
    document.addEventListener('click', e => {
      if (!e.target.closest('.lks-d [data-a=stock]')) return;
      D.top = dlg.scrollTop; setTimeout(() => dlg.insertAdjacentHTML('afterbegin', '<p class="lks-b"><button class="btn" data-ls="back">‹ 사례 목록으로</button></p>'));
    }, true);
    document.addEventListener('click', e => {
      const b = e.target.closest('button[data-ls]'), k = b?.dataset.ls; if (!b) return;
      if (k === 'days') {
        const v = b.dataset.v, id = b.id, box = b.closest('.lks-d'), y = dlg.scrollTop; OPEN.has(v) ? OPEN.delete(v) : OPEN.add(v);
        if (box) { casebox(); dlg.scrollTop = y; } else X.draw?.();
        return document.getElementById(id)?.focus({ preventScroll: true });
      }
      if (BOX[k]) return BOX[k](b.dataset.v);
      DO[k]?.(b.dataset.v); X.draw?.(); if (k === 'open') document.querySelector(X.open ? '#lks-each' : '#lks-open')?.scrollIntoView({ block: X.open ? 'start' : 'center' });
    });
    document.addEventListener('change', e => {
      if (e.target.id === 'lkssort') { X.sort = e.target.value; X.draw?.(); }
      if (e.target.id === 'lksdsort') { D.sort = e.target.value; casebox(); document.querySelector('#lksdsort').focus(); }
    });
    const show = (c, i) => {
      const l = flow(memo.l.filter(x => x.after === X.after)), k = Math.max(0, Math.min(l.length - 1, i)), d = l[k], g = k - 5; if (!d) return;
      LockPrices.cursor(c, k); c.nextElementSibling.innerHTML = `<b>${g ? `${Math.abs(g)}일 ${g < 0 ? '전' : '후'}` : '해제일'}</b> 종목 ${k ? text(d.r) : 0}%${d.m == null ? '' : ` · 지수 ${k ? text(d.m) : 0}%`}`;
    };
    LockPrices.point('.lks-c', show);
  }
  return { on, view, cases, sum, flow, daily, upcoming, median, SPLIT };
})();
globalThis.LockStats = LockStats;
if (typeof module !== 'undefined') module.exports = LockStats;
