/* 통계 탭의 '공모주 통계'. 2024년부터 상장한 종목의 균등 배정 수익률과 수익금을 낸다. 공개 사이트에서만 쓴다.
   공모가는 일정, 주가는 prices.json, 1인 평균 균등 배정 수량은 증권발행실적보고서(result.equalAvg)에서 온다. */
const Returns = (() => {
  const FROM = '2024', DAYS = 3;
  const POINTS = [['상장일 시초가', d => d[0].open], ['상장일 최고가', d => d[0].high], ['상장일 장마감', d => d[0].close], ['2일차 장마감', d => d[1].close], ['3일차 장마감', d => d[2].close]];
  const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;

  /* 다섯 줄을 서로 견줄 수 있도록, 3거래일 주가가 모두 있는 종목만 모든 줄에 똑같이 넣는다.
     배정 수량을 모르는 종목은 수익률에는 넣고 수익금에서만 뺀다. one이면 배정 수량 대신 1주로 셈한다. */
  function calc(stocks, find, { year = '', spac = false, one = false, today }) {
    const t = { used: [], paid: [], wait: [], noPrice: [], noQty: [] };
    for (const s of stocks) {
      if (s.withdrawn || !s.listing || s.listing > today || s.listing < FROM || !!s.spac !== spac || !s.listing.startsWith(year)) continue;
      const p = find(s), days = (p?.days || []).slice(0, DAYS), offer = s.price || (p?.base > 0 ? p.base : null);
      if (days.length < DAYS) { (Date.parse(today) - Date.parse(s.listing) < 12 * 864e5 ? t.wait : t.noPrice).push(s.name); continue; }
      if (!offer || days.some(d => d.halt) || days[0].date !== s.listing) { t.noPrice.push(s.name); continue; }
      const q = one ? 1 : s.result?.equalAvg, x = { name: s.name, offer, days, qty: q > 0 ? q : null };
      t.used.push(x); x.qty ? t.paid.push(x) : t.noQty.push(s.name);
    }
    t.rows = POINTS.map(([name, at]) => {
      const won = t.paid.map(x => (at(x.days) - x.offer) * x.qty);
      return { name, pct: mean(t.used.map(x => (at(x.days) / x.offer - 1) * 100)), avg: mean(won), sum: won.length ? won.reduce((a, b) => a + b, 0) : null };
    });
    return t;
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

  function returns(stocks, { year, one }) {
    const P = globalThis.Prices, head = '<h2 class="vh">균등 배정 수익률</h2>';
    if (!stocks.length || P.state() === 'wait') return `<section class="ret">${head}<p>자료를 불러오는 중이에요.</p></section>`;
    if (P.state() === 'fail') return `<section class="ret">${head}<p>주가를 불러오지 못했어요. 인터넷 연결을 확인하고 새로 고침 해 주세요.</p></section>`;
    const today = Logic.today(), years = []; for (let y = +today.slice(0, 4); y >= +FROM; y--) years.push(String(y));
    const [g, s] = [false, true].map(spac => calc(stocks, P.find, { year, spac, one, today }));
    const out = k => [...g[k], ...s[k]], left = (k, why) => out(k).length ? `<li>${why} ${out(k).length}종목: ${out(k).map(esc).join(', ')}</li>` : '';
    return `<section class="ret">${head}<p>${year ? `${year}년에` : `${FROM}년부터 지금까지`} 상장한 종목을 공모가에 받아 팔았을 때예요. 세금과 수수료는 빼지 않았어요.</p>
    <div class="seg" role="group" aria-label="상장한 해">${btn('retyear', '', !year, '전체')}${years.map(y => btn('retyear', y, year === y, `${y}년`)).join('')}</div>
    <div class="seg" role="group" aria-label="수익금 계산 수량">${btn('retqty', '', !one, '평균 배정 수량 기준')}${btn('retqty', '1', one, '1주 기준')}</div>
    <p class="unit">수익률은 %, 금액은 원</p><div class="pair">${table('일반 공모주', g, one)}${table('스팩', s, one)}</div>
    <section class="base"><h3>이렇게 계산했어요</h3><ul>
    <li><b>평균 수익률</b>은 종목마다 공모가 대비 수익률을 구해 평균 낸 값이에요.</li>
    ${one ? '<li><b>1주 이익</b>은 그때 가격에서 공모가를 뺀 금액이에요.</li>' : '<li><b>수익금</b>은 1주 이익에 1인 평균 균등 배정 수량을 곱한 금액이에요. 평균 수량은 균등 배정 물량을 청약 건수로 나눈 값이고, 증권발행실적보고서에서 가져와요.</li><li>평균 수량이 1주보다 적은 종목은 추첨이라 실제로는 1주를 받거나 못 받아요. 증권사와 청약 수량에 따라서도 달라서, 내가 받은 금액과는 다를 수 있어요.</li>'}
    <li><b>전 종목 합계</b>는 모든 종목에 한 계좌씩 청약했다고 보고 ${one ? '1주씩 받은 이익을' : '수익금을'} 더한 금액이에요.</li>
    <li>최고가는 상장일에 가장 높았던 가격이에요. 그 값에 모두 판 경우라 실제로는 이보다 적기 쉬워요.</li>
    <li>2일차와 3일차는 상장일을 1일차로 센 거래일이에요. 해는 상장일로 나눴어요.</li>
    ${left('wait', '상장 뒤 3거래일 주가가 아직 다 나오지 않아 뺀')}${left('noPrice', '주가 자료가 없어 뺀')}${left('noQty', '배정 수량을 공시에서 확인하지 못해 수익금에서만 뺀')}
    </ul><p>출처: <a href="https://www.data.go.kr/data/15094808/openapi.do" target="_blank" rel="noopener">금융위원회 주식시세정보(공공데이터포털)</a>, 금융감독원 DART. 주가는 다음 영업일 오후에 더해져요.</p></section></section>`;
  }
  /* 공모주 통계의 주제 목록. 통계를 더하려면 여기에 한 줄을 넣는다. id는 바로 가는 주소(#id)가 되므로 다른 탭 이름과 겹치지 않게 짓는다. */
  const TOPICS = [{ id: 'returns', name: '균등 배정 수익률', view: returns }];
  const has = id => TOPICS.some(t => t.id === id);
  function view(id, stocks, set) {
    const now = TOPICS.find(t => t.id === id) || TOPICS[0];
    return `<p class="by">자산메이커 픽맘이 정리한 공모주 통계예요.</p><div class="topics" role="group" aria-label="통계 주제">${TOPICS.map(t => `<a href="#${t.id}"${t === now ? ' aria-current="true"' : ''}>${t.name}</a>`).join('')}</div>${now.view(stocks, set)}`;
  }
  return { calc, view, has };
})();
globalThis.Returns = Returns;
if (typeof module !== 'undefined') module.exports = Returns;
