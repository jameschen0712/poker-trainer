// 大量模擬：風格統計、難度差距、檢討誤判率、範圍估計校準
import { deal, record } from '../js/table.js'; import { act, boardOf, alive, legal } from '../js/engine.js'; import { decide } from '../js/bot.js';
import { rangesFor, equity } from '../js/range.js'; import { reviewHand } from '../js/review.js'; import { evaluate } from '../js/cards.js';
const N = +process.argv[2] || 3000, T = {}, cal = Array.from({ length: 10 }, () => [0, 0, 0]), rev = {}; const styles = ['tag', 'lag', 'station', 'nit'], lv = ['easy', 'mid', 'hard'];
const t0 = Date.now(); let sd = 0;
for (let h = 0; h < N; h++) {
  const pl = Array.from({ length: 6 }, (_, i) => ({ style: styles[Math.random() * 4 | 0], level: lv[Math.random() * 3 | 0] })), s = deal(pl, h % 6);
  while (!s.done) {
    if (s.street && Math.random() < .3) { const i = s.toAct, b = boardOf(s), rg = rangesFor(s, i, j => pl[j].style), e = equity(s.holes[i], b, rg, 300);
      const one = rg.map(r => { const w = new Float32Array(1326); return { r, w }; }); // 對手真實底牌
      const real = realEq(s, i, b, rg.map(r => s.holes[r.i])); const k = Math.min(9, e * 10 | 0); cal[k][0]++; cal[k][1] += e; cal[k][2] += real; }
    act(s, decide(s, i => pl[i])); }
  if (s.showdown) sd++;
  pl.forEach((p, i) => { for (const key of [p.style + ' ' + p.level, p.style, p.level]) { const x = T[key] ||= { n: 0, net: 0, vpip: 0, pfr: 0 }; x.n++; x.net += s.net[i]; const a = s.actions.filter(a => a.i === i && !a.street); if (a.some(a => a.t === 'call' || a.t === 'raise')) x.vpip++; if (a.some(a => a.t === 'raise')) x.pfr++; } });
  const rh = record(s, pl); const i = h % 6, x = rev[pl[i].style + ' ' + pl[i].level] ||= { h: 0, good: 0, ok: 0, minor: 0, bad: 0, why: {} }; x.h++; for (const r of reviewHand(rh, i, 600)) { x[r.g]++; if (r.g === 'bad' || r.g === 'minor') { const y = r.street + r.a.t + '→' + r.best.t; x.why[y] = (x.why[y] || 0) + 1; } }
}
function realEq(s, i, b, opp) { const used = new Set([...b, ...s.holes[i], ...opp.flat()]), d = Array.from({ length: 52 }, (_, c) => c).filter(c => !used.has(c)); let w = 0; for (let t = 0; t < 60; t++) { const bd = b.slice(), u = new Set(); while (bd.length < 5) { const c = d[Math.random() * d.length | 0]; if (!u.has(c)) { u.add(c); bd.push(c); } } const m = evaluate([...s.holes[i], ...bd]); let tie = 1, l = 0; for (const o of opp) { const v = evaluate([...o, ...bd]); if (v > m) l = 1; else if (v === m) tie++; } if (!l) w += 1 / tie; } return w / 60; }
console.log('時間', Date.now() - t0, 'ms  攤牌', (sd / N * 100).toFixed(0) + '%');
for (const k of Object.keys(T).sort()) { const x = T[k]; console.log(k.padEnd(14), 'VPIP', (x.vpip / x.n * 100).toFixed(0), 'PFR', (x.pfr / x.n * 100).toFixed(0), 'BB/100', (x.net / x.n).toFixed(0)); }
console.log('校準 估計→實際', cal.map(c => c[0] ? `${(c[1] / c[0]).toFixed(2)}→${(c[2] / c[0]).toFixed(2)}(${c[0]})` : '').join(' '));
for (const k of Object.keys(rev).sort()) { const x = rev[k]; console.log(k.padEnd(14), '每百手 小失誤', (x.minor / x.h * 100).toFixed(0), '失誤', (x.bad / x.h * 100).toFixed(0), JSON.stringify(Object.fromEntries(Object.entries(x.why).sort((a, b) => b[1] - a[1]).slice(0, 5)))); }
