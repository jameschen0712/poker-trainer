// 產生短碼推棄專用的起手牌順序：自算單挑 10BB「全下／棄牌」均衡，依全下的長期輸贏排序，寫進 js/order.js
import { evaluate, RANKS } from '../js/cards.js'; import { ORDER } from '../js/order.js'; import { readFileSync, writeFileSync } from 'fs';
const N = 169, K = ORDER, W = K.map(k => k.length === 2 ? 6 : k[2] === 's' ? 4 : 12), T = +process.argv[2] || 4000, S = 10;
const cmb = k => { const a = RANKS.indexOf(k[0]), b = RANKS.indexOf(k[1]), o = []; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { if (a === b ? i >= j : (k[2] === 's') !== (i === j)) continue; o.push([a * 4 + i, b * 4 + j]); } return o; }, CB = K.map(cmb);
const eq = Array.from({ length: N }, () => new Float64Array(N)), wt = Array.from({ length: N }, () => new Float64Array(N)), u = new Uint8Array(52), A = new Array(7), B = new Array(7);
for (let i = 0; i < N; i++) for (let j = i; j < N; j++) {
  const ps = []; for (const x of CB[i]) for (const y of CB[j]) if (!x.includes(y[0]) && !x.includes(y[1])) ps.push([x, y]); let s = 0;
  for (let t = 0; t < T; t++) { const [x, y] = ps[Math.random() * ps.length | 0]; u.fill(0); u[x[0]] = u[x[1]] = u[y[0]] = u[y[1]] = 1; for (let k = 0; k < 5; k++) { let c; do c = Math.random() * 52 | 0; while (u[c]); u[c] = 1; A[k] = B[k] = c; } A[5] = x[0]; A[6] = x[1]; B[5] = y[0]; B[6] = y[1]; const p = evaluate(A), q = evaluate(B); s += p > q ? 1 : p === q ? .5 : 0; }
  eq[i][j] = s / T; eq[j][i] = 1 - s / T; wt[i][j] = wt[j][i] = ps.length;
}
const push = new Float64Array(N).fill(1), call = new Float64Array(N).fill(.4); let ev;
for (let it = 1; it <= 1500; it++) {
  const c2 = Array.from(call, (_, j) => { let w = 0, e = 0; for (let i = 0; i < N; i++) { const z = wt[i][j] * push[i]; w += z; e += z * eq[j][i]; } return e / w * 2 * S - S > -1 ? 1 : 0; });
  ev = Array.from(push, (_, i) => { let w = 0, e = 0; for (let j = 0; j < N; j++) { w += wt[i][j]; e += wt[i][j] * (call[j] * (eq[i][j] * 2 * S - S) + (1 - call[j])); } return e / w + .5; });
  const l = 2 / (it + 2); for (let i = 0; i < N; i++) { push[i] += l * ((ev[i] > 0 ? 1 : 0) - push[i]); call[i] += l * (c2[i] - call[i]); }
}
const tot = v => v.reduce((a, x, i) => a + x * W[i], 0) / 1326, o = K.map((k, i) => [k, ev[i]]).sort((a, b) => b[1] - a[1]); console.log('全下', tot(push).toFixed(3), '跟注', tot(call).toFixed(3)); let c = 0; console.log(o.map(([k, v]) => k + '(' + ((c += W[K.indexOf(k)]) / 13.26).toFixed(0) + ',' + v.toFixed(2) + ')').join(' '));
const f = new URL('../js/order.js', import.meta.url), old = readFileSync(f, 'utf8').replace(/\/\/ 由 tools\/push[\s\S]*$/, ''); writeFileSync(f, old + '// 由 tools/push.mjs 產生：短碼全下的順序\nexport const PUSH_ORDER = `' + o.map(x => x[0]).join(' ') + "`.split(' ');\n");
