import { shuffled } from './cards.js';
import { newHand, act } from './engine.js';
import { decide } from './bot.js';
// stacks 省略時每人 100BB；要跨手保留籌碼就傳上一手的 s.P.map(p => p.stack)
export function deal(players, button, random, stacks) {
  const d = shuffled(random), holes = players.map(() => [d.pop(), d.pop()]), board = d.slice(0, 5);
  return newHand({ stacks: stacks ? stacks.map(Math.round) : players.map(() => 10000), button, holes, board });
}
export const secure = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 2 ** 32; };
export const record = (s, players, extra = {}) => ({ players, button: s.button, start: s.start, holes: s.holes, board: s.board, actions: s.actions, net: s.net[0], ...extra });
export const finishByBots = (s, players, model) => { while (!s.done) act(s, decide(s, i => players[i], 120, model)); return s; };
