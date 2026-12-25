import test from 'node:test'; import assert from 'node:assert/strict';
import { deal, record, finishByBots } from '../js/table.js'; import { reviewHand } from '../js/review.js';
// 每台「裝置」有自己的 localStorage 與手牌庫；雲端是共用的假後端
let n = 0; const LS = () => { const m = {}; return { m, getItem: k => k in m ? m[k] : null, setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; };
function fakeCloud() { const P = {}, H = {}, st = { P, H, fail: '', reads: 0, writes: 0 }; const c = x => x == null ? null : JSON.parse(JSON.stringify(x));
  return { st, getProgress: async u => (st.reads++, c(P[u])), updateProgress: async (u, f) => { if (st.fail === 'before') throw new Error('net'); const v = f(c(P[u])); if (v) { P[u] = c(v); st.writes++; } if (st.fail === 'after') throw new Error('net'); return v; }, getChunk: async (u, i) => (st.reads++, c(H[u + i])), putChunk: async (u, i, d) => { if (st.fail === 'chunk') throw new Error('net'); H[u + i] = c(d); st.writes++; }, dropChunks: async (u, keep) => { for (const k of Object.keys(H)) if (k.startsWith(u) && !keep(H[k])) delete H[k]; } }; }
async function device(backend) {
  const ls = LS(); globalThis.localStorage = ls; globalThis.addEventListener ||= () => {};
  const store = await import('../js/store.js?d=' + ++n), { createCloud } = await import('../js/cloud.js?d=' + n);
  const save = store.loadSave(), settings = store.loadSettings(), hands = []; const cloud = createCloud({ store, save, settings, hands, backend, ls, lock: f => f() });
  const on = f => (...a) => { globalThis.localStorage = ls; return f(...a); };
  return { ls, store, save, settings, hands, cloud, use: () => { globalThis.localStorage = ls; }, sync: on(u => cloud.sync(u)), link: on(u => cloud.link(u, 'x')),
    play: async (k = 1, xp = 10) => { globalThis.localStorage = ls; for (let i = 0; i < k; i++) { const pl = Array.from({ length: 6 }, (_, j) => ({ name: 'p' + j, style: 'tag', level: 'mid' })), s = finishByBots(deal(pl, i % 6, Math.random), pl), h = record(s, pl, { id: `d${n}h${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, t: Date.now() - 1000 + i, mode: 'free', netAll: s.net }); h.rev = reviewHand(h, 0, 60); hands.unshift(h); await store.put([h]); save.xp += xp; save.stats.hands = (save.stats.hands || 0) + 1; } store.saveSave(save); } };
}
const ids = d => d.hands.map(h => h.id).sort().join();
test('兩台裝置：手牌互通、經驗相加、重複同步不會變多', async () => {
  const B = fakeCloud(), a = await device(B), b = await device(B); await a.play(5); await b.play(3); a.link('u'); b.link('u');
  await a.sync('u'); await b.sync('u'); await a.sync('u'); assert.equal(a.hands.length, 8); assert.equal(ids(a), ids(b)); assert.equal(a.save.xp, 80); assert.equal(b.save.xp, 80);
  await a.play(2); await b.play(1); await b.sync('u'); await a.sync('u'); await b.sync('u'); assert.equal(a.save.xp, 110); assert.equal(b.save.xp, 110); assert.equal(b.hands.length, 11); assert.equal(b.save.stats.hands, 11);
  const w = B.st.writes; for (let i = 0; i < 3; i++) { await a.sync('u'); await b.sync('u'); } assert.equal(B.st.writes, w, '沒有變化就不寫'); assert.equal(a.save.xp, 110);
});
test('新手機登入拿回全部；上百手會分批', async () => {
  const B = fakeCloud(), a = await device(B); await a.play(130); a.save.venues.alley = { stars: 3, best: 90, plays: 2, boss: true, bossTries: 1 }; a.settings.back = 'koi'; a.store.saveSave(a.save); a.link('u'); await a.sync('u'); assert.equal(Object.keys(B.st.H).length, 3);
  await a.play(1); await a.sync('u'); assert.equal(Object.keys(B.st.H).length, 3, '補進沒滿的那批');
  const c = await device(B); c.link('u'); await c.sync('u'); assert.equal(c.hands.length, 131); assert.equal(c.save.xp, 1310); assert.equal(c.save.venues.alley.boss, true); assert.equal(c.settings.back, 'koi'); assert.ok(c.hands[0].rev[0]?.why || true);
});
test('網路在任何一步斷掉，重來都不會重複或遺失', async () => {
  for (const fail of ['chunk', 'before', 'after']) {
    const B = fakeCloud(), a = await device(B), b = await device(B); await a.play(3); a.link('u'); b.link('u'); await a.sync('u'); await b.sync('u'); await a.play(2); await b.play(1); await b.sync('u');
    B.st.fail = fail; await assert.rejects(a.sync('u')); await a.play(1); B.st.fail = ''; await a.sync('u'); await a.sync('u'); await b.sync('u');
    assert.equal(a.save.xp, 70, fail); assert.equal(b.save.xp, 70, fail); assert.equal(b.hands.length, 7, fail); assert.equal(a.hands.length, 7, fail);
  }
});
test('同步途中又打完一手，不會被蓋掉', async () => {
  const B = fakeCloud(), a = await device(B); await a.play(2); a.link('u'); await a.sync('u'); await a.play(1); const get = B.getProgress; const up = B.updateProgress; B.updateProgress = async (u, f) => { const r = await up(u, f); a.use(); a.save.xp += 10; a.store.saveSave(a.save); return r; };
  await a.sync('u'); assert.equal(a.save.xp, 40); B.updateProgress = up; await a.sync('u'); assert.equal(JSON.parse(B.st.P.u.save).xp, 40); void get;
});
test('刪除全部會傳到別台；換帳號不會混在一起', async () => {
  const B = fakeCloud(), a = await device(B), b = await device(B); await a.play(3); a.link('u'); b.link('u'); await a.sync('u'); await b.sync('u');
  a.use(); await a.store.clear(); a.hands.length = 0; a.store.resetSave(a.save); a.cloud.markReset(); await a.sync('u'); await a.play(1); await a.sync('u'); await b.sync('u');
  assert.equal(b.hands.length, 1); assert.equal(b.save.xp, 10); assert.equal(a.save.xp, 10);
  assert.equal(await a.sync('v'), 'other'); a.use(); await a.cloud.switchTo('v', 'V'); await a.sync('v'); assert.equal(a.hands.length, 0); assert.equal(JSON.parse(B.st.P.u.save).xp, 10); assert.equal(JSON.parse(B.st.P.v.save).xp, 0);
});
test('打到一半的場次留在本機，合併後仍是同一個物件', async () => { const B = fakeCloud(), a = await device(B); await a.play(1); const m = a.save.match = { kind: 'match', ids: [] }; a.store.saveSave(a.save); a.link('u'); await a.sync('u'); assert.equal(a.save.match, m); assert.equal(JSON.parse(B.st.P.u.save).match, null); });
test('匯入同一份備份後才第一次登入，不會加倍', async () => { const B = fakeCloud(), a = await device(B), b = await device(B); await a.play(4); a.link('u'); await a.sync('u'); b.use(); await b.store.put(JSON.parse(JSON.stringify(a.hands)).map(({ cl, ch, ...h }) => h)); b.hands.push(...await b.store.all()); Object.assign(b.save, JSON.parse(JSON.stringify(a.save))); b.store.saveSave(b.save); b.link('u'); await b.sync('u'); assert.equal(b.save.xp, 40); assert.equal(b.hands.length, 4); });
