// 檢查模擬是否偏向某種打法：各位置前面都棄牌時，不同起手牌的平均輸贏
import { parse, shuffled } from '../js/cards.js'; import { newHand, act } from '../js/engine.js'; import { compare } from '../js/review.js';
const lv = process.argv[2] || 'mid', st = process.argv[3] || 'tag';
for (const [pos, btn, folds, hands] of [['BTN', 0, 3, ['7h 2c', 'Qh 7d', 'Kh 8d', 'Jh 7h', '4h 4d', 'Ah Jd']], ['UTG', 3, 0, ['Kh 3d', 'Th 8d', 'Ah 9d', '5h 5d', 'Ah Jd', 'Qh Qd']]]) for (const hh of hands) {
  const me = parse(hh), d = shuffled().filter(c => !me.includes(c)), holes = [me, ...Array.from({ length: 5 }, () => [d.pop(), d.pop()])];
  const players = holes.map(() => ({ style: st, level: lv })), s = newHand({ stacks: Array(6).fill(10000), button: btn, holes, board: d.slice(0, 5) });
  for (let i = 0; i < folds; i++) act(s, { t: 'fold' }); if (s.toAct) throw 1;
  const h = { players, start: s.start, button: btn, holes, board: s.board, actions: s.actions };
  const r = await compare(h, s.actions.length, [{ t: 'call' }, { t: 'raise', to: 250 }], { trials: 2500, budget: 1e9 });
  console.log(pos, hh, '跟大盲', (r[0].ev / 100).toFixed(2), '±' + (r[0].err / 100).toFixed(2), ' 加注', (r[1].ev / 100).toFixed(2), '±' + (r[1].err / 100).toFixed(2));
}
