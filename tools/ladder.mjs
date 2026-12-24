// 難度階梯：同風格 6 人桌，三個較強對三個較弱；同一副牌換邊再打一次以降低運氣
// 用法 node tools/ladder.mjs [每組副數] [人數] [起始BB]
import { deal } from '../js/table.js'; import { act } from '../js/engine.js'; import { decide } from '../js/bot.js';
export function match(A, B, N, { n = 6, stack = 100, rand = Math.random } = {}) {
  let sum = 0, sq = 0;
  for (let h = 0; h < N; h++) {
    const d = Array.from({ length: 52 }, rand); let tot = 0;
    for (const flip of [0, 1]) {
      let k = 0; const pl = Array.from({ length: n }, (_, i) => (i + flip) % 2 ? B : A), s = deal(pl, h % n, () => d[k++], pl.map(() => stack * 100));
      while (!s.done) act(s, decide(s, i => pl[i]));
      pl.forEach((p, i) => { if (p === A) tot += s.net[i]; });
    }
    const v = tot / n; sum += v; sq += v * v; // 每位 A 玩家平均每手輸贏（籌碼）＝ BB/100
  }
  const m = sum / N; return { m, err: 1.96 * Math.sqrt((sq / N - m * m) / N) };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const N = +process.argv[2] || 6000, n = +process.argv[3] || 6, stack = +process.argv[4] || 100;
  for (const style of ['tag', 'lag', 'station', 'nit']) for (const [a, b] of [['hard', 'mid'], ['mid', 'easy']]) {
    const t = Date.now(), r = match({ style, level: a }, { style, level: b }, N, { n, stack });
    console.log(style.padEnd(8), a, '對', b, `每百手 ${r.m.toFixed(1)}BB ±${r.err.toFixed(1)}（95%）`, Date.now() - t, 'ms');
  }
}
