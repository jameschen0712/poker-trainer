// 無限注德州撲克規則。籌碼一律整數，100 = 1BB。不依賴瀏覽器，之後伺服器可直接沿用。
import { evaluate } from './cards.js';
export const BB = 100, SB = 50;
export const POS6 = ['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO'];
export const posOf = (s, i) => POS6[(i - s.button + s.n) % s.n];

export function newHand({ stacks, button, holes, board }) {
  const n = stacks.length;
  const s = {
    n, button, holes, board, street: 0, curBet: BB, minRaise: BB, toAct: -1, done: false, actions: [],
    start: stacks.slice(), lastAggr: -1, net: null, won: null, showdown: false,
    P: stacks.map(x => ({ stack: x, bet: 0, total: 0, folded: false, allin: false, acted: false })),
  };
  put(s, (button + 1) % n, SB); put(s, (button + 2) % n, BB);
  s.toAct = nextNeed(s, (button + 2) % n);
  if (s.toAct < 0) endStreet(s);
  return s;
}
function put(s, i, amt) {
  const p = s.P[i], a = Math.min(amt, p.stack);
  p.stack -= a; p.bet += a; p.total += a; if (!p.stack) p.allin = true;
}
export const potOf = s => s.P.reduce((t, p) => t + p.total, 0);
export const boardOf = s => s.board.slice(0, [0, 3, 4, 5][s.street]);
export const alive = s => s.P.map((p, i) => i).filter(i => !s.P[i].folded);
const needs = (s, p) => !p.folded && !p.allin && (!p.acted || p.bet < s.curBet);
function nextNeed(s, from) {
  for (let k = 1; k <= s.n; k++) { const i = (from + k) % s.n; if (needs(s, s.P[i])) return i; }
  return -1;
}
export function legal(s, i = s.toAct) {
  const p = s.P[i], toCall = Math.min(s.curBet - p.bet, p.stack), maxTo = p.bet + p.stack;
  const others = s.P.some((q, j) => j !== i && !q.folded && !q.allin);
  const canRaise = !p.acted && maxTo > s.curBet && others;
  return { toCall, canCheck: toCall === 0, canRaise, minTo: Math.min(s.curBet + s.minRaise, maxTo), maxTo };
}
export function act(s, a) {
  if (s.done) throw new Error('hand over');
  const i = s.toAct, p = s.P[i], L = legal(s);
  const rec = { i, street: s.street, t: a.t, to: 0, pot: potOf(s), toCall: L.toCall, curBet: s.curBet };
  if (a.t === 'fold') p.folded = true;
  else if (a.t === 'check') { if (!L.canCheck) throw new Error('cannot check'); }
  else if (a.t === 'call') { if (!L.toCall) throw new Error('nothing to call'); put(s, i, L.toCall); }
  else if (a.t === 'raise') {
    if (!L.canRaise) throw new Error('cannot raise');
    const to = Math.round(a.to);
    if (!(to >= L.minTo && to <= L.maxTo)) throw new Error('bad raise size ' + a.to);
    const size = to - s.curBet;
    put(s, i, to - p.bet);
    // 不足額的全下不重新開放已行動者加注
    if (size >= s.minRaise) { s.minRaise = size; s.P.forEach((q, j) => { if (j !== i) q.acted = false; }); }
    s.curBet = to; s.lastAggr = i; rec.to = to;
  } else throw new Error('bad action');
  rec.allin = p.allin; p.acted = true; s.actions.push(rec);
  if (alive(s).length === 1) return finish(s);
  s.toAct = nextNeed(s, i);
  if (s.toAct < 0 || onlyIdle(s)) endStreet(s);
  return s;
}
// 只剩一個人還有籌碼，而且他不用補錢 → 直接開牌
function onlyIdle(s) {
  const can = s.P.filter(p => !p.folded && !p.allin);
  return can.length === 1 && can[0].bet >= s.curBet;
}
function endStreet(s) {
  for (const p of s.P) { p.bet = 0; p.acted = false; }
  s.curBet = 0; s.minRaise = BB;
  if (s.P.filter(p => !p.folded && !p.allin).length <= 1) { s.street = 3; s.runout = true; return finish(s); }
  if (s.street === 3) return finish(s);
  s.street++; s.toAct = nextNeed(s, s.button);
}
function finish(s) {
  s.done = true; s.toAct = -1;
  const live = alive(s), won = new Array(s.n).fill(0);
  s.showdown = live.length > 1;
  const val = s.P.map((p, i) => p.folded ? -1 : s.showdown ? evaluate([...s.holes[i], ...s.board]) : 0);
  const levels = [...new Set(live.map(i => s.P[i].total))].sort((a, b) => a - b);
  let prev = 0;
  levels.forEach((lv, k) => {
    const cap = k === levels.length - 1 ? Infinity : lv;
    const pot = s.P.reduce((t, p) => t + Math.max(0, Math.min(p.total, cap) - prev), 0);
    const el = live.filter(i => s.P[i].total >= lv), best = Math.max(...el.map(i => val[i]));
    const w = el.filter(i => val[i] === best).sort((a, b) => (a - s.button - 1 + s.n) % s.n - (b - s.button - 1 + s.n) % s.n);
    const share = Math.floor(pot / w.length); let odd = pot - share * w.length;
    for (const i of w) won[i] += share + (odd-- > 0 ? 1 : 0);
    prev = lv;
  });
  s.won = won; s.net = won.map((w, i) => w - s.P[i].total);
  s.P.forEach((p, i) => { p.stack += won[i]; });
  return s;
}
export const clone = s => ({ ...s, P: s.P.map(p => ({ ...p })), actions: s.actions.slice(), holes: s.holes, board: s.board });
// 由紀錄重建到第 k 個動作之前
export function rebuild(h, k = h.actions.length) {
  const s = newHand({ stacks: h.start, button: h.button, holes: h.holes, board: h.board });
  for (let j = 0; j < k; j++) act(s, h.actions[j]);
  return s;
}
