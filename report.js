/* 통계 탭 '공모주 통계'의 월간 리포트. 그달에 상장한 일반 공모주가 상장일 뒤에 어떻게 움직였는지 모은다. 공개 사이트에서만 쓴다. returns.js보다 먼저 불러온다.
   하루하루 장마감은 path-prices.json(tools/path_sync.py), 상장일 시초가는 prices.json에서 온다. 화면을 열 때만 받는다.
   이달의 한 줄(LINES)만 사람이 쓰고 나머지는 모두 계산한다. */
const Report = (() => {
  /* 달을 더하려면 여기에 한 줄을 넣는다. 숫자로 확인되는 것만 쓴다. */
  const LINES = {
    '2026-12': '6종목 모두 상장일을 공모가 위에서 마쳤어요. 그 뒤로 더 오른 종목은 둘이었고, 11월에 상장한 종목 가운데 여럿이 12월에 다시 올랐어요.'
  };
  const AFTER = 20, NEAR = 5;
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
  const gain = (a, b) => ((1 + b / 100) / (1 + a / 100) - 1) * 100;

  /* 그달 상장 종목. first=상장일 장마감, end=그달 마지막 장마감, later=20거래일 뒤, turn=상장일 장마감에서 월말까지의 변화. */
  function month(stocks, paths, find, k) {
    const all = stocks.filter(s => !s.withdrawn && !s.spac && s.listing?.startsWith(k)), list = [], out = [], asof = lastDay(paths, k);
    for (const s of all.sort((a, b) => a.listing.localeCompare(b.listing) || a.name.localeCompare(b.name, 'ko'))) {
      const x = one(s, paths.get(key(s)), find(s)), n = x ? x.pts.findIndex(p => p.date === asof) : -1, e = x?.pts[n] || null; if (!x || !e && s.listing > asof) { out.push(s.name); continue; }
      list.push({ ...x, first: x.pts[0].v, end: e?.v ?? null, n: x.pts.filter(p => p.date <= asof).length - 1, later: x.pts[AFTER]?.v ?? null, turn: n && isN(e?.v) ? gain(x.pts[0].v, e.v) : null });
    }
    return { k, list, out, asof, n: all.length, spac: stocks.filter(s => !s.withdrawn && s.spac && s.listing?.startsWith(k)).length };
  }
  const figures = m => { const o = m.list.map(x => x.open).filter(isN), f = m.list.map(x => x.first), e = m.list.map(x => x.end).filter(isN), up = l => l.filter(v => v > 0).length; return { n: m.list.length, openUp: up(o), openN: o.length, firstUp: up(f), endUp: up(e), endN: e.length, open: median(o), first: median(f), end: median(e) }; };
  /* 상장일 장마감과 월말 장마감을 견준다. 5% 안쪽은 비슷한 것으로 본다. */
  const groups = m => { const by = f => m.list.filter(x => f(x.turn)).sort((a, b) => b.turn - a.turn); return { up: by(t => isN(t) && t >= NEAR), same: by(t => isN(t) && Math.abs(t) < NEAR), down: by(t => isN(t) && t <= -NEAR), wait: by(t => t == null) }; };
  /* 앞 달에 상장한 종목이 앞 달 마지막 장마감에서 이달 마지막 장마감까지 얼마나 움직였는지. recent는 가장 최근 장마감이다. */
  function carry(prev, asof, recent) {
    return prev.list.map(x => {
      const z = recent(x), p = x.pts.find(p => p.date === asof), v = isN(p?.v) ? p.v : z?.date === asof ? (z.close / z.factor / x.offer - 1) * 100 : null;
      return isN(v) && isN(x.end) ? { ...x, now: v, run: gain(x.end, v) } : null;
    }).filter(Boolean).sort((a, b) => b.run - a.run);
  }
  const equal = m => { const l = m.list.filter(x => x.qty && isN(x.open) && isN(x.end)), sum = f => l.reduce((t, x) => t + x.offer * f(x) / 100 * x.qty, 0); return { l, open: sum(x => x.open), first: sum(x => x.first), end: sum(x => x.end) }; };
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
    return `<div class="rp-l" role="img" aria-label="${esc(x.name)} 상장일부터의 장마감 선 그래프"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path class="z" d="M0 ${Y(0)}H${W}"/><path class="p" d="${l.map((p, i) => `${i ? 'L' : 'M'}${X(p.i).toFixed(1)} ${Y(p.v).toFixed(1)}`).join('')}"/></svg>${dot(0, l[0].v, 'a')}${l.length > 1 ? dot(l.at(-1).i, l.at(-1).v, 'b') : ''}</div>`;
  }
  const card = (x, k) => `<li><div class="rp-t"><span>${name(x)}<small>${md(x.listing)} 상장, 공모가 ${won(x.offer)}원</small></span><span class="rp-g">${say(x.turn)}<small>상장일 → 월말</small></span></div>${line(x, k)}
    <dl><div><dt>시초가</dt><dd>${say(x.open)}</dd></div><div><dt>상장일</dt><dd>${say(x.first)}</dd></div><div><dt>월말<small>${x.n + 1}일차</small></dt><dd>${say(x.end)}</dd></div><div><dt>20일 뒤</dt><dd>${say(x.later)}</dd></div></dl></li>`;
  const block = (t, l, k, c) => l.length ? `<h4 class="${c}">${t} <span>${l.length}종목</span></h4><ul class="rp-c">${l.map(x => card(x, k)).join('')}</ul>` : '';

  const X = { data: null, job: null, fail: false };
  const load = () => X.job ||= Promise.all([fetch('path-prices.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }), Recent.load(), Prices.load]).then(([j]) => { X.data = new Map(j.stocks.map(x => [key(x), x])); }, e => { console.error(e); X.fail = true; }).then(() => { if (location.hash.startsWith('#report')) X.draw?.(); });
  const page = h => `<section class="ret rp"><h2 class="vh">월간 리포트</h2>${h}</section>`;

  function next(stocks, k) {
    const l = stocks.filter(s => !s.withdrawn && !s.spac), sub = l.filter(s => s.subStart?.startsWith(k)).sort((a, b) => a.subStart.localeCompare(b.subStart)), list = l.filter(s => s.listing?.startsWith(k)).sort((a, b) => a.listing.localeCompare(b.listing));
    const lock = l.flatMap(s => (s.lockups || []).filter(u => u.date?.startsWith(k)).map(u => ({ ...u, s }))).sort((a, b) => a.date.localeCompare(b.date)), m = +k.slice(5), row = (d, s, t = '') => `<li><span>${d}</span>${name(s)}${t}</li>`;
    return `<h3>${m}월 미리보기</h3><div class="rp-n"><section><h4>청약 <span>${sub.length}종목</span></h4><ul>${sub.map(s => row(`${md(s.subStart)}~${md(s.subEnd)}`, s)).join('') || '<li>아직 정해진 일정이 없어요</li>'}</ul></section><section><h4>상장 <span>${list.length}종목</span></h4><ul>${list.map(s => row(md(s.listing), s)).join('') || '<li>아직 정해진 일정이 없어요</li>'}</ul></section></div>
    ${lock.length ? `<details class="hmore tm"><summary>${m}월 보호예수 해제 ${lock.length}건</summary><ul class="rp-k">${lock.map(u => row(md(u.date), u.s, `<small>${esc(u.after)}${isN(u.pct) ? `, ${u.pct}%` : ''}</small>`)).join('')}</ul></details>` : ''}`;
  }

  function view(stocks, set, rest) {
    load();
    if (X.fail) return page('<p>주가를 불러오지 못했어요. 인터넷 연결을 확인하고 새로 고침 해 주세요.</p>');
    if (!stocks.length || !X.data) return page('<p>자료를 불러오는 중이에요.</p>');
    const ks = Object.keys(LINES).sort().reverse(), k = LINES[rest] ? rest : ks[0], before = move(k, -1), fresh = ![...X.data.values()].some(x => x.dates.at(-1).slice(0, 7) > k), M = +k.slice(5), B = +before.slice(5);
    const m = month(stocks, X.data, Prices.find, k), p = month(stocks, X.data, Prices.find, before), a = figures(m), b = figures(p), g = groups(m), c = carry(p, m.asof, Recent.find), q = equal(m);
    const row = (t, f) => `<tr><th scope="row">${t}</th><td class="n">${f(a)}</td><td class="n">${f(b)}</td></tr>`, of = (v, n) => `<b>${v}</b><small>${n}종목 중</small>`, ran = c.filter(x => x.run >= NEAR), money = v => `<b class="${tone(v)}">${v > 0 ? '+' : ''}${won(v)}원</b>`;
    return page(`${ks.length > 1 ? `<div class="seg" role="group" aria-label="달 고르기">${ks.map(x => `<a class="btn" href="#report/${x}"${x === k ? ' aria-current="true"' : ''}>${+x.slice(5)}월</a>`).join('')}</div>` : ''}
    <h3 class="rp-h">${k.slice(0, 4)}년 ${M}월 리포트</h3><p class="rp-d">${ko(m.asof)} 장마감까지 넣었어요.${fresh ? ' 아래의 월말은 우선 이날 숫자예요.' : ''} 스팩 ${m.spac}종목은 뺐어요.</p>
    <p class="tell rp-one">${esc(LINES[k])}</p>
    <h3>숫자로 보는 한 달</h3><table class="sct rp-f"><thead><tr><td></td><th scope="col">${M}월</th><th scope="col">${B}월</th></tr></thead><tbody>${row('상장 종목', x => `<b>${x.n}</b>`)}${row('공모가보다 높게<br>시작한 종목', x => of(x.openUp, x.openN))}${row('상장일을 공모가<br>위에서 마친 종목', x => of(x.firstUp, x.n))}${row('월말에 공모가<br>위에 있는 종목', x => of(x.endUp, x.endN))}${row('시초가 수익률<small>중앙값</small>', x => say(x.open))}${row('상장일 장마감 수익률<small>중앙값</small>', x => say(x.first))}${row('월말 수익률<small>중앙값</small>', x => say(x.end))}</tbody></table>
    <p class="more2">중앙값은 수익률 순서로 줄을 세웠을 때 한가운데 있는 종목의 값이에요.</p>
    <h3>상장한 뒤의 흐름</h3><p>상장일 장마감과 월말 장마감을 견줘 나눴어요. 아래 네 숫자는 공모가 대비 수익률이고, 그래프의 점선이 공모가예요.</p>
    ${block('상장일보다 더 오른 종목', g.up, k, 'u')}${block('상장일과 비슷한 종목', g.same, k, 's')}${block('상장일보다 내린 종목', g.down, k, 'd')}${block('상장일 주가만 나온 종목', g.wait, k, 's')}
    ${c.length ? `<h3>${B}월에 상장한 종목의 ${M}월</h3><p class="tell">${c.length}종목 중 <b>${ran.length}종목</b>이 ${B}월 말보다 5% 이상 올랐어요. 공모가 위에 있는 종목은 ${c.filter(x => x.now > 0).length}개예요.</p><table class="sct rp-v"><thead><tr><th scope="col">종목</th><th scope="col">${M}월<br>한 달 변화</th><th scope="col">공모가 대비<br>${B}월 말</th><th scope="col">공모가 대비<br>${M}월 말</th></tr></thead><tbody>${c.map(x => `<tr><th scope="row">${name(x)}</th><td class="n">${say(x.run)}</td><td class="n">${say(x.end)}</td><td class="n">${say(x.now)}</td></tr>`).join('')}</tbody></table>` : ''}
    <h3>청약 전 숫자와 결과</h3><table class="sct rp-v"><thead><tr><th scope="col">종목</th><th scope="col">기관<br>경쟁률</th><th scope="col">의무보유<br>확약</th><th scope="col">공모가<br>위치</th><th scope="col">상장일<br>장마감</th></tr></thead><tbody>${[...m.list].sort((x, y) => (y.rate ?? 0) - (x.rate ?? 0)).map(x => `<tr><th scope="row">${name(x)}</th><td class="n">${isN(x.rate) ? won(x.rate) : '-'}</td><td class="n">${isN(x.lock) ? x.lock.toFixed(1) + '%' : '-'}</td><td class="n">${place(x)}</td><td class="n">${say(x.first)}</td></tr>`).join('')}</tbody></table><p class="more2">공모가 위치는 희망 공모가 범위와 견준 것이에요. 경쟁률은 몇 대 1인지예요.</p>
    <h3>모두 균등 청약했다면</h3><p>${q.l.length}종목에 한 계좌씩 청약해 1인 평균 수량을 받았다고 보고 더한 금액이에요.</p><table class="sct rp-f rp-e"><tbody><tr><th scope="row">시초가에 팔았다면</th><td class="n">${money(q.open)}</td></tr><tr><th scope="row">상장일 장마감에 팔았다면</th><td class="n">${money(q.first)}</td></tr><tr><th scope="row">월말까지 갖고 있었다면</th><td class="n">${money(q.end)}</td></tr></tbody></table><p class="more2">세금과 수수료는 빼지 않았어요. 실제로 받는 수량은 증권사마다 달라요.</p>
    ${next(stocks, move(k, 1))}
    <section class="base"><h3>이렇게 계산했어요</h3><ul><li><b>월말</b>은 그달의 마지막 장마감이에요.${fresh ? ` 지금은 ${ko(m.asof)}까지 나와 있어 월말 주가가 올라오면 숫자가 바뀌어요.` : ''} 월초에 상장한 종목과 월말에 상장한 종목은 지난 날수가 달라서 몇 일차인지 함께 적었어요.</li><li><b>20일 뒤</b>는 상장일 다음 날부터 20번째 거래일의 장마감이에요. 아직 오지 않은 종목은 -로 두었어요.</li><li>상장일과 월말의 차이가 5% 안쪽이면 비슷한 것으로 봤어요.</li><li>무상증자나 액면분할로 바뀐 가격은 맞춰서 계산했어요.</li>${[...m.out, ...p.out].length ? `<li>주가가 없어 뺀 종목: ${[...m.out, ...p.out].map(esc).join(', ')}</li>` : ''}<li>지난 기록이고 앞으로도 같다는 뜻은 아니에요.</li></ul><p>출처: <a href="https://www.data.go.kr/data/15094808/openapi.do" target="_blank" rel="noopener">금융위원회 주식시세정보(공공데이터포털)</a>, 금융감독원 DART. 주가는 다음 영업일 오후에 더해져요.</p></section>`);
  }
  return { month, figures, groups, carry, equal, place, view, on: o => Object.assign(X, o) };
})();
globalThis.Report = Report;
if (typeof module !== 'undefined') module.exports = Report;
