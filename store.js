/* 저장소. 일정(stocks)은 모두가 함께 보는 자료, 기록(records)은 본인만 보는 자료로 나눠 둔다.
   claude.ai 페이지에서는 CloudStore, 일반 웹 호스팅에서는 LocalStore를 쓴다. 두 저장소의 함수 이름은 같다. */
const CloudStore = () => {
  let db = null, uid = null;
  const P = { stocks: 'stocks', hol: 'site/holidays', recs: () => `data/users/${uid}/lists/records`, set: () => `data/users/${uid}/settings` };
  const rows = q => q.docs.map(d => ({ ...d.data(), id: d.id }));
  async function open(on) {
    const use = n => globalThis.claude?.use ? claude.use(n).catch(() => null) : Promise.resolve(null);
    const [d, user] = await Promise.all([use('db'), use('user')]);
    db = d;
    if (!db) return on.fail('이 화면에서는 저장된 자료를 불러올 수 없어요. Claude에 로그인한 뒤 다시 열어 주세요.');
    uid = await user?.id().catch(() => null);
    on.who({ editor: !!(await user?.canEdit().catch(() => false)), uid });
    let fresh = false;
    const timer = setTimeout(() => fresh || on.fail('자료를 불러오는 데 시간이 걸리고 있어요. 인터넷 연결을 확인해 주세요.'), 10000);
    const err = e => { clearTimeout(timer); on.fail('자료 연결이 끊겼어요. 페이지를 새로 열어 주세요.'); };
    db.collection(P.stocks).onSnapshot(q => { if (!q.metadata.fromCache) { fresh = true; clearTimeout(timer); on.fail(''); } on.stocks(rows(q), !q.metadata.fromCache); }, err);
    db.doc(P.hol).onSnapshot(s => on.holidays(s.exists ? s.data() : {}), err);
    if (uid) {
      db.collection(P.recs()).onSnapshot(q => on.records(rows(q), !q.metadata.fromCache), err);
      db.doc(P.set()).onSnapshot(s => on.settings(s.exists ? s.data() : {}), err);
    } else on.records([], true);
  }
  const put = (path, o) => { if (!db) return Promise.reject(new Error('no store')); const { id, ...d } = o; return db.doc(path).set(JSON.parse(JSON.stringify(d))); };
  const own = () => { if (!uid) throw new Error('no user'); };
  return {
    local: false, open,
    saveStock: async s => put(`${P.stocks}/${s.id}`, s),
    delStock: async id => db.doc(`${P.stocks}/${id}`).delete(),
    saveHolidays: async h => put(P.hol, h),
    saveRec: async r => { own(); return put(`${P.recs()}/${r.id}`, r); },
    saveRecs: async l => { own(); for (const r of l) await put(`${P.recs()}/${r.id}`, r); },
    delRec: async id => { own(); return db.doc(`${P.recs()}/${id}`).delete(); },
    saveSettings: async s => { own(); return put(P.set(), s); }
  };
};

/* 직접 만든 일정(hand)에 DART 자동 일정(auto)을 더한다. 직접 적은 값이 늘 먼저이고, DART는 빈칸만 채운다.
   서로 다른 값은 바꾸지 않고 메모에 적어 보여 준다. 철회만은 공시가 나오면 바로 철회로 표시한다. */
const mergeDart = (hand, auto, isHol = () => false) => {
  const key = s => s.name.replace(/기업인수목적/g, '스팩').replace(/주식회사|\(주\)|㈜|\s/g, '').toLowerCase();
  /* 스팩은 표기가 제각각이라 회사 앞 두 글자와 번호로 견준다. '신영해피투모로우제12호스팩'과 '신영스팩12호'는 같은 종목이다. */
  const ALIAS = { 엔에이치: 'nh', 케이비: 'kb', 에스케이: 'sk', 아이엠: 'im', 비엔케이: 'bnk', 아이비케이: 'ibk', 디비: 'db', 엘에스: 'ls' };
  const spacKey = s => { let k = key(s); for (const a in ALIAS) if (k.startsWith(a)) k = ALIAS[a] + k.slice(a.length); return `${k.slice(0, 2)}${(k.match(/\d+(?=호)/) || k.match(/\d+/) || [''])[0]}`; };
  const match = (a, b) => key(a) === key(b) || (a.spac && b.spac && spacKey(a) === spacKey(b));
  const near = (a, b) => { const x = a.subStart || a.listing, y = b.subStart || b.listing; return !x || !y || Math.abs(new Date(x) - new Date(y)) < 60 * 864e5; };
  const F = { subStart: '청약 시작일이', subEnd: '청약 마감일이', refund: '환불일이', listing: '상장일이', low: '희망가 하단이', high: '희망가 상단이', price: '확정 공모가가' };
  const say = v => typeof v === 'number' ? v.toLocaleString('ko-KR') + '원으' : `${+v.slice(5, 7)}월 ${+v.slice(8)}일`;
  const memo = (s, notes) => [s.memo, ...notes].filter(Boolean).join(' · ');
  /* 보호예수 해제일은 공시에 날짜로 나오지 않는다. 지금 보이는 상장일에 기간을 더하고, 쉬는 날이면 다음 영업일로 민다. */
  const pad = n => String(n).padStart(2, '0'), day = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const release = (listing, months) => {
    if (!listing) return '';
    const [y, m, d] = listing.split('-').map(Number), n = Math.floor(months);
    const t = months % 1 ? new Date(y, m - 1, d + 15) : new Date(y, m - 1 + n, Math.min(d, new Date(y, m + n, 0).getDate()));
    while (t.getDay() % 6 === 0 || isHol(day(t))) t.setDate(t.getDate() + 1);
    return day(t);
  };
  const after = n => n % 1 ? '15일' : [n >= 12 && `${Math.floor(n / 12)}년`, n % 12 && `${n % 12}개월`].filter(Boolean).join(' ');
  /* 기관이 확약하고 받은 물량은 신고서의 해제 표에 들어 있지 않아 따로 더한다. 같은 날 풀리는 줄은 하나로 합치고 inst에 기관 몫을 남긴다. */
  const term = t => { const m = /^(\d+)(일|개월|년)$/.exec(t) || []; return m[2] === '일' ? (+m[1] === 15 ? .5 : 0) : +m[1] * (m[2] === '년' ? 12 : 1) || 0; };
  const locks = (s, a) => {
    const total = a.lock?.total || a.demand?.listed, share = q => total ? Math.round(q / total * 1e4) / 100 : null;
    const by = new Map((a.lock?.unlocks || []).map(u => [u.months, { months: u.months, qty: u.qty, pct: u.pct }]));
    for (const l of a.result?.locks || []) {
      const n = term(l.after); if (!n || !l.qty) continue;
      const u = by.get(n) || { months: n, qty: 0 };
      by.set(n, { ...u, qty: u.qty + l.qty, pct: share(u.qty + l.qty), inst: l.qty });
    }
    return [...by.values()].sort((x, y) => x.months - y.months).map(({ months, ...u }) => ({ date: release(s.listing, months), after: after(months), ...u }));
  };
  const extra = (s, a) => {
    if (s.withdrawn) return s;
    const l = locks(s, a);
    if (l.length) { s.lockups = l; if (!a.lock) s.lockPartial = true; }
    for (const k of ['check', 'demand', 'result']) if (a[k]) s[k] = a[k];
    return s;
  };
  const left = [...auto], out = hand.map(h => {
    const same = left.filter(a => match(a, h) && near(a, h));
    if (!same.length) return h;
    const a = same.find(x => x.subStart === h.subStart) || same[same.length - 1], s = { ...h, url: a.url }, diff = [];
    left.splice(left.indexOf(a), 1);
    if (a.withdrawn && !h.withdrawn) { s.withdrawn = true; diff.push('DART에 철회신고서가 올라왔어요'); }
    for (const k in F) {
      if (a[k] == null || a[k] === '') continue;
      if (h[k] == null || h[k] === '') { if (!s.withdrawn || !['refund', 'listing', 'price'].includes(k)) s[k] = a[k]; }
      else if (h[k] !== a[k]) diff.push(`DART 공시에는 ${F[k]} ${say(a[k])}로 나와요`);
    }
    if (!h.brokers && a.brokers) s.brokers = a.brokers;
    s.memo = memo(h, diff); if (a.updated > (h.updated || '')) s.updated = a.updated;
    return extra(s, a);
  });
  left.forEach((a, i) => {
    const { notes = [], seen, lock, check, demand, result, ...s } = a, wait = !s.withdrawn && s.subStart && !s.listing && !notes.some(n => n.includes('상장일')) ? ['상장일은 아직 공시되지 않았어요'] : [];
    if (s.subStart) out.push(extra({ ...s, seq: 1e6 + i, memo: memo(s, ['DART 공시에서 자동으로 가져온 일정이에요', ...wait, ...notes]) }, a));
  });
  return out;
};

/* 공개용: 일정은 schedule.json(직접 만든 것)과 dart.json(자동)을 합쳐 읽고, 기록은 방문자 각자의 브라우저에만 남긴다. */
const LocalStore = () => {
  const K = { recs: 'gongmoju.records', set: 'gongmoju.settings' };
  const read = (k, d) => { const t = localStorage.getItem(k); return t ? JSON.parse(t) : d; };
  const write = (k, v) => { localStorage.setItem(k, JSON.stringify(v)); };
  let on = null;
  const send = () => { on.records(Object.values(read(K.recs, {})), true); on.settings(read(K.set, {})); };
  const edit = f => { const m = read(K.recs, {}); f(m); write(K.recs, m); navigator.storage?.persist?.().catch(() => {}); send(); };
  async function open(o) {
    on = o; on.who({ editor: false, uid: 'local' });
    try { send(); } catch (e) { console.error(e); on.fail('이 브라우저에서는 투자기록을 저장할 수 없어요. 시크릿 모드라면 일반 창에서 열어 주세요.'); on.records([], true); }
    addEventListener('storage', e => { if (e.key === null || Object.values(K).includes(e.key)) send(); });
    try {
      const get = async f => { const r = await fetch(f, { cache: 'no-cache' }); if (!r.ok) throw new Error(`${f} ${r.status}`); return r.json(); };
      const soft = f => get(f).catch(e => { console.error(e); return {}; });
      const [j, auto, past] = await Promise.all([get('schedule.json'), soft('dart.json'), soft('dart-past.json')]);
      const now = auto.stocks || [], ids = new Set(now.map(s => s.id));
      /* DART를 실제로 확인한 시각. from보다 앞선 달은 지난 자료(dart-past.json)라 그 파일의 시각을 쓴다. */
      on.checked?.({ at: auto.checked, from: now.map(s => s.subStart).filter(Boolean).sort()[0]?.slice(0, 7), past: past.checked });
      /* 상장사의 실권주·일반공모(rights.json). 공모주와 섞지 않고 따로 넘기고, 없거나 못 받아도 나머지는 그대로 보인다. */
      soft('rights.json').then(x => on.extra?.((Array.isArray(x.items) ? x.items : []).filter(s => s.subStart)));
      on.holidays(j.holidays || {}); on.stocks(mergeDart(j.stocks || [], [...(past.stocks || []).filter(s => !ids.has(s.id)), ...now], Logic.holidayFn(j.holidays || {})), true);
    } catch (e) { console.error(e); on.fail('공모주 일정을 불러오지 못했어요. 잠시 뒤 새로 고침 해 주세요.'); }
  }
  return {
    local: true, open,
    saveRec: async r => edit(m => { m[r.id] = r; }),
    saveRecs: async l => { if (l.length) edit(m => { for (const r of l) m[r.id] = r; }); },
    delRec: async id => edit(m => { delete m[id]; }),
    saveSettings: async s => { write(K.set, s); send(); }
  };
};
const Store = globalThis.claude?.use ? CloudStore() : LocalStore();
Store.newId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
if (typeof module !== 'undefined') module.exports = { mergeDart };
