import test from 'node:test'; import assert from 'node:assert/strict';
import { evaluate, parse, catOf, shuffled } from '../js/cards.js';
import { newHand, act, legal, rebuild } from '../js/engine.js';
const H = (n, stacks, holes, board, button = 0) => newHand({ stacks, button, holes: holes.map(parse), board: parse(board) });
test('牌型大小', () => {
  const v = t => evaluate(parse(t));
  const order = ['Ah Kd 9c 7s 5d 3h 2c', '2h 2d Ac Ks 9d 7h 5c', '3h 3d 2c 2s 9d 7h 5c', '2h 2d 2c As Kd 9h 7c', 'Ah 2d 3c 4s 5d 9h Kc', '2h 3d 4c 5s 6d Kh Kc', '2h 4h 6h 8h Th Ac Ad', '2h 2d 2c 3s 3d Ah Kc', '2h 2d 2c 2s 3d 4h 5c', 'Ah 2h 3h 4h 5h Kd Kc', 'Ts Js Qs Ks As 2d 3c'];
  const x = order.map(v); for (let i = 1; i < x.length; i++) assert.ok(x[i] > x[i - 1], order[i]);
  assert.equal(catOf(v('2h 2d 3c 3s 4d 4h Ac')), 2);
  assert.ok(v('4h 4d 3c 3s Ad 2h 7c') > v('4h 4d 3c 3s Kd 2h 7c'));
  assert.equal(v('2h 2d 2c 3s 3d 3h Kc'), v('3h 3d 3c 2s 2d Qh Kd'));
  assert.equal(v('Ah Kd Qc Js 9d 3h 2c'), v('Ad Kc Qh Jd 9s 4h 3d'));
});
test('用暴力五張組合比對七張比牌', () => {
  const slow = c => { let b = 0; for (let i = 0; i < 6; i++) for (let j = i + 1; j < 7; j++) b = Math.max(b, ref(c.filter((_, k) => k !== i && k !== j))); return b; };
  const ref = c => { const r = c.map(x => x >> 2).sort((a, b) => b - a), cnt = {}; r.forEach(x => cnt[x] = (cnt[x] || 0) + 1);
    const g = Object.entries(cnt).map(([a, b]) => [b, +a]).sort((a, b) => b[0] - a[0] || b[1] - a[1]), fl = c.every(x => (x & 3) === (c[0] & 3));
    let st = g.length === 5 && r[0] - r[4] === 4 ? r[0] : r.join() === '12,3,2,1,0' ? 3 : -1; const sh = g.map(x => x[0]).join('');
    const cat = fl && st >= 0 ? 8 : sh === '41' ? 7 : sh === '32' ? 6 : fl ? 5 : st >= 0 ? 4 : sh === '311' ? 3 : sh === '221' ? 2 : sh === '2111' ? 1 : 0;
    let k = cat === 8 || cat === 4 ? [st] : g.map(x => x[1]); let v = cat; for (let i = 0; i < 5; i++) v = v * 13 + (k[i] || 0); return v; };
  for (let t = 0; t < 15000; t++) { const d = shuffled(), b = d.slice(0, 5), x = [...b, d[5], d[6]], y = [...b, d[7], d[8]]; assert.equal(Math.sign(evaluate(x) - evaluate(y)), Math.sign(slow(x) - slow(y)), x + '|' + y); }
});
test('大盲有最後行動權，最小加注正確', () => {
  const s = H(3, [10000, 10000, 10000], ['Ah Ad', 'Kh Kd', '2c 7d'], '3s 4s 9h Jc Qd');
  assert.equal(s.toAct, 0); act(s, { t: 'call' }); act(s, { t: 'call' });
  assert.equal(s.toAct, 2); assert.ok(legal(s).canCheck && legal(s).canRaise); assert.equal(legal(s).minTo, 200);
  act(s, { t: 'raise', to: 400 }); assert.equal(legal(s).minTo, 700);
  assert.throws(() => act(s, { t: 'raise', to: 600 })); assert.throws(() => act(s, { t: 'check' }));
});
test('邊池與退回多餘籌碼', () => {
  const s = H(3, [1000, 3000, 9000], ['Ah Ad', 'Kh Kd', '2c 7d'], '3s 4s 9h Jc Qd');
  act(s, { t: 'raise', to: 1000 }); act(s, { t: 'raise', to: 3000 }); act(s, { t: 'call' });
  assert.ok(s.done); assert.deepEqual(s.net, [2000, 1000, -3000]);
  const t = H(3, [1000, 3000, 9000], ['Ah Ad', '2h 7h', 'Kc Kd'], '3s 4s 9h Jc Qd');
  act(t, { t: 'fold' }); act(t, { t: 'call' }); act(t, { t: 'raise', to: 9000 }); act(t, { t: 'call' });
  assert.deepEqual(t.net, [0, -3000, 3000]);
});
test('不足額全下不重新開放加注', () => {
  const s = H(3, [10000, 1300, 10000], ['Ah Ad', 'Kh Kd', '2c 7d'], '3s 4s 9h Jc Qd');
  act(s, { t: 'raise', to: 1000 }); act(s, { t: 'raise', to: 1300 }); act(s, { t: 'call' });
  assert.equal(s.toAct, 0); assert.equal(legal(s).canRaise, false); act(s, { t: 'call' }); assert.equal(s.street, 1);
});
test('平分底池', () => { const s = H(2, [1000, 1000, 1000], ['Ah 2d', 'Ad 2c', '3c 7d'], 'Ks Qs Jh Tc 9d'); act(s, { t: 'raise', to: 1000 }); act(s, { t: 'call' }); act(s, { t: 'call' }); assert.deepEqual(s.net, [500, 500, -1000]); });
test('隨機亂打兩萬手，籌碼不會多也不會少，且可重建', () => {
  for (let t = 0; t < 20000; t++) {
    const n = 2 + (t % 5) + (t % 5 ? 0 : 1), d = shuffled(), holes = Array.from({ length: n }, () => [d.pop(), d.pop()]);
    const stacks = holes.map(() => 100 + Math.floor(Math.random() * 100) * 50), s = newHand({ stacks, button: t % n, holes, board: d.slice(0, 5) });
    let g = 0; while (!s.done) { assert.ok(g++ < 300); const L = legal(s), u = Math.random();
      if (L.canRaise && u < .3) act(s, { t: 'raise', to: Math.random() < .3 ? L.maxTo : L.minTo + Math.floor(Math.random() * (L.maxTo - L.minTo) * .3) });
      else if (L.canCheck) act(s, { t: 'check' }); else act(s, { t: u < .45 ? 'fold' : 'call' }); }
    assert.equal(s.net.reduce((a, b) => a + b), 0); assert.ok(s.P.every(p => p.stack >= 0));
    assert.deepEqual(rebuild({ start: stacks, button: s.button, holes, board: s.board, actions: s.actions }).net, s.net);
  }
});
