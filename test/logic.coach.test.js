import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { setRng, evaluate, catOf } from '../js/cards.js'; import { act } from '../js/engine.js'; import { deal, record } from '../js/table.js'; import { decide } from '../js/bot.js'; import { reviewHand } from '../js/review.js';
import { MODEL0 } from '../js/range.js'; import { heroModel, score, weakness, examples, decisions } from '../js/coach.js'; import { next, outsOf, equityVs, MAX_LEVEL } from '../js/drills.js';
const seed = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const old = JSON.parse(readFileSync(new URL('./old-hands.json', import.meta.url)));
const play = (N, me, n = 6) => { const r = seed(N + n), pl = [me, ...Array(n - 1).fill({ style: 'tag', level: 'mid' })]; setRng(r); const out = []; for (let h = 0; h < N; h++) { const s = deal(pl, h % n, r); while (!s.done) act(s, decide(s, i => pl[i], 100)); const x = record(s, pl, { id: 'h' + h, t: h }); x.rev = reviewHand(x, 0, 150); out.push(x); } setRng(); return out; };
test('score', () => { assert.equal(score([]), 100); assert.equal(score([{ g: 'good' }, { g: 'bad' }]), 50); assert.equal(score([{ g: 'ok' }, { g: 'minor' }]), 65); });
test('heroModel：沒資料就是預設值，少量資料不會走極端', () => {
  const m = heroModel([]); for (const k of Object.keys(MODEL0)) assert.equal(m[k], MODEL0[k], k);
  const few = heroModel(play(6, { style: 'station', level: 'easy' })); assert.ok(few.vpip < 2 && Math.abs(few.foldToBet - MODEL0.foldToBet) < .25);
  const st = heroModel(play(250, { style: 'station', level: 'easy' })), nit = heroModel(play(250, { style: 'nit', level: 'mid' })); assert.ok(st.vpip > nit.vpip * 1.6); assert.ok(st.foldToBet < nit.foldToBet); assert.ok(st.aggr < .45);
});
test('heroModel 的詐唬率只用攤過牌的手：改掉沒攤牌的底牌，結果不變', () => {
  const hs = play(200, { style: 'lag', level: 'easy' }), sd = h => { const f = new Set(h.actions.filter(a => a.t === 'fold').map(a => a.i)); return !f.has(0) && f.size < 5; };
  assert.deepEqual(heroModel(hs), heroModel(hs.map(h => sd(h) ? h : { ...h, holes: h.holes.map((x, i) => i ? x : [0, 1]) })));
});
test('weakness：欄位、總和與漏洞方向正確', () => {
  const hs = play(320, { style: 'station', level: 'easy' }), w = weakness(hs.slice().reverse()), all = hs.reduce((t, h) => t + h.rev.length, 0), errs = hs.reduce((t, h) => t + h.rev.filter(r => r.g === 'minor' || r.g === 'bad').length, 0);
  assert.equal(w.n, 320); for (const L of [w.byPos, w.byStreet]) { assert.equal(L.reduce((t, x) => t + x.n, 0), all); assert.equal(L.reduce((t, x) => t + x.err, 0), errs); }
  assert.ok(w.leaks.length >= 2); assert.ok(w.leaks.slice(0, 4).some(l => ['defend-loose', 'open-loose', 'call-loose', 'river-call', 'limp', '3bet-loose'].includes(l.id)), JSON.stringify(w.leaks.map(l => l.id)));
  for (const l of w.leaks) { assert.ok(l.title && l.detail && l.count > 0 && l.rate > 0 && l.rate <= 1 && l.drill.kind); const e = examples(hs, l); assert.ok(e.length && e.every(h => h.id)); const q = next(l.drill.kind, { level: 2, filter: l.drill.filter, random: seed(1) }); assert.equal(q.kind, l.drill.kind); }
  assert.equal(w.trend[0].from, 1); assert.equal(w.trend.at(-1).to, 320); w.trend.forEach((t, i) => i && assert.equal(t.from, w.trend[i - 1].to + 1));
  for (const k of ['vpip', 'pfr', 'threeBet', 'cbet', 'foldToBet']) assert.ok(w.style[k] >= 0 && w.style[k] <= 1, k); assert.ok(w.style.vpip > .4); assert.ok(w.style.label && w.style.desc); JSON.stringify(w);
});
test('weakness：空資料、舊紀錄、單挑都不會壞', () => { const e = weakness([]); assert.equal(e.n, 0); assert.deepEqual(e.leaks, []); const o = weakness(old); assert.equal(o.n, 40); assert.ok(!/NaN/.test(JSON.stringify(o))); const h = weakness(play(60, { style: 'tag', level: 'easy' }, 2)); assert.ok(h.byPos.every(p => p.key.startsWith('HU_'))); assert.ok(decisions(old[0]).length > 0); });

const base = q => {
  assert.ok(q.id && q.title && q.prompt && q.explain); assert.equal(q.hero.length, 2); assert.ok([0, 3, 4, 5].includes(q.board.length));
  const cs = [...q.hero, ...q.board, ...(q.villain || [])]; assert.ok(cs.every(c => Number.isInteger(c) && c >= 0 && c < 52)); assert.equal(new Set(cs).size, cs.length);
  const ids = q.options.map(o => o.id); assert.ok(ids.length >= 2 && ids.length <= 4); assert.equal(new Set(ids).size, ids.length); assert.equal(new Set(q.options.map(o => o.label)).size, ids.length);
  assert.ok(q.answer.length && q.answer.every(a => ids.includes(a))); assert.ok(q.answer.length < ids.length); assert.ok(q.answer.includes(q.best)); assert.ok(q.pot >= 0 && q.toCall >= 0); assert.ok(q.seconds >= 5 && q.seconds <= 60);
  assert.ok(!/很好|漂亮|沒錯|打得好|跟得|棄得|剛好。/.test(q.explain), q.explain);
  assert.ok(!/NaN|undefined|Infinity|null/.test(q.prompt + q.explain + q.options.map(o => o.label))); assert.ok(q.explain.length <= 140, q.explain.length + q.explain); assert.deepEqual(JSON.parse(JSON.stringify(q)), Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined)));
};
const N = 2000;
for (const kind of ['preflop', 'spot']) test(`${kind} 題 ${N} 題`, () => {
  const r = seed(kind.length), best = {}, uniq = new Set(); for (let i = 0; i < N; i++) { const q = next(kind, { level: 1 + i % MAX_LEVEL, random: r }); base(q); uniq.add(q.id); best[q.best] = (best[q.best] || 0) + 1; assert.ok(q.pot > 0); assert.equal(q.board.length === 0, kind === 'preflop'); if (q.toCall) assert.ok(q.options.some(o => o.id === 'fold')); }
  assert.ok(uniq.size > N * .93, 'uniq ' + uniq.size); assert.ok(Math.max(...Object.values(best)) < N * .66, JSON.stringify(best)); console.log(kind, JSON.stringify(best), '不重複', uniq.size);
});
test(`odds 題 ${N} 題，獨立重算`, () => {
  const r = seed(99), T = {}, near = (a, b) => assert.ok(Math.abs(a - b) <= .5001, `${a} ${b}`);
  for (let i = 0; i < N; i++) {
    const q = next('odds', { level: 1 + i % 5, random: r }), v = +q.best.slice(1), bet = q.toCall, before = q.pot - bet; base(q); T[q.title] = (T[q.title] || 0) + 1; assert.equal(q.answer.length, 1); if (q.best[0] === 'n') assert.equal(q.options.length, 4);
    // 用暴力法重算：逐張試、逐組合試，不用題庫自己的公式
    const seen = new Set([...q.hero, ...q.board]), rest = [...Array(52).keys()].filter(c => !seen.has(c)), good = c => { const k = catOf(evaluate([...q.hero, ...q.board, c])); return k === 4 || k === 5 || k === 8; }, outs = q.board.length < 5 ? rest.filter(good) : [];
    const two = () => { let a = 0, n = 0; for (let x = 0; x < rest.length; x++) for (let y = x + 1; y < rest.length; y++) { n++; if (outs.includes(rest[x]) || outs.includes(rest[y])) a++; } return a / n; };
    if (q.title === '數 outs') assert.equal(v, q.board.length === 3 ? outs.length : outsOf(q.hero, q.board).length);
    else if (q.title === '底池賠率') near(v, 100 * bet / (before + 2 * bet));
    else if (q.title === '下一張中牌機率') near(v, 100 * outsOf(q.hero, q.board).length / rest.length);
    else if (q.title === '兩張內中牌機率') near(v, 100 * two());
    else if (q.title === '詐唬要多常成功') { const b = +q.prompt.match(/下注 ([\d.]+)BB/)[1] * 100; near(v, 100 * b / (q.pot + b)); }
    else if (q.title === '勝率估計') { let w = 0, n = 0; const d = rest.filter(c => !q.villain.includes(c)), go = b => { const a = evaluate([...q.hero, ...b]), z = evaluate([...q.villain, ...b]); w += a > z ? 1 : a === z ? .5 : 0; n++; }; if (q.board.length === 4) d.forEach(c => go([...q.board, c])); else for (let x = 0; x < d.length; x++) for (let y = 0; y < x; y++) go([...q.board, d[x], d[y]]); near(v, 100 * w / n); near(100 * equityVs(q.hero, q.villain, q.board), 100 * w / n); }
    else if (q.title === '跟，還是棄？') { const p = q.board.length === 4 ? outsOf(q.hero, q.board).length / 46 : two(); assert.equal(q.best, p * (before + 2 * bet) > bet ? 'call' : 'fold'); }
    else assert.fail(q.title);
  }
  assert.equal(Object.keys(T).length, 7, JSON.stringify(T)); console.log('odds', JSON.stringify(T));
});
test('同一個亂數種子出同一題；leaks 會提高弱點題比例；不影響外面的亂數', () => {
  assert.deepEqual(next('spot', { level: 3, random: seed(5) }), next('spot', { level: 3, random: seed(5) }));
  const r = seed(6), count = leaks => { let k = 0; for (let i = 0; i < 300; i++) k += next('preflop', { level: 4, leaks, random: r }).title === '被再加注'; return k; }, a = count([]), b = count([{ id: '3bet-loose', drill: { kind: 'preflop', filter: { spot: ['vs3bet'], want: 'fold' } } }]); assert.ok(b > a * 1.8, a + ' ' + b); assert.ok(count(['3bet-loose']) > a * 1.8);
});
