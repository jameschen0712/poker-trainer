// 效能：桌機量到約手機的 1/4。目標 decide 平均 < 6ms、reviewHand < 37ms、drills.next < 50ms
import { deal, record } from '../js/table.js'; import { act } from '../js/engine.js'; import { decide } from '../js/bot.js'; import { reviewHand, compare } from '../js/review.js';
const st = ['tag', 'lag', 'station', 'nit'], H = []; const stat = {}; const T = (k, f) => { const t = performance.now(), r = f(), d = performance.now() - t, x = stat[k] ||= []; x.push(d); return r; };
for (let h = 0; h < 600; h++) { const n = h % 3 ? 6 : 2, pl = Array.from({ length: n }, (_, i) => ({ style: st[(h + i) % 4], level: 'hard' })), s = deal(pl, h % n); while (!s.done) act(s, T(s.street ? '翻牌後 decide' : '翻牌前 decide', () => decide(s, i => pl[i]))); H.push(record(s, pl)); }
for (const h of H) T('reviewHand', () => reviewHand(h));
const D = await import('../js/drills.js').catch(() => null); if (D) for (let i = 0; i < 150; i++) for (const k of ['preflop', 'spot', 'odds']) T('drills ' + k, () => D.next(k, { level: 1 + i % 5 }));
for (const [k, v] of Object.entries(stat)) { v.sort((a, b) => a - b); console.log(k.padEnd(14), '平均', (v.reduce((a, b) => a + b) / v.length).toFixed(2), 'ms  95%', v[v.length * .95 | 0].toFixed(2), ' 最大', v.at(-1).toFixed(1)); }
const h = H.find(h => h.actions.some(a => a.i === 0 && a.street === 1 && !a.toCall)), k = h.actions.findIndex(a => a.i === 0 && a.street === 1); let t = performance.now(); await compare(h, k, [{ t: 'check' }], { trials: 200 }); console.log('compare 每種打法 200 次', (performance.now() - t).toFixed(0), 'ms');
