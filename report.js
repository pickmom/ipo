/* 통계 탭의 결산. 월간(#report/2026-12)과 연간(#report/2026)이 있다. 그달에 상장한 일반 공모주가 상장일 뒤에 어떻게 움직였는지 모은다. 공개 사이트에서만 쓴다. app.js보다 먼저 불러온다.
   하루하루 장마감은 path-prices.json(tools/path_sync.py), 상장일 시초가는 prices.json에서 온다. 화면을 열 때만 받는다.
   이달의 한 줄(LINES)만 사람이 쓰고 나머지는 모두 계산한다. */
const Report = (() => {
  /* 달을 더하려면 여기에 한 줄을 넣는다. 숫자로 확인되는 것만 쓴다.
     아직 끝나지 않은 달은 함수로 적으면 숫자가 저절로 바뀐다. g는 groups(이달 상장 종목), c는 carry(지난달 상장 종목)다. */
  const LINES = {
    '2026-01': '덕양에너젠 한 종목만 상장했어요. 시초가가 공모가의 두 배를 넘었고, 상장일을 공모가의 세 배가 넘는 가격으로 마쳤어요.',
    '2026-02': '상장한 일반 공모주가 없었던 달이에요.',
    '2026-03': '8종목 모두 공모가보다 높게 시작했고, 3종목은 상장일을 공모가의 네 배로 마쳤어요. 월말까지 상장일보다 더 오른 종목은 없었어요.',
    '2026-04': '2종목 모두 상장일을 공모가 위에서 마쳤고, 월말에는 상장일보다 내려와 있었어요.',
    '2026-05': '3종목 모두 상장일을 공모가의 네 배로 마쳤어요. 그 뒤 월말까지 더 오른 종목은 코스모로보틱스 하나였어요.',
    '2026-06': '3종목 가운데 상장일과 월말을 공모가 위에서 마친 종목은 져스텍 하나였어요.',
    '2026-07': '4종목 가운데 3종목이 공모가보다 높게 시작했지만, 월말에 공모가 위에 있던 종목은 없었어요.',
    '2026-08': '6종목 가운데 5종목이 공모가보다 낮게 시작했어요. 상장일을 공모가 위에서 마친 종목은 둘이었어요.',
    '2026-09': '6종목 모두 상장일을 공모가 위에서 마쳤고, 월말에도 모두 공모가 위에 있었어요.',
    '2026-10': '9종목 가운데 6종목이 상장일을 공모가 위에서 마쳤어요. 월말까지 상장일보다 더 오른 종목은 없었어요.',
    '2026-11': '올해 가장 많은 12종목이 상장했어요. 절반이 공모가보다 높게 시작했지만, 월말에 공모가 위에 있던 종목은 없었어요.',
'2026-12': (g, c) => `6종목 모두 상장일을 공모가 위에서 마쳤고, 그 뒤 월말까지 ${g.up.length}종목이 더 올랐어요. 11월에 상장한 ${c.length}종목 가운데 ${c.filter(x => x.run >= NEAR).length}종목도 12월에 다시 올랐어요.`
  };
  const YEARS = { '2026': '60종목 가운데 41종목이 상장일을 공모가 위에서 마쳤어요. 20거래일이 지난 뒤에는 공모가 아래에 있는 종목이 더 많았어요.' };
  const AFTER = 20, NEAR = 5, FROM = '2026';   // 하루하루 주가는 2026년 상장 종목부터 있다
  const isN = v => typeof v === 'number' && isFinite(v), key = s => String(s.name).replace(/기업인수목적/g, '스팩').replace(/주식회사|\(주\)|㈜|\s/g, '').toLowerCase() + s.listing;
  const median = a => { const l = [...a].sort((x, y) => x - y), n = l.length; return n ? (l[(n - 1) >> 1] + l[n >> 1]) / 2 : null; };
  const move = (k, n) => { const d = new Date(Date.UTC(+k.slice(0, 4), +k.slice(5) - 1 + n, 1)); return d.toISOString().slice(0, 7); };

  /* 한 종목의 길. v는 공모가 대비 %, 순번 0이 상장일이다. 기준가가 바뀐 날부터는 그 비율을 나눠 뺀다. */
  function one(s, path, px) {
    const offer = s.price || (px?.base > 0 ? px.base : null), d0 = px?.days?.[0]; if (!path || !offer || path.dates[0] !== s.listing || !isN(path.close[0])) return null;
    let f = 1; const pts = path.dates.map((date, i) => { f *= i && path.factor?.[i] || 1; return { date, close: path.close[i], v: isN(path.close[i]) ? (path.close[i] / f / offer - 1) * 100 : null }; });
    return { id: s.id, name: s.name, listing: s.listing, offer, low: s.low, high: s.high, rate: s.check?.rate, lock: s.check?.lockPct, qty: s.result?.equalAvg > 0 ? s.result.equalAvg : null, pts, open: d0 && !d0.halt && d0.date === s.listing ? (d0.open / offer - 1) * 100 : null };
  }
  /* 그달의 마지막 거래일. 이날 주가가 없는 종목은 앞날 값으로 메우지 않고 비워 둔다. */
  const lastDay = (paths, k) => { let d = ''; for (const x of paths.values()) for (const t of x.dates) if (t > d && t.slice(0, 7) <= k) d = t; return d; };
  /* 아직 끝나지 않은 달은 모든 종목의 주가가 다 들어온 가장 늦은 날까지만 본다. 몇 종목만 먼저 들어온 날을 쓰면 나머지가 비어 버린다. */
  const settled = (paths, k) => {
    const end = lastDay(paths, k); if (end !== lastDay(paths, '9999-12')) return end;
    const on = [...paths.values()].map(x => new Map(x.dates.map((d, i) => [d, x.close[i]]))), live = [...paths.values()].map((x, i) => [x, on[i]]).filter(([x]) => x.dates.at(-1).slice(0, 7) === k), days = [...new Set(live.flatMap(([x]) => x.dates))].filter(d => d.slice(0, 7) === k).sort().reverse();
    return days.find(d => live.every(([x, m]) => x.listing > d || isN(m.get(d)))) || end;
  };
  const gain = (a, b) => ((1 + b / 100) / (1 + a / 100) - 1) * 100;

  /* 그달 상장 종목. first=상장일 장마감, end=그달 마지막 장마감, later=20거래일 뒤, turn=상장일 장마감에서 월말까지의 변화. */
  function month(stocks, paths, find, k) {
    const all = stocks.filter(s => !s.withdrawn && !s.spac && s.listing?.startsWith(k)), list = [], out = [], asof = settled(paths, k);
    for (const s of all.sort((a, b) => a.listing.localeCompare(b.listing) || a.name.localeCompare(b.name, 'ko'))) {
      const x = one(s, paths.get(key(s)), find(s)), n = x ? x.pts.findIndex(p => p.date === asof) : -1, e = x?.pts[n] || null; if (!x || !e && s.listing > asof) { out.push(s.name); continue; }
      list.push({ ...x, first: x.pts[0].v, end: e?.v ?? null, n: x.pts.filter(p => p.date <= asof).length - 1, later: x.pts[AFTER]?.v ?? null, turn: n && isN(e?.v) ? gain(x.pts[0].v, e.v) : null });
    }
    return { k, list, out, asof, n: all.length, spac: stocks.filter(s => !s.withdrawn && s.spac && s.listing?.startsWith(k)).length };
  }
  const figures = m => { const l20 = m.list.map(x => x.later).filter(isN),  o = m.list.map(x => x.open).filter(isN), f = m.list.map(x => x.first), e = m.list.map(x => x.end).filter(isN), up = l => l.filter(v => v > 0).length; return { n: m.list.length, openUp: up(o), openN: o.length, firstUp: up(f), endUp: up(e), endN: e.length, laterUp: up(l20), laterN: l20.length, later: median(l20), open: median(o), first: median(f), end: median(e) }; };
  /* 상장일 장마감과 월말 장마감을 비교한다. 5% 안쪽은 비슷한 것으로 본다. */
  const groups = m => { const by = f => m.list.filter(x => f(x.turn)).sort((a, b) => b.turn - a.turn); return { up: by(t => isN(t) && t >= NEAR), same: by(t => isN(t) && Math.abs(t) < NEAR), down: by(t => isN(t) && t <= -NEAR), wait: by(t => t == null) }; };
  /* 앞 달에 상장한 종목이 앞 달 마지막 장마감에서 이달 마지막 장마감까지 얼마나 움직였는지. recent는 가장 최근 장마감이다. */
  function carry(prev, asof, recent) {
    return prev.list.map(x => {
      const z = recent(x), p = x.pts.find(p => p.date === asof), v = isN(p?.v) ? p.v : z?.date === asof ? (z.close / z.factor / x.offer - 1) * 100 : null;
      return isN(v) && isN(x.end) ? { ...x, now: v, run: gain(x.end, v) } : null;
    }).filter(Boolean).sort((a, b) => b.run - a.run);
  }
  const equal = m => { const l = m.list.filter(x => x.qty && isN(x.open) && isN(x.end)), sum = f => l.reduce((t, x) => t + x.offer * f(x) / 100 * x.qty, 0); return { l, open: sum(x => x.open), first: sum(x => x.first), end: sum(x => x.end) }; };
  /* 한 해. 달마다의 묶음을 그대로 합쳐서 월·분기·연간 숫자가 서로 어긋나지 않는다. now는 가장 최근 장마감(nowDate)의 공모가 대비 %다. */
  function year(stocks, paths, find, y, recent) {
    const asof = settled(paths, lastDay(paths, y + '-12').slice(0, 7)), ks = Array.from({ length: +asof.slice(5, 7) || 0 }, (_, i) => `${y}-${String(i + 1).padStart(2, '0')}`), ms = ks.map(k => month(stocks, paths, find, k)), join = l => ({ list: l.flatMap(m => m.list) });
    const all = join(ms), nowDate = all.list.reduce((d, x) => { const t = recent(x)?.date || ''; return t > d ? t : d; }, '');
    all.list = all.list.map(x => { const z = recent(x); return { ...x, now: z && z.date === nowDate ? (z.close / z.factor / x.offer - 1) * 100 : null }; });
    return { y, asof, nowDate, months: ms, quarters: [0, 1, 2, 3].map(q => join(ms.slice(q * 3, q * 3 + 3))).filter((_, q) => ms.length > q * 3), all, spac: ms.reduce((t, m) => t + m.spac, 0), out: ms.flatMap(m => m.out) };
  }
  const place = x => !x.low || !x.high ? '-' : x.offer > x.high ? '상단 초과' : x.offer === x.high ? '상단' : x.offer > x.low ? '범위 안' : x.offer === x.low ? '하단' : '하단 미만';

  /* ---------- 화면 ---------- */
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), won = v => Math.round(v).toLocaleString('ko-KR');
  const fix = v => { const t = v.toFixed(Math.abs(v) < 100 ? 1 : 0); return +t ? (+t > 0 ? '+' : '') + t : '0.0'; }, tone = v => +v.toFixed(1) > 0 ? 'up' : +v.toFixed(1) < 0 ? 'down' : '';
  const say = v => isN(v) ? `<b class="${tone(v)}">${fix(v)}%</b>` : '<b class="nil">-</b>', md = d => `${+d.slice(5, 7)}/${+d.slice(8)}`, ko = d => `${+d.slice(5, 7)}월 ${+d.slice(8)}일`;
  const name = x => `<button class="lk" data-a="stock" data-v="${esc(x.id)}">${esc(x.name)}</button>`;
  function line(x, upto) {
    const l = x.pts.map((p, i) => ({ ...p, i })).filter(p => isN(p.v) && (p.date.slice(0, 7) <= upto || p.i <= AFTER)), all = l.map(p => p.v), hi = Math.max(0, ...all), lo = Math.min(0, ...all), W = 300, H = 74, n = Math.max(AFTER, l.at(-1).i);
    const X = i => 8 + i / n * (W - 16), Y = v => 7 + (hi - v) / (hi - lo || 1) * (H - 14);
    const dot = (i, v, c) => `<i class="${c}" style="left:${X(i) / W * 100}%;top:${Y(v) / H * 100}%"></i>`;
    return `<div class="rp-l" role="img" aria-label="${esc(x.name)} 상장일부터의 장마감 선 그래프"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path class="z" d="M0 ${Y(0)}H${W}"/><path class="p" d="${l.map((p, i) => `${i && p.i - l[i - 1].i <= 2 ? 'L' : 'M'}${X(p.i).toFixed(1)} ${Y(p.v).toFixed(1)}`).join('')}"/></svg>${dot(0, l[0].v, 'a')}${l.length > 1 ? dot(l.at(-1).i, l.at(-1).v, 'b') : ''}</div>`;
  }
  const card = (x, k) => `<li><div class="rp-t"><span>${name(x)}<small>${md(x.listing)} 상장, 공모가 ${won(x.offer)}원</small></span><span class="rp-g">${say(x.turn)}<small>상장일 → 월말</small></span></div>${line(x, k)}
    <dl><div><dt>시초가</dt><dd>${say(x.open)}</dd></div><div><dt>상장일</dt><dd>${say(x.first)}</dd></div><div><dt>월말<small>${x.n + 1}일차</small></dt><dd>${say(x.end)}</dd></div><div><dt>20일 뒤</dt><dd>${say(x.later)}</dd></div></dl></li>`;
  const block = (t, l, k, c) => l.length ? `<h4 class="${c}">${t} <span>${l.length}종목</span></h4><ul class="rp-c">${l.map(x => card(x, k)).join('')}</ul>` : '';

  const X = { data: null, job: null, fail: false };
  const load = () => X.job ||= Promise.all([fetch('path-prices.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }), Recent.load(), Prices.load]).then(([j]) => { X.data = new Map(j.stocks.map(x => [key(x), x])); X.checked = j.checked; }, e => { console.error(e); X.fail = true; }).then(() => { if (location.hash.startsWith('#report')) X.draw?.(); });
  const page = h => `<section class="ret rp">${h}</section>`;

  function next(stocks, k) {
    const l = stocks.filter(s => !s.withdrawn && !s.spac), sub = l.filter(s => s.subStart?.startsWith(k)).sort((a, b) => a.subStart.localeCompare(b.subStart)), list = l.filter(s => s.listing?.startsWith(k)).sort((a, b) => a.listing.localeCompare(b.listing));
    const lock = l.flatMap(s => (s.lockups || []).filter(u => u.date?.startsWith(k)).map(u => ({ ...u, s }))).sort((a, b) => a.date.localeCompare(b.date)), m = +k.slice(5), row = (d, s, t = '') => `<li><span>${d}</span>${name(s)}${t}</li>`;
    return `<h3>${m}월 미리보기</h3><div class="rp-n"><section><h4>청약 <span>${sub.length}종목</span></h4><ul>${sub.map(s => row(`${md(s.subStart)}~${md(s.subEnd)}`, s)).join('') || '<li>아직 정해진 일정이 없어요</li>'}</ul></section><section><h4>상장 <span>${list.length}종목</span></h4><ul>${list.map(s => row(md(s.listing), s)).join('') || '<li>아직 정해진 일정이 없어요</li>'}</ul></section></div>
    ${lock.length ? `<details class="hmore tm"><summary>${m}월 보호예수 해제 ${lock.length}건</summary><ul class="rp-k">${lock.map(u => row(md(u.date), u.s, `<small>${esc(u.after)}${isN(u.pct) ? `, ${u.pct}%` : ''}</small>`)).join('')}</ul></details>` : ''}`;
  }

  const by = () => { const at = Logic.when(X.checked || Prices.checked()); return `<p class="by">자산메이커 픽맘이 정리한 공모주 결산이에요.</p>${at ? `<p class="asof">주가 확인: ${at}<br>출처: 금융위원회 주식시세정보, 금융감독원 DART</p>` : ''}`; };
  function pick(id) {
    const ys = [...new Set([...Object.keys(YEARS), ...Object.keys(LINES).map(k => k.slice(0, 4))])].sort().reverse(), y = id.slice(0, 4), to = (v, t, c = '') => `<a class="btn${c}" href="#report/${v}"${v === id ? ' aria-current="true"' : ''}>${t}</a>`;
    return `<div class="rp-p" role="group" aria-label="결산 고르기">${ys.length > 1 ? `<div class="seg">${ys.map(v => `<a class="btn" href="#report/${YEARS[v] ? v : Object.keys(LINES).filter(k => k.startsWith(v)).sort().at(-1)}"${v === y ? ' aria-current="true"' : ''}>${v}년</a>`).join('')}</div>` : ''}<div class="rp-m">${YEARS[y] ? to(y, `${y}년 연간 결산`, ' yr') : ''}${Object.keys(LINES).filter(k => k.startsWith(y)).sort().map(k => to(k, `${+k.slice(5)}월`)).join('')}</div></div>`;
  }
  const money = v => `<b class="${tone(v)}">${v > 0 ? '+' : ''}${won(v)}원</b>`, of = (v, n) => n ? `<b>${v}</b><small>${n}종목 중</small>` : '-', of1 = (v, n) => n ? `<b>${v}</b><small>/${n}</small>` : '-';
  const SRC = '<p>출처: <a href="https://www.data.go.kr/data/15094808/openapi.do" target="_blank" rel="noopener">금융위원회 주식시세정보(공공데이터포털)</a>, 금융감독원 DART. 주가는 다음 영업일 오후에 더해져요.</p>';
  const PAST = '<li>무상증자나 액면분할로 바뀐 가격은 맞춰서 계산했어요.</li><li>지난 기록이고 앞으로도 같다는 뜻은 아니에요.</li>', MID = '<p class="more2">중앙값은 수익률 순서로 줄을 세웠을 때 한가운데 있는 종목의 값이에요.</p>';

  /* rest는 주소의 #report/ 뒤. 달(2026-12)이나 해(2026)가 아니면 가장 최근 달을 연다. */
  function view(stocks, rest = '') {
    load();
    if (X.fail) return page(by() + '<p>주가를 불러오지 못했어요. 인터넷 연결을 확인하고 새로 고침 해 주세요.</p>');
    if (!stocks.length || !X.data) return page(by() + '<p>자료를 불러오는 중이에요.</p>');
    return page(by() + (YEARS[rest] ? pick(rest) + yearly(stocks, rest) : (k => pick(k) + monthly(stocks, k))(LINES[rest] ? rest : Object.keys(LINES).sort().at(-1))));
  }

  function monthly(stocks, k) {
    const before = move(k, -1), M = +k.slice(5), B = +before.slice(5), newest = lastDay(X.data, '9999-12'), fresh = newest.slice(0, 7) === k;
    const m = month(stocks, X.data, Prices.find, k), p = month(stocks, X.data, Prices.find, before), a = figures(m), b = figures(p), two = before.slice(0, 4) >= FROM, g = groups(m), c = two ? carry(p, m.asof, Recent.find) : [], q = equal(m), gap = m.list.filter(x => x.end == null).map(x => x.name);
    const row = (t, f) => `<tr><th scope="row">${t}</th><td class="n">${f(a)}</td>${two ? `<td class="n">${f(b)}</td>` : ''}</tr>`, ran = c.filter(x => x.run >= NEAR), hole = p.list.length - c.length;
    const own = !m.list.length ? '' : `<h3>숫자로 보는 한 달</h3><table class="sct rp-f"><thead><tr><td></td><th scope="col">${M}월</th>${two ? `<th scope="col">${B}월</th>` : ''}</tr></thead><tbody>${row('상장 종목', x => `<b>${x.n}</b>`)}${row('공모가보다 높게<br>시작한 종목', x => of(x.openUp, x.openN))}${row('상장일을 공모가<br>위에서 마친 종목', x => of(x.firstUp, x.n))}${row('월말에 공모가<br>위에 있는 종목', x => of(x.endUp, x.endN))}${row('시초가 수익률<small>중앙값</small>', x => say(x.open))}${row('상장일 장마감 수익률<small>중앙값</small>', x => say(x.first))}${row('월말 수익률<small>중앙값</small>', x => say(x.end))}</tbody></table>${MID}
    <h3>상장한 뒤의 흐름</h3><p>상장일 장마감과 월말 장마감을 비교해 나눴어요. 아래 네 숫자는 공모가 대비 수익률이고, 그래프의 점선이 공모가예요.</p>
    ${block('상장일보다 더 오른 종목', g.up, k, 'u')}${block('상장일과 비슷한 종목', g.same, k, 's')}${block('상장일보다 내린 종목', g.down, k, 'd')}${block('월말에 상장해 비교할 날이 없는 종목', g.wait.filter(x => x.end != null), k, 's')}${block('월말 주가를 확인하는 중인 종목', g.wait.filter(x => x.end == null), k, 's')}`;
    const past = !c.length ? '' : `<h3>${B}월에 상장한 종목의 ${M}월</h3><p class="tell">${c.length}종목 중 ${B}월 말보다 5% 이상 오른 종목은 <b>${ran.length}개</b>예요. 공모가 위에 있는 종목은 ${c.filter(x => x.now > 0).length}개예요.</p><table class="sct rp-v"><thead><tr><th scope="col">종목</th><th scope="col">${M}월<br>한 달 변화</th><th scope="col">공모가 대비<br>${B}월 말</th><th scope="col">공모가 대비<br>${M}월 말</th></tr></thead><tbody>${c.map(x => `<tr><th scope="row">${name(x)}</th><td class="n">${say(x.run)}</td><td class="n">${say(x.end)}</td><td class="n">${say(x.now)}</td></tr>`).join('')}</tbody></table>${hole ? `<p class="more2">월말 주가를 확인하는 중인 ${hole}종목은 뺐어요.</p>` : ''}`;
    const pre = !m.list.length ? '' : `<h3>청약 전 숫자와 결과</h3><table class="sct rp-v"><thead><tr><th scope="col">종목</th><th scope="col">기관<br>경쟁률</th><th scope="col">수요예측<br>의무보유<br>확약률</th><th scope="col">공모가<br>위치</th><th scope="col">상장일<br>장마감</th></tr></thead><tbody>${[...m.list].sort((x, y) => (y.rate ?? 0) - (x.rate ?? 0)).map(x => `<tr><th scope="row">${name(x)}</th><td class="n">${isN(x.rate) ? won(x.rate) : '-'}</td><td class="n">${isN(x.lock) ? x.lock.toFixed(1) + '%' : '-'}</td><td class="n">${place(x)}</td><td class="n">${say(x.first)}</td></tr>`).join('')}</tbody></table><p class="more2">공모가 위치는 희망 공모가 범위와 비교한 것이에요. 경쟁률은 몇 대 1인지예요.${m.list.some(x => !isN(x.lock)) ? ' 수요예측 의무보유확약률의 -는 공시에서 읽지 못한 종목이에요.' : ''}</p>
    ${q.l.length ? `<h3>모두 균등 청약했다면</h3><p>${q.l.length}종목에 한 계좌씩 청약해 1인 평균 수량을 받았다고 보고 더한 금액이에요.</p><table class="sct rp-f rp-e"><tbody><tr><th scope="row">시초가에 팔았다면</th><td class="n">${money(q.open)}</td></tr><tr><th scope="row">상장일 장마감에 팔았다면</th><td class="n">${money(q.first)}</td></tr><tr><th scope="row">월말까지 갖고 있었다면</th><td class="n">${money(q.end)}</td></tr></tbody></table><p class="more2">세금과 수수료는 빼지 않았어요. 실제로 받는 수량은 증권사마다 달라요.</p>` : ''}`;
    return `<h3 class="rp-h">${k.slice(0, 4)}년 ${M}월 결산</h3><p class="rp-d">${ko(m.asof)} 장마감까지 넣었어요.${fresh && m.list.length ? ' 아래의 월말은 우선 이날 숫자예요.' : ''}${m.spac ? ` 스팩 ${m.spac}종목은 뺐어요.` : ''}</p>
    <p class="tell rp-one">${esc(typeof LINES[k] === 'function' ? LINES[k](g, c) : LINES[k])}</p>${own}${past}${pre}${newest.slice(0, 7) <= move(k, 1) && Logic.today().slice(0, 7) <= move(k, 1) ? next(stocks, move(k, 1)) : ''}
    <section class="base"><h3>이렇게 계산했어요</h3><ul><li><b>월말</b>은 그달의 마지막 장마감이에요.${fresh ? ` 지금은 ${ko(m.asof)}까지 나와 있어 다음 주가가 올라오면 숫자가 바뀌어요.` : ''} 월초에 상장한 종목과 월말에 상장한 종목은 지난 날수가 달라서 몇 일차인지 함께 적었어요.</li><li><b>20일 뒤</b>는 상장일 다음 날부터 20번째 거래일의 장마감이에요. 아직 오지 않은 종목은 -로 두었어요.</li><li>상장일과 월말의 차이가 5% 안쪽이면 비슷한 것으로 봤어요.</li>${gap.length ? `<li>월말 주가를 확인하는 중이라 월말 숫자에서 뺀 종목: ${gap.map(esc).join(', ')}</li>` : ''}${m.out.length ? `<li>주가가 없어 뺀 종목: ${m.out.map(esc).join(', ')}</li>` : ''}${PAST}</ul>${SRC}</section>`;
  }

  function yearly(stocks, y) {
    const t = year(stocks, X.data, Prices.find, y, Recent.find), l = t.all.list, a = figures(t.all), q = equal({ list: l.map(x => ({ ...x, end: 0 })) }), now = l.filter(x => isN(x.now)), done = l.filter(x => isN(x.later)), mv = done.map(x => gain(x.first, x.later)), num = f => mv.filter(f).length;
    const row = (n, v) => `<tr><th scope="row">${n}</th><td class="n">${v}</td></tr>`, line = (n, m, c = '') => { const f = figures(m); return `<tr${c}><th scope="row">${n}<small>${f.n ? f.n + '종목' : '상장 없음'}</small></th><td class="n">${f.n ? say(f.open) : '-'}</td><td class="n">${f.n ? say(f.first) : '-'}</td><td class="n">${f.n ? say(f.later) : '-'}</td></tr>`; };
    const head = n => `<thead><tr><th scope="col">${n}</th><th scope="col">시초가</th><th scope="col">상장일<br>장마감</th><th scope="col">20일 뒤</th></tr></thead>`;
    const rank = (at, sign) => [...l].filter(x => isN(x[at])).sort((x, z) => sign * (z[at] - x[at])).filter((x, i, a) => i < 5 || Math.abs(x[at] - a[4][at]) < .05), top = (title, at, sign) => `<section><h4 class="${sign > 0 ? 'u' : 'd'}">${title}</h4><ul>${rank(at, sign).map(x => `<li>${name(x)}<small>${+x.listing.slice(5, 7)}월</small>${say(x[at])}</li>`).join('')}</ul></section>`;
    return `<h3 class="rp-h">${y}년 연간 결산</h3><p class="rp-d">${ko(t.asof)} 장마감까지 넣었어요.${t.spac ? ` 스팩 ${t.spac}종목은 뺐어요.` : ''}</p><p class="tell rp-one">${esc(YEARS[y])}</p>
    <h3>숫자로 보는 한 해</h3><table class="sct rp-f rp-e"><tbody>${row('상장 종목', `<b>${a.n}</b>`)}${row('공모가보다 높게 시작한 종목', of(a.openUp, a.openN))}${row('상장일을 공모가 위에서 마친 종목', of(a.firstUp, a.n))}${row('20일 뒤 공모가 위에 있던 종목', of(a.laterUp, a.laterN))}${row(`${ko(t.nowDate)}에 공모가 위에 있는 종목`, of(now.filter(x => x.now > 0).length, now.length))}${row('시초가 수익률<small>중앙값</small>', say(a.open))}${row('상장일 장마감 수익률<small>중앙값</small>', say(a.first))}${row('20일 뒤 수익률<small>중앙값</small>', say(a.later))}</tbody></table>${MID}
    <h3>월별 비교하기</h3><p>공모가 대비 수익률의 중앙값이에요. 달을 누르면 그달의 결산으로 가요.</p><table class="sct rp-v">${head('상장한 달')}<tbody>${t.months.map(m => line(LINES[m.k] ? `<a href="#report/${m.k}">${+m.k.slice(5)}월</a>` : `${+m.k.slice(5)}월`, m)).join('')}</tbody></table><p class="more2">종목이 적은 달은 한두 종목에 숫자가 크게 달라져요.</p>
    <h3>분기별 비교하기</h3><table class="sct rp-v">${head('분기')}<tbody>${t.quarters.map((m, i) => line(`${i + 1}분기`, m)).join('')}${line('한 해 전체', t.all, ' class="avg"')}</tbody></table>
    <h3>상장일보다 더 올랐을까</h3><p>상장일 장마감과 20거래일 뒤 장마감을 비교했어요. 20거래일이 지난 ${done.length}종목이에요.</p><table class="sct rp-f rp-e"><tbody>${row('5% 이상 오른 종목', of(num(v => v >= NEAR), done.length))}${row('5% 안쪽으로 비슷한 종목', of(num(v => Math.abs(v) < NEAR), done.length))}${row('5% 이상 내린 종목', of(num(v => v <= -NEAR), done.length))}</tbody></table>
    <h3>많이 오르고 내린 종목</h3><p>공모가 대비 수익률이에요.</p><div class="rp-n rp-r">${top('상장일에 가장 높았던 종목', 'first', 1)}${top('상장일에 가장 낮았던 종목', 'first', -1)}${top('20일 뒤 가장 높았던 종목', 'later', 1)}${top('20일 뒤 가장 낮았던 종목', 'later', -1)}</div>
    <h3>모두 균등 청약했다면</h3><p>${q.l.length}종목에 한 계좌씩 청약해 1인 평균 수량을 받았다고 보고 더한 금액이에요.</p><table class="sct rp-f rp-e"><tbody>${row('시초가에 팔았다면', money(q.open))}${row('상장일 장마감에 팔았다면', money(q.first))}</tbody></table><p class="more2">세금과 수수료는 빼지 않았어요. 실제로 받는 수량은 증권사마다 달라요.</p>
    <section class="base"><h3>이렇게 계산했어요</h3><ul><li>달과 분기는 상장일로 나눴어요.</li><li>분기와 한 해의 중앙값은 달의 중앙값을 평균 낸 것이 아니라, 그 기간 종목 전체에서 다시 구한 값이에요.</li><li><b>20일 뒤</b>는 상장일 다음 날부터 20번째 거래일의 장마감이에요. 아직 20거래일이 지나지 않았거나 주가를 확인하는 중인 ${l.length - done.length}종목은 20일 뒤 숫자에서만 뺐어요.</li>${t.out.length ? `<li>주가가 없어 뺀 종목: ${t.out.map(esc).join(', ')}</li>` : ''}${PAST}</ul>${SRC}</section>`;
  }
  const has = id => id.split('/')[0] === 'report';
  return { LINES, YEARS, has, year, month, figures, groups, carry, equal, place, view, on: o => Object.assign(X, o) };
})();
globalThis.Report = Report;
if (typeof module !== 'undefined') module.exports = Report;
