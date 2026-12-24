import { shuffled } from './cards.js';
import { newHand, act } from './engine.js';
import { decide } from './bot.js';
export function deal(players, button, random) {
  const d = shuffled(random), holes = players.map(() => [d.pop(), d.pop()]), board = d.slice(0, 5);
  return newHand({ stacks: players.map(() => 10000), button, holes, board });
}
export const secure = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 2 ** 32; };
export const record = (s, players, extra = {}) => ({ players, button: s.button, start: s.start, holes: s.holes, board: s.board, actions: s.actions, net: s.net[0], ...extra });
export const finishByBots = (s, players) => { while (!s.done) act(s, decide(s, i => players[i], 120)); return s; };
