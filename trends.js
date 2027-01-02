/* 통계 탭 '공모주 통계'의 월별 추이, 매도 시점, 배정 수량 주제. 공개 사이트에서만 쓴다. returns.js보다 먼저 불러온다.
   주가는 prices.json(prices.js가 받는다), 1인 평균 균등 배정 수량은 증권발행실적보고서(result.equalAvg)에서 온다. 모두 브라우저에서 계산해서 저절로 갱신된다. */
const Trends = (() => {
  const FROM = '2024', FEW = 2, SMALL = 10;
  const isN = v => typeof v === 'number' && isFinite(v);
  const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  const median = a => { const l = [...a].sort((x, y) => x - y), n = l.length; return n ? (l[(n - 1) >> 1] + l[n >> 1]) / 2 : null; };
  const listed = (stocks, { spac, year = '', today }) => stocks.filter(s => !s.withdrawn && s.listing && s.listing <= today && s.listing >= FROM && !!s.spac === spac && s.listing.startsWith(year));

  /* 달마다 상장한 종목 수와 상장일 장마감 평균 수익률. 종목 수는 상장한 종목 전부를 세고, 상장일 주가를 모르는 종목은 평균에서만 뺀다. */
  function monthly(stocks, find, { spac = false, today }) {
    const out = [], by = {};
    for (const s of listed(stocks, { spac, today })) {
      const p = find(s), d = p?.days?.[0], offer = s.price || (p?.base > 0 ? p.base : null);
      (by[s.listing.slice(0, 7)] ||= []).push({ id: s.id, name: s.name, listing: s.listing, pct: d && !d.halt && d.date === s.listing && offer ? (d.close / offer - 1) * 100 : null });
    }
    for (let y = +FROM, m = 1, k; (k = `${y}-${String(m).padStart(2, '0')}`) <= today.slice(0, 7); m === 12 ? (y++, m = 1) : m++) out.push({ k, ...group(by[k] || []) });
    return out;
  }
  const group = list => ({ n: list.length, pct: mean(list.map(x => x.pct).filter(isN)), list });
  const years = l => [...new Set(l.map(x => x.k.slice(0, 4)))].reverse().map(y => ({ y, ...group(l.filter(x => x.k.startsWith(y)).flatMap(x => x.list)) }));

  /* 같은 종목의 앞선 가격과 나중 가격을 견준다. used는 Returns.calc가 고른, 3거래일 주가가 모두 있는 종목이다. 차이는 앞선 가격 대비 %다. */
  const PAIRS = [['시초가와 장마감', '시초가', '장마감', d => d[0].open, d => d[0].close], ['상장일 장마감과 2일차 장마감', '상장일', '2일차', d => d[0].close, d => d[1].close], ['상장일 장마감과 3일차 장마감', '상장일', '3일차', d => d[0].close, d => d[2].close]];
  const BINS = [['20% 이상 오름', v => v >= 20], ['5~20% 오름', v => v >= 5 && v < 20], ['5% 안쪽', v => v > -5 && v < 5], ['5~20% 내림', v => v <= -5 && v > -20], ['20% 이상 내림', v => v <= -20]];
  const timing = used => PAIRS.map(([title, a, b, from, to]) => {
    const diff = used.map(x => (to(x.days) / from(x.days) - 1) * 100), count = f => diff.filter(f).length;
    return { title, a, b, n: diff.length, early: count(v => v < 0), same: count(v => v === 0), late: count(v => v > 0), mid: median(diff), bins: BINS.map(([, f]) => count(f)) };
  });

  /* 1인 평균 균등 배정 수량. 수량을 모르는 종목은 셈에서 빼고 이름을 남긴다. */
  const SIZES = [['0.5주 미만', 0, .5], ['0.5~1주', .5, 1], ['1~2주', 1, 2], ['2~5주', 2, 5], ['5주 이상', 5, Infinity]];
  function allot(stocks, { spac = false, year = '', today }) {
    const all = listed(stocks, { spac, year, today }), q = all.map(s => s.result?.equalAvg).filter(v => v > 0);
    return { n: q.length, under: q.filter(v => v < 1).length, mean: mean(q), mid: median(q), sizes: SIZES.map(([, a, b]) => q.filter(v => v >= a && v < b).length), out: all.filter(s => !(s.result?.equalAvg > 0)).map(s => s.name) };
  }

  /* ---------- 화면 ---------- */
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const fix = v => { const t = v.toFixed(1); return +t ? (+t > 0 ? '+' : '') + t : '0.0'; }, tone = v => +v.toFixed(1) > 0 ? 'up' : +v.toFixed(1) < 0 ? 'down' : '';
  const say = v => isN(v) ? `<b class="${tone(v)}">${fix(v)}%</b>` : '<b>-</b>', rate = (a, n) => n ? Math.round(a / n * 100) + '%' : '-';
  const btn = (a, v, on, text) => `<button class="btn" id="${a}-${v || 0}" data-a="${a}" data-v="${v}" aria-pressed="${on}">${text}</button>`;
  const kinds = spac => `<div class="seg" role="group" aria-label="종목 종류">${btn('retkind', '', !spac, '일반 공모주')}${btn('retkind', '1', spac, '스팩')}</div>`;
  const yearsOf = today => { const l = []; for (let y = +today.slice(0, 4); y >= +FROM; y--) l.push(String(y)); return l; };
  const yearSeg = (today, year) => `<div class="seg" role="group" aria-label="상장한 해">${btn('retyear', '', !year, '전체')}${yearsOf(today).map(y => btn('retyear', y, year === y, `${y}년`)).join('')}</div>`;
  const PRICE = '<a href="https://www.data.go.kr/data/15094808/openapi.do" target="_blank" rel="noopener">금융위원회 주식시세정보(공공데이터포털)</a>', PAST = '<li>지난 기록이고 앞으로도 같다는 뜻은 아니에요.</li>';
  const base = (items, src) => `<section class="base"><h3>이렇게 계산했어요</h3><ul>${items}${PAST}</ul><p>출처: ${src}</p></section>`;
  const page = (name, body) => `<section class="ret"><h2 class="vh">${name}</h2>${body}</section>`;
  const small = n => n && n < SMALL ? `<p class="more2">종목이 ${n}개뿐이라 한두 종목에 숫자가 크게 달라져요.</p>` : '';
  /* 주가가 아직 없으면 안내를, 준비됐으면 빈 글을 준다. */
  const wait = stocks => !stocks.length || Prices.state() === 'wait' ? '<p>자료를 불러오는 중이에요.</p>' : Prices.state() === 'fail' ? '<p>주가를 불러오지 못했어요. 인터넷 연결을 확인하고 새로 고침 해 주세요.</p>' : '';

  /* 월별 추이 */
  const ym = k => `${k.slice(0, 4)}년 ${+k.slice(5)}월`;
  const read = x => x.n ? `<b>${ym(x.k)}</b> ${x.n}종목, 평균 ${say(x.pct)}` : `<b>${ym(x.k)}</b> 상장한 종목이 없어요`;
  let shown = [];
  function chart(l) {
    const v = l.map(x => x.pct ?? 0), hi = Math.max(0, ...v), lo = Math.min(0, ...v), step = [25, 50, 100, 200].find(s => (hi - lo) / s <= 4.5) || 500;
    const top = Math.max(step, Math.ceil(hi / step) * step), bot = lo < 0 ? Math.min(-step / 2, lo * 1.05) : 0, H = 200, y = n => (top - n) / (top - bot) * H, W = l.length * 10, most = Math.max(1, ...l.map(x => x.n));
    const ticks = []; for (let t = top; t >= bot; t -= step) ticks.push(t);
    const at = i => `left:${i / l.length * 100}%`, ys = l.map((x, i) => x.k.endsWith('-01') || !i ? [i, x.k.slice(0, 4)] : null).filter(Boolean);
    shown = l;
    const year = `<div class="mo-y">${ys.map(([i, t]) => `<span style="${at(i)}">${t}</span>`).join('')}</div>`;   // 두 그래프 아래에 똑같이 넣는다
    return `<div class="mo-c" role="img" aria-label="달마다의 평균 수익률과 상장 종목 수 막대그래프. 숫자는 해를 고르면 표로 나와요.">
    <div class="mo-p">${ticks.map(t => `<i style="top:${y(t) / H * 100}%"><span>${t > 0 ? '+' : ''}${t}%</span></i>`).join('')}<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${l.map((x, i) => x.pct == null ? '' : `<rect class="${tone(x.pct)}${x.n <= FEW ? ' few' : ''}" x="${i * 10 + 1.5}" y="${Math.min(y(0), y(x.pct))}" width="7" height="${Math.max(1, Math.abs(y(x.pct) - y(0)))}"/>`).join('')}</svg></div>${year}
    <p>상장 종목 수 (가장 많은 달 ${most}개)</p><div class="mo-n"><svg viewBox="0 0 ${W} 50" preserveAspectRatio="none" aria-hidden="true">${l.map((x, i) => `<rect x="${i * 10 + 1.5}" y="${50 - x.n / most * 50}" width="7" height="${x.n / most * 50}"/>`).join('')}</svg></div>
    ${year}<u style="${at(l.length - 1)};width:${100 / l.length}%"></u></div>`;
  }
  function rows(l) {
    const v = l.map(x => x.pct).filter(isN), hi = Math.max(0, ...v), lo = Math.min(0, ...v), span = hi - lo || 1, zero = -lo / span * 100;
    return `<div class="mo-r">${l.map(x => {
      const line = `<span><b>${+x.k.slice(5)}월</b><small>${x.n ? `${x.n}종목` : '상장 없음'}</small></span>`;
      if (!x.n) return `<div class="no">${line}</div>`;
      const w = x.pct == null ? 0 : Math.abs(x.pct) / span * 100, left = x.pct < 0 ? zero - w : zero;
      return `<details><summary>${line}<u aria-hidden="true"><i class="${x.pct == null ? '' : tone(x.pct)}${x.n <= FEW ? ' few' : ''}" style="left:${left}%;width:${w}%"></i></u>${say(x.pct)}</summary><ul>${[...x.list].sort((a, b) => (b.pct ?? -1e9) - (a.pct ?? -1e9)).map(s => `<li><button class="lk" data-a="stock" data-v="${esc(s.id)}">${esc(s.name)}</button>${s.pct == null ? '<span>주가 확인 전</span>' : say(s.pct)}</li>`).join('')}</ul></details>`;
    }).join('')}</div>`;
  }
  function monthView(stocks, { year, spac }) {
    const no = wait(stocks); if (no) return page('월별 추이', no);
    const today = Logic.today(), all = monthly(stocks, Prices.find, { spac, today }), l = year ? all.filter(x => x.k.startsWith(year)) : all, ys = years(all), last = all.findLast(x => x.n) || all.at(-1), miss = l.flatMap(x => x.list).filter(s => s.pct == null);
    const few = l.some(x => x.n && x.n <= FEW) ? `<p class="more2">흐린 막대는 상장이 ${FEW}개 이하인 달이에요. 한 종목에 평균이 크게 달라져요.</p>` : '';
    const table = `<table class="sct mo-t"><thead><tr><th scope="col">상장한 해</th><th scope="col">종목 수</th><th scope="col">평균 수익률</th></tr></thead><tbody>${ys.map(y => `<tr><th scope="row">${y.y}년</th><td class="n">${y.n}</td><td class="n">${say(y.pct)}</td></tr>`).join('')}</tbody></table>`;
    return page('월별 추이', `<p>달마다 몇 종목이 상장했고, 상장일 장마감에 공모가보다 평균 몇 % 높거나 낮았는지 모았어요.</p>${kinds(spac)}${yearSeg(today, year)}
    ${year ? `<h3 class="mo-h">${year}년 월별 평균 수익률</h3><p>달을 누르면 그달에 상장한 종목이 나와요.</p>${rows(l)}${few}` : `<h3 class="mo-h">월별 평균 수익률</h3><p>막대를 누르면 그달의 숫자가 나와요.</p><p class="mo-v" aria-live="polite">${read(last)}</p>${chart(all)}${few}${table}<p class="more2">위에서 해를 고르면 달마다의 숫자와 종목이 나와요.</p>`}
    ${base(`<li><b>평균 수익률</b>은 그달에 상장한 종목마다 공모가 대비 상장일 장마감 수익률을 구해 평균 낸 값이에요. 크게 오른 종목이 있으면 평균도 크게 올라가요.</li><li>해의 평균은 달 평균이 아니라 그해 종목 전체의 평균이에요.</li><li>상장일 주가만 있으면 넣어요. 3거래일을 기다리는 균등 배정 수익률 화면과 종목 수와 평균이 조금 다를 수 있어요.</li><li>세금과 수수료는 빼지 않았어요.</li>${miss.length ? `<li>상장일 주가가 없어 평균에서 뺀 ${miss.length}종목: ${miss.map(s => esc(s.name)).join(', ')}</li>` : ''}`, `${PRICE}, 금융감독원 DART. 주가는 다음 영업일 오후에 더해져요.`)}`);
  }

  /* 매도 시점 */
  const josa = (w, yes, no) => w + ((w.charCodeAt(w.length - 1) - 44032) % 28 ? yes : no);
  const bar = parts => `<div class="spl" aria-hidden="true">${parts.filter(([, v]) => v).map(([c, v, text]) => `<i class="${c}" style="flex-grow:${v}">${text || ''}</i>`).join('')}</div>`;
  const key = (c, text, v, n) => `<li><i class="${c}"></i><span>${text}</span><b>${rate(v, n)}</b><small>${v}종목</small></li>`;
  function timeView(stocks, { year, spac }) {
    if (globalThis.Ranges?.opened('five')) return fiveView(stocks, { year, spac });
    const no = wait(stocks); if (no) return page('매도 시점', no);
    const today = Logic.today(), c = Returns.calc(stocks, Prices.find, { year, spac, today }), t = timing(c.used), n = c.used.length;
    const card = x => `<section class="tc"><h3>${x.title}</h3>${bar([['early', x.early], ['same', x.same], ['late', x.late]])}<ul>${key('early', `${josa(x.a, '이', '가')} 더 높음`, x.early, n)}${key('late', `${josa(x.b, '이', '가')} 더 높음`, x.late, n)}${x.same ? key('same', '가격이 같음', x.same, n) : ''}</ul><p>그사이 가격 변화의 중앙값 ${say(x.mid)}</p></section>`;
    return page('매도 시점', `<p>같은 종목의 두 시점 가격 중 어느 쪽이 더 높았는지 세었어요.</p>${kinds(spac)}${yearSeg(today, year)}
    ${n ? `<p class="tell">중앙값은 순서대로 줄을 세웠을 때 한가운데 있는 종목의 값이에요. 절반은 이보다 높고 절반은 낮았어요.</p><p class="tc-n">${year ? `${year}년` : `${FROM}년부터`} 상장한 ${spac ? '스팩' : '일반 공모주'} <b>${n}종목</b></p>${small(n)}<div class="tcs">${t.map(card).join('')}</div>
    <details class="hmore tm"><summary>얼마나 차이 났는지 보기</summary><p>칸의 숫자는 그만큼 오르거나 내린 종목의 비율이에요.</p><table class="sct"><thead><tr><th scope="col">가격 변화</th><th scope="col">시초가<br>→ 장마감</th><th scope="col">장마감<br>→ 2일차</th><th scope="col">장마감<br>→ 3일차</th></tr></thead><tbody>${BINS.map(([name], i) => `<tr><th scope="row">${name}</th>${t.map(x => `<td class="n">${rate(x.bins[i], n)}</td>`).join('')}</tr>`).join('')}</tbody></table></details>` : '<p>이 해에 3거래일이 지난 종목이 아직 없어요.</p>'}
    ${base(`<li><b>장마감</b>은 그날의 마지막 가격이에요. 2일차와 3일차는 상장일을 1일차로 센 거래일이에요.</li><li><b>변화</b>는 앞선 가격과 비교한 값이에요. 공모가 대비 수익률이 아니에요.</li><li>상장 뒤 3거래일이 지난 종목만 넣었어요.${c.wait.length ? ` 아직 지나지 않아 뺀 ${c.wait.length}종목: ${c.wait.map(esc).join(', ')}` : ''}</li>${c.noPrice.length ? `<li>주가 자료가 없어 뺀 ${c.noPrice.length}종목: ${c.noPrice.map(esc).join(', ')}</li>` : ''}<li>세금과 수수료는 빼지 않았어요.</li>`, `${PRICE}, 금융감독원 DART. 주가는 다음 영업일 오후에 더해져요.`)}`);
  }

  /* 매도 시점의 5거래일 화면. Ranges.OPEN.five 날짜부터 위 화면을 대신한다.
     다섯 날의 주가가 모두 있는 종목만 모든 칸에 똑같이 넣는다. top은 장중 최고가가 며칠째에 나왔는지이고, 같은 값이 여러 날이면 앞선 날로 센다. */
  const LINES = [['상장일 장마감', '시초가', d => d[0].open, d => d[0].close], ...[1, 2, 3, 4].map(i => [`${i + 1}일차 장마감`, '상장일 장마감', d => d[0].close, d => d[i].close])];
  function five(stocks, find, { year = '', spac = false, today }) {
    const t = { used: [], wait: [], noPrice: [], top: [0, 0, 0, 0, 0] };
    for (const s of listed(stocks, { spac, year, today })) {
      const days = (find(s)?.days || []).slice(0, 5);
      if (days.some(d => d.halt) || days.length && days[0].date !== s.listing) t.noPrice.push(s.name);
      else if (days.length < 5) (Date.parse(today) - Date.parse(s.listing) < 16 * 864e5 ? t.wait : t.noPrice).push(s.name);
      else { t.used.push(s.name); t.top[days.reduce((m, d, i) => d.high > days[m].high ? i : m, 0)]++; (t.days ||= []).push(days); }
    }
    t.n = t.used.length;
    t.rows = LINES.map(([name, than, from, to]) => { const v = (t.days || []).map(d => (to(d) / from(d) - 1) * 100); return { name, than, up: v.filter(x => x > 0).length, same: v.filter(x => x === 0).length, down: v.filter(x => x < 0).length, mid: median(v), bins: BINS.map(([, f]) => v.filter(f).length) }; });
    return t;
  }
  function fiveView(stocks, { year, spac }) {
    const no = wait(stocks); if (no) return page('매도 시점', no);
    const today = Logic.today(), t = five(stocks, Prices.find, { year, spac, today }), n = t.n, most = Math.max(...t.top);
    const line = x => `<tr><th scope="row">${x.name}</th><td class="n">${rate(x.up, n)}<small>${x.up}종목</small></td><td class="n">${rate(x.down, n)}<small>${x.down}종목</small></td><td class="n">${say(x.mid)}</td></tr>`;
    const table = (than, l) => `<table class="sct f5"><thead><tr><th scope="col">판 때</th><th scope="col">${than}보다<br>높음</th><th scope="col">${than}보다<br>낮음</th><th scope="col">변화<br>중앙값</th></tr></thead><tbody>${l.map(line).join('')}</tbody></table>`;
    const same = t.rows.filter(x => x.same).map(x => `${x.name} ${x.same}종목`);
    return page('매도 시점', `<p>상장일부터 5거래일 동안 언제 가격이 더 높았는지 세었어요.</p>${kinds(spac)}${yearSeg(today, year)}
    ${n ? `<p class="tc-n">${year ? `${year}년` : `${FROM}년부터`} 상장한 ${spac ? '스팩' : '일반 공모주'} <b>${n}종목</b></p>${small(n)}
    <h3 class="mo-h">가장 높은 가격이 나온 날</h3><p>5거래일 동안의 장중 최고가가 며칠째에 나왔는지예요.</p><ul class="hi5">${t.top.map((v, i) => `<li><span>${i ? `${i + 1}일차` : '상장일'}</span><i aria-hidden="true"><u style="width:${most ? v / most * 100 : 0}%"></u></i><b>${rate(v, n)}</b><small>${v}종목</small></li>`).join('')}</ul>
    <h3 class="mo-h">시초가와 비교하기</h3>${table('시초가', t.rows.slice(0, 1))}
    <h3 class="mo-h">상장일 장마감과 비교하기</h3>${table('상장일', t.rows.slice(1))}
    <p class="more2">중앙값은 순서대로 줄을 세웠을 때 한가운데 있는 종목의 값이에요. 절반은 이보다 높고 절반은 낮았어요.</p>
    <details class="hmore tm"><summary>얼마나 차이 났는지 보기</summary><p>칸의 숫자는 그만큼 오르거나 내린 종목의 비율이에요. 상장일은 시초가와, 2일차부터는 상장일 장마감과 비교했어요.</p><table class="sct f5b"><thead><tr><th scope="col">가격 변화</th>${['상장일', '2일차', '3일차', '4일차', '5일차'].map(x => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${BINS.map(([name], i) => `<tr><th scope="row">${name}</th>${t.rows.map(x => `<td class="n">${rate(x.bins[i], n)}</td>`).join('')}</tr>`).join('')}</tbody></table></details>` : '<p>이 해에 5거래일이 지난 종목이 아직 없어요.</p>'}
    ${base(`<li><b>장마감</b>은 그날의 마지막 가격이에요. 2일차부터 5일차는 상장일을 1일차로 센 거래일이에요.</li><li><b>변화</b>는 앞선 가격과 비교한 값이에요. 공모가 대비 수익률이 아니에요.</li><li>최고가는 그날 한 번이라도 거래된 가장 높은 가격이라, 그 값에 팔기는 어려워요. 같은 최고가가 여러 날 나오면 앞선 날로 세었어요.</li>${same.length ? `<li>가격이 같았던 종목은 높음과 낮음 어느 쪽에도 넣지 않았어요: ${same.join(', ')}</li>` : ''}<li>상장 뒤 5거래일이 지난 종목만 넣었어요.${t.wait.length ? ` 아직 지나지 않아 뺀 ${t.wait.length}종목: ${t.wait.map(esc).join(', ')}` : ''}</li>${t.noPrice.length ? `<li>주가 자료가 없어 뺀 ${t.noPrice.length}종목: ${t.noPrice.map(esc).join(', ')}</li>` : ''}<li>세금과 수수료는 빼지 않았어요.</li>`, `${PRICE}, 금융감독원 DART. 주가는 다음 영업일 오후에 더해져요.`)}`);
  }

  /* 배정 수량 */
  const share = v => isN(v) ? v.toFixed(v < 10 ? 2 : 1) + '주' : '-';
  function allotView(stocks, { spac }) {
    if (!stocks.length) return page('배정 수량', '<p>자료를 불러오는 중이에요.</p>');
    const today = Logic.today(), t = allot(stocks, { spac, today }), ys = yearsOf(today).map(y => [y, allot(stocks, { spac, year: y, today })]).filter(([, x]) => x.n);
    const line = (name, x, cls = '') => `<tr${cls}><th scope="row">${name}<small>${x.n}종목</small></th><td class="n">${rate(x.under, x.n)}</td><td class="n">${share(x.mid)}</td><td class="n">${share(x.mean)}</td></tr>`;
    return page('배정 수량', `<p>균등 배정에서 한 사람이 평균 몇 주를 받았는지 모았어요. ${FROM}년부터 상장한 종목이에요.</p>${kinds(spac)}
    ${t.n ? `<section class="al"><h3>1인 평균 1주가 안 됐던 종목</h3><p><b>${rate(t.under, t.n)}</b> ${t.n}종목 중 ${t.under}종목</p>${bar([['early', t.under, t.under / t.n > .3 ? `1주 미만 ${t.under}` : ''], ['late', t.n - t.under, t.under / t.n < .7 ? `1주 이상 ${t.n - t.under}` : '']])}</section>
    <p class="tell">평균이 1주보다 적으면 추첨이에요. 예를 들어 평균 0.4주는 청약한 10명 중 4명쯤이 1주를 받았다는 뜻이에요.</p>
    <h3 class="mo-h">상장한 해마다 비교하기</h3><table class="sct"><thead><tr><th scope="col">상장한 해</th><th scope="col">1주 미만<br>종목 비율</th><th scope="col">배정 수량<br>중앙값</th><th scope="col">배정 수량<br>평균</th></tr></thead><tbody>${ys.map(([y, x]) => line(`${y}년`, x)).join('')}${line('전체', t, ' class="avg"')}</tbody></table>
    <p class="more2">중앙값은 수량 순서로 줄을 세웠을 때 한가운데 있는 종목의 값이에요. 평균은 많이 나눠 준 몇 종목 때문에 커져요.${ys.some(([, x]) => x.n < SMALL) ? ` 종목이 ${SMALL}개보다 적은 해는 한두 종목에 숫자가 크게 달라져요.` : ''}</p>
    <details class="hmore tm"><summary>수량별 종목 수 보기</summary><table class="sct"><thead><tr><th scope="col">1인 평균 배정 수량</th><th scope="col">종목 수</th><th scope="col">비율</th></tr></thead><tbody>${SIZES.map(([name], i) => `<tr><th scope="row">${name}</th><td class="n">${t.sizes[i]}</td><td class="n">${rate(t.sizes[i], t.n)}</td></tr>`).join('')}</tbody></table></details>` : '<p>아직 모인 자료가 없어요.</p>'}
    ${base(`<li><b>1인 평균 배정 수량</b>은 균등 배정 물량을 청약 건수로 나눈 값이에요. 여러 증권사가 나눠 청약받은 종목은 모두 합쳐 계산했어요.</li><li>실제로 받는 수량은 증권사와 청약 수량에 따라 달라요.</li><li>공모가가 낮으면 주식 수가 많아 배정 수량도 많아지기 쉬워요. 수량이 많다고 금액이 큰 것은 아니에요.</li>${t.out.length ? `<li>배정 수량을 공시에서 확인하지 못해 뺀 ${t.out.length}종목: ${t.out.map(esc).join(', ')}</li>` : ''}`, '금융감독원 DART 증권발행실적보고서. 새 종목은 보고서가 올라오면 더해져요.')}`);
  }

  /* 월별 그래프에서 누르거나 가리킨 달의 숫자를 위 줄에 보여 준다. */
  if (typeof document !== 'undefined') for (const type of ['pointerdown', 'pointermove']) document.addEventListener(type, e => {
    const c = e.target.closest?.('.mo-c'); if (!c || !shown.length) return;
    const b = c.getBoundingClientRect(), i = Math.max(0, Math.min(shown.length - 1, Math.floor((e.clientX - b.left) / b.width * shown.length)));
    c.querySelector(':scope>u').style.left = `${i / shown.length * 100}%`;
    const v = document.querySelector('.mo-v'), h = read(shown[i]); if (v.innerHTML !== h) v.innerHTML = h;
  });

  return { monthly, years, timing, five, allot, median, monthView, timeView, allotView };
})();
globalThis.Trends = Trends;
if (typeof module !== 'undefined') module.exports = Trends;
