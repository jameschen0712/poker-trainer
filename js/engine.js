// 無限注德州撲克規則。籌碼一律整數，100 = 1BB。不依賴瀏覽器，之後伺服器可直接沿用。
import { evaluate } from './cards.js';
export const BB = 100, SB = 50;
export const POS6 = ['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO'];
// 人數少時拿掉前面的位置：5 人沒有 UTG、4 人只剩 CO；單挑的莊家同時是小盲
const POSN = { 2: ['BTN', 'BB'], 3: ['BTN', 'SB', 'BB'], 4: ['BTN', 'SB', 'BB', 'CO'], 5: ['BTN', 'SB', 'BB', 'HJ', 'CO'], 6: POS6 };
export const posOf = (s, i) => POSN[s.n][(i - s.button + s.n) % s.n];
export const POSNAME = { BTN: '莊家位', SB: '小盲', BB: '大盲', UTG: 'UTG（第一個行動）', HJ: 'HJ（中間位）', CO: 'CO（莊家前一位）' };

export function newHand({ stacks, button, holes, board }) {
  const n = stacks.length;
  if (n < 2 || n > 6 || stacks.some(x => !(x > 0 && Number.isInteger(x)))) throw new Error('bad stacks');
  const s = {
    n, button, holes, board, street: 0, curBet: BB, minRaise: BB, toAct: -1, done: false, actions: [],
    start: stacks.slice(), lastAggr: -1, net: null, won: null, showdown: false,
    P: stacks.map(x => ({ stack: x, bet: 0, total: 0, folded: false, allin: false, acted: false, seen: 0 })),
  };
  const sb = n === 2 ? button : (button + 1) % n, bb = (sb + 1) % n;
  put(s, sb, SB); put(s, bb, BB); // 大盲不足額時 curBet 仍是一個大盲
  s.toAct = nextNeed(s, bb);
  if (s.toAct < 0 || onlyIdle(s)) endStreet(s);
  return s;
}
function put(s, i, amt) {
  const p = s.P[i], a = Math.min(amt, p.stack);
  p.stack -= a; p.bet += a; p.total += a; if (!p.stack) p.allin = true;
}
export const potOf = s => s.P.reduce((t, p) => t + p.total, 0);
// 第 i 位最多能贏到的底池（扣掉他跟不起、會退回給別人的部分），算賠率用這個
export function effPot(s, i = s.toAct) {
  const cap = s.P[i].total + legal(s, i).toCall;
  return s.P.reduce((t, p) => t + Math.min(p.total, cap), 0);
}
// 給畫面說明用：短碼時「最多能贏多少」。limited 表示底池裡有一部分和你無關
export function potInfo(s, i = s.toAct) {
  const win = effPot(s, i), total = potOf(s), v = x => { x = Math.round(x / 10) / 10; return Number.isInteger(x) ? '' + x : x.toFixed(1); };
  return { win, total, limited: win < total, text: win < total ? `你最多能贏 ${v(win)}BB（底池另外 ${v(total - win)}BB 超過你的籌碼，和你無關）` : `底池 ${v(total)}BB` };
}
export const boardOf = s => s.board.slice(0, [0, 3, 4, 5][s.street]);
export const alive = s => s.P.map((p, i) => i).filter(i => !s.P[i].folded);
const needs = (s, p) => !p.folded && !p.allin && (!p.acted || p.bet < s.curBet);
function nextNeed(s, from) {
  for (let k = 1; k <= s.n; k++) { const i = (from + k) % s.n; if (needs(s, s.P[i])) return i; }
  return -1;
}
// 沒全下的對手都不在了，就只需要補到「對手實際放進來的」最高額
const target = (s, i) => {
  let top = 0;
  for (let j = 0; j < s.n; j++) { const q = s.P[j]; if (j === i || q.folded) continue; if (!q.allin) return s.curBet; top = Math.max(top, q.bet); }
  return Math.min(s.curBet, top);
};
// maxTo 是有效籌碼：超過所有對手跟得起的部分沒有意義，不讓它進底池
export function legal(s, i = s.toAct) {
  const p = s.P[i], toCall = Math.max(0, Math.min(target(s, i) - p.bet, p.stack));
  let deep = 0; s.P.forEach((q, j) => { if (j !== i && !q.folded && !q.allin) deep = Math.max(deep, q.bet + q.stack); });
  const maxTo = Math.min(p.bet + p.stack, deep || Infinity), open = !p.acted || s.curBet - p.seen >= s.minRaise; // 幾次不足額全下加起來滿一次加注，也重新開放
  const canRaise = open && deep > s.curBet && maxTo > s.curBet;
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
    let to = Math.round(a.to); if (to > L.maxTo && to <= p.bet + p.stack) to = L.maxTo; // 超出有效籌碼就視為下到有效額
    if (!(to >= L.minTo && to <= L.maxTo)) throw new Error('bad raise size ' + a.to);
    const size = to - s.curBet;
    put(s, i, to - p.bet);
    // 不足額的全下不重新開放已行動者加注
    if (size >= s.minRaise) { s.minRaise = size; s.P.forEach((q, j) => { if (j !== i) q.acted = false; }); }
    s.curBet = to; s.lastAggr = i; rec.to = to;
  } else throw new Error('bad action');
  p.seen = s.curBet; rec.allin = p.allin || (a.t === 'raise' && rec.to === L.maxTo); // 逼對手全下也算全下
  p.acted = true; s.actions.push(rec);
  if (alive(s).length === 1) return finish(s);
  s.toAct = nextNeed(s, i);
  if (s.toAct < 0 || onlyIdle(s)) endStreet(s);
  return s;
}
// 只剩一個人還有籌碼，而且他不用補錢 → 直接開牌
function onlyIdle(s) {
  const can = s.P.map((p, i) => i).filter(i => !s.P[i].folded && !s.P[i].allin);
  return can.length === 1 && s.P[can[0]].bet >= target(s, can[0]);
}
function endStreet(s) {
  for (const p of s.P) { p.bet = 0; p.acted = false; p.seen = 0; }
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
  // 沒人跟到的部分是退回，不算贏：畫面上的贏家請看 won - back
  const top = s.P.map(p => p.total).sort((a, b) => b - a);
  s.back = s.P.map(p => p.total === top[0] && !p.folded ? top[0] - top[1] : 0);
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
