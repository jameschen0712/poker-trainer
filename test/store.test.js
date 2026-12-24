import test from 'node:test'; import assert from 'node:assert/strict';
import * as S from '../js/store.js'; import * as G from '../js/game.js'; import { deal, record } from '../js/table.js'; import { act, legal } from '../js/engine.js';
const pl = Array.from({ length: 6 }, (_, i) => ({ name: '玩家' + i, style: 'tag', level: 'easy' }));
function hand(over = {}) {
  let sd = 7; const s = deal(pl, 2, () => (sd = sd * 16807 % 2147483647) / 2147483647);
  while (!s.done) act(s, legal(s).canCheck ? { t: 'check' } : { t: 'call' });
  const h = record(s, pl, { id: 'abc12', t: 1.7e12 }), k = h.actions.findIndex(a => a.i === 0);
  h.rev = [{ k, street: 0, a: h.actions[k], g: 'bad', why: '<img src=x onerror=1>', best: { t: 'fold' }, eq: .3, odds: .4 }]; return JSON.parse(JSON.stringify({ ...h, ...over }));
}
test('舊格式手牌可以匯入，並補上 netAll', () => { const h = S.cleanHand(hand()); assert.ok(h); assert.equal(h.netAll.length, 6); assert.equal(h.netAll[0], h.net); });
test('匯入會清掉 HTML 與不認得的欄位', () => { const h = S.cleanHand(hand({ evil: 1, players: pl.map(p => ({ ...p, name: '<b>"x', x: 1 })) })); assert.ok(!/[<>"]/.test(JSON.stringify([h.rev[0].why, h.players.map(p => p.name)]).replace(/"/g, ''))); assert.equal(h.evil, undefined); assert.equal(h.players[0].x, undefined); });
test('壞手牌一律丟掉', () => { for (const o of [{ id: '<x>' }, { net: 999999 }, { board: [1, 1, 2, 3, 4] }, { players: [] }, { start: [0, 1, 1, 1, 1, 1] }, { actions: [{ i: 0, t: 'constructor' }] }, { rev: [{ k: 0, g: '__proto__' }] }, { holes: null }]) assert.equal(S.cleanHand(hand(o)), null); assert.equal(S.cleanHand(null), null); assert.throws(() => S.unpack('{}')); });
test('匯入進度：不污染原型、不收超出範圍的值', () => { const p = S.cleanSave(JSON.parse('{"__proto__":{"z":1},"xp":1e99,"venues":{"alley":{"stars":9,"boss":true},"x":{}},"stats":{"hands":5,"a":"<b>"},"match":{"kind":"boss"}}')); assert.equal(p.match, null); assert.equal(p.venues.alley.stars, 0); assert.equal(p.venues.alley.boss, true); assert.equal(p.venues.x, undefined); assert.deepEqual(p.stats, { hands: 5 }); assert.ok(p.xp <= 1e6); assert.equal({}.z, undefined); });
test('兩個分頁同時玩：累計相加、最佳取大、解鎖保留', () => {
  const b = { ...G.fresh(), xp: 100, stats: { hands: 10, combo: 4 }, venues: { alley: { stars: 1, boss: false } } }, c = x => JSON.parse(JSON.stringify(x)), m = c(b), t = c(b);
  m.xp += 30; m.stats.hands += 2; m.stats.combo = 6; m.venues.alley.stars = 3; t.xp += 50; t.stats.hands += 1; t.stats.combo = 9; t.venues.alley.boss = true; t.ach.x = 5;
  const r = S.merge(b, m, t); assert.equal(r.xp, 180); assert.equal(r.stats.hands, 13); assert.equal(r.stats.combo, 9); assert.deepEqual(r.venues.alley, { stars: 3, boss: true }); assert.equal(r.ach.x, 5);
});
test('同一份備份還原兩次不會加倍', () => { const p = G.fresh(), q = { ...G.fresh(), xp: 500, stats: { hands: 9 } }; const a = S.best(p, q); assert.deepEqual(S.best(a, q), a); assert.equal(a.xp, 500); });
test('舊版設定會轉換，壞值用預設', () => { const s = S.cleanSettings({ fast: false, speed: 'slow', tags: false, seats: [], backup: 3 }); assert.equal(s.fastFold, false); assert.equal(s.speed, 'normal'); assert.equal(s.hints, false); assert.equal(s.backup, 3); assert.deepEqual(S.cleanSettings('x').freeSeats, S.DEFAULTS.freeSeats); assert.equal(S.cleanSettings({ v: 2, music: '9' }).music, .6); });
