// 起手牌百分位、對手範圍估計、勝率模擬
import { evaluate, rnd, STR, RANKS } from './cards.js';
import { ORDER, PUSH_ORDER } from './order.js';
import { posOf } from './engine.js';

export const CA = new Uint8Array(1326), CB = new Uint8Array(1326), PCT = new Float32Array(1326);
const IDX = new Int16Array(52 * 52);
export const handKey = (a, b) => {
  const x = Math.max(a >> 2, b >> 2), y = Math.min(a >> 2, b >> 2);
  return RANKS[x] + RANKS[y] + (x === y ? '' : (a & 3) === (b & 3) ? 's' : 'o');
};
const rankOf = list => { const m = {}; let c = 0; for (const k of list) { const w = k.length === 2 ? 6 : k[2] === 's' ? 4 : 12; m[k] = (c + w / 2) / 1326; c += w; } return m; };
const pctMap = rankOf(ORDER);
// 不同情況用不同的強弱順序：開池看好不好打、推棄看全下值多少、大底池看對上強範圍、多人池看能不能打成大牌
const openF = k => {
  const a = RANKS.indexOf(k[0]), b = RANKS.indexOf(k[1]), g = a - b; if (!g) return .92;
  if (k[2] === 's') return a === 12 ? .8 : a > 8 ? (g <= 3 ? .9 : 1) : g === 1 ? (a === 8 ? .7 : a > 2 ? .55 : .85) : g === 2 ? (a > 3 ? .7 : 1) : g === 3 ? .88 : 1.08;
  return a === 12 ? (b >= 8 ? 1 : 1.35) : b >= 8 ? 1 : g === 1 ? 1.03 : 1.15;
};
const OPEN_ORDER = ORDER.slice().sort((x, y) => pctMap[x] * openF(x) - pctMap[y] * openF(y));
const head = (t, rest) => { const l = t.split(' '), s = new Set(l); return [...l, ...rest.filter(k => !s.has(k))]; };
const BIG_ORDER = head('AA KK QQ AKs AKo JJ AQs TT KQs AJs 99 AQo ATs KJs 88 QJs KTs A5s JTs 77 A4s QTs T9s AJo KQo 66 98s A3s 87s 55 76s A9s 65s', OPEN_ORDER);
const MULTI_ORDER = head('AA KK QQ AKs JJ AKo AQs TT AJs KQs 99 ATs KJs 88 QJs JTs AQo KTs QTs 77 66 T9s 55 44 33 22 A9s A8s A5s 98s A7s A4s 87s A6s A3s A2s J9s 76s KQo AJo K9s Q9s T8s 65s 97s 54s 86s 75s 64s', OPEN_ORDER);
const MAPS = { base: pctMap, open: rankOf(OPEN_ORDER), push: rankOf(PUSH_ORDER), big: rankOf(BIG_ORDER), multi: rankOf(MULTI_ORDER) };
{ let k = 0; for (let a = 0; a < 51; a++) for (let b = a + 1; b < 52; b++) { CA[k] = a; CB[k] = b; PCT[k] = pctMap[handKey(a, b)]; IDX[a * 52 + b] = IDX[b * 52 + a] = k++; } }
const PCTS = { base: PCT }; for (const o of ['open', 'push', 'big', 'multi']) { const v = PCTS[o] = new Float32Array(1326); for (let k = 0; k < 1326; k++) v[k] = MAPS[o][handKey(CA[k], CB[k])]; }
export const pctOf = (h, ord = 'base') => MAPS[ord][handKey(h[0], h[1])];
// 面對 frac 倍底池的下注，大約要多強的牌（百分位）才會繼續；數值由模擬校準
const callT = f => Math.min(.90, .46 + .36 * f - .04 * f * f);
// 再愛棄牌的人拿到前一成多的牌也不會棄，所以門檻有上限
const callAt = (f, adj) => Math.min(.87, callT(f) + adj);
const sig = x => x > 8 ? 1 : x < -8 ? 0 : 1 / (1 + Math.exp(-x));

export const STYLES = {
  tag: { name: '緊兇', desc: '挑牌嚴、敢下注', lo: .95, call: 1, r3: 1, bluff: .30, val: .85, adj: 0, raise: .55 },
  lag: { name: '鬆兇', desc: '玩很多手、常詐唬', lo: 1.4, call: 1.25, r3: 1.6, bluff: .48, val: .92, adj: -.02, raise: .7 },
  station: { name: '跟注站', desc: '什麼都跟、很少加注', lo: .45, call: 1.9, r3: .3, bluff: .06, val: .5, adj: -.10, raise: .2 },
  nit: { name: '超緊', desc: '只玩好牌、怕大注', lo: .6, call: .6, r3: .5, bluff: .10, val: .72, adj: .06, raise: .35 },
};
// 等級會改變實際打法：新手更愛跟、少詐唬（等級標籤是公開資訊）
const NIT_EASY = { r3: .8, bluff: .5, adj: .04, raise: .8 }; // 超緊的新手不一樣：遇到下注更會躲
const LVADJ = { easy: { call: 1.35, r3: .8, bluff: .5, adj: -.09, raise: .8 }, mid: { call: 1.18, r3: .7, bluff: .8, adj: -.02 }, hard: {} };
const prof = new Map();
// 接受風格字串、玩家物件 {style, level}，或已經算好的打法數值（例如 heroStyle 的結果）
export function profile(x) {
  if (x && x.lo) return x;
  const st = STYLES[x?.style || x] || STYLES.tag, L = x?.level === 'easy' && x.style === 'nit' ? NIT_EASY : LVADJ[x?.level]; if (!L) return st;
  const key = (x.style || '') + x.level; let v = prof.get(key);
  if (!v && x.level === 'hard') { // 高手有個性，但不會極端到一直虧：往標準打法靠四成
    v = { ...st }; for (const k of ['lo', 'call', 'r3', 'bluff', 'val', 'adj', 'raise']) v[k] = st[k] * .6 + STYLES.tag[k] * .4; prof.set(key, v);
  }
  if (!v) prof.set(key, v = { ...st, call: st.call * (L.call || 1), r3: st.r3 * (L.r3 || 1), bluff: st.bluff * (L.bluff || 1), adj: st.adj + (L.adj || 0), raise: st.raise * (L.raise || 1) });
  return v;
}
const lim = (x, a, b) => Math.max(a, Math.min(b, x));
// 沒有資料時模型的中間值；coach.heroModel 樣本少時會往這裡收斂
export const MODEL0 = { vpip: 1, pfr: 1, threeBet: 1, foldToBet: .55, foldToOpen: 1, foldTo3bet: .55, bluff: .12, aggr: .45, stab: .65 };
// 把玩家習慣模型換成範圍估計用的打法數值。vpip/pfr/threeBet/foldToOpen 是相對於一般人的倍數
export function heroStyle(m) {
  const x = { ...MODEL0, ...m }, b = STYLES.tag;
  const v = { name: '玩家', desc: '', known: true, lo: lim(b.lo * x.pfr, .35, 2.2), call: lim(x.vpip * (2 - lim(x.foldToOpen, .5, 1.6)), .4, 2.4), r3: lim(x.threeBet, .3, 2.5),
    bluff: lim(b.bluff * Math.sqrt(x.bluff / MODEL0.bluff), .08, .6), val: lim(b.val * Math.pow(x.aggr / MODEL0.aggr, .4), .5, .95), adj: lim(x.foldToBet - MODEL0.foldToBet, -.32, .30), raise: lim(b.raise * x.aggr / MODEL0.aggr, .15, .8) };
  // 習慣跟一般好手差不多就照標準打；偏得越明顯才調整越多，免得對小誤差反應過度
  const k = lim(Math.max(Math.abs(x.foldToBet - .5) - .08, (Math.abs(x.vpip - 1) - .2) * .4, Math.abs(x.bluff - .13) - .10) / .10, 0, 1), std = { ...b, adj: b.adj - .10 };
  for (const q of ['lo', 'call', 'r3', 'bluff', 'val', 'adj', 'raise']) v[q] = std[q] * (1 - k) + v[q] * k;
  v.any = lim((x.stab - .84) / .12, 0, 1); return v; // 一被過牌就下注的人：他的下注不代表有牌
}
const OPEN = { UTG: .17, HJ: .21, CO: .28, BTN: .44, SB: .40, BB: .40 };
const DEFBB = { UTG: .28, HJ: .31, CO: .38, BTN: .50, SB: .60, BB: .60 };
const DEFSB = { UTG: .11, HJ: .13, CO: .16, BTN: .20, SB: .20, BB: .20 };
const HU_OPEN = .80, HU_DEF = .62;
// 短碼第一個進池就全下的比例（10BB 為基準，籌碼越少推越寬）
const PUSH = { UTG: .11, HJ: .145, CO: .21, BTN: .32, SB: .50, BB: .50 };
export const pushRange = (pos, hu, eff) => Math.min(.95, (hu ? .58 : PUSH[pos]) * Math.pow(10 / Math.max(1, eff), .55));
// 有效籌碼（BB）：自己和還在牌局裡最深的對手，取小的
export function effStack(s, i, acts = s.actions) {
  const out = new Set(); for (const a of acts) if (a.t === 'fold') out.add(a.i);
  let d = 0; for (let j = 0; j < s.n; j++) if (j !== i && !out.has(j)) d = Math.max(d, s.start[j]);
  return Math.min(s.start[i], d || s.start[i]) / 100;
}

// 翻牌前情境：前 r 比例該加注、前 c 比例可跟注（基準為 100BB 的簡化打法，另有單挑與短碼的調整）
// shove 為 true 時，加注就是直接全下
export function preflopSpot(s, i, acts, toCall, curBet, stackLeft) {
  const pos = posOf(s, i), hu = s.n === 2; let raises = 0, limpers = 0, callers = 0, opener = -1, raiser = -1, iRaised = false;
  for (const a of acts) {
    if (a.street) break;
    if (a.t === 'raise') { raises++; if (raises === 1) opener = a.i; raiser = a.i; if (a.i === i) iRaised = true; }
    else if (a.t === 'call') { if (raises) callers++; else limpers++; }
    if (a.t === 'raise') callers = 0;
  }
  const eff = effStack(s, i, acts), short = eff <= 25, open = hu ? HU_OPEN : OPEN[pos];
  let r, c, kind, shove = false, ord = 'open'; const bb = curBet / 100;
  if (raises === 0) {
    if (pos === 'BB') { r = hu ? .30 : .16; c = 1; kind = 'bbopt'; if (eff <= 14) { shove = true; r = Math.max(r, pushRange(pos, hu, eff) * .55); } }
    else if (limpers) { r = open * .65; c = open * (pos === 'SB' ? 1.1 : 1); kind = 'limped'; if (short) { shove = eff <= 18; c *= .6; if (shove) r = pushRange(pos, hu, eff) * .75; c = Math.max(r, c); } }
    else {
      r = open; kind = 'open';
      if (eff <= 13) { shove = true; r = pushRange(pos, hu, eff); } else if (short) r *= hu ? .92 : .9;
      c = r;
    }
    if (shove) ord = 'push'; else if (limpers > 1) ord = 'multi';
  } else if (raises === 1) {
    const op = posOf(s, opener), wide = hu ? HU_OPEN : OPEN[op], all = s.start[opener] <= curBet || curBet >= eff * 100;
    if (all) { // 對手開池就全下：用全下範圍打折當跟注範圍
      const pr = eff <= 25 ? pushRange(op, hu, eff) : wide * .35;
      c = pr * (pos === 'BB' ? .64 : .42) * Math.pow(10 / Math.max(3, eff), .2); r = Math.min(c, c * (toCall < stackLeft ? .8 : 0));
      shove = true;
    } else {
      c = hu ? HU_DEF : pos === 'BB' ? DEFBB[op] : pos === 'SB' ? DEFSB[op] : OPEN[op] * .6;
      c *= Math.min(1.15, Math.max(.3, Math.pow(2.5 / bb, .8)));
      r = Math.min(wide * (hu ? .19 : .26), c);
      if (callers) { ord = 'multi'; c = Math.min(.8, c * (1 + (pos === 'BB' ? .45 : .5) * callers)); } // 人越多賠率越好，能打成大牌的牌都可以看
      if (short) { shove = true; r = Math.min(.45, wide * .36 * Math.pow(20 / Math.max(5, eff), .4)); c = pos === 'BB' && eff > 13 ? Math.max(r, c * .72) : r; }
    }
    if (shove) ord = 'push';
    kind = 'vsopen';
  } else if (raises === 2) {
    c = (iRaised ? open * (hu ? .42 : .45) : .05) * Math.min(1.1, Math.max(.35, Math.pow(9 / bb, .7)));
    r = Math.min(hu ? .046 : .026, c); kind = 'vs3bet'; ord = 'big';
    if (short) { shove = true; c = Math.min(c, open * .40); r = c; ord = 'push'; }
  } else {
    kind = 'vs4bet'; ord = 'big'; r = hu ? .036 : .026; c = Math.max(r, (iRaised ? (hu ? .08 : .049) : .026) * (raises > 3 ? .6 : 1) * Math.min(1.1, Math.pow(20 / bb, .6)));
    if (short) { shove = true; c = r = hu ? .14 : .08; ord = 'push'; }
  }
  const commit = toCall / Math.max(1, stackLeft);
  if (raises && commit >= .4 && !short) { const k = hu ? 2 : 1; c = Math.min(c, k * (raises === 1 ? .08 : raises === 2 ? .055 : .035)); r = Math.min(r, c); }
  return { ord, callers, pos, raises, limpers, opener, raiser, r, c, kind, iRaised, commit, eff, shove, short, hu };
}
export function styled(sp, st) {
  let { r, c, kind, hu } = sp;
  if (kind === 'open') { r = Math.min(.93, r * st.lo); c = st.name === '跟注站' && !sp.shove ? (hu ? .85 : .5) : r; }
  else if (kind === 'limped') { r *= st.lo; c = Math.max(r, c * st.call * .9); }
  else if (kind === 'bbopt') { r *= st.r3; }
  else { r *= st.r3; c = Math.max(r, c * (sp.short ? Math.sqrt(st.call) : st.call)); }
  return { ...sp, r: Math.min(.95, r), c: Math.min(1, c) };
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

// 依公開動作估計某一位的範圍權重（只扣掉 dead 裡已知的牌）
export function rangeOf(s, i, st, dead, acts = s.actions) {
  const w = new Float32Array(1326); for (let k = 0; k < 1326; k++) w[k] = dead[CA[k]] || dead[CB[k]] ? 0 : 1;
  acts.forEach((a, j) => {
    if (a.i !== i) return;
    if (a.street === 0) {
      const sp = styled(preflopSpot(s, i, acts.slice(0, j), a.toCall, a.curBet, s.start[i]), st), P = PCTS[sp.ord];
      if (a.t === 'raise' && a.to >= 1500 && a.to > a.curBet * 6 && sp.eff > 25) sp.r *= .5; // 深籌碼突然超大加注，範圍比較強
      const wr = .012 + sp.r * .12, wc = .012 + sp.c * .12;
      for (let k = 0; k < 1326; k++) if (w[k]) {
        const pr = sig((sp.r - P[k]) / wr), pc = sig((sp.c - P[k]) / wc);
        w[k] *= a.t === 'raise' ? pr + .008 : a.t === 'call' ? pc * (1 - .85 * pr) + .008 : 1 - .85 * pr;
      }
    } else {
      const { eff, draw } = strengths(s.board.slice(0, [0, 3, 4, 5][a.street])), miss = a.street === 3 && a.t === 'raise' ? strengths(s.board.slice(0, 4)).draw : draw; // 河牌沒中的聽牌，就是詐唬的來源
      const frac = a.t === 'raise' ? Math.min(2, (a.to - a.curBet) / Math.max(1, a.pot)) : Math.min(2, a.toCall / Math.max(1, a.pot - a.toCall));
      const tv = (a.toCall ? .86 : .70) + frac * .06, tc = callAt(frac, st.adj);
      for (let k = 0; k < 1326; k++) if (w[k]) {
        const e = eff[k];
        w[k] *= a.t === 'raise' ? st.val * sig((e - tv) / .05) + st.bluff * (a.toCall ? .25 : .7) * (.35 + miss[k] * 2.5) + .01 + (st.any && !a.toCall ? st.any * .6 : 0)
          : a.t === 'call' ? sig((e - tc) / .07) * (1 - st.raise * .7 * sig((e - .9) / .03)) + .01
            : 1 - st.val * (st.self ? .97 : .75) * sig((e - .72) / .05);
      }
    }
  });
  return w;
}
// 每位對手的範圍；只用 viewer 看得到的資訊
export function rangesFor(s, viewer, styleOf, acts = s.actions, board = null) {
  board = board || s.board.slice(0, [0, 3, 4, 5][s.street]);
  const dead = new Uint8Array(52); for (const c of board) dead[c] = 1; for (const c of s.holes[viewer]) dead[c] = 1;
  const folded = new Set(acts.filter(a => a.t === 'fold').map(a => a.i)), out = [];
  for (let i = 0; i < s.n; i++) if (i !== viewer && !folded.has(i)) out.push({ i, w: rangeOf(s, i, profile(styleOf(i)), dead, acts) });
  return out;
}
// 這手牌在「別人眼中我會有的牌」裡排第幾（0 最差、1 最好）；用來決定下注時該守多少
export function selfRank(s, i, st) {
  const board = s.board.slice(0, [0, 3, 4, 5][s.street]), dead = new Uint8Array(52); for (const c of board) dead[c] = 1;
  const w = rangeOf(s, i, st, dead), { eff } = strengths(board), me = eff[IDX[s.holes[i][0] * 52 + s.holes[i][1]]]; let t = 0, lo = 0;
  for (let k = 0; k < 1326; k++) if (w[k]) { t += w[k]; if (eff[k] < me) lo += w[k]; else if (eff[k] === me) lo += w[k] / 2; } return t ? lo / t : .5;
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
// 下注後對手會繼續的機率；和 rangesFor 用同一套門檻
export const contProb = (e, frac, st, raised) => sig((e - callAt(Math.min(2, frac), st.adj + (raised ? .08 : 0))) / .07);
// 同一批模擬牌局一次算出過牌／跟注的勝率，以及每個下注大小的價值（單位：籌碼，相對於現在棄牌＝0）
// sizes: [{add 我再放多少, need 每位對手要補多少, frac 相對底池大小, raised}]，盡量用機率期望值取代抽樣來降低雜訊
export function evTable(hero, board, ranges, styles, pot, toCall, sizes, iters) {
  const m = ranges.length, S = ranges.map(r => sampler(r.w)), used = new Uint8Array(52), seven = new Array(7), n = board.length;
  const { eff } = strengths(board), K = new Array(m), O = new Int32Array(m), ev = sizes.map(() => 0), fold = sizes.map(() => 0), won = sizes.map(() => 0), called = sizes.map(() => 0);
  let sum = 0, done = 0; for (const c of hero) used[c] = 1; for (const c of board) used[c] = 1;
  for (let j = 0; j < n; j++) seven[2 + j] = board[j];
  for (let it = 0; it < iters; it++) {
    const undo = []; let ok = true;
    for (let j = 0; j < m && ok; j++) {
      let tr = 0, k; do k = S[j](); while ((used[CA[k]] || used[CB[k]]) && ++tr < 30);
      if (tr >= 30) { ok = false; break; }
      K[j] = k; used[CA[k]] = used[CB[k]] = 1; undo.push(CA[k], CB[k]);
    }
    if (ok) {
      for (let j = n; j < 5; j++) { let c; do c = Math.floor(rnd() * 52); while (used[c]); used[c] = 1; undo.push(c); seven[2 + j] = c; }
      seven[0] = hero[0]; seven[1] = hero[1]; const me = evaluate(seven, 7); let tie = 1, lose = false;
      for (let j = 0; j < m; j++) { seven[0] = CA[K[j]]; seven[1] = CB[K[j]]; const o = O[j] = evaluate(seven, 7); if (o > me) lose = true; else if (o === me) tie++; }
      if (!lose) sum += 1 / tie; done++;
      for (let z = 0; z < sizes.length; z++) {
        const q = sizes[z];
        if (m === 1) {
          const p = contProb(eff[K[0]], q.frac, styles[0], q.raised), sh = O[0] > me ? 0 : O[0] === me ? .5 : 1;
          fold[z] += 1 - p; called[z] += p; won[z] += p * sh; ev[z] += (1 - p) * pot + p * (sh * (pot + q.add + q.need[0]) - q.add);
        } else {
          let P = pot + q.add, t = 1, l = false, any = false;
          for (let j = 0; j < m; j++) if (rnd() < contProb(eff[K[j]], q.frac, styles[j], q.raised)) { any = true; P += q.need[j]; if (O[j] > me) l = true; else if (O[j] === me) t++; }
          if (!any) { fold[z]++; ev[z] += pot; } else { called[z]++; const sh = l ? 0 : 1 / t; won[z] += sh; ev[z] += sh * P - q.add; }
        }
      }
    }
    for (const c of undo) used[c] = 0;
  }
  const d = done || 1;
  return { eq: sum / d, bets: sizes.map((q, z) => ({ ...q, ev: ev[z] / d, fold: fold[z] / d, eqc: called[z] > .5 ? won[z] / called[z] : 0 })) };
}
export const uniform = (s, viewer, board) => rangesFor({ ...s, board, street: [0, 0, 0, 1, 2, 3][board.length] }, viewer, () => 'tag', s.actions.filter(a => a.t === 'fold'));
