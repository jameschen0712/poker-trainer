import test from 'node:test'; import assert from 'node:assert/strict'; import * as G from '../js/game.js';
const pl = n => Array.from({ length: n }, () => ({})), H = (netAll, g) => ({ id: 'x', netAll, rev: g.map(g => ({ g, w: 10 })) });
test('等級與經驗', () => { assert.equal(G.level(0).lv, 1); assert.equal(G.level(119).lv, 1); assert.deepEqual(G.level(120), { lv: 2, into: 0, need: 180 }); });
test('場次結算、補碼與解鎖', () => {
  const p = G.fresh(), m = G.startMatch('match', 'alley', pl(6), 2);
  G.afterHand(m, H([7000, -7000, 0, 0, 0, 0], ['good', 'ok'])); assert.equal(m.stacks[1], 10000); assert.equal(m.over, false);
  G.afterHand(m, H([-100, 100, 0, 0, 0, 0], ['bad'])); assert.ok(m.over); const r = G.settle(p, m, 60);
  assert.equal(r.stars, 3); assert.ok(G.bossReady(p, 'alley')); assert.ok(!G.unlocked(p, 'rooftop'));
  const b = G.startMatch('boss', 'alley', pl(2), 12); G.afterHand(b, H([10000, -10000], ['good'])); assert.ok(b.over); assert.ok(G.settle(p, b).first); assert.ok(G.unlocked(p, 'rooftop'));
});
test('輸光就結束且拿不到完成星', () => { const p = G.fresh(), m = G.startMatch('match', 'alley', pl(6), 20); G.afterHand(m, H([-10000, 10000, 0, 0, 0, 0], ['good'])); assert.ok(m.over); assert.equal(G.settle(p, m, 80).stars, 1); assert.ok(!G.bossReady(p, 'alley')); });
test('手感連擊', () => { const p = G.fresh(); let r = G.gradeHand(p, [{ g: 'good' }, { g: 'ok' }], 0); assert.equal(r.combo, 2); r = G.gradeHand(p, [{ g: 'bad' }], r.combo); assert.equal(r.combo, 0); assert.equal(p.best.combo, 2); });
test('壞存檔不會當掉', () => { for (const x of [null, 3, 'a', { xp: 'q', venues: [], stats: null }]) assert.equal(G.level(G.normalize(x).xp).lv, 1); });
test('一路棄牌拿不到決策星', () => { const p = G.fresh(), m = G.startMatch('match', 'alley', pl(6), 20); for (let i = 0; i < 20; i++) G.afterHand(m, { id: 'x', netAll: [0, 0, 0, 0, 0, 0], rev: [{ g: 'good', w: .25 }] }); const r = G.settle(p, m, 65); assert.equal(r.enough, false); assert.equal(r.stars, 1); });
test('重打獎勵只給一次', () => { const p = G.fresh(); assert.equal(G.replayReward(p, 'a', 0, 'bad', 'good').xp, 15); assert.equal(G.replayReward(p, 'a', 0, 'bad', 'good').xp, 0); assert.equal(G.replayReward(p, 'b', 0, 'good', 'ok').better, false); });
test('結算只算一次且可續看', () => { const p = G.fresh(), m = G.startMatch('match', 'alley', pl(6), 1); G.afterHand(m, H([100, -100, 0, 0, 0, 0], ['good'])); const a = G.close(p, m, 65), xp = p.xp; assert.equal(G.close(p, JSON.parse(JSON.stringify(m)), 65), a); assert.equal(p.xp, xp); assert.equal(p.venues.alley.plays, 1); const q = G.normalize(JSON.parse(JSON.stringify(p))); assert.equal(q.pending.result.stars, 3); G.donePending(q); assert.equal(q.pending, null); });
