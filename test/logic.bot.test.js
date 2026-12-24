import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { parse, shuffled, setRng } from '../js/cards.js'; import { newHand, act, legal, clone, alive, rebuild, boardOf } from '../js/engine.js'; import { deal, record } from '../js/table.js';
import { decide } from '../js/bot.js'; import { preflopSpot, pctOf } from '../js/range.js'; import { reviewHand, judge, compare } from '../js/review.js'; import { heroModel } from '../js/coach.js'; import { match } from '../tools/ladder.mjs'; import { exploit } from '../tools/exploit.mjs';
const seed = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const ST = ['tag', 'lag', 'station', 'nit'], LV = ['easy', 'mid', 'hard'], old = JSON.parse(readFileSync(new URL('./old-hands.json', import.meta.url)));
const table = (n, h, r) => Array.from({ length: n }, () => ({ style: ST[r() * 4 | 0], level: LV[r() * 3 | 0] }));
test('電腦在 2–6 人、各種籌碼下都給合法動作，檢討也都有結果', () => {
  const r = seed(1); setRng(r);
  for (let h = 0; h < 900; h++) {
    const n = 2 + h % 5, pl = table(n, h, r), s = deal(pl, h % n, r, pl.map(() => r() < .3 ? 20 + (r() * 400 | 0) : 200 + (r() * 14000 | 0)));
    while (!s.done) act(s, decide(s, i => pl[i], 80, h % 2 ? heroModel(old) : null));
    for (const x of reviewHand(record(s, pl), 0, 120)) {
      assert.ok(['good', 'ok', 'minor', 'bad'].includes(x.g)); assert.ok(x.why.length > 5 && x.why.length < 130 && !/NaN|undefined|Infinity|null/.test(x.why), x.why); assert.ok(Number.isFinite(x.loss) && x.loss >= 0);
      const q = rebuild(record(s, pl), x.k); act(q, x.best); // 建議一定是合法動作
    }
  }
  setRng();
});
test('電腦不看別人的底牌，也不看還沒翻的牌', () => {
  const r = seed(2); let n = 0;
  for (let h = 0; h < 250; h++) {
    const k = [2, 4, 6][h % 3], pl = table(k, h, r).map(p => ({ ...p, level: h % 4 ? 'hard' : p.level })), s = deal(pl, h % k, r), model = heroModel(old);
    while (!s.done) {
      const i = s.toAct, c = clone(s), known = new Set([...s.holes[i], ...boardOf(s)]), d = shuffled(r).filter(x => !known.has(x)); // 其他牌全部換掉
      c.holes = s.holes.map((x, j) => j === i ? x : [d.pop(), d.pop()]); c.board = [...boardOf(s), ...d.slice(0, 5 - boardOf(s).length)];
      const sd = r() * 1e9; setRng(seed(sd)); const a = decide(s, j => pl[j], 80, model); setRng(seed(sd)); const b = decide(c, j => pl[j], 80, model); assert.deepEqual(a, b); n++; act(s, a);
    }
  }
  setRng(); assert.ok(n > 1000);
});
test('單挑翻牌前頻率：莊家位加注 75–80%，大盲防守約 60%；6 人桌不變', () => {
  const freq = (n, need) => { let p = 0, q = 0; const r = seed(3); setRng(r); for (let h = 0; h < 4000; h++) { const pl = Array(n).fill({ style: 'tag', level: 'hard' }), s = deal(pl, 0, r); const a = decide(s, i => pl[i]); if (need === 'open') { q++; p += a.t === 'raise'; } else { act(s, { t: 'raise', to: 250 }); q++; p += decide(s, i => pl[i]).t !== 'fold'; } } setRng(); return p / q; };
  const o = freq(2, 'open'), d = freq(2, 'def'); assert.ok(o > .73 && o < .84, 'open ' + o); assert.ok(d > .54 && d < .68, 'def ' + d);
  const s = newHand({ stacks: Array(6).fill(10000), button: 0, holes: Array(6).fill([0, 1]), board: [2, 3, 4, 5, 6] }); assert.equal(preflopSpot(s, 3, [], 100, 100, 10000).r, .17);
});
test('短碼：10BB 只有全下或棄牌；好牌全下、爛牌棄牌；跟全下看賠率', () => {
  const r = seed(4); setRng(r); const pl = Array(2).fill({ style: 'tag', level: 'hard' });
  for (let h = 0; h < 500; h++) { const s = deal(pl, 0, r, [1000, 1000]), a = decide(s, i => pl[i]), p = pctOf(s.holes[0]); assert.ok(a.t === 'fold' || a.to === 1000); if (p < .4) assert.equal(a.t, 'raise'); if (p > .75) assert.equal(a.t, 'fold'); }
  const S = hole => { const s = newHand({ stacks: [1000, 1000], button: 0, holes: [parse('2c 3d'), parse(hole)], board: parse('4s 5s 9h Jc Qd') }); act(s, { t: 'raise', to: 1000 }); return s; };
  assert.equal(decide(S('Ah 7d'), i => pl[i], 2000).t, 'call'); assert.equal(decide(S('7h 2d'), i => pl[i], 2000).t, 'fold');
  assert.equal(judge(S('Ah Kd'), { t: 'fold' }, () => 'tag').g, 'bad'); assert.match(judge(S('Ah Kd'), { t: 'call' }, () => 'tag').why, /勝率要/);
  const u = newHand({ stacks: [1000, 1000], button: 0, holes: [parse('Ah 9d'), parse('2c 3d')], board: parse('4s 5s 9h Jc Qd') }); const j = judge(u, { t: 'fold' }, () => 'tag'); assert.deepEqual(j.best, { t: 'raise', to: 1000, allin: true }); assert.match(j.why, /全下/); setRng();
});
test('檢討文字：單挑用單挑的說法，跟愛跟的人詐唬會被提醒', () => {
  const s = newHand({ stacks: [10000, 10000], button: 0, holes: [parse('6h 3h'), parse('2c 3d')], board: parse('Qs 9s Kd Jh 2d') }), j = judge(s, { t: 'fold' }, () => 'tag'); assert.match(j.why, /單挑莊家位/); assert.equal(j.best.t, 'raise');
  act(s, { t: 'raise', to: 250 }); act(s, { t: 'call' }); for (let k = 0; k < 4; k++) act(s, { t: 'check' }); act(s, { t: 'check' }); const b = judge(s, { t: 'raise', to: 400 }, () => ({ style: 'station', level: 'easy' })); assert.ok(b.g === 'minor' || b.g === 'bad'); assert.match(b.why, /愛跟/);
});
test('高手自己打很少被檢討抓到，新手常被抓到', () => {
  const r = seed(5); setRng(r); const bad = { hard: 0, easy: 0 }, n = { hard: 0, easy: 0 };
  for (let h = 0; h < 500; h++) { const lv = h % 2 ? 'hard' : 'easy', pl = [{ style: 'tag', level: lv }, ...Array(5).fill({ style: 'tag', level: 'mid' })], s = deal(pl, h % 6, r); while (!s.done) act(s, decide(s, i => pl[i], 150)); for (const x of reviewHand(record(s, pl), 0, 400)) { n[lv]++; bad[lv] += x.g === 'minor' || x.g === 'bad'; } }
  setRng(); assert.ok(bad.hard / n.hard < .06, 'hard ' + bad.hard / n.hard); assert.ok(bad.easy / n.easy > .10, 'easy ' + bad.easy / n.easy);
});
test('難度階梯（小型模擬，完整版用 tools/ladder.mjs）', () => {
  setRng(seed(6)); const a = match({ style: 'lag', level: 'hard' }, { style: 'lag', level: 'mid' }, 3000, { n: 2, rand: seed(7) }), b = match({ style: 'tag', level: 'mid' }, { style: 'tag', level: 'easy' }, 3000, { rand: seed(8) }), c = match({ style: 'tag', level: 'hard' }, { style: 'tag', level: 'mid' }, 3000, { n: 2, rand: seed(9) }); setRng();
  for (const x of [a, b, c]) assert.ok(x.m - x.err > 0, JSON.stringify(x));
});
test('讀習慣：對太常棄牌與太愛跟注的玩家，有模型明顯多賺', () => {
  setRng(seed(10)); for (const k of ['folder', 'caller']) { const x = exploit(k, k === 'folder' ? 9000 : 3000, { rand: seed(11) }); assert.ok(x.diff - x.err > 0, k + JSON.stringify(x)); } setRng();
});
test('比較打法可用於單挑與短碼', async () => {
  const s = newHand({ stacks: [1500, 10000], button: 0, holes: [parse('Ah Kd'), parse('2c 7d')], board: parse('Qs 9s 7h 2h 3d') }), h = { players: Array(2).fill({ style: 'tag', level: 'mid' }), button: 0, start: s.start, holes: s.holes, board: s.board, actions: [] };
  const v = await compare(h, 0, [{ t: 'fold' }, { t: 'raise', to: 1500 }], { trials: 150 }); assert.ok(Math.abs(v[0].ev) < 1e-9); assert.ok(v[1].ev > 0);
});
