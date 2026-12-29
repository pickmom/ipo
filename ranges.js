/* 통계 탭 '공모주 통계'의 조건별 수익률(#range). 공개 사이트에서만 쓴다. returns.js보다 먼저 불러온다.
   청약 전후에 알 수 있는 숫자 하나로 종목을 나누고, 구간마다 상장일 시초가가 공모가와 견주어 어땠는지 모은다.
   조건을 더하려면 CONDS에 한 줄을 넣는다. 조건이 둘 이상이면 고르는 단추가 저절로 나온다. 주소는 #range/조건 이름. */
const Ranges = (() => {
  const FROM = '2024', TURN = '2025-09', SMALL = 10;   // TURN: 기관 의무보유확약 규정이 강화된 뒤의 종목이 상장하기 시작한 달
  const isN = v => typeof v === 'number' && isFinite(v);
  /* at은 종목에서 값을 꺼내고, cuts는 구간의 경계(아래쪽 포함)다. show는 종목 옆에 적을 값, how와 src는 맨 아래 설명이다. */
  const CONDS = [{
    id: 'lock', name: '의무보유확약', col: '확약률', at: s => s.check?.lockPct, cuts: [10, 20, 40], unit: '%', show: v => `${v.toFixed(v > 0 && v < 1 ? 2 : 1)}%`,
    lead: '청약 전에 나오는 확약률로 종목을 나누어, 상장일 시초가가 어땠는지 모았어요.',
    how: '<b>확약률</b>은 기관이 수요예측에서 신청한 물량 중 일정 기간 팔지 않겠다고 약속한 비율이에요. 배정받은 물량으로 계산하는 최종 확약률과는 달라요.', src: '금융감독원 DART 증권신고서'
  }];
  const names = (cuts, u) => [`${cuts[0]}${u} 미만`, ...cuts.slice(1).map((c, i) => `${cuts[i]}~${c}${u}`), `${cuts.at(-1)}${u} 이상`];

  /* old면 TURN 전에 상장한 종목을 센다. 스팩은 넣지 않는다. 상장일 시초가나 조건 값을 모르는 종목은 빼고 이름을 남긴다. */
  function calc(stocks, find, cond, { old = false, today }) {
    const t = { n: 0, noPrice: [], noValue: [], bins: names(cond.cuts, cond.unit).map(name => ({ name, list: [] })) };
    for (const s of stocks) {
      if (s.withdrawn || s.spac || !s.listing || s.listing > today || s.listing < FROM || (s.listing < TURN) !== !!old) continue;
      const p = find(s), d = p?.days?.[0], offer = s.price || (p?.base > 0 ? p.base : null), v = cond.at(s);
      if (!isN(v)) { t.noValue.push(s.name); continue; }
      if (!offer || !d || d.halt || d.date !== s.listing) { t.noPrice.push(s.name); continue; }
      const i = cond.cuts.findIndex(c => v < c);
      t.bins[i < 0 ? cond.cuts.length : i].list.push({ id: s.id, name: s.name, listing: s.listing, v, pct: (d.open / offer - 1) * 100, up: d.open > offer, twice: d.open >= offer * 2 }); t.n++;
    }
    for (const b of t.bins) Object.assign(b, { n: b.list.length, up: b.list.filter(x => x.up).length, twice: b.list.filter(x => x.twice).length, mid: Trends.median(b.list.map(x => x.pct)) });
    return t;
  }

  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const say = v => { const t = Math.round(v) || 0; return `<b class="${t > 0 ? 'up' : t < 0 ? 'down' : ''}">${t > 0 ? '+' : ''}${t}%</b>`; };
  const btn = (v, on, text) => `<button class="btn" id="retold-${v || 0}" data-a="retold" data-v="${v}" aria-pressed="${on}">${text}</button>`;
  const has = id => CONDS.some(c => c.id === id);

  function row(b, cond) {
    const part = (k, label) => `<span class="rg-n"><span class="vh">${label} </span><b>${Math.round(k / b.n * 100)}%</b><small>${k}종목</small></span>`, head = `<span class="rg-k"><b>${b.name}</b><small>${b.n}종목</small></span>`;
    if (!b.n) return `<div class="no">${head}<span>해당 종목이 없어요</span></div>`;
    return `<details><summary>${head}${part(b.up, '공모가보다 높게 시작')}${part(b.twice, '두 배 이상으로 시작')}<span class="rg-n"><span class="vh">시초가 중앙값 </span>${say(b.mid)}</span></summary>
    <div class="rg-l"><p><span>종목</span><span>${cond.col}</span><span>시초가</span></p><ul>${[...b.list].sort((x, y) => y.listing.localeCompare(x.listing) || x.name.localeCompare(y.name, 'ko')).map(x => `<li><span><button class="lk" data-a="stock" data-v="${esc(x.id)}">${esc(x.name)}</button><small>${x.listing.slice(2).replace(/-/g, '.')} 상장</small></span><span>${cond.show(x.v)}</span>${say(x.pct)}</li>`).join('')}</ul></div></details>`;
  }

  function view(stocks, { old }, id) {
    const cond = CONDS.find(c => c.id === id) || CONDS[0], page = body => `<section class="ret"><h2 class="vh">조건별 수익률</h2>${body}</section>`;
    const st = globalThis.Prices.state();
    if (!stocks.length || st === 'wait') return page('<p>자료를 불러오는 중이에요.</p>');
    if (st === 'fail') return page('<p>주가를 불러오지 못했어요. 인터넷 연결을 확인하고 새로 고침 해 주세요.</p>');
    const t = calc(stocks, Prices.find, cond, { old, today: Logic.today() }), few = t.bins.some(b => b.n && b.n < SMALL);
    const left = (l, why) => l.length ? `<li>${why} ${l.length}종목: ${l.map(esc).join(', ')}</li>` : '';
    return page(`${CONDS.length > 1 ? `<div class="seg" role="group" aria-label="조건">${CONDS.map(c => `<a class="btn" href="#range/${c.id}"${c === cond ? ' aria-current="true"' : ''}>${c.name}</a>`).join('')}</div>` : ''}
    <h3 class="rg-h">${cond.name} 구간별 시초가</h3><p>${cond.lead}</p>
    <div class="seg" role="group" aria-label="상장한 때">${btn('', !old, '2025년 9월부터')}${btn('1', old, '그 전')}</div>
    <p class="rg-t">${old ? '2024년 1월부터 2025년 8월까지' : '2025년 9월부터 지금까지'} 상장한 일반 공모주 <b>${t.n}종목</b></p>
    <div class="rg"><div class="rg-c" aria-hidden="true"><span>${cond.col}</span><span>공모가보다<br>높게 시작</span><span>두 배<br>이상</span><span>시초가<br>중앙값</span></div>${t.bins.map(b => row(b, cond)).join('')}</div>
    <p class="more2">구간을 누르면 종목이 나와요.${few ? ` 종목이 ${SMALL}개보다 적은 구간은 한두 종목에 숫자가 크게 달라져요.` : ''}</p>
    <section class="base"><h3>이렇게 계산했어요</h3><ul><li>${cond.how}</li><li><b>시초가</b>는 상장일 아침에 처음 거래된 가격이에요. 공모가와 견주었고, 세금과 수수료는 빼지 않았어요.</li><li><b>중앙값</b>은 순서대로 줄을 세웠을 때 한가운데 있는 종목의 값이에요. 절반은 이보다 높고 절반은 낮았어요.</li><li>기관의 의무보유확약 규정이 강화된 뒤 상장한 종목과 그 전에 상장한 종목을 나누어 보여 줘요.</li><li>구간의 앞 숫자는 그 구간에 들어가요. 예를 들어 ${cond.cuts[0]}${cond.unit}는 ${cond.cuts[0]}~${cond.cuts[1]}${cond.unit}에 들어가요.</li><li>스팩은 넣지 않았어요.</li>${left(t.noPrice, '상장일 주가가 아직 없어 뺀')}${left(t.noValue, `${cond.col}을 공시에서 확인하지 못해 뺀`)}<li>지난 기록이고 앞으로도 같다는 뜻은 아니에요.</li></ul><p>출처: ${cond.src}, <a href="https://www.data.go.kr/data/15094808/openapi.do" target="_blank" rel="noopener">금융위원회 주식시세정보(공공데이터포털)</a>. 주가는 다음 영업일 오후에 더해져요.</p></section>`);
  }
  return { calc, view, has, CONDS };
})();
globalThis.Ranges = Ranges;
if (typeof module !== 'undefined') module.exports = Ranges;
