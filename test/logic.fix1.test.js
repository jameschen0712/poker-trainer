// 第一輪試玩回報的回歸測試：把教練挑出來的牌寫成案例
import test from 'node:test'; import assert from 'node:assert/strict';
import { parse, setRng } from '../js/cards.js'; import { newHand, act, legal, posOf, potInfo, POS6 } from '../js/engine.js'; import { deal, record } from '../js/table.js';
import { judge, reviewHand } from '../js/review.js'; import { decide } from '../js/bot.js'; import { preflopSpot, pctOf, selfRank, profile } from '../js/range.js'; import { next, outsOf } from '../js/drills.js';
const seed = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// seq: [位置, 'c'跟|'k'過牌|'f'棄|'r'加注, 金額]；翻牌前沒寫到的人棄牌
function st(hand, n, me, seq, stack = 10000, board = '2c 7d 9h Js 3d') {
  const h = parse(hand), b = parse(board), d = [...Array(52).keys()].filter(c => !h.includes(c) && !b.includes(c)), p = (n === 2 ? ['BTN', 'BB'] : POS6).indexOf(me), q = [...seq];
  const s = newHand({ stacks: Array(n).fill(stack), button: (n - p) % n, holes: [h, ...Array.from({ length: n - 1 }, () => [d.pop(), d.pop()])], board: b });
  for (let g = 0; g < 60; g++) { const pos = posOf(s, s.toAct); if (!q.length && s.toAct === 0) return s; if (q.length && q[0][0] === pos) { const x = q.shift(); act(s, x[1] === 'r' ? { t: 'raise', to: x[2] } : { t: { c: 'call', k: 'check', f: 'fold' }[x[1]] }); } else act(s, { t: 'fold' }); } throw Error('seq');
}
const F = { t: 'fold' }, C = { t: 'call' }, K = { t: 'check' }, R = x => ({ t: 'raise', to: Math.round(x * 100) }), ok = g => g === 'good' || g === 'ok', J = (s, a, v = 'tag', it = 3000) => judge(s, a, () => v, it), V = (style, level) => ({ style, level });
const four = [['CO', 'r', 250], ['BTN', 'r', 750], ['CO', 'r', 1800]], three = [['UTG', 'r', 250], ['BTN', 'r', 750]], cold = [['CO', 'r', 250], ['BTN', 'r', 750]];
test.beforeEach(() => setRng(seed(42))); test.after(() => setRng());
test('大底池：AK、QQ+ 可以全下；JJ/TT/99/AQs 跟注為主', () => {
  for (const h of ['Ah Kd', 'Ah Kh', 'Qh Qd', 'Kh Kd']) { const s = st(h, 6, 'BTN', four); assert.ok(!ok(J(s, F).g), h); assert.equal(J(s, R(100)).g, 'good', h); assert.ok(ok(J(s, C).g), h); }
  for (const h of ['9h 9d', 'Th Td', 'Ah Qh', 'Jh Jd']) { const s = st(h, 6, 'BTN', four); assert.equal(J(s, R(100)).g, 'bad', h); assert.ok(ok(J(s, C).g), h); assert.notEqual(J(s, C).best.t, 'raise'); }
  for (const h of ['Jh Jd', 'Th Td', 'Ah Qh', '9h 9d']) { const j = J(st(h, 6, 'UTG', three), C); assert.equal(j.g, 'good', h); assert.equal(j.best.t, 'call', h); } for (const h of ['Th Td', '9h 9d']) assert.ok(!ok(J(st(h, 6, 'UTG', three), R(17.5)).g), h);
  assert.equal(J(st('Ah Ad', 6, 'UTG', three), C).g, 'ok'); assert.equal(J(st('Ah Kd', 6, 'BB', cold), R(20)).g, 'good'); assert.ok(!ok(J(st('Ah Kd', 6, 'BB', cold), F).g)); assert.notEqual(J(st('9h 9d', 6, 'BB', cold), C).best.t, 'raise');
});
test('加注尺寸越大評價不會變好', () => {
  const o = { good: 0, ok: 1, minor: 2, bad: 3 };
  for (const [h, me, seq, xs] of [['Jh 3h', 'BB', [['BTN', 'r', 250]], [9.5, 14, 18, 30, 60, 90, 100]], ['Kh Jd', 'BTN', [['BTN', 'r', 250], ['BB', 'r', 950]], [22, 30, 60, 90, 100]], ['Ah Ad', 'UTG', [], [2.5, 4, 5, 6, 12, 40, 100]], ['Th 8d', 'CO', [], [2.5, 6, 20, 60, 100]], ['7h 2d', 'BTN', [], [2.5, 6, 30, 100]]]) {
    const g = xs.map(x => o[J(st(h, 6, me, seq), R(x)).g]); g.forEach((v, k) => k && assert.ok(v >= g[k - 1], h + g)); if (h !== 'Ah Ad') assert.equal(g.at(-1), 3, h);
  }
});
test('多人池：小對子、同花連張可以便宜看牌', () => {
  const two = [['UTG', 'r', 250], ['HJ', 'c'], ['CO', 'c']]; for (const h of ['2h 2d', '7h 6h', 'Ah 4h']) assert.equal(J(st(h, 6, 'BTN', two), C).g, 'good', h);
  assert.equal(J(st('5h 4h', 6, 'BB', [...two, ['BTN', 'c'], ['SB', 'c']]), C).g, 'good'); assert.ok(!ok(J(st('Kh 4d', 6, 'BTN', two), C).g)); assert.ok(!ok(J(st('7h 6h', 6, 'BTN', [['UTG', 'r', 250]]), C).g), '沒人跟時照舊');
});
test('大盲免費看牌時不要亂加注，好牌才加', () => {
  const l = [['UTG', 'c'], ['HJ', 'c'], ['CO', 'c'], ['BTN', 'c'], ['SB', 'c']]; assert.ok(!ok(J(st('7h 2d', 6, 'BB', l), R(6)).g)); assert.equal(J(st('7h 2d', 6, 'BB', l), R(30)).g, 'bad'); assert.equal(J(st('7h 2d', 6, 'BB', l), K).g, 'good');
  assert.equal(J(st('Ah Ad', 6, 'BB', [['UTG', 'c'], ['CO', 'c'], ['SB', 'c']]), R(6)).g, 'good'); assert.doesNotMatch(J(st('Ah Ad', 6, 'BB', [['UTG', 'c'], ['SB', 'c']]), K).why, /再加注/);
});
test('開池、守盲、推棄各有自己的順序', () => {
  assert.equal(J(st('6h 5h', 6, 'CO', []), R(2.5)).g, 'good'); assert.equal(J(st('Ah 9d', 6, 'UTG', []), F).g, 'good'); assert.ok(ok(J(st('5h 4h', 6, 'BB', [['UTG', 'r', 250]]), C).g));
  for (const h of ['Kh 2d', 'Kh 3d']) assert.equal(J(st(h, 2, 'BTN', [], 1000), R(10)).g, 'good', h); for (const h of ['3h 2h', '4h 2h', '8h 2h']) { const s = st(h, 2, 'BTN', [], 1000); assert.equal(J(s, F).g, 'good', h); assert.equal(J(s, R(10)).g, 'minor', h); }
});
test('對手強度：新手和跟注站不能亂詐唬；字串與物件都能傳', () => {
  const rv = [['BTN', 'r', 250], ['BB', 'c'], ['BB', 'k'], ['BTN', 'r', 280], ['BB', 'c'], ['BB', 'k'], ['BTN', 'k'], ['BB', 'k']], s = () => st('6c 5c', 6, 'BTN', rv, 10000, 'Tc 7c 2d Kh Js');
  for (const v of [V('tag', 'easy'), V('lag', 'easy'), V('station', 'easy'), V('station', 'mid'), 'station']) for (const x of [3.7, 8.3]) { const j = J(s(), R(x), v); assert.ok(!ok(j.g), JSON.stringify(v)); assert.match(j.why, /很少棄牌|幾乎不棄牌/); }
  assert.ok(ok(J(s(), R(3.7), V('tag', 'mid')).g)); assert.deepEqual(J(s(), K, 'tag').best, { t: 'check' });
});
test('沒位置的強牌先過牌是好打法；但一路沒人下注還過牌就是失誤', () => {
  const pre = [['BTN', 'r', 250], ['BB', 'c']], b = 'Tc 7c 2d 4h 9s', s = st('7h 7d', 6, 'BB', pre, 10000, b); assert.equal(J(s, K).g, 'good'); assert.equal(J(s, R(1.8)).g, 'ok');
  const t = st('7h 7d', 6, 'BB', [...pre, ['BB', 'k'], ['BTN', 'k']], 10000, b); assert.equal(J(t, K).g, 'minor'); const r = st('7h 7d', 6, 'BB', [...pre, ['BB', 'k'], ['BTN', 'k'], ['BB', 'k'], ['BTN', 'k']], 10000, 'Tc 7c 2d 4h Ks'); assert.equal(J(r, K).g, 'bad'); assert.ok(J(r, K).w >= 1);
});
test('聽牌加注：對跟注站、多人、轉牌不會無條件說好', () => {
  const s = () => st('9h 8h', 6, 'BB', [['BTN', 'r', 250], ['BB', 'c'], ['BB', 'k'], ['BTN', 'r', 280]], 10000, 'Kh 4h 3c 2s Jd'); assert.equal(J(s(), R(9), V('tag', 'mid')).g, 'ok'); const j = J(s(), R(9), V('station', 'mid')); assert.ok(j.g === 'minor' || /靠中牌/.test(j.why), j.why); assert.match(j.why, /很少棄牌/);
});
test('文字：門檻一致、沒人加注不說再加注、勝率不寫 0% 或 100%', () => {
  const r = seed(9); setRng(r); const fl = [['CO', 'c']];
  for (const h of ['Qh 9d', 'Kh 9h', 'Jh 8d', '5h 5d']) { const s = st(h, 6, 'SB', fl), sp = preflopSpot(s, 0, s.actions, 50, 100, 9950), p = pctOf(s.holes[0], sp.ord); for (const a of [F, C]) { const j = J(s, a); assert.doesNotMatch(j.why, /再加注/); if (/太可惜/.test(j.why)) assert.match(j.why, new RegExp('前 ' + Math.round((p <= sp.r ? sp.r : sp.c) * 100) + '%')); } }
  for (let h = 0; h < 260; h++) { const n = h % 3 ? 6 : 2, pl = Array.from({ length: n }, (_, i) => V(['tag', 'lag', 'station', 'nit'][(h + i) % 4], ['easy', 'mid', 'hard'][(h + i) % 3])), s = deal(pl, h % n, r); while (!s.done) act(s, decide(s, i => pl[i], 80));
    for (const x of reviewHand(record(s, pl), 0, 200)) { assert.ok(x.w >= .25 && x.w <= 2); assert.ok(x.maxWin > 0); assert.doesNotMatch(x.why, /(有|估計他|只有) (0|100)%/); if (/免費看下一張/.test(x.why)) assert.ok(x.a.t === 'check'); if (/比大多數/.test(x.why)) assert.doesNotMatch(x.why, /大約排第/); } }
});
test('難度權重：明顯的牌輕、大決定重；一路棄牌拿不到 8 分', () => {
  assert.equal(J(st('7h 2d', 6, 'UTG', []), F).w, .25); const a = J(st('Ah Ad', 6, 'UTG', []), R(2.5)).w; assert.ok(a >= .45 && a <= .9, a); assert.ok(J(st('Jh Jd', 6, 'BTN', four), C).w >= 1); assert.ok(J(st('Qh Qd', 6, 'BTN', [['CO', 'r', 250], ['BTN', 'r', 750], ['CO', 'r', 10000]]), C).w >= 1.2);
  const r = seed(3); setRng(r); const run = f => { const T = []; for (let m = 0; m < 30; m++) { let w = 0; for (let h = 0; h < 20; h++) { const pl = Array.from({ length: 6 }, () => V('tag', 'easy')), s = deal(pl, h % 6, r); while (!s.done) act(s, s.toAct ? decide(s, i => pl[i], 60) : f(s)); for (const x of reviewHand(record(s, pl), 0, 120)) w += x.w; } T.push(w); } return T.sort((x, y) => x - y)[15]; };
  const fold = run(s => ({ t: legal(s).canCheck ? 'check' : 'fold' })), norm = run(s => decide(s, () => V('tag', 'hard'), 100)); assert.ok(fold < 8, 'fold ' + fold); assert.ok(norm > 11 && norm < 26, 'normal ' + norm);
});
test('差距很小的失誤不會變成大錯', () => { const j = J(st('4h 2h', 6, 'BB', [['BTN', 'r', 250]]), C); assert.notEqual(j.g, 'bad'); for (const h of ['Jh 4h', 'Qh 3s', '9h 7h']) assert.ok(J(st(h, 2, 'BB', [['BTN', 'r', 1000]], 1000), C).loss < 300); });
test('高手河牌守得住：面對 1/3 池至少守五成，3/4 池約四成以上', () => {
  const r = seed(12); setRng(r); const pl = [V('tag', 'hard'), V('tag', 'hard')], T = { .33: [0, 0], .75: [0, 0] };
  for (let h = 0; h < 5000; h++) { const s = deal(pl, h % 2, r); while (!s.done) { const L = legal(s); if (s.street === 3 && s.toAct === 0 && L.canCheck && L.canRaise && s.actions.at(-1).i === 1 && s.actions.at(-1).street === 3) { const f = h % 4 < 2 ? .33 : .75, P = s.P.reduce((t, p) => t + p.total, 0); act(s, { t: 'raise', to: Math.max(L.minTo, Math.min(L.maxTo, Math.round(P * f))) }); if (!s.done) { T[f][0]++; if (decide(s, i => pl[i], 100).t !== 'fold') T[f][1]++; } break; } act(s, decide(s, i => pl[i], 60)); } }
  const a = T[.33][1] / T[.33][0], b = T[.75][1] / T[.75][0]; assert.ok(T[.33][0] > 100); assert.ok(a > .55 && a < .82, '1/3 ' + a); assert.ok(b > .38 && b < .65 && b < a, '3/4 ' + b);
});
test('Kiki（超緊新手）怕下注，大注比小注更怕', () => {
  const r = seed(13); setRng(r); const go = (v, f) => { let n = 0, c = 0; for (let h = 0; h < 700; h++) { const pl = [V('tag', 'hard'), v], s = deal(pl, 0, r); act(s, { t: 'raise', to: 250 }); if (decide(s, i => pl[i], 60).t !== 'call') continue; act(s, { t: 'call' }); act(s, { t: 'check' }); const L = legal(s); act(s, { t: 'raise', to: Math.max(L.minTo, Math.round(500 * f)) }); n++; c += decide(s, i => pl[i], 60).t === 'fold'; } return c / n; };
  const k = go(V('nit', 'easy'), .4), K2 = go(V('nit', 'easy'), 1), x = go(V('station', 'easy'), 1); assert.ok(K2 > k + .05, k + ' ' + K2); assert.ok(K2 > .5 && x < .45, K2 + ' ' + x);
});
test('多次不足額全下累加滿一次加注，就重新開放', () => {
  const s = newHand({ stacks: [10000, 700, 1000, 10000], button: 3, holes: ['Ah Ad', 'Kh Kd', 'Qh Qd', '2c 7d'].map(parse), board: parse('3s 4s 9h Jc 8d') }); // 0 小盲、1 大盲、2 先行動、3 莊家
  act(s, F); act(s, { t: 'raise', to: 500 }); act(s, C); act(s, { t: 'raise', to: 700 }); assert.equal(s.toAct, 3); assert.equal(legal(s).canRaise, false, '只多 200，不足 400');
  const t = newHand({ stacks: [600, 700, 10000, 10000], button: 3, holes: ['Ah Ad', 'Kh Kd', 'Qh Qd', '2c 7d'].map(parse), board: parse('3s 4s 9h Jc 8d') }); act(t, { t: 'raise', to: 400 }); act(t, C); act(t, { t: 'raise', to: 600 }); act(t, { t: 'raise', to: 700 }); assert.equal(t.toAct, 2); assert.equal(legal(t).canRaise, true, '累計多了 300，滿一次最小加注'); assert.equal(legal(t).minTo, 1000);
});
test('potInfo 與 maxWin', () => { const s = newHand({ stacks: [800, 10000, 10000], button: 2, holes: ['Ah Ad', 'Kh Kd', 'Qh Qd'].map(parse), board: parse('3s 4s 9h Jc 8d') }); act(s, { t: 'raise', to: 3000 }); const p = potInfo(s); assert.deepEqual([p.win, p.total, p.limited], [800 + 100 + 50, 3150, true]); assert.match(p.text, /你最多能贏 9\.5BB/); });
test('特訓：弱點題混入反向題、答案分布平均、低難度也有該過牌的題、outs 寫出是哪些牌', () => {
  const r = seed(21), D = (k, o, n) => { const c = {}; for (let i = 0; i < n; i++) { const b = next(k, { level: 1 + i % 5, random: r, ...o }).best; c[b] = (c[b] || 0) + 1; } return c; };
  let c = D('preflop', { filter: { spot: ['open'], want: 'fold' } }, 200); assert.ok(c.fold > 110 && c.fold < 155, JSON.stringify(c)); c = D('spot', { filter: { spot: ['rivercatch'], want: 'fold' } }, 100); assert.ok(c.fold > 45 && c.fold < 82, JSON.stringify(c));
  c = D('spot', { level: 1, filter: { spot: ['cbet'] } }, 80); assert.ok(c.check > 15, JSON.stringify(c)); assert.ok(c.check < 60);
  const pos = [0, 0, 0, 0], yes = [0, 0]; for (let i = 0; i < 1000; i++) { const q = next('odds', { level: 1 + i % 5, random: r }), k = q.options.findIndex(o => o.id === q.best); if (q.options.length === 4) pos[k]++; else yes[k]++; if (q.title === '數 outs') { assert.match(q.explain, /張/); assert.match(q.explain, new RegExp(`一共 ${outsOf(q.hero, q.board).length} 張`)); } }
  const n = pos.reduce((a, b) => a + b); assert.ok(pos.every(x => x / n > .12 && x / n < .4), pos + ''); assert.ok(Math.min(...yes) / (yes[0] + yes[1]) > .35, yes + '');
});
