/* 상장한 공모주의 가장 최근 장마감 주가. 투자기록의 '보유 중'을 열 때만 last-prices.json을 받는다. 공개 사이트에서만 쓴다.
   파일은 GitHub Actions가 날마다 만들고(tools/last_sync.py), 종목마다 { name, listing, code, date, close, factor, halt }가 들어 있다. */
const Recent = (() => {
  const key = s => String(s.name).replace(/기업인수목적/g, '스팩').replace(/주식회사|\(주\)|㈜|\s/g, '').toLowerCase() + s.listing;
  let by = null, newest = '', index = {}, job = null;
  const set = j => { index = j.index || {}; by = new Map((j.stocks || []).filter(p => p.close > 0 && Logic.isDate(p.date)).map(p => [key(p), p])); newest = [...by.values()].reduce((d, p) => p.date > d ? p.date : d, ''); };
  /* old: 다른 종목은 새 주가가 나왔는데 이 종목만 멈춰 있다. 상장폐지나 합병으로 거래가 끝난 경우다. */
  const find = s => { const p = by?.get(key(s)); return p ? { date: p.date, close: p.close, factor: p.factor || 1, halt: !!p.halt, old: p.date < newest } : null; };
  /* 코스닥지수가 상장 직전 거래일보다 얼마나 움직였는지. 환매청구권 가격이 이 값에 따라 낮아진다. */
  const kosdaq = listing => { const d = Object.keys(index).filter(Logic.isDate).sort(), a = d.filter(x => x < listing).at(-1), b = d.at(-1); return a && b >= listing && Logic.daysTo(listing, a) < 15 ? { date: b, pct: (index[b] / index[a] - 1) * 100 } : null; };
  const load = () => job ||= fetch('last-prices.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(set, e => { console.error(e); by = new Map(); }).then(() => dispatchEvent(new Event('recent')));
  return { load, find, kosdaq, set, wait: () => !by };
})();
if (typeof module !== 'undefined') module.exports = Recent; else globalThis.Recent = Recent;
