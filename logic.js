/* 순수 계산 모음: 날짜, 달력 배치, 손익. 화면이나 저장소에 의존하지 않는다. */
const Logic = (() => {
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const isDate = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && ymd(parse(s)) === s;
  const add = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
  const dow = s => parse(s).getDay();
  const weekend = s => dow(s) % 6 === 0;
  const today = () => ymd(new Date());
  /* 자료 파일의 확인 시각('2026-12-26T21:28+09:00', 늘 한국 시간)을 읽기 쉽게 바꾼다. 없거나 모양이 다르면 빈 글자. */
  const when = t => { const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(t || ''); return m ? `${m[1]}년 ${+m[2]}월 ${+m[3]}일 ${+m[4]}시${+m[5] ? ` ${+m[5]}분` : ''}` : ''; };

  /* 평일에 걸리는 공휴일. 음력 명절과 대체공휴일은 해마다 추가한다. */
  const HOLIDAYS = {
    '2024-01-01': '신정', '2024-02-09': '설 연휴', '2024-02-12': '설 대체공휴일', '2024-03-01': '삼일절', '2024-04-10': '국회의원선거일', '2024-05-01': '근로자의 날', '2024-05-06': '어린이날 대체공휴일', '2024-05-15': '부처님오신날', '2024-06-06': '현충일', '2024-08-15': '광복절', '2024-09-16': '추석 연휴', '2024-09-17': '추석', '2024-09-18': '추석 연휴', '2024-10-01': '국군의날', '2024-10-03': '개천절', '2024-10-09': '한글날', '2024-12-25': '성탄절',
    '2025-01-01': '신정', '2025-01-27': '임시공휴일', '2025-01-28': '설 연휴', '2025-01-29': '설', '2025-01-30': '설 연휴', '2025-03-03': '삼일절 대체공휴일', '2025-05-01': '근로자의 날', '2025-05-05': '어린이날', '2025-05-06': '대체공휴일', '2025-06-03': '대통령선거일', '2025-06-06': '현충일', '2025-08-15': '광복절', '2025-10-03': '개천절', '2025-10-06': '추석', '2025-10-07': '추석 연휴', '2025-10-08': '추석 대체공휴일', '2025-10-09': '한글날', '2025-12-25': '성탄절',
    '2026-01-01': '신정', '2026-02-16': '설 연휴', '2026-02-17': '설', '2026-02-18': '설 연휴', '2026-03-02': '삼일절 대체공휴일', '2026-05-01': '노동절', '2026-05-05': '어린이날', '2026-05-25': '부처님오신날 대체공휴일', '2026-06-03': '지방선거일', '2026-07-17': '제헌절', '2026-08-17': '광복절 대체공휴일', '2026-09-24': '추석 연휴', '2026-09-25': '추석', '2026-10-05': '개천절 대체공휴일', '2026-10-09': '한글날',
    '2026-12-25': '성탄절', '2027-01-01': '신정', '2027-02-08': '설 연휴', '2027-02-09': '설 대체공휴일',
    '2027-03-01': '삼일절', '2027-05-03': '노동절 대체공휴일', '2027-05-05': '어린이날', '2027-05-13': '부처님오신날',
    '2027-07-19': '제헌절 대체공휴일', '2027-08-16': '광복절 대체공휴일', '2027-09-14': '추석 연휴', '2027-09-15': '추석',
    '2027-09-16': '추석 연휴', '2027-10-04': '개천절 대체공휴일', '2027-10-11': '한글날 대체공휴일', '2027-12-27': '성탄절 대체공휴일'
  };
  const holidayFn = (over = {}) => s => s in over ? over[s] : s in HOLIDAYS;
  const nextBiz = (s, n, isHol) => { while (n > 0) { s = add(s, 1); if (!weekend(s) && !isHol(s)) n--; } return s; };

  const brokers = s => (s.brokers || '').split(/[\/,]/).map(x => x.trim()).filter(Boolean);
  /* 달력 표기: 스팩은 증권사를 괄호로 붙이지 않는다. */
  /* 달력의 청약 줄에 붙이는 표시. 상장 유형(기술A/BBB, 사업모델A/A, 이익미실현)과 환매청구권(환매3개월)이고, 신고서에서 확인한 것만 답한다. */
  const tags = s => {
    const d = s.demand, out = []; if (!d || s.spac || s.withdrawn) return out;
    const g = (Array.isArray(d.grades) ? d.grades : []).filter(x => /^(A{1,3}|B{1,3})$/.test(x)).join('/');
    if (d.special === '기술성장기업') out.push((d.model ? '사업모델' : '기술') + (g || '특례'));
    else if (d.special === '이익미실현' || d.special === '성장성 추천') out.push(d.special.replace(' ', ''));
    if (d.putback === true) out.push(Number.isInteger(d.putbackMonths) ? `환매${d.putbackMonths}개월` : '환매청구권');
    return out;
  };
  const label = s => s.name + (!s.spac && s.brokers ? `(${brokers(s).join('/')})` : '');
  /* 확정가 색. 상단 이상 빨강, 하단 이하 파랑, 그 사이 초록. 스팩이나 밴드를 모르는 종목은 색을 넣지 않는다. */
  const priceClass = s => !s.price || s.spac || !s.low || !s.high ? '' : s.price >= s.high ? 'up' : s.price <= s.low ? 'down' : 'mid';

  /* 청약 기간을 실제 영업일 기준으로 끊는다. 주말이나 휴일이 끼면 조각이 나뉜다. */
  function subRuns(s, isHol) {
    if (!s.subStart) return [];
    const end = s.subEnd || s.subStart, runs = []; let cur = null, n = 0;
    for (let d = s.subStart, i = 0; d <= end && i < 31; d = add(d, 1), i++) {
      if (weekend(d) || isHol(d)) { cur = null; continue; }
      n++;
      if (!cur) runs.push(cur = { nth: n, days: [] });
      cur.days.push(d);
    }
    return runs;
  }

  function weeksOf(month) {
    const [y, m] = month.split('-').map(Number), first = `${month}-01`, last = ymd(new Date(y, m, 0));
    let mon = add(first, dow(first) === 6 ? 2 : dow(first) === 0 ? 1 : 1 - dow(first));
    const out = [];
    for (; mon <= last; mon = add(mon, 7)) out.push([0, 1, 2, 3, 4].map(i => add(mon, i)));
    return out;
  }

  /* 한 달을 월~금 주 단위로 배치. 앞달 날짜는 빈칸(null), 다음 달 날짜는 그대로 보인다.
     kinds: 보일 일정 종류의 배열('sub', 'refund', 'list', 'put', 'lock', 'sell', 'rights'). 없으면 모두 보인다. more가 있는 종목(상장사의 실권주·일반공모)은 청약, 환불, 신주 상장을 'rights' 하나로 켜고 끈다. sells: [{ id, name, date, qty }] 내 매도. tall: 표시를 다음 줄에 적어야 해서 한 줄이 더 필요한 청약인지 답하는 함수(이미지에서만 쓴다). locks: 보호예수 해제일을 보일 종목인지 답하는 함수. */
  function layout(month, stocks, isHol, { kinds = null, sells = [], locks = null, tall = null } = {}) {
    const on = (k, s) => !kinds || kinds.includes(s?.more ? 'rights' : k);
    const list = [...stocks].sort((a, b) => (a.seq || 0) - (b.seq || 0));
    return weeksOf(month).map(wk => {
      const days = wk.map(d => d < `${month}-01` ? null : d), ev = [];
      const at = d => days.indexOf(d);
      for (const s of list) {
        if (on('sub', s)) for (const r of subRuns(s, isHol)) {
          const cols = r.days.map(at).filter(c => c >= 0);
          if (!cols.length) continue;
          const nth = r.nth + r.days.findIndex(d => at(d) >= 0);
          ev.push({ s, kind: s.withdrawn ? 'off' : s.more ? 'rights' : s.spac ? 'spac' : 'sub', col: cols[0], span: cols.length, nth, band: nth === 1 && s.low && s.high, o: nth > 1 ? 2 : 3 });
        }
        /* 정정 요구로 날짜가 밀릴 수 있는 실권주는 청약만 '변경 가능'으로 보이고, 환불과 상장은 정해질 때까지 비운다. */
        if (s.withdrawn || (s.more && s.hold)) continue;
        if (on('list', s) && at(s.listing) >= 0) ev.push({ s, kind: 'list', col: at(s.listing), span: 1, o: 0 });
        if (on('lock') && locks?.(s)) for (const u of s.lockups || []) if (at(u.date) >= 0) ev.push({ s, kind: 'lock', after: u.after, col: at(u.date), span: 1, o: 5 });
        if (on('put')) { const p = putback(s, '', isHol); if (p && at(p.day) >= 0) ev.push({ s, kind: 'put', col: at(p.day), span: 1, o: 3.5 }); }
        if (on('refund', s) && at(s.refund) >= 0) ev.push({ s, kind: 'refund', col: at(s.refund), span: 1, o: 1 });
      }
      if (on('sell')) for (const x of sells) if (at(x.date) >= 0) ev.push({ s: { name: x.name }, rec: x.id, qty: x.qty, kind: 'sell', col: at(x.date), span: 1, o: 4 });
      ev.sort((a, b) => a.o - b.o || a.col - b.col || (a.s.seq || 0) - (b.s.seq || 0));
      const used = []; let rows = 0;
      for (const e of ev) {
        e.tall = !!tall?.(e); const h = 1 + (e.band ? 1 : 0) + (e.tall ? 1 : 0);
        const free = r => { for (let i = r; i < r + h; i++) for (let c = e.col; c < e.col + e.span; c++) if (used[i]?.[c]) return false; return true; };
        let r = 0; while (!free(r)) r++;
        for (let i = r; i < r + h; i++) for (let c = e.col; c < e.col + e.span; c++) (used[i] ??= [])[c] = 1;
        e.row = r; rows = Math.max(rows, r + h);
      }
      return { days, ev, rows };
    });
  }

  /* 로고를 놓을 빈칸. 첫 주 앞의 빈칸이 먼저이고, 없으면 일정이 하나도 없는 날 칸을 찾는다. free(주, 칸)이 거짓인 칸은 건너뛴다. */
  function logoSpot(weeks, free = () => true) {
    const lead = weeks[0].days.filter(d => !d).length;
    if (lead) return { week: 0, col: 0, span: lead, dated: false };
    for (let w = 0; w < weeks.length; w++) for (let c = 0; c < 5; c++) if (free(w, c) && !weeks[w].ev.some(e => c >= e.col && c < e.col + e.span)) return { week: w, col: c, span: 1, dated: true };
    return null;
  }

  /* 그 달에 청약을 시작하는 종목 수와 증권사별 건수. 철회 종목은 뺀다. */
  function summary(month, stocks) {
    const on = stocks.filter(s => !s.withdrawn && s.subStart?.startsWith(month));
    const tally = l => {
      const m = new Map();
      l.forEach(s => brokers(s).forEach(b => m.set(b, (m.get(b) || 0) + 1)));
      return [...m].sort((a, b) => b[1] - a[1]);
    };
    const gen = on.filter(s => !s.spac), sp = on.filter(s => s.spac);
    const upd = stocks.filter(s => [s.subStart, s.subEnd, s.refund, s.listing].some(d => d?.startsWith(month))).map(s => s.updated || '').sort().pop();
    return { gen: gen.length, spac: sp.length, brokers: tally(gen), spacBrokers: tally(sp), updated: upd };
  }

  /* 대출비용 = 원금 × 연 이자율 × 일수 ÷ 365, 원 미만은 버린다. 셋 중 하나라도 없으면 0. 반올림 오차로 1원이 깎이지 않게 한 번 다듬는다. */
  const loanCost = r => Math.floor(+((r.loan || 0) * (r.loanRate || 0) * (r.loanDays || 0) / 36500).toFixed(6));

  /* 배정받은 수량. 가족 계좌로 옮겨 판 기록(대체)은 배정 수량이 0으로 적히고 메모에 원래 수량이 남아 있으므로 메모를 따른다. */
  const gotQty = r => r.alloc === 0 ? +(/배정 ([\d,]+)주를 .{1,30} 계좌로 옮겨 팔았어요\(대체\)/.exec(r.note || '')?.[1] || '0').replace(/,/g, '') : r.alloc ?? 0;
  /* 최소 수량만 청약해 균등 배정만 노린 기록인지. min: 그 종목의 최소 청약 수량. 모르면 10주만 확실한 것으로 보고, 100주까지는 알 수 없음(null)으로 둔다. */
  const equalOnly = (r, min) => !r.qty ? null : min ? r.qty <= min : r.qty <= 10 ? true : r.qty > 100 ? false : null;

  /* 손익. 매도 한 건에 비용을 직접 적었으면 그 값을, 아니면 세율과 수수료율로 계산한다. */
  function calc(r) {
    const offer = r.offer || 0, sells = r.sells || [];
    const rows = sells.map(x => {
      const amt = x.price * x.qty;
      const cost = x.cost ?? Math.floor(amt * (r.tax || 0) / 100) + Math.floor(amt * (r.fee || 0) / 100);
      return { date: x.date, amt, cost, net: amt - cost - offer * x.qty };
    });
    const sold = sells.reduce((a, x) => a + x.qty, 0), loan = loanCost(r), upfront = (r.subFee || 0) + loan;
    const events = rows.map(x => ({ date: x.date, net: x.net })).sort((a, b) => a.date < b.date ? -1 : 1);
    if (upfront && events.length) events[0].net -= upfront;
    else if (upfront && r.alloc === 0) events.push({ date: r.refund || r.subEnd || r.created, net: -upfront });
    const net = events.reduce((a, e) => a + e.net, 0), basis = offer * sold;
    const status = r.alloc == null ? '배정 대기' : r.alloc === 0 ? '미배정' : !sold ? '보유 중' : sold < r.alloc ? '일부 매도' : '매도 완료';
    return { rows, sold, loan, left: Math.max(0, (r.alloc || 0) - sold), cost: rows.reduce((a, x) => a + x.cost, 0), net, basis, pct: basis ? net / basis * 100 : null, events, status,
      deposit: r.deposit ?? (offer && r.qty ? Math.round(offer * r.qty / 2) : null) };
  }

  /* 다음 일정. 청약은 지금 진행 중인 종목이 먼저다. now: 가장 가까운 날의 종목들, days: 남은 날(0이면 오늘 또는 진행 중), later: 그다음 n종목. */
  function upcoming(stocks, now, n = 2) {
    const pick = (f, end) => {
      const l = stocks.filter(s => !s.withdrawn && s[f] && end(s) >= now).sort((a, b) => a[f] < b[f] ? -1 : a[f] > b[f] ? 1 : (a.seq || 0) - (b.seq || 0));
      const live = l.filter(s => s[f] <= now), first = live.length ? live : l.filter(s => s[f] === l[0][f]);
      return { first, days: first.length && !live.length ? Math.round((parse(first[0][f]) - parse(now)) / 864e5) : 0, later: l.filter(s => !first.includes(s)).slice(0, n) };
    };
    return { sub: pick('subStart', s => s.subEnd || s.subStart), list: pick('listing', s => s.listing) };
  }

  const daysTo = (d, now) => Math.round((parse(d) - parse(now)) / 864e5);

  /* 청약 계획 한 건을 일정에 맞춰 푼다. 공모가를 비워 두면 확정가, 없으면 희망가 상단(est)을 쓴다. */
  function planItem(it, s) {
    const date = (s ? it.day === 'first' ? s.subStart : s.subEnd || s.subStart : it.date) || '', offer = it.offer || s?.price || s?.high || null;
    const deposit = offer && it.qty ? Math.ceil(offer * it.qty * (it.rate ?? 50) / 100) : null;
    return { ...it, name: s ? s.name : it.name, date, refund: (s ? s.refund : it.refund) || '', offer, est: !it.offer && !s?.price && !!s?.high, off: !!s?.withdrawn, deposit, back: deposit == null ? null : deposit - offer * (it.alloc || 0) };
  }

  /* 계좌 주인별 자금 흐름. items: planItem 결과, recs: 투자기록, cash: [{ owner, amount, asOf }].
     적어 둔 돈은 asOf 날의 잔액이므로 그 뒤의 일정만 더하고 뺀다. 같은 날에는 나가는 돈을 먼저 뺀다. */
  function cashPlan(items, recs, cash, now) {
    const map = new Map(), own = o => { if (!map.has(o)) { const c = cash.find(c => c.owner === o); map.set(o, { owner: o, cash: c ? c.amount : null, from: c?.asOf || now, rows: [], bad: [] }); } return map.get(o); };
    cash.forEach(c => own(c.owner));
    for (const it of items) {
      const o = own(it.owner || '');
      if (it.off || !it.date || it.deposit == null || it.date < now || it.date < o.from) { o.bad.push({ it, why: it.off ? 'off' : !it.date ? 'date' : it.deposit == null ? 'price' : 'past' }); continue; }
      o.rows.push({ kind: 'out', date: it.date, amt: it.deposit + (it.fee || 0), name: it.name, it });
      if (it.refund) o.rows.push({ kind: 'in', date: it.refund, amt: it.back, name: it.name, it });
    }
    for (const r of recs) {
      const c = calc(r), key = r.owner || '', from = (map.get(key) || {}).from || now;
      if (!c.deposit || !r.subEnd) continue;
      const back = c.deposit - (r.offer || 0) * (r.alloc || 0);
      if (r.subEnd > from) own(key).rows.push({ kind: 'out', date: r.subEnd, amt: c.deposit + (r.subFee || 0), name: r.name, rec: r });
      if (r.refund > from) own(key).rows.push({ kind: 'in', date: r.refund, amt: back, name: r.name, rec: r });
    }
    const out = [...map.values()];
    for (const o of out) {
      o.rows.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.kind < b.kind ? 1 : a.kind > b.kind ? -1 : 0);
      let run = 0, low = 0, late = 0, min = null;
      for (const x of o.rows) {
        run += x.kind === 'in' ? x.amt : -x.amt; low = Math.min(low, run);
        const ins = o.rows.filter(z => z.kind === 'in' && z.date === x.date).reduce((a, z) => a + z.amt, 0);
        if (x.kind === 'out') late = Math.min(late, run + ins);
        if (o.cash == null) continue;
        x.bal = o.cash + run; min = min == null ? x.bal : Math.min(min, x.bal);
        if (x.kind === 'out') { x.state = x.bal >= 0 ? 'ok' : x.bal + ins >= 0 ? 'same' : 'short'; x.lack = x.state === 'short' ? -(x.bal + ins) : 0; }
      }
      o.need = -low; o.needSame = -late; o.min = min;
      o.state = o.cash == null || !o.rows.some(x => x.kind === 'out') ? '' : o.rows.some(x => x.state === 'short') ? 'short' : o.rows.some(x => x.state === 'same') ? 'same' : 'ok';
    }
    return out;
  }

  /* 일반청약자 환매청구권. 신고서에서 확인한 종목만 답한다. 기간은 상장일부터 센 달의 같은 날까지다(그 달에 없는 날이면 말일). 공시에 그렇게 적힌 종목(putbackRoll)은 마지막 날이 쉬는 날이면 다음 영업일로 민다.
     months를 확인하지 못했으면 end가 비고, rate(공모가의 %)를 확인하지 못했으면 price가 비어 있다. */
  function putback(s, now, isHol = () => false) {
    const d = s?.demand; if (!d || d.putback !== true || s.withdrawn) return null;
    let end = '';
    if (d.putbackMonths && s.listing) { const [y, m, day] = s.listing.split('-').map(Number), n = d.putbackMonths; end = ymd(new Date(y, m - 1 + n, Math.min(day, new Date(y, m + n, 0).getDate()))); while (d.putbackRoll && (weekend(end) || isHol(end))) end = add(end, 1); }
    /* day: 달력에 놓을 날. 마지막 날이 쉬는 날인데 미룬다는 말이 공시에 없으면, 늦지 않도록 그 앞 영업일에 놓는다. */
    let day = end; while (day && (weekend(day) || isHol(day))) day = add(day, -1);
    return { end, day, months: d.putbackMonths || null, rate: d.putbackRate || null, price: d.putbackRate && s.price ? Math.round(s.price * d.putbackRate / 100) : null, on: !!end && s.listing <= now && now <= end, over: !!end && now > end, left: end ? daysTo(end, now) : null };
  }

  /* 환매청구권의 지금 가격. 지수가 상장 직전 거래일보다 10% 넘게 내리면 공모가의 rate% × (1.1 + 지수 등락률)로 낮아진다. fall: 지수 등락률(%). */
  const putPrice = (price, fall) => price == null ? null : fall < -10 ? Math.floor(price * (1.1 + fall / 100)) : price;

  /* 투자기록에서 묶을 달: 마지막 손익이 난 달, 없으면 청약한 달. */
  const monthOf = (r, c) => (c.events.length ? c.events[c.events.length - 1].date : r.subEnd || r.created || today()).slice(0, 7);

  /* 아직 팔지 않은 주식을 종목별로 묶는다. 배정 수량보다 판 수량이 적으면 남은 만큼이 보유분이고, 다 팔면 저절로 빠진다.
     info(r): 그 기록의 { key, listing, spac, price }. price: { date, close, factor, old } 최근 장마감 주가이고 없으면 null, old는 더는 새 주가가 나오지 않는 종목.
     factor는 상장 뒤 무상증자나 액면분할로 기준가가 바뀐 비율이다. 공모가 기준으로 되돌려 견준다.
     held: 상장한 종목, wait: 배정받고 상장을 기다리는 종목. 둘 다 상장일이 오래된 것부터. */
  function holdings(recs, now, info) {
    const map = new Map();
    for (const r of recs) {
      const left = calc(r).left; if (!left) continue;
      const i = info(r), g = map.get(i.key) || { key: i.key, name: r.name, listing: i.listing || '', wait: !!i.wait || i.listing > now, spac: !!i.spac, price: i.price || null, offer: r.offer || null, rows: [], left: 0, cost: 0, value: 0 };
      g.rows.push({ r, left }); g.left += left; g.cost += (r.offer || 0) * left;
      if (g.price) g.value += g.price.close / (i.price?.factor || 1) * left;
      if (!r.offer) g.noOffer = true;
      map.set(i.key, g);
    }
    const all = [...map.values()].sort((a, b) => (a.listing || '9').localeCompare(b.listing || '9') || a.name.localeCompare(b.name, 'ko'));
    for (const g of all) { g.days = g.listing && !g.wait ? daysTo(now, g.listing) : null; g.gain = g.price && !g.price.old && !g.noOffer && !g.wait ? g.value - g.cost : null; g.pct = g.gain == null ? null : g.gain / g.cost * 100; }
    const held = all.filter(g => !g.wait), priced = held.filter(g => g.gain != null), sum = (l, k) => l.reduce((a, g) => a + g[k], 0);
    return { held, wait: all.filter(g => g.wait), cost: sum(held, 'cost'), priced: priced.length, base: sum(priced, 'cost'), value: sum(priced, 'value'), gain: sum(priced, 'gain') };
  }

  function totals(recs, now) {
    const t = { all: 0, year: 0, month: 0 };
    for (const r of recs) for (const e of calc(r).events) {
      t.all += e.net; if (e.date.slice(0, 4) === now.slice(0, 4)) t.year += e.net; if (e.date.slice(0, 7) === now.slice(0, 7)) t.month += e.net;
    }
    return t;
  }

  function stats(recs, year) {
    const t = { tried: 0, got: 0, name: {}, net: 0, basis: 0, done: 0, win: 0, months: Array(12).fill(0), years: {}, owner: {}, broker: {} };
    for (const r of recs) {
      const c = calc(r);
      if (r.alloc != null && (r.subEnd || r.created || c.events[0]?.date || '').startsWith(year)) { t.tried++; if (gotQty(r) > 0) t.got++; }
      for (const e of c.events) {
        const y = e.date.slice(0, 4);
        t.years[y] = (t.years[y] || 0) + e.net;
        if (y !== year) continue;
        t.net += e.net; t.months[+e.date.slice(5, 7) - 1] += e.net;
        const o = r.owner || '이름 없음', b = r.broker || '증권사 없음';
        t.name[r.name] = (t.name[r.name] || 0) + e.net; t.owner[o] = (t.owner[o] || 0) + e.net; t.broker[b] = (t.broker[b] || 0) + e.net;
      }
      const mine = (r.sells || []).filter(x => x.date.startsWith(year));
      if (mine.length) {
        t.done++; t.basis += mine.reduce((a, x) => a + x.qty * (r.offer || 0), 0);
        if (c.events.filter(e => e.date.startsWith(year)).reduce((a, e) => a + e.net, 0) > 0) t.win++;
      }
    }
    return t;
  }
  /* 한 달의 손익을 기록별로 푼다. 월별 막대와 같은 기준(첫 매도 달에 청약 수수료와 대출비용을 뺀다)이라 items의 net을 더하면 stats의 그 달 값이 된다.
     tried, got은 그 달에 청약한 횟수와 당첨 횟수다. */
  function monthStats(recs, month) {
    const t = { month, net: 0, basis: 0, fees: 0, tried: 0, got: 0, items: [] };
    for (const r of recs) {
      const c = calc(r), ev = c.events.filter(e => e.date.startsWith(month));
      if (r.alloc != null && (r.subEnd || r.created || c.events[0]?.date || '').startsWith(month)) { t.tried++; if (gotQty(r) > 0) t.got++; }
      if (!ev.length) continue;
      const sells = (r.sells || []).filter(x => x.date.startsWith(month)).sort((a, b) => a.date < b.date ? -1 : 1);
      const net = ev.reduce((a, e) => a + e.net, 0), basis = sells.reduce((a, x) => a + x.qty * (r.offer || 0), 0), amt = sells.reduce((a, x) => a + x.qty * x.price, 0);
      t.items.push({ r, sells, net, basis, fees: amt - basis - net });
      t.net += net; t.basis += basis; t.fees += amt - basis - net;
    }
    return t;
  }
  /* 월별 손익을 종목이나 계좌처럼 한 가지 기준으로 묶는다. 많이 번 순서. */
  function groupBy(items, key) {
    const m = new Map();
    for (const x of items) { const k = key(x.r); if (!m.has(k)) m.set(k, { name: k, net: 0, basis: 0, items: [] }); const g = m.get(k); g.net += x.net; g.basis += x.basis; g.items.push(x); }
    return [...m.values()].map(g => ({ ...g, items: g.items.sort((a, b) => b.net - a.net) })).sort((a, b) => b.net - a.net);
  }
  /* 계좌 설정: { multi, names }. 모양이 다르면 null. */
  const uniqNames = l => [...new Set(l.filter(n => typeof n === 'string' && n.trim()))];
  function cleanAccounts(a) {
    if (!a || typeof a.multi !== 'boolean' || !Array.isArray(a.names)) return null;
    const names = uniqNames(a.names.map(n => typeof n === 'string' ? n.slice(0, 500) : ''));
    return names.length ? { multi: a.multi, names: a.multi ? names : names.slice(0, 1) } : null;
  }
  /* 지금 쓸 계좌 목록. 정한 적이 없으면 기록에 나온 이름(used)이 둘 이상일 때만 그대로 쓰고, 아니면 물어본다(ask). */
  const accountsOf = (a, used) => cleanAccounts(a) || (used.length > 1 ? { multi: true, names: [...used] } : { multi: false, names: [...used], ask: true });
  /* 설정 창의 줄 [{ was, name }]에서 새 이름과 바꿀 이름표(map)를 만든다. 두 계좌의 지난 기록이 섞이는 이름은 받지 않는다. */
  function namesOf(rows, used) {
    const names = rows.map(r => r.name.trim()), map = new Map();
    if (rows.some((r, i) => r.was && !names[i])) return { bad: '닉네임이 빈 계좌가 있어요. 적거나 빼 주세요.' };
    names.forEach((n, i) => { if (!n) { let k = i + 1; while (names.includes(`계좌 ${k}`) || used.includes(`계좌 ${k}`)) k++; names[i] = `계좌 ${k}`; } });
    const twice = names.find((n, i) => names.indexOf(n) !== i); if (twice) return { bad: `'${twice}' 닉네임이 두 번 있어요. 서로 다르게 적어 주세요.` };
    for (const [i, r] of rows.entries()) if (r.was && r.was !== names[i]) {
      if (used.includes(r.was) && used.includes(names[i]) && !rows.some(x => x.was === names[i])) return { bad: `지난 기록에 '${names[i]}' 계좌가 이미 있어요. 다른 닉네임을 적어 주세요.` };
      map.set(r.was, names[i]);
    }
    return { names, map };
  }
  /* 백업을 되살릴 때의 계좌 설정. 이 기기에 기록이 없으면 백업을 따르고, 있으면 두 목록을 합친다. null이면 정하지 않은 상태로 둔다. */
  function mergeAccounts(cur, back, used, backUsed) {
    if (!used.length) {
      if (back || !cur || !backUsed.length) return back || cur;
      return cur.multi ? { multi: true, names: uniqNames([...cur.names, ...backUsed]) } : backUsed.length > 1 ? null : { multi: false, names: [...backUsed] };
    }
    if (!back) return cur;
    const names = uniqNames([...(cur ? cur.names : used), ...back.names]);
    return { multi: !!cur?.multi || back.multi || names.length > 1, names };
  }
  return { cleanAccounts, accountsOf, namesOf, mergeAccounts, ymd, parse, isDate, add, dow, weekend, today, when, HOLIDAYS, holidayFn, nextBiz, brokers, label, tags, priceClass, subRuns, weeksOf, layout, logoSpot, summary, upcoming, daysTo, planItem, cashPlan, monthOf, putback, putPrice, holdings, totals, calc, gotQty, equalOnly, stats, monthStats, groupBy };
})();
if (typeof module !== 'undefined') module.exports = Logic;
