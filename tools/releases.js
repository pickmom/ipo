/* 상장한 종목의 보호예수 해제일 가운데 상장 뒤 6개월까지를 뽑아 JSON으로 낸다. dates는 그 뒤 것까지 더한 모든 해제일이다. lock_sync.py가 부른다.
   사이트 화면과 날짜가 어긋나지 않도록 store.js의 계산을 그대로 쓴다. */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const Logic = require(path.join(root, 'logic.js'));
globalThis.window = globalThis;
const { mergeDart } = require(path.join(root, 'store.js'));

const within = after => after === '15일' || /^[1-6]개월$/.test(after);
const pick = stocks => stocks.filter(s => !s.withdrawn && s.listing).map(s => ({
  name: s.name, listing: s.listing, releases: (s.lockups || []).filter(u => u.date && within(u.after)).map(u => ({ after: u.after, date: u.date })),
  dates: (s.lockups || []).map(u => u.date).filter(Boolean)
})).filter(s => s.dates.length);

if (require.main === module) {
  const read = f => { try { return JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')); } catch (e) { if (e.code === 'ENOENT') return {}; throw e; } };
  const hand = read('schedule.json'), auto = read('dart.json').stocks || [], ids = new Set(auto.map(s => s.id));
  const past = (read('dart-past.json').stocks || []).filter(s => !ids.has(s.id));
  console.log(JSON.stringify(pick(mergeDart(hand.stocks || [], [...past, ...auto], Logic.holidayFn(hand.holidays || {})))));
}
module.exports = { pick, within };
