/* 상장 뒤 첫 5거래일 시세. 공개 사이트에서만 쓴다. prices.json은 GitHub Actions가 하루 한두 번 만든다.
   종목 상세 창은 한 번만 그려지므로, 자료가 늦게 오면 이미 열린 자리를 찾아 채운다. */
const Prices = (() => {
  const L = Logic, N = 5, esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), won = n => Math.round(n).toLocaleString('ko-KR');
  const key = s => String(s.name).replace(/기업인수목적/g, '스팩').replace(/주식회사|\(주\)|㈜|\s/g, '').toLowerCase();
  const md = s => `${+s.slice(5, 7)}/${+s.slice(8)}`;
  const big = n => n >= 1e12 ? (n / 1e12).toFixed(1) + '조' : n >= 1e8 ? won(n / 1e8) + '억' : n >= 1e4 ? won(n / 1e4) + '만' : won(n);
  let data = null, state = 'wait';

  const ok = d => L.isDate(d?.date) && (d.halt === true || ['open', 'high', 'low', 'close', 'volume', 'value'].every(k => Number.isFinite(d[k]) && d[k] >= 0));
  const find = s => { const p = data?.stocks?.find(p => p.listing === s.listing && key(p) === key(s)); return p && Array.isArray(p.days) && p.days.every(ok) ? p : null; };

  /* 봉 차트. 아래 표와 칸을 맞추려고 가로 5칸을 똑같이 나눈다. */
  function candles(days, offer) {
    const on = days.filter(d => !d.halt); if (!on.length) return '';
    const vals = on.flatMap(d => [d.high, d.low]).concat(offer || []), hi = Math.max(...vals), lo = Math.min(...vals), H = 170, P = 12, y = v => P + (hi === lo ? .5 : (hi - v) / (hi - lo)) * (H - P * 2);
    const bars = days.map((d, i) => {
      if (d.halt) return '';
      const x = i * 100 + 50, up = d.close >= d.open, t = y(Math.max(d.open, d.close)), h = Math.max(y(Math.min(d.open, d.close)) - t, 2);
      return `<g class="${d.close === d.open ? 'same' : up ? 'up' : 'down'}"><path d="M${x} ${y(d.high)}V${y(d.low)}"/><rect x="${x - 21}" y="${t}" width="42" height="${h}"/></g>`;
    }).join('');
    const line = offer ? `<path class="of" d="M0 ${y(offer)}H500"/>` : '';
    return `<div class="cd" role="img" aria-label="일별 주가 봉 차트. 숫자는 아래 표에 있어요."><svg viewBox="0 0 500 ${H}" preserveAspectRatio="none" aria-hidden="true">${line}${bars}</svg></div>`;
  }

  function body(s) {
    if (state === 'wait') return '<p class="soft">주가를 불러오는 중이에요.</p>';
    if (state === 'fail') return '<p class="soft">주가를 불러오지 못했어요. 인터넷 연결을 확인하고 다시 열어 주세요.</p>';
    const p = find(s), src = '<a href="https://www.data.go.kr/data/15094808/openapi.do" target="_blank" rel="noopener">금융위원회 주식시세정보(공공데이터포털)</a> (공공누리 제1유형)';
    if (!p) return `<p class="soft">${L.add(s.listing, 10) >= L.today() ? '아직 올라온 주가가 없어요. 그날 주가는 다음 영업일 오후에 나와요.' : '이 종목의 상장 직후 주가는 자료에서 찾지 못했어요. 종목 이름이 자료와 다르거나 상장일이 달라서일 수 있어요.'}</p><p class="soft">출처: ${src}</p>`;
    const days = p.days.slice(0, N), cols = Array.from({ length: N }, (_, i) => days[i]), offer = s.price || (p.base > 0 ? p.base : null), last = days.at(-1);
    const cell = (d, f) => `<td>${!d ? '' : d.halt ? '-' : f(d)}</td>`;
    const row = (t, f) => `<tr><th scope="row">${t}</th>${cols.map(d => cell(d, f)).join('')}</tr>`;
    const pct = d => { const r = (d.close / offer - 1) * 100; return `<span class="${r > 0 ? 'up' : r < 0 ? 'down' : ''}">${r > 0 ? '+' : ''}${r.toFixed(Math.abs(r) < 100 ? 1 : 0)}%</span>`; };
    return `${candles(days, offer)}<table><thead><tr><td></td>${cols.map((d, i) => `<th scope="col">${i ? `${i + 1}일차` : '상장일'}<small>${d ? md(d.date) : ''}</small></th>`).join('')}</tr></thead><tbody>
    ${row('시초가', d => won(d.open))}${row('고가', d => won(d.high))}${row('저가', d => won(d.low))}${row('장마감', d => `<b>${won(d.close)}</b>`)}${offer ? row('공모가 대비', pct) : ''}${row('거래량', d => big(d.volume))}${row('거래대금', d => big(d.value))}</tbody></table>
    ${/^[0-9A-Z]{6}$/.test(p.code) ? `<p><a href="https://finance.naver.com/item/frgn.naver?code=${p.code}" target="_blank" rel="noopener">네이버 증권에서 투자자별 매매동향 보기</a></p>` : ''}
    <p class="soft">빨강은 시초가보다 오른 날, 파랑은 내린 날이에요.${offer ? ` 점선은 공모가 ${won(offer)}원이에요.` : ''}${days.some(d => d.halt) ? ' -는 거래가 없던 날이에요.' : ''} 가격은 원, 거래량은 주 단위예요.</p>
    <p class="soft">${days.length < N ? `${md(last.date)}까지 나왔어요. ` : ''}실시간이 아닌 하루 단위 주가이고, 다음 영업일 오후에 올라와요. 출처: ${src}, 종목코드 ${esc(p.code)}</p>`;
  }
  const html = s => s.withdrawn || !s.listing || s.listing > L.today() ? '' : `<section class="px" data-px="${esc(s.id)}"><h3>상장 후 5거래일 주가</h3><div>${body(s)}</div></section>`;
  let shown = null;
  const load = fetch('prices.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(j => { data = j; state = 'ok'; }, e => { console.error(e); state = 'fail'; })
    .then(() => { const el = shown && document.querySelector('.px[data-px]'); if (el && el.dataset.px === shown.id) el.lastElementChild.innerHTML = body(shown); });
  /* 상장 당일 종가와 공모가 대비 등락률. 달력 아래 목록에 쓴다. */
  const first = s => {
    const p = s.withdrawn ? null : find(s), d = p?.days[0], offer = s.price || (p?.base > 0 ? p.base : null);
    return d && !d.halt && d.date === s.listing && offer ? { close: d.close, pct: (d.close / offer - 1) * 100 } : null;
  };
  return { load, first, find, state: () => state, checked: () => data?.checked, html: s => { shown = s; return html(s); } };
})();
globalThis.Prices = Prices;
