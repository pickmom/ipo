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
    delRec: async id => { own(); return db.doc(`${P.recs()}/${id}`).delete(); },
    saveSettings: async s => { own(); return put(P.set(), s); }
  };
};

/* 공개용: 일정은 함께 올린 schedule.json에서 읽고, 기록은 방문자 각자의 브라우저에만 남긴다. */
const LocalStore = () => {
  const K = { recs: 'gongmoju.records', set: 'gongmoju.settings' };
  const read = (k, d) => { const t = localStorage.getItem(k); return t ? JSON.parse(t) : d; };
  const write = (k, v) => { localStorage.setItem(k, JSON.stringify(v)); };
  let on = null;
  const send = () => { on.records(Object.values(read(K.recs, {})), true); on.settings(read(K.set, {})); };
  const edit = f => { const m = read(K.recs, {}); f(m); write(K.recs, m); navigator.storage?.persist?.().catch(() => {}); send(); };
  async function open(o) {
    on = o; on.who({ editor: false, uid: 'local' });
    try { send(); } catch (e) { console.error(e); on.fail('이 브라우저에서는 가계부를 저장할 수 없어요. 시크릿 모드라면 일반 창에서 열어 주세요.'); on.records([], true); }
    addEventListener('storage', e => { if (e.key === null || Object.values(K).includes(e.key)) send(); });
    try {
      const r = await fetch('schedule.json', { cache: 'no-cache' }); if (!r.ok) throw new Error(r.status);
      const j = await r.json(); on.holidays(j.holidays || {}); on.stocks(j.stocks || [], true);
    } catch (e) { console.error(e); on.fail('공모주 일정을 불러오지 못했어요. 잠시 뒤 새로 고침 해 주세요.'); }
  }
  return {
    local: true, open,
    saveRec: async r => edit(m => { m[r.id] = r; }),
    delRec: async id => edit(m => { delete m[id]; }),
    saveSettings: async s => { write(K.set, s); send(); }
  };
};
const Store = globalThis.claude?.use ? CloudStore() : LocalStore();
Store.newId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
