import test from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs'; import { parse, shuffled } from '../js/cards.js'; import { newHand, act, legal, posOf, effPot, potOf, rebuild } from '../js/engine.js'; import { deal, record } from '../js/table.js';
const H = (stacks, holes, board, button = 0) => newHand({ stacks, button, holes: holes.map(parse), board: parse(board) }), B = '3s 4s 9h Jc Qd';
test('單挑：莊家是小盲，翻牌前先行動、翻牌後後行動', () => {
  for (const b of [0, 1]) {
    const s = H([10000, 10000], ['Ah Ad', 'Kh Kd'], B, b);
    assert.equal(posOf(s, b), 'BTN'); assert.equal(posOf(s, 1 - b), 'BB'); assert.equal(s.P[b].bet, 50); assert.equal(s.P[1 - b].bet, 100); assert.equal(s.toAct, b);
    assert.deepEqual(legal(s), { toCall: 50, canCheck: false, canRaise: true, minTo: 200, maxTo: 10000 });
    act(s, { t: 'call' }); assert.equal(s.toAct, 1 - b); assert.ok(legal(s).canCheck && legal(s).canRaise); act(s, { t: 'check' });
    for (let k = 1; k <= 3; k++) { assert.equal(s.street, k); assert.equal(s.toAct, 1 - b); act(s, { t: 'check' }); assert.equal(s.toAct, b); act(s, { t: 'check' }); }
    assert.ok(s.done); assert.deepEqual(s.net, [100, -100]);
  }
});
test('單挑小盲棄牌只輸半個大盲，多放的退回', () => { const s = H([10000, 10000], ['7h 2d', 'Kh Kd'], B); act(s, { t: 'fold' }); assert.deepEqual(s.net, [-50, 50]); assert.deepEqual(s.back, [0, 50]); });
test('短碼付不出盲注', () => {
  let s = H([10000, 30], ['Ah Ad', 'Kh Kd'], B); assert.ok(s.done, '大盲只有 30，小盲已經蓋過，直接開牌'); assert.deepEqual(s.net, [30, -30]);
  s = H([30, 10000], ['Ah Ad', 'Kh Kd'], B); assert.ok(s.done); assert.deepEqual(s.net, [30, -30]);
  s = H([10000, 80], ['Ah Ad', 'Kh Kd'], B); assert.equal(s.toAct, 0); assert.deepEqual([legal(s).toCall, legal(s).canRaise], [30, false]); assert.equal(effPot(s), 130); act(s, { t: 'call' }); assert.ok(s.done); assert.deepEqual(s.net, [80, -80]);
  s = H([10000, 10000, 40], ['Ah Ad', 'Kh Kd', '2c 2d'], B); assert.equal(s.curBet, 100); assert.equal(legal(s).toCall, 100); assert.equal(legal(s).minTo, 200);
  act(s, { t: 'fold' }); assert.ok(s.done, '小盲 50 已蓋過大盲的 40'); assert.deepEqual(s.net, [0, 40, -40]);
  s = H([10000, 10000, 40], ['Ah Ad', 'Kh Kd', '2c 2d'], B); act(s, { t: 'call' }); assert.equal(legal(s).toCall, 50); act(s, { t: 'call' }); assert.equal(s.street, 1); while (!s.done) act(s, { t: 'check' }); assert.deepEqual(s.net, [140, -100, -40]);
});
test('有效籌碼：加注上限是對手跟得起的額度', () => {
  const s = H([12000, 2500], ['Ah Ad', 'Kh Kd'], B); assert.equal(legal(s).maxTo, 2500); act(s, { t: 'raise', to: 12000 });
  assert.equal(s.actions[0].to, 2500); assert.ok(s.actions[0].allin); assert.equal(legal(s).toCall, 2400); assert.equal(legal(s).canRaise, false); act(s, { t: 'call' }); assert.deepEqual(s.net, [2500, -2500]);
  const t = H([10000, 1000, 10000], ['Ah Ad', 'Kh Kd', '2c 7d'], B); act(t, { t: 'raise', to: 3000 }); assert.equal(legal(t).toCall, 950); assert.equal(effPot(t), 1000 + 50 + 100); assert.equal(potOf(t), 3150);
});
test('深碼與兩個短碼的邊池', () => {
  const s = H([10000, 1500, 600, 10000], ['2h 7c', 'Kh Kd', 'Ah Ad', 'Qh Qs'], '3s 4s 9h Jc 8d', 3); // 3 是莊家，0 小盲、1 大盲、2 先行動
  act(s, { t: 'raise', to: 600 }); act(s, { t: 'raise', to: 1500 }); act(s, { t: 'fold' }); act(s, { t: 'call' }); assert.ok(s.done); assert.deepEqual(s.net, [-50, 300, 1250, -1500]); assert.deepEqual(s.back, [0, 0, 0, 0]);
});
test('2–6 人不等籌碼亂打：守恆、可重建、輪次正確、沒有卡住', () => {
  for (let t = 0; t < 30000; t++) {
    const n = 2 + t % 5, d = shuffled(), holes = Array.from({ length: n }, () => [d.pop(), d.pop()]), stacks = holes.map(() => Math.random() < .3 ? 1 + Math.floor(Math.random() * 250) : 1 + Math.floor(Math.random() * 12000));
    const s = newHand({ stacks, button: t % n, holes, board: d.slice(0, 5) }); let g = 0;
    while (!s.done) {
      assert.ok(g++ < 200); const L = legal(s), p = s.P[s.toAct], u = Math.random(); assert.ok(!p.folded && !p.allin); assert.ok(L.toCall <= p.stack); assert.ok(effPot(s) <= potOf(s));
      if (L.canRaise) { assert.ok(L.minTo <= L.maxTo && L.maxTo > s.curBet && L.maxTo <= p.bet + p.stack); assert.ok(s.P.some((q, j) => j !== s.toAct && !q.folded && !q.allin && q.bet + q.stack >= L.maxTo)); }
      if (L.canRaise && u < .35) act(s, { t: 'raise', to: Math.random() < .4 ? L.maxTo : L.minTo + Math.floor(Math.random() * (L.maxTo - L.minTo + 1)) }); else if (L.canCheck) act(s, { t: 'check' }); else act(s, { t: u < .5 ? 'fold' : 'call' });
    }
    assert.equal(s.net.reduce((a, b) => a + b), 0); assert.ok(s.P.every((p, i) => p.stack === stacks[i] + s.net[i] && p.stack >= 0)); assert.ok(s.back.every((b, i) => b >= 0 && b <= s.won[i]));
    assert.deepEqual(rebuild({ start: stacks, button: s.button, holes, actions: s.actions, board: s.board }).net, s.net);
  }
});
test('deal 接受 stacks，籌碼跨手保留', () => {
  const pl = Array(3).fill({ style: 'tag', level: 'mid' }); let st = [9000, 400, 21000];
  for (let h = 0; h < 40 && st.every(x => x > 0); h++) { const s = deal(pl, h % 3, undefined, st); assert.deepEqual(s.start, st); while (!s.done) act(s, legal(s).canCheck ? { t: 'check' } : { t: 'call' }); st = s.P.map(p => p.stack); assert.equal(st.reduce((a, b) => a + b), 30400); }
  assert.deepEqual(deal(pl, 0).start, [10000, 10000, 10000]); assert.throws(() => deal(pl, 0, undefined, [0, 100, 100]));
});
test('舊版存檔（6 人、100BB）重建結果完全相同', () => {
  for (const h of JSON.parse(readFileSync(new URL('./old-hands.json', import.meta.url)))) { // 由改版前的引擎產生
    const s = rebuild(h); assert.ok(s.done); assert.deepEqual(s.net, h.all); assert.deepEqual(s.P.map(p => p.stack), h.stacks); assert.deepEqual(s.actions, h.actions);
  }
});
