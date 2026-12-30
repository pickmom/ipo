/* 통계 탭의 '공모주 통계'. 2024년부터 상장한 종목의 균등 배정 수익률과 수익금을 낸다. 공개 사이트에서만 쓴다.
   공모가는 일정, 주가는 prices.json, 1인 평균 균등 배정 수량은 증권발행실적보고서(result.equalAvg)에서 온다. */
const Returns = (() => {
  const FROM = '2024', DAYS = 3;
  const POINTS = [['상장일 시초가', d => d[0].open], ['상장일 최고가', d => d[0].high], ['상장일 장마감', d => d[0].close], ['2일차 장마감', d => d[1].close], ['3일차 장마감', d => d[2].close]];
  const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;

  const median = a => { const l = [...a].sort((x, y) => x - y), n = l.length; return n ? (l[(n - 1) >> 1] + l[n >> 1]) / 2 : null; };

  /* 다섯 줄을 서로 견줄 수 있도록, 3거래일 주가가 모두 있는 종목만 모든 줄에 똑같이 넣는다.
     배정 수량을 모르는 종목은 수익률에는 넣고 수익금에서만 뺀다. one이면 배정 수량 대신 1주로 셈한다. */
  function calc(stocks, find, { year = '', spac = false, one = false, today }) {
    const t = { used: [], paid: [], wait: [], noPrice: [], noQty: [] };
    for (const s of stocks) {
      if (s.withdrawn || !s.listing || s.listing > today || s.listing < FROM || !!s.spac !== spac || !s.listing.startsWith(year)) continue;
      const p = find(s), days = (p?.days || []).slice(0, DAYS), offer = s.price || (p?.base > 0 ? p.base : null);
      if (days.length < DAYS) { (Date.parse(today) - Date.parse(s.listing) < 12 * 864e5 ? t.wait : t.noPrice).push(s.name); continue; }
      if (!offer || days.some(d => d.halt) || days[0].date !== s.listing) { t.noPrice.push(s.name); continue; }
      const q = one ? 1 : s.result?.equalAvg, x = { id: s.id, name: s.name, listing: s.listing, offer, days, qty: q > 0 ? q : null };
      t.used.push(x); x.qty ? t.paid.push(x) : t.noQty.push(s.name);
    }
    t.rows = POINTS.map(([name, at]) => {
      const won = t.paid.map(x => (at(x.days) - x.offer) * x.qty);
      return { name, pct: mean(t.used.map(x => (at(x.days) / x.offer - 1) * 100)), avg: mean(won), sum: won.length ? won.reduce((a, b) => a + b, 0) : null };
    });
    /* 상장일 장마감이 공모가와 견주어 어땠는지. 평균은 크게 오른 몇 종목에 끌려가므로 중앙값과 공모가 아래로 끝난 종목 수를 함께 둔다. */
    const first = t.used.map(x => (x.days[0].close / x.offer - 1) * 100);
    t.first = { n: first.length, mean: mean(first), mid: median(first), below: first.filter(v => v < 0).length };
    return t;
  }

  /* 종목별 목록. 수익률은 늘 있고, 배정 수량을 모르면 won은 null이다. sort는 'new'(최근 상장순) 또는 POINTS의 순번(그 시점 수익률이 높은순). */
  function list(t, sort = 'new') {
    const l = t.used.map(x => ({ ...x, at: POINTS.map(([, at]) => ({ pct: (at(x.days) / x.offer - 1) * 100, won: x.qty ? (at(x.days) - x.offer) * x.qty : null })) }));
    const late = (a, b) => b.listing.localeCompare(a.listing) || a.name.localeCompare(b.name, 'ko');
    return l.sort(sort === 'new' ? late : (a, b) => b.at[sort].pct - a.at[sort].pct || late(a, b));
  }

  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const cell = (v, f) => { const r = v == null ? null : +f(v).replace(/,/g, ''); return `<td class="n ${r > 0 ? 'up' : r < 0 ? 'down' : ''}">${r == null ? '-' : (r > 0 ? '+' : '') + f(v)}</td>`; };
  const won = v => (Math.round(v) || 0).toLocaleString('ko-KR'), pct = v => v.toFixed(1);
  const btn = (a, v, on, text) => `<button class="btn" id="${a}-${v || 0}" data-a="${a}" data-v="${v}" aria-pressed="${on}">${text}</button>`;

  function table(title, t, one) {
    if (!t.used.length) return `<section><h3>${title}</h3><p>이 해에 3거래일이 지난 종목이 아직 없어요.</p></section>`;
    const n = t.used.length === t.paid.length ? `${t.used.length}종목` : `수익률 ${t.used.length}종목, 수익금 ${t.paid.length}종목`;
    return `<section><h3>${title} <span>${n}</span></h3><table><thead><tr><td></td><th scope="col">평균<br>수익률</th><th scope="col">종목당 평균<br>${one ? '1주 이익' : '수익금'}</th><th scope="col">전 종목<br>합계</th></tr></thead><tbody>${t.rows.map((r, i) => `<tr${i === 3 ? ' class="gap"' : ''}><th scope="row">${r.name}</th>${cell(r.pct, pct)}${cell(r.avg, won)}${cell(r.sum, won)}</tr>`).join('')}</tbody></table></section>`;
  }

  function first(a, b) {
    if (!a.n && !b.n) return '';
    const v = x => x == null ? '-' : `<b class="${+pct(x) > 0 ? 'up' : +pct(x) < 0 ? 'down' : ''}">${+pct(x) > 0 ? '+' : ''}${pct(x)}%</b>`, low = x => x.n ? `<b>${Math.round(x.below / x.n * 100)}%</b><small>${x.below}종목</small>` : '-';
    const few = [['일반 공모주', a], ['스팩', b]].filter(([, x]) => x.n && x.n < 10).map(([name, x]) => `${name}는 ${x.n}종목`.replace('스팩는', '스팩은'));
    return `<section class="r1"><h3>상장일 장마감과 공모가</h3><table class="sct"><thead><tr><td></td><th scope="col">일반 공모주<small>${a.n}종목</small></th><th scope="col">스팩<small>${b.n}종목</small></th></tr></thead><tbody>${[['평균 수익률', v(a.mean), v(b.mean)], ['중앙값', v(a.mid), v(b.mid)], ['공모가 아래로<br>끝난 종목', low(a), low(b)]].map(([n, x, y]) => `<tr><th scope="row">${n}</th><td class="n">${x}</td><td class="n">${y}</td></tr>`).join('')}</tbody></table>
    <p class="more2"><b>중앙값</b>은 수익률 순서로 줄을 세웠을 때 한가운데 있는 종목의 값이에요. 평균은 크게 오른 몇 종목 때문에 더 높아질 수 있어요.${few.length ? ` ${few.join(', ')}뿐이라 한두 종목에 숫자가 크게 달라져요.` : ''}</p></section><h3 class="r2">판 때마다 견주기</h3>`;
  }

  const FIRST = 30, SHORT = ['시초가', '최고가', '장마감', '2일차', '3일차'], tone = t => /^-/.test(t) ? 'down' : /[1-9]/.test(t) ? 'up' : '', plus = t => tone(t) === 'up' ? '+' + t : t;
  function each(g, s, { one, open, spac, sort, all }) {
    const total = g.used.length + s.used.length; if (!total) return '';
    if (!open) return `<div class="each"><button class="btn go" id="retopen-1" data-a="retopen" data-v="1">종목별로 보기 (${total}종목)</button></div>`;
    const l = list(spac ? s : g, sort), show = all ? l : l.slice(0, FIRST);
    const row = x => `<tr><th scope="row"><button class="lk" data-a="stock" data-v="${esc(x.id)}">${esc(x.name)}</button><small>${x.listing.slice(2).replace(/-/g, '.')} 상장 · 공모가 ${won(x.offer)}원${one ? '' : x.qty ? ` · 평균 ${x.qty.toLocaleString('ko-KR')}주` : ' · 배정 수량 미확인'}</small></th>${x.at.map(p => { const a = pct(p.pct), b = p.won == null ? '' : won(p.won); return `<td class="n"><b class="${tone(a)}">${plus(a)}</b><span>${b === '' ? '-' : plus(b).replace('+', '<i>+</i>')}</span></td>`; }).join('')}</tr>`;
    return `<section class="each" id="each"><div class="top"><h3>종목별 수익률</h3><button class="btn" id="retopen-0" data-a="retopen" data-v="">접기</button></div>
    <div class="seg" role="group" aria-label="종목 종류">${btn('retkind', '', !spac, `일반 공모주 ${g.used.length}`)}${btn('retkind', '1', spac, `스팩 ${s.used.length}`)}</div>
    <label class="sort" for="retsort">순서<select id="retsort"><option value="new">최근 상장순</option>${POINTS.map(([n], i) => `<option value="${i}"${sort === i ? ' selected' : ''}>${n} 수익률 높은순</option>`).join('')}</select></label>
    <p>굵은 숫자는 수익률(%), 아래는 ${one ? '1주 이익' : '수익금'}(원)이에요. 종목 이름을 누르면 자세한 내용이 나와요.</p>
    ${l.length ? `<table><thead><tr><th scope="col">종목</th>${SHORT.map(n => `<th scope="col">${n}</th>`).join('')}</tr></thead><tbody>${show.map(row).join('')}</tbody></table>` : '<p>이 해에 3거래일이 지난 종목이 아직 없어요.</p>'}
    <div class="bar">${show.length < l.length ? `<button class="btn go" data-a="retall">나머지 ${l.length - show.length}종목 더 보기</button>` : ''}<button class="btn" data-a="retopen" data-v="">종목 목록 접기</button></div></section>`;
  }

  function returns(stocks, set) {
    const { year, one } = set;
    const P = globalThis.Prices, head = '<h2 class="vh">균등 배정 수익률</h2>';
    if (!stocks.length || P.state() === 'wait') return `<section class="ret">${head}<p>자료를 불러오는 중이에요.</p></section>`;
    if (P.state() === 'fail') return `<section class="ret">${head}<p>주가를 불러오지 못했어요. 인터넷 연결을 확인하고 새로 고침 해 주세요.</p></section>`;
    const today = Logic.today(), years = []; for (let y = +today.slice(0, 4); y >= +FROM; y--) years.push(String(y));
    const [g, s] = [false, true].map(spac => calc(stocks, P.find, { year, spac, one, today }));
    const out = k => [...g[k], ...s[k]], left = (k, why) => out(k).length ? `<li>${why} ${out(k).length}종목: ${out(k).map(esc).join(', ')}</li>` : '';
    return `<section class="ret">${head}<p>${year ? `${year}년에` : `${FROM}년부터 지금까지`} 상장한 종목을 공모가에 받아 팔았을 때예요.</p>
    <div class="seg" role="group" aria-label="상장한 해">${btn('retyear', '', !year, '전체')}${years.map(y => btn('retyear', y, year === y, `${y}년`)).join('')}</div>${first(g.first, s.first)}
    <div class="seg" role="group" aria-label="수익금 계산 수량">${btn('retqty', '', !one, '평균 배정 수량 기준')}${btn('retqty', '1', one, '1주 기준')}</div>
    <p class="tell">${one ? '수익금은 종목마다 1주를 받았다고 보고 계산한 값이고, 세금과 수수료는 빼지 않았어요.' : '수익금은 1인 평균 배정 수량으로 계산한 값이라 실제로 받은 금액과 다르고, 세금과 수수료는 빼지 않았어요.'}</p>
    <p class="unit">수익률은 %, 금액은 원</p><div class="pair">${table('일반 공모주', g, one)}${table('스팩', s, one)}</div>${each(g, s, set)}
    <section class="base"><h3>이렇게 계산했어요</h3><ul>
    <li><b>평균 수익률</b>은 종목마다 공모가 대비 수익률을 구해 평균 낸 값이에요. 지난 기록이고 앞으로도 같다는 뜻은 아니에요.</li>
    ${one ? '<li><b>1주 이익</b>은 그때 가격에서 공모가를 뺀 금액이에요.</li>' : '<li><b>수익금</b>은 1주 이익에 1인 평균 균등 배정 수량을 곱한 금액이에요. 평균 수량은 균등 배정 물량을 청약 건수로 나눈 값이고, 증권발행실적보고서에서 가져와요.</li><li>평균 수량이 1주보다 적은 종목은 추첨이라 실제로는 1주를 받거나 못 받아요. 받는 수량은 증권사와 청약 수량에 따라서도 달라요.</li>'}
    <li><b>전 종목 합계</b>는 모든 종목에 한 계좌씩 청약했다고 보고 ${one ? '1주씩 받은 이익을' : '수익금을'} 더한 금액이에요.</li>
    <li>최고가는 상장일에 가장 높았던 가격이에요. 그 값에 모두 판 경우라 실제로는 이보다 적기 쉬워요.</li>
    <li>2일차와 3일차는 상장일을 1일차로 센 거래일이에요. 해는 상장일로 나눴어요.</li>
    ${left('wait', '상장 뒤 3거래일 주가가 아직 다 나오지 않아 뺀')}${left('noPrice', '주가 자료가 없어 뺀')}${left('noQty', '배정 수량을 공시에서 확인하지 못해 수익금에서만 뺀')}
    </ul><p>출처: <a href="https://www.data.go.kr/data/15094808/openapi.do" target="_blank" rel="noopener">금융위원회 주식시세정보(공공데이터포털)</a>, 금융감독원 DART. 주가는 다음 영업일 오후에 더해져요.</p></section></section>`;
  }
  /* 공모주 통계의 주제 목록. 통계를 더하려면 여기에 한 줄을 넣는다. id는 바로 가는 주소(#id)가 되므로 다른 탭 이름과 겹치지 않게 짓는다. */
  const TOPICS = [{ id: 'returns', name: '균등 배정 수익률', view: returns }, ...(globalThis.Trends ? [{ id: 'monthly', name: '월별 추이', view: Trends.monthView }, { id: 'timing', name: '매도 시점', view: Trends.timeView }, { id: 'allot', name: '배정 수량', view: Trends.allotView }] : []), ...(globalThis.Sectors ? [{ id: 'sectors', name: '섹터별', view: (stocks, set, rest) => Sectors.view(stocks, rest) }] : []), ...(globalThis.LockStats ? [{ id: 'lockup', name: '보호예수', view: stocks => LockStats.view(stocks) }] : [])];
  /* 주제를 묶는 이름과 한 줄 설명. 주제를 더하면 여기 한 묶음에도 넣는다. 묶음에 없는 주제는 마지막 묶음 뒤 '그 밖에'에 나온다. */
  const GROUPS = [['수익률', ['returns', 'monthly', 'sectors', 'range']], ['매도 참고', ['timing', 'lockup']], ['청약 참고', ['allot']]];
  const ABOUT = { returns: '균등으로 받아 팔았다면 얼마를 벌었을까', monthly: '어느 달에 상장한 종목이 많이 올랐을까', sectors: '어떤 업종과 테마가 많이 올랐을까', range: '수요예측 결과에 따라 수익률이 달랐을까', timing: '시초가와 장마감 중 언제 파는 게 나았을까', lockup: '보호예수가 풀린 날 주가는 어땠을까', allot: '균등으로 보통 몇 주를 받았을까' };
  function groups() {
    const l = GROUPS.map(([name, ids]) => [name, ids.map(id => TOPICS.find(t => t.id === id)).filter(Boolean)]), rest = TOPICS.filter(t => !GROUPS.some(g => g[1].includes(t.id)));
    return [...l, ['그 밖에', rest]].filter(g => g[1].length);
  }
  const on = v => v ? ' aria-current="true"' : '';
  /* 가안: 묶음을 먼저 고르고 그 안의 주제를 고른다. */
  const menuA = now => { const g = groups(), at = g.find(x => x[1].includes(now)); return `<div class="grp" role="group" aria-label="통계 묶음">${g.map(x => `<a href="#${x[1][0].id}"${on(x === at)}>${x[0]}</a>`).join('')}</div>${at[1].length > 1 ? `<div class="topics" role="group" aria-label="${at[0]} 주제">${at[1].map(t => `<a class="t-${t.id}" href="#${t.id}"${on(t === now)}>${t.name}</a>`).join('')}</div>` : ''}`; };
  /* 나안: 지금 보는 주제만 한 줄로 두고, 누르면 묶음별 목록이 열린다. */
  const menuB = now => `<details class="pick"><summary><b>${now.name}</b><span>다른 통계 보기</span></summary><div>${groups().map(([name, l]) => `<section><h3>${name}</h3><ul>${l.map(t => `<li><a href="#${t.id}"${on(t === now)}><b>${t.name}</b><small>${ABOUT[t.id] || ''}</small></a></li>`).join('')}</ul></section>`).join('')}</div></details>`;
  /* 주소는 #id 또는 #id/나머지. 나머지는 그 주제가 알아서 읽는다. */
  const has = id => TOPICS.some(t => t.id === id.split('/')[0]);
  function view(id, stocks, set, dart) {
    const now = TOPICS.find(t => t.id === id.split('/')[0]) || TOPICS[0], lock = now.id === 'lockup', allot = now.id === 'allot', at = allot ? dart : Logic.when((lock ? globalThis.LockPrices.data() : { checked: globalThis.Prices.checked() })?.checked);
    const menu = /b/.test(location.search) ? menuB : menuA;
    return `${menu(now)}<p class="by">자산메이커 픽맘이 정리한 공모주 통계예요.</p>${at && allot ? `<p class="asof">공시 확인: ${at}<br>출처: 금융감독원 DART</p>` : at ? `<p class="asof">주가 확인: ${at}<br>출처: 금융위원회 주식시세정보${lock ? '와 지수시세정보' : ''}, 금융감독원 DART</p>` : ''}${now.view(stocks, set, id.split('/').slice(1).join('/'))}`;
  }
  return { calc, list, view, has };
})();
globalThis.Returns = Returns;
if (typeof module !== 'undefined') module.exports = Returns;
