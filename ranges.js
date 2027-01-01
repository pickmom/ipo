/* 통계 탭 '공모주 통계'의 조건별 수익률(#range). 공개 사이트에서만 쓴다. returns.js보다 먼저 불러온다.
   청약 전후에 알 수 있는 숫자 하나로 종목을 나누고, 구간마다 상장일 시초가가 공모가와 견주어 어땠는지 모은다.
   조건은 CONDS에 있고, 열린 조건이 둘 이상이면 고르는 단추가 저절로 나온다. 여는 날은 OPEN에만 적는다. 주소는 #range/조건 이름. */
const Ranges = (() => {
  /* 여는 날(한국 시간 그날 0시부터 저절로 나온다). 글을 올리는 날이 바뀌면 여기 날짜만 고치고 index.html의 ?v=를 올린다.
     빈칸이면 열리지 않는다. 열리기 전에는 목록에도 없고 주소로 들어와도 나오지 않는다. five는 매도 시점(#timing)의 5거래일 화면이다. */
  const OPEN = {
    lock: '2026-12-30',   // 4편 수요예측 의무보유확약률
    rate: '2026-12-31',   // 5편 기관 경쟁률
    float: '2027-01-01',  // 6편 유통금액
    putback: '2027-01-03', // 8편 환매청구권
    band: '2027-01-05',   // 10편 공모가 위치
    lock2: '2027-01-07',  // 12편 최종 의무보유확약률
    float2: '2027-01-08', // 13편 확정 유통금액
    sub: '2027-01-09',    // 14편 일반청약 경쟁률
    five: ''              // 17편 5거래일. 화면은 확인받았고 올리는 날만 정하면 된다
  };
  const kst = () => new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10), opened = (id, day = kst()) => !!OPEN[id] && OPEN[id] <= day;
  const FROM = '2024', TURN = '2025-09', SMALL = 10;   // TURN: 기관 의무보유확약 규정이 강화된 뒤의 종목이 상장하기 시작한 달
  const isN = v => typeof v === 'number' && isFinite(v);
  const n0 = v => v.toLocaleString('ko-KR'), eok = v => `${n0(Math.round(v / 1e8))}억`, pct = v => `${v.toFixed(v > 0 && v < 1 ? 2 : 1)}%`, ratio = v => `${v.toLocaleString('ko-KR', { maximumFractionDigits: v < 100 ? 1 : 0 })}:1`;
  const amount = (q, s) => isN(q) && s.price ? q * s.price : null, PAPER = '금융감독원 DART 증권신고서', RESULT = '금융감독원 DART 증권발행실적보고서';
  /* 조건 하나가 한 줄이다. all이면 2025년 9월 앞뒤로 나누지 않고 2024년부터 상장한 종목을 모두 센다. tag는 종목 목록에 적을 값, note는 표 아래 안내다.
     when은 청약 전(before)과 뒤(after) 중 언제 알 수 있는지, at은 종목에서 꺼내는 값, cuts는 구간의 경계(아래쪽 포함), bins는 구간 이름이다.
     show는 종목 옆에 적을 값, head는 좁은 칸에 줄을 나눠 적을 이름, how와 src는 맨 아래 설명이다. */
  const CONDS = [{
    id: 'lock', when: 'before', name: '수요예측 의무보유확약률', col: '의무보유확약률', head: '의무보유<br>확약률', at: s => s.check?.lockPct, cuts: [10, 20, 40], bins: ['10% 미만', '10~20%', '20~40%', '40% 이상'], show: pct, edge: '10%는 10~20%',
    lead: '청약 전에 나오는 수요예측 의무보유확약률로 종목을 나누어, 상장일 시초가가 어땠는지 모았어요.',
    how: '<b>수요예측 의무보유확약률</b>은 기관이 수요예측에서 신청한 물량 중 일정 기간 팔지 않겠다고 약속한 비율이에요. 배정받은 물량으로 계산하는 최종 의무보유확약률과는 달라요.', src: PAPER
  }, {
    id: 'rate', when: 'before', name: '기관 경쟁률', col: '경쟁률', at: s => s.check?.rate, cuts: [500, 1000], bins: ['500:1 미만', '500~1,000:1', '1,000:1 이상'], show: ratio, edge: '500:1은 500~1,000:1',
    lead: '청약 전에 나오는 기관 경쟁률로 종목을 나누어, 상장일 시초가가 어땠는지 모았어요.',
    how: '<b>기관 경쟁률</b>은 기관이 수요예측에서 신청한 물량을 기관에 나눠 줄 물량으로 나눈 값이에요. 1,000:1이면 나눠 줄 물량의 1,000배를 신청했다는 뜻이에요.', src: PAPER
  }, {
    id: 'float', when: 'before', name: '유통금액', col: '유통금액', at: s => amount(s.check?.floatQty, s), cuts: [500e8, 1000e8], bins: ['500억 미만', '500~1,000억', '1,000억 이상'], show: eok, edge: '500억은 500~1,000억',
    lead: '상장일에 팔 수 있는 주식을 금액으로 바꿔 종목을 나누고, 상장일 시초가가 어땠는지 모았어요.',
    how: '<b>유통금액</b>은 증권신고서에 적힌 상장일 유통 가능 주식 수에 공모가를 곱한 금액이에요. 기존 주주의 주식도 들어 있어요. 기관이 확약하고 받은 물량은 아직 빼지 않은 값이에요.', src: PAPER
  }, {
    id: 'putback', all: true, when: 'before', name: '환매청구권', col: '환매청구권', at: s => s.demand?.putback === true ? 0 : s.demand?.putback === false ? 1 : null, cuts: [1], bins: ['있음', '없음'], tag: s => s.demand.putback ? (s.demand.putbackMonths ? `${s.demand.putbackMonths}개월` : '있음') : '없음', show: (v, x) => x.tag,
    title: '환매청구권이 있을 때와 없을 때', lead: '환매청구권이 있는 종목과 없는 종목으로 나누어, 상장일 시초가가 어땠는지 모았어요.',
    note: t => `환매청구권이 있는 종목은 ${t.bins[0].n}개로 적어서, 몇 종목만 달라져도 숫자가 크게 바뀌어요.`,
    how: '<b>환매청구권</b>은 일반 청약자가 배정받은 주식을 정해진 기간 안에 증권사에 되팔 수 있는 권리예요. 목록의 개월 수는 상장일부터 세는 행사 기간이에요.</li><li>환매청구권이 있는 종목이 적어 2024년부터 상장한 종목을 나누지 않고 모두 모았어요.</li><li>두 묶음의 차이가 환매청구권 때문에 생겼다는 뜻은 아니에요.', src: PAPER
  }, {
    id: 'band', when: 'before', name: '공모가 위치', col: '공모가', at: s => s.price && s.low && s.high ? (s.price < s.low ? 0 : s.price === s.low ? 1 : s.price < s.high ? 2 : s.price === s.high ? 3 : 4) : null, cuts: [1, 2, 3, 4], bins: ['하단 미만', '하단', '그 사이', '상단', '상단 초과'], rare: 2, show: (v, s) => `${n0(s.price)}원`,
    lead: '공모가가 희망가의 어디에서 정해졌는지로 종목을 나누어, 상장일 시초가가 어땠는지 모았어요.',
    how: '<b>공모가 위치</b>는 확정 공모가를 회사가 처음 제시한 희망가 범위와 비교한 자리예요. 상단은 희망가의 가장 높은 값, 하단은 가장 낮은 값이에요.', src: PAPER
  }, {
    id: 'lock2', when: 'after', name: '최종 의무보유확약률', col: '최종 의무보유확약률', head: '최종<br>의무보유<br>확약률', at: s => { const l = s.result?.locks; return Array.isArray(l) && l.length ? 100 - l.reduce((t, x) => t + (x.after === '없음' ? x.pct : 0), 0) : null; }, cuts: [25, 50, 75], bins: ['25% 미만', '25~50%', '50~75%', '75% 이상'], show: pct, edge: '25%는 25~50%',
    lead: '청약이 끝난 뒤에 나오는 최종 의무보유확약률로 종목을 나누어, 상장일 시초가가 어땠는지 모았어요.',
    how: '<b>최종 의무보유확약률</b>은 기관이 실제로 배정받은 물량 중 일정 기간 팔지 않기로 약속한 비율이에요. 청약 전에 나오는 수요예측 의무보유확약률은 신청한 물량으로 계산해요.', src: RESULT
  }, {
    id: 'float2', when: 'after', name: '확정 유통금액', col: '유통금액', at: s => amount(s.result?.floatQty, s), cuts: [500e8, 1000e8], bins: ['500억 미만', '500~1,000억', '1,000억 이상'], show: eok, edge: '500억은 500~1,000억',
    lead: '기관이 확약한 물량까지 빼고 상장일에 팔 수 있는 금액으로 종목을 나누어, 상장일 시초가가 어땠는지 모았어요.',
    how: '<b>확정 유통금액</b>은 상장일 유통 가능 주식 수에서 기관이 확약하고 받은 물량을 뺀 뒤 공모가를 곱한 금액이에요. 기존 주주의 주식도 들어 있어요.', src: `${PAPER}와 증권발행실적보고서`
  }, {
    id: 'sub', when: 'after', name: '일반청약 경쟁률', col: '경쟁률', at: s => s.result?.rate, cuts: [300, 1000], bins: ['300:1 미만', '300~1,000:1', '1,000:1 이상'], show: ratio, edge: '300:1은 300~1,000:1',
    lead: '일반청약 경쟁률로 종목을 나누어, 상장일 시초가가 어땠는지 모았어요.',
    how: '<b>일반청약 경쟁률</b>은 일반 청약자가 신청한 물량을 일반 청약자 몫으로 나눈 값이에요. 균등과 비례를 나누지 않은 전체 경쟁률이고, 여러 증권사가 받은 종목은 모두 합쳐 계산했어요.', src: RESULT
  }];
  const live = day => CONDS.filter(c => opened(c.id, day));

  /* old면 TURN 전에 상장한 종목을 센다. 스팩은 넣지 않는다. 상장일 시초가나 조건 값을 모르는 종목은 빼고 이름을 남긴다. */
  function calc(stocks, find, cond, { old = false, today }) {
    const t = { n: 0, noPrice: [], noValue: [], bins: cond.bins.map(name => ({ name, list: [] })) };
    for (const s of stocks) {
      if (s.withdrawn || s.spac || !s.listing || s.listing > today || s.listing < FROM || (!cond.all && (s.listing < TURN) !== !!old)) continue;
      const p = find(s), d = p?.days?.[0], offer = s.price || (p?.base > 0 ? p.base : null), v = cond.at(s);
      if (!isN(v)) { t.noValue.push(s.name); continue; }
      if (!offer || !d || d.halt || d.date !== s.listing) { t.noPrice.push(s.name); continue; }
      const i = cond.cuts.findIndex(c => v < c);
      t.bins[i < 0 ? cond.cuts.length : i].list.push({ id: s.id, name: s.name, listing: s.listing, price: offer, v, tag: cond.tag?.(s), pct: (d.open / offer - 1) * 100, up: d.open > offer, half: d.open >= offer * 1.5, twice: d.open >= offer * 2 }); t.n++;
    }
    for (const b of t.bins) Object.assign(b, { n: b.list.length, up: b.list.filter(x => x.up).length, half: b.list.filter(x => x.half).length, twice: b.list.filter(x => x.twice).length, mid: Trends.median(b.list.map(x => x.pct)) });
    return t;
  }

  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const btn = (v, on, text) => `<button class="btn" id="retold-${v || 0}" data-a="retold" data-v="${v}" aria-pressed="${on}">${text}</button>`;
  /* 조건 고르기. 켜진 조건이 하나면 나오지 않고, 셋까지는 단추, 넷부터는 목록에서 고른다(휴대폰에서 표가 아래로 밀리지 않게). */
  function pick(cond) {
    const l = live(); if (l.length < 2) return '';
    if (l.length <= 3) return `<div class="seg rg-p" role="group" aria-label="조건">${l.map(c => `<a class="btn" href="#range/${c.id}"${c === cond ? ' aria-current="true"' : ''}>${c.name}</a>`).join('')}</div>`;
    return `<label class="rg-p" for="rgpick">조건 고르기<select id="rgpick">${[['before', '청약 전에 아는 숫자'], ['after', '청약 뒤에 아는 숫자']].map(([w, title]) => [title, l.filter(c => c.when === w)]).filter(([, g]) => g.length).map(([title, g]) => `<optgroup label="${title}">${g.map(c => `<option value="${c.id}"${c === cond ? ' selected' : ''}>${c.name}</option>`).join('')}</optgroup>`).join('')}</select></label>`;
  }
  /* 조건을 바꿔도 보던 자리에 그대로 둔다. 주소가 바뀌면 app.js가 맨 위로 올리므로 그 뒤에 되돌린다. */
  if (typeof document !== 'undefined') {
    const stay = go => { const y = scrollY; addEventListener('hashchange', () => setTimeout(() => { scrollTo(0, y); document.querySelector('.rg-p select, .rg-p [aria-current]')?.focus({ preventScroll: true }); }), { once: true }); go?.(); };
    document.addEventListener('change', e => { if (e.target.id === 'rgpick') stay(() => { location.hash = 'range/' + e.target.value; }); });
    document.addEventListener('click', e => { const a = e.target.closest?.('.rg-p a'); if (a && a.hash !== location.hash && !e.ctrlKey && !e.metaKey && !e.shiftKey) stay(); });
  }

  /* 막대 한 줄은 그 구간의 모든 종목이고, 겹치지 않는 네 칸으로 나눈다. 비율은 1.5배 이상 하나만 %로 적고, 가격은 모두 공모가의 몇 배인지로 적는다. */
  const PARTS = [['x2', '2배 이상'], ['x15', '1.5배~2배'], ['x1', '1.5배 미만으로 상승'], ['x0', '공모가와 같거나 낮음']];
  const times = v => { const t = (1 + v / 100).toFixed(2); return `<b class="${t > 1 ? 'up' : t < 1 ? 'down' : ''}">${t}배</b>`; };
  function row(b, cond) {
    const head = `<span class="rg-k"><b>${b.name}</b><small>${b.n}종목</small></span>`; if (!b.n) return `<div class="no">${head}<span>해당 종목이 없어요</span></div>`;
    const k = [b.twice, b.half - b.twice, b.up - b.half, b.n - b.up];
    return `<details><summary>${head}<span class="rg-s">1.5배 이상 <b>${Math.round(b.half / b.n * 100)}%</b></span>
    <span class="vh">${PARTS.map(([, name], i) => `${name} ${k[i]}종목`).join(', ')}.</span><span class="rg-b" aria-hidden="true">${PARTS.map(([c], i) => k[i] ? `<i class="${c}" style="flex-grow:${k[i]}">${k[i]}${k[i] / b.n >= .14 ? '개' : ''}</i>` : '').join('')}</span>
    <span class="rg-m">${b.n > 1 ? `절반은 공모가의 ${times(b.mid)} 이상으로 시작했어요` : `시초가는 공모가의 ${times(b.mid)}였어요`}</span></summary>
    <div class="rg-l"><p><span>종목</span><span>${cond.head || cond.col}</span><span>시초가</span></p><ul>${[...b.list].sort((x, y) => y.listing.localeCompare(x.listing) || x.name.localeCompare(y.name, 'ko')).map(x => `<li><span><button class="lk" data-a="stock" data-v="${esc(x.id)}">${esc(x.name)}</button><small>${x.listing.slice(2).replace(/-/g, '.')} 상장</small></span><span>${cond.show(x.v, x)}</span>${times(x.pct)}</li>`).join('')}</ul></div></details>`;
  }

  function view(stocks, { old }, id) {
    const cond = live().find(c => c.id === id) || live()[0], page = body => `<section class="ret"><h2 class="vh">조건별 수익률</h2>${body}</section>`;
    const st = globalThis.Prices.state();
    if (!stocks.length || st === 'wait') return page('<p>자료를 불러오는 중이에요.</p>');
    if (st === 'fail') return page('<p>주가를 불러오지 못했어요. 인터넷 연결을 확인하고 새로 고침 해 주세요.</p>');
    const t = calc(stocks, Prices.find, cond, { old, today: Logic.today() }), few = t.bins.some(b => b.n && b.n < SMALL);
    const left = (l, why) => l.length ? `<li>${why} ${l.length}종목: ${l.map(esc).join(', ')}</li>` : '';
    return page(`${pick(cond)}
    <h3 class="rg-h">${cond.title || `${cond.name}${cond.edge ? ' 구간별' : '별'} 시초가`}</h3><p>${cond.lead}</p>
    ${cond.all ? '' : `<div class="seg" role="group" aria-label="상장한 때">${btn('', !old, '2025년 9월부터')}${btn('1', old, '그 전')}</div>`}
    <p class="rg-t">${cond.all ? `${FROM}년 1월부터 지금까지` : old ? '2024년 1월부터 2025년 8월까지' : '2025년 9월부터 지금까지'} 상장한 일반 공모주 <b>${t.n}종목</b></p>
    <div class="rg"><div class="rg-g"><b>시초가는 공모가의 몇 배였을까요?</b><ul>${PARTS.map(([c, name]) => `<li><i class="${c}"></i>${name}</li>`).join('')}</ul><p>1.5배 이상은 빨간 칸과 노란 칸을 더한 비율이에요.</p></div>${t.bins.filter((b, i) => b.n || i !== cond.rare).map(b => row(b, cond)).join('')}</div>
    <p class="more2">${cond.all ? '줄을' : '구간을'} 누르면 종목이 나와요.${cond.note ? ` ${cond.note(t)}` : ''}${few ? ` 종목이 ${SMALL}개보다 적은 구간은 한두 종목에 숫자가 크게 달라져요.` : ''}</p>
    <section class="base"><h3>이렇게 계산했어요</h3><ul><li>${cond.how}</li><li><b>시초가</b>는 상장일 아침에 처음 거래된 가격이에요. 공모가와 비교했고, 세금과 수수료는 빼지 않았어요.</li><li><b>1.5배 이상</b>은 공모가가 10,000원일 때 시초가가 15,000원 이상이었다는 뜻이에요. 막대에서는 2배 이상과 1.5배~2배를 더한 종목이에요.</li><li><b>‘절반은 공모가의 1.47배 이상’</b>은 시초가가 높았던 순서로 종목을 세웠을 때 가운데 값이 1.47배라는 뜻이에요(중앙값). 나머지 절반은 그보다 낮거나 같은 가격으로 시작했어요. 1.47배는 공모가보다 47% 높은 가격이에요.</li>${cond.all ? '' : '<li>기관의 의무보유확약 규정이 강화된 뒤 상장한 종목과 그 전에 상장한 종목을 나누어 보여 줘요.</li>'}${cond.edge ? `<li>구간의 앞 숫자는 그 구간에 들어가요. 예를 들어 ${cond.edge}에 들어가요.</li>` : ''}<li>스팩은 넣지 않았어요.</li>${left(t.noPrice, '상장일 주가가 아직 없어 뺀')}${left(t.noValue, `${cond.col}${cond.col.endsWith('가') ? '를' : '을'} 공시에서 확인하지 못해 뺀`)}<li>지난 기록이고 앞으로도 같다는 뜻은 아니에요.</li></ul><p>출처: ${cond.src}, <a href="https://www.data.go.kr/data/15094808/openapi.do" target="_blank" rel="noopener">금융위원회 주식시세정보(공공데이터포털)</a>. 주가는 다음 영업일 오후에 더해져요.</p></section>`);
  }
  return { calc, view, live, opened, CONDS, OPEN };
})();
globalThis.Ranges = Ranges;
if (typeof module !== 'undefined') module.exports = Ranges;
