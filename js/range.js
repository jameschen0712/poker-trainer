// 起手牌百分位、對手範圍估計、勝率模擬
import { evaluate, rnd, STR, RANKS } from './cards.js';
import { ORDER } from './order.js';
import { posOf } from './engine.js';

export const CA = new Uint8Array(1326), CB = new Uint8Array(1326), PCT = new Float32Array(1326);
const IDX = new Int16Array(52 * 52);
export const handKey = (a, b) => {
  const x = Math.max(a >> 2, b >> 2), y = Math.min(a >> 2, b >> 2);
  return RANKS[x] + RANKS[y] + (x === y ? '' : (a & 3) === (b & 3) ? 's' : 'o');
};
const pctMap = {};
{ let c = 0; for (const k of ORDER) { const w = k.length === 2 ? 6 : k[2] === 's' ? 4 : 12; pctMap[k] = (c + w / 2) / 1326; c += w; } }
{ let k = 0; for (let a = 0; a < 51; a++) for (let b = a + 1; b < 52; b++) { CA[k] = a; CB[k] = b; PCT[k] = pctMap[handKey(a, b)]; IDX[a * 52 + b] = IDX[b * 52 + a] = k++; } }
export const pctOf = h => pctMap[handKey(h[0], h[1])];
const sig = x => x > 8 ? 1 : x < -8 ? 0 : 1 / (1 + Math.exp(-x));

export const STYLES = {
  tag: { name: '緊兇', desc: '挑牌嚴、敢下注', lo: .95, call: 1, r3: 1, bluff: .30, val: .85, adj: 0, raise: .55 },
  lag: { name: '鬆兇', desc: '玩很多手、常詐唬', lo: 1.4, call: 1.25, r3: 1.6, bluff: .48, val: .92, adj: -.02, raise: .7 },
  station: { name: '跟注站', desc: '什麼都跟、很少加注', lo: .45, call: 1.9, r3: .3, bluff: .06, val: .5, adj: -.10, raise: .2 },
  nit: { name: '超緊', desc: '只玩好牌、怕大注', lo: .6, call: .6, r3: .5, bluff: .10, val: .72, adj: .06, raise: .35 },
};
const OPEN = { UTG: .17, HJ: .21, CO: .28, BTN: .44, SB: .40, BB: .40 };
const DEFBB = { UTG: .28, HJ: .31, CO: .38, BTN: .50, SB: .60, BB: .60 };
const DEFSB = { UTG: .11, HJ: .13, CO: .16, BTN: .20, SB: .20, BB: .20 };

// 翻牌前情境：前 r 比例該加注、前 c 比例可跟注（基準為 6 人桌 100BB 的簡化打法）
export function preflopSpot(s, i, acts, toCall, curBet, stackLeft) {
  const pos = posOf(s, i); let raises = 0, limpers = 0, opener = -1, prev = 100;
  let iRaised = false, last = 100;
  for (const a of acts) {
    if (a.street) break;
    if (a.t === 'raise') { raises++; if (raises === 1) opener = a.i; prev = last; last = a.to; if (a.i === i) iRaised = true; }
    else if (a.t === 'call' && !raises) limpers++;
  }
  let r, c, kind; const bb = curBet / 100;
  if (raises === 0) {
    if (pos === 'BB') { r = .16; c = 1; kind = 'bbopt'; }
    else if (limpers) { r = OPEN[pos] * .65; c = OPEN[pos] * (pos === 'SB' ? 1.1 : 1); kind = 'limped'; }
    else { r = OPEN[pos]; c = r; kind = 'open'; }
  } else if (raises === 1) {
    const op = posOf(s, opener);
    c = pos === 'BB' ? DEFBB[op] : pos === 'SB' ? DEFSB[op] : OPEN[op] * .6;
    c *= Math.min(1.15, Math.max(.3, Math.pow(2.5 / bb, .8)));
    r = Math.min(OPEN[op] * .26, c); kind = 'vsopen';
  } else if (raises === 2) {
    c = (iRaised ? OPEN[pos] * .45 : .05) * Math.min(1.1, Math.max(.35, Math.pow(9 / bb, .7)));
    r = Math.min(.032, c); kind = 'vs3bet';
  } else { c = .035; r = .02; kind = 'vs4bet'; }
  const commit = toCall / Math.max(1, stackLeft);
  if (raises && commit >= .4) { c = Math.min(c, raises === 1 ? .08 : raises === 2 ? .055 : .035); r = Math.min(r, c); }
  return { pos, raises, limpers, opener, r, c, kind, iRaised, commit };
}
export function styled(sp, st) {
  let { r, c, kind } = sp;
  if (kind === 'open') { r *= st.lo; c = st === STYLES.station ? .5 : r; }
  else if (kind === 'limped') { r *= st.lo; c = Math.max(r, c * st.call * .9); }
  else if (kind === 'bbopt') { r *= st.r3; }
  else { r *= st.r3; c = Math.max(r, c * st.call); }
  return { ...sp, r, c };
}

// 公牌上每組底牌的強度（對隨機牌的百分位，加上聽牌價值）
const cache = new Map();
export function strengths(board) {
  const key = board.join(); let v = cache.get(key); if (v) return v;
  if (cache.size > 300) cache.clear();
  const n = board.length, eff = new Float32Array(1326).fill(-1), draw = new Float32Array(1326), sc = new Int32Array(1326);
  const used = new Uint8Array(52); const suit = [0, 0, 0, 0]; let bm = 0;
  for (const c of board) { used[c] = 1; suit[c & 3]++; bm |= 1 << (c >> 2); }
  const cs = [0, 0, ...board], list = new Int32Array(1326); let m = 0;
  for (let k = 0; k < 1326; k++) {
    if (used[CA[k]] || used[CB[k]]) { sc[k] = -1; continue; }
    cs[0] = CA[k]; cs[1] = CB[k]; list[m++] = sc[k] = evaluate(cs, n + 2);
  }
  const sorted = list.subarray(0, m).sort();
  const lb = (x, up) => { let l = 0, h = m; while (l < h) { const q = (l + h) >> 1; if (up ? sorted[q] <= x : sorted[q] < x) l = q + 1; else h = q; } return l; };
  const memo = new Map(), per = n === 3 ? .038 : n === 4 ? .021 : 0;
  for (let k = 0; k < 1326; k++) {
    if (sc[k] < 0) continue;
    let p = memo.get(sc[k]); if (p === undefined) { p = (lb(sc[k], 0) + lb(sc[k], 1)) / 2 / m; memo.set(sc[k], p); }
    let d = 0;
    if (per && sc[k] < 4 << 20) {
      const a = CA[k], b = CB[k], mk = bm | 1 << (a >> 2) | 1 << (b >> 2); let outs = 0;
      const fa = suit[a & 3] + 1 + ((a & 3) === (b & 3) ? 1 : 0), fb = suit[b & 3] + 1 + ((a & 3) === (b & 3) ? 1 : 0);
      if (fa === 4 || fb === 4) outs = 9;
      let st = 0; for (let r = 0; r < 13; r++) if (!(mk >> r & 1) && STR[mk | 1 << r] >= 0 && STR[bm | 1 << r] < 0) st += 4;
      outs += outs && st ? st * .75 : st; d = Math.min(.55, outs * per);
    }
    draw[k] = d; eff[k] = p + (1 - p) * d * .8;
  }
  v = { eff, draw }; cache.set(key, v); return v;
}
export const strengthOf = (h, board) => { const v = strengths(board), k = IDX[h[0] * 52 + h[1]]; return { eff: v.eff[k], draw: v.draw[k] }; };

// 依公開動作估計每位對手的範圍；只用 viewer 看得到的資訊
export function rangesFor(s, viewer, styleOf, acts = s.actions, board = null) {
  board = board || s.board.slice(0, [0, 3, 4, 5][s.street]);
  const dead = new Uint8Array(52); for (const c of board) dead[c] = 1; for (const c of s.holes[viewer]) dead[c] = 1;
  const folded = new Set(acts.filter(a => a.t === 'fold').map(a => a.i)), out = [];
  for (let i = 0; i < s.n; i++) {
    if (i === viewer || folded.has(i)) continue;
    const w = new Float32Array(1326), st = STYLES[styleOf(i)] || STYLES.tag;
    for (let k = 0; k < 1326; k++) w[k] = dead[CA[k]] || dead[CB[k]] ? 0 : 1;
    acts.forEach((a, j) => {
      if (a.i !== i) return;
      if (a.street === 0) {
        const sp = styled(preflopSpot(s, i, acts.slice(0, j), a.toCall, a.curBet, s.start[i]), st);
        const wr = .012 + sp.r * .12, wc = .012 + sp.c * .12;
        for (let k = 0; k < 1326; k++) if (w[k]) {
          const pr = sig((sp.r - PCT[k]) / wr), pc = sig((sp.c - PCT[k]) / wc);
          w[k] *= a.t === 'raise' ? pr + .008 : a.t === 'call' ? pc * (1 - .85 * pr) + .008 : 1 - .85 * pr;
        }
      } else {
        const { eff, draw } = strengths(s.board.slice(0, [0, 3, 4, 5][a.street]));
        const frac = a.t === 'raise' ? Math.min(2, (a.to - a.curBet) / Math.max(1, a.pot)) : Math.min(2, a.toCall / Math.max(1, a.pot - a.toCall));
        const tv = (a.toCall ? .86 : .70) + frac * .06, tc = .46 + .2 * frac + st.adj;
        for (let k = 0; k < 1326; k++) if (w[k]) {
          const e = eff[k];
          w[k] *= a.t === 'raise' ? st.val * sig((e - tv) / .05) + st.bluff * (a.toCall ? .25 : .7) * (.35 + draw[k] * 2.5) + .01
            : a.t === 'call' ? sig((e - tc) / .07) * (1 - st.raise * .7 * sig((e - .9) / .03)) + .01
              : 1 - st.val * .75 * sig((e - .72) / .05);
        }
      }
    });
    out.push({ i, w });
  }
  return out;
}
export function sampler(w) {
  const cum = new Float64Array(1326); let t = 0; for (let k = 0; k < 1326; k++) { t += w[k]; cum[k] = t; }
  return () => { const x = rnd() * t; let l = 0, h = 1325; while (l < h) { const q = (l + h) >> 1; if (cum[q] <= x) l = q + 1; else h = q; } return l; };
}
export function equity(hero, board, ranges, iters) {
  const S = ranges.map(r => sampler(r.w)), used = new Uint8Array(52), v = ranges.map(() => [0, 0]);
  const seven = new Array(7), n = board.length; let sum = 0, done = 0;
  for (const c of hero) used[c] = 1; for (const c of board) used[c] = 1;
  for (let j = 0; j < n; j++) seven[2 + j] = board[j];
  for (let it = 0; it < iters; it++) {
    const undo = []; let ok = true;
    for (let j = 0; j < S.length && ok; j++) {
      let tr = 0, k; do k = S[j](); while ((used[CA[k]] || used[CB[k]]) && ++tr < 30);
      if (tr >= 30) { ok = false; break; }
      v[j][0] = CA[k]; v[j][1] = CB[k]; used[CA[k]] = used[CB[k]] = 1; undo.push(CA[k], CB[k]);
    }
    if (ok) {
      for (let j = n; j < 5; j++) { let c; do c = Math.floor(rnd() * 52); while (used[c]); used[c] = 1; undo.push(c); seven[2 + j] = c; }
      seven[0] = hero[0]; seven[1] = hero[1]; const me = evaluate(seven, 7); let tie = 1, lose = false;
      for (const h of v) { seven[0] = h[0]; seven[1] = h[1]; const o = evaluate(seven, 7); if (o > me) { lose = true; break; } if (o === me) tie++; }
      if (!lose) sum += 1 / tie; done++;
    }
    for (const c of undo) used[c] = 0;
  }
  return done ? sum / done : 0;
}
export const uniform = (s, viewer, board) => rangesFor({ ...s, board, street: [0, 0, 0, 1, 2, 3][board.length] }, viewer, () => 'tag', s.actions.filter(a => a.t === 'fold'));
