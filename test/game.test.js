import test from 'node:test'; import assert from 'node:assert/strict'; import * as G from '../js/game.js';
const pl = n => Array.from({ length: n }, () => ({})), H = (netAll, g) => ({ id: 'x', netAll, rev: g.map(g => ({ g })) });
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
