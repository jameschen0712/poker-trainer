// 電腦對手：只看得到自己的底牌、公牌和公開動作
import { rnd } from './cards.js';
import { legal, boardOf, potOf, effPot, alive, posOf } from './engine.js';
import { profile, heroStyle, MODEL0, preflopSpot, styled, pctOf, rangesFor, uniform, equity, strengthOf, evTable, selfRank } from './range.js';
export const LEVELS = { easy: { name: '新手', noise: .11, pn: .30 }, mid: { name: '中階', noise: .13, pn: .36 }, hard: { name: '高手', noise: .012, pn: .03 } };
const gauss = () => (rnd() + rnd() + rnd() - 1.5) * 1.15;
const R = x => Math.round(x / 10) * 10, lim = (x, a, b) => Math.max(a, Math.min(b, x));

export function raiseTo(L, to) {
  to = Math.max(L.minTo, Math.min(L.maxTo, R(to)));
  return { t: 'raise', to: to > L.maxTo * .7 ? L.maxTo : to };
}
// 翻牌前加注尺寸；短碼或底池已經很大就直接全下
export function preflopRaise(s, L, sp, open = 250) {
  if (sp.shove || sp.raises >= 3 || sp.commit > .35) return raiseTo(L, L.maxTo);
  const oop = sp.hu ? sp.pos === 'BB' : sp.pos === 'SB' || sp.pos === 'BB';
  if (sp.short) open = 210;
  const to = sp.raises === 0 ? open + 100 * sp.limpers + (oop && (!sp.hu || sp.limpers) ? 50 : 0) : s.curBet * (sp.raises === 1 ? (oop ? 3.8 : 3) : 2.3);
  return raiseTo(L, to > L.maxTo * .4 && sp.raises > 1 ? L.maxTo : to);
}
// 翻牌前只算已經主動進池的人，還沒行動的不要當成隨機牌來拉低勝率
export function entered(s, rg) {
  if (s.street) return rg;
  const v = rg.filter(r => s.actions.some(a => a.i === r.i && (a.t === 'raise' || a.t === 'call'))); return v.length ? v : rg;
}
// 面對全下：之後不會再有下注，直接用勝率比賠率
export const facingAllin = (s, L) => L.toCall > 0 && (L.toCall >= s.P[s.toAct].stack || !s.P.some((p, j) => j !== s.toAct && !p.folded && !p.allin));
const WARY = {}; const wary = k => WARY[k] ||= { ...profile({ style: k, level: 'hard' }), adj: profile({ style: k, level: 'hard' }).adj - .10 };
const inPos = (s, i) => !s.P.some((p, j) => j !== i && !p.folded && !p.allin && (j - s.button - 1 + 2 * s.n) % s.n > (i - s.button - 1 + 2 * s.n) % s.n);
export { inPos };

// model：玩家（座位 model.seat，預設 0）的習慣，由 coach.heroModel 產生；只有高手會用
export function decide(s, who, iters = 260, model = null) {
  const i = s.toAct, L = legal(s), me = who(i), lv = LEVELS[me.level], seat = model ? model.seat ?? 0 : -1;
  if (me.level !== 'hard' || seat === i) model = null;
  const hs = model && heroStyle(model);
  // 新手與中階把每個人都當成普通玩家；高手會看風格與等級
  // 面對高手或還不熟的玩家，不假設他會乖乖棄牌，免得變成無腦狂下注
  const read = j => hs && j === seat ? hs : me.level === 'hard' ? who(j).level === 'hard' ? wary(who(j).style) : who(j) : 'tag';
  const x = { s, i, L, me, st: profile(me.style), lv, read, model, seat, iters, who, pot: effPot(s, i) };
  return s.street ? me.level === 'hard' ? postHard(x) : me.level === 'mid' ? postMid(x) : postEasy(x) : preflop(x);
}
function preflop({ s, i, L, me, st, lv, read, model, seat, iters, pot }) {
  const passive = L.canCheck ? { t: 'check' } : { t: 'fold' }, go = L.canCheck ? { t: 'check' } : { t: 'call' };
  const sp = styled(preflopSpot(s, i, s.actions, L.toCall, s.curBet, s.P[i].stack), st), easy = me.level === 'easy', hard = me.level === 'hard';
  const base = pctOf(s.holes[i], sp.ord);
  if (facingAllin(s, L)) {
    const rg = entered(s, rangesFor(s, i, read)), eq = equity(s.holes[i], [], rg, iters) + gauss() * lv.noise * .7;
    const behind = s.P.filter((p, j) => j !== i && !p.folded && !p.allin && !p.acted).length;
    return eq > L.toCall / (pot + L.toCall) + (easy ? -.05 : 0) + st.adj * .4 + behind * .015 ? { t: 'call' } : { t: 'fold' };
  }
  let p = base * (1 + gauss() * lv.pn * 1.6);
  if (easy) { // 新手：看牌面漂亮就想玩，不太管位置，常常只跟不加
    if (sp.kind === 'open' && !sp.hu) { const flat = .27 * st.lo; sp.r = (sp.r + flat) / 2 * .8; sp.c = Math.max(sp.c, sp.r * 1.7); } else if (sp.kind === 'open') sp.c = Math.min(.95, sp.r * 1.1);
    if (me.style !== 'nit') sp.c = Math.min(1, sp.c * 1.3); if (base < sp.r && base > .05 && !sp.shove && rnd() < .25) return go;
  } else if (hard && !sp.shove) {
    if (sp.kind === 'open') { // 後面的人越怕事，偷盲的範圍越寬
      let c = 0, n = 0; s.P.forEach((q, j) => { if (j !== i && !q.folded && !q.acted) { c += Math.log(profile(read(j)).call); n++; } });
      const k = lim(Math.exp(-.8 * c / Math.max(1, n)), .8, 1.6); sp.r = Math.min(.95, sp.r * k); sp.c = Math.max(sp.c, sp.r);
    }
    if (sp.raises === 1) { // 對手開池越緊我越收，越鬆我越放
      const f = lim(Math.pow(profile(read(sp.opener)).lo / .95, .5), .7, 1.3); sp.c *= f; sp.r *= f;
    }
    if (model && !s.P[seat].folded) {
      const m = { ...MODEL0, ...model }, dead = (v, b, z) => Math.abs(v - b) <= z ? b : v - Math.sign(v - b) * z; m.foldToOpen = dead(m.foldToOpen, 1, .2); m.foldTo3bet = dead(m.foldTo3bet, MODEL0.foldTo3bet, .08); // 小差距當成雜訊
      const live = s.P.filter((q, j) => j !== i && !q.folded).length;
      if (sp.kind === 'open' && live <= 2) { sp.r = Math.min(.97, sp.r * lim(1 + (m.foldToOpen - 1) * .9, .8, 1.6)); sp.c = Math.max(sp.r, sp.c); }
      if (sp.kind === 'vsopen' && sp.opener === seat) {
        const k = lim((m.foldTo3bet - MODEL0.foldTo3bet) * 2, -.6, 1); sp.r *= 1 + k * (k > 0 ? 1.5 : 1);
        // 多出來的再加注用邊緣牌：跟注嫌弱、但他棄牌就賺
        if (k > .1 && base > sp.c * .85 && base < sp.c * 1.25 && rnd() < k * 1.2) return preflopRaise(s, L, sp);
        sp.c = Math.max(sp.c, sp.r);
      }
    }
  }
  if (p < sp.r && L.canRaise) {
    // 新手的尺寸會洩底：越強加越大；高手對愛跟的玩家加大一點
    const open = easy ? (base < .04 ? 500 : base < .10 ? 350 : 300) : model && model.foldToOpen < .7 && live2(s, i, seat) ? 300 : 250;
    const a = preflopRaise(s, L, sp, open); if (easy && sp.raises === 1 && !sp.shove && base > .03) return raiseTo(L, s.curBet * 2.3); return a;
  }
  return p < sp.c ? go : passive;
}
const live2 = (s, i, seat) => !s.P[seat].folded && s.P.filter((q, j) => j !== i && !q.folded).length <= 2;

// 新手：不管對手範圍、捨不得棄牌、牌越好下越大、幾乎不詐唬
function postEasy({ s, i, L, st, lv, iters, pot }) {
  const board = boardOf(s), opp = alive(s).length - 1, fair = 1 / (opp + 1), P = s.P[i], h = s.holes[i];
  const eq = equity(h, board, uniform(s, i, board), Math.min(iters, 160)) + gauss() * lv.noise, { draw } = strengthOf(h, board), u = rnd();
  if (L.canCheck) {
    if (!L.canRaise) return { t: 'check' };
    if (eq > fair + .20 && u < st.val) return raiseTo(L, P.bet + pot * (eq > .88 ? 1 : eq > .78 ? .7 : .33));
    if (u < st.bluff * .35 && opp < 3) return raiseTo(L, P.bet + pot * .3);
    return { t: 'check' };
  }
  const odds = L.toCall / (pot + L.toCall);
  if (L.canRaise && eq > .90 && u < st.raise + .1) return raiseTo(L, s.curBet * 3);
  // 有對子、有聽牌就想看下去；只有很大的注才會怕
  // 超緊的新手相反：注越大越想躲
  const scared = st.adj > 0 ? .06 + odds * .45 : 0, need = fair * .55 + odds * .55 + st.adj * .6 + scared - (s.street < 3 ? draw * .35 : 0);
  return eq > need ? { t: 'call' } : { t: 'fold' };
}
// 中階：懂賠率也會估範圍，但把每個人當成一樣，下注照公式走，詐唬不挑對象
function postMid({ s, i, L, st, lv, read, iters, pot }) {
  const board = boardOf(s), opp = alive(s).length - 1, fair = 1 / (opp + 1), P = s.P[i], h = s.holes[i];
  const eq = equity(h, board, rangesFor(s, i, read), iters) + gauss() * lv.noise, { draw } = strengthOf(h, board), u = rnd(), last = s.street === 3;
  if (L.canCheck) {
    if (!L.canRaise) return { t: 'check' };
    const init = s.lastAggr === i && s.street === 1; // 翻牌習慣性持續下注，之後就常收手
    let bet = eq > fair + (last ? .24 : .15) && u < st.val, bl = false;
    if (!bet) bl = u < st.bluff * (init ? 1.4 : .5) * (opp === 1 ? 1 : opp === 2 ? .45 : .2) * (draw > .15 ? 1.4 : .8);
    return bet || bl ? raiseTo(L, P.bet + pot * (s.street === 1 ? .5 : .66)) : { t: 'check' };
  }
  const odds = L.toCall / (pot + L.toCall), big = L.toCall / P.stack;
  if (L.canRaise) {
    if (eq > fair + .33 && u < st.raise) return raiseTo(L, big > .35 ? L.maxTo : s.curBet * 3);
    if (opp === 1 && draw > .15 && s.street < 3 && big < .25 && u < st.bluff * .4) return raiseTo(L, s.curBet * 3);
  }
  // 河牌好奇心重，常常多付一次錢「看一眼」
  return eq > odds + st.adj + (last ? -.05 : .02) + (s.street < 3 ? -draw * .15 : 0) ? { t: 'call' } : { t: 'fold' };
}
// 高手：把每種選擇的長期輸贏都算一遍，再依自己的個性微調
const BIAS = { tag: [0, 0], lag: [.045, .02], station: [-.05, .08], nit: [-.03, -.04] }; // [主動下注, 跟注]
export function options(s, i, L, read, iters, sizesTo = null) {
  const board = boardOf(s), pot = effPot(s, i), P = s.P[i], h = s.holes[i], rg = rangesFor(s, i, read), ip = inPos(s, i), last = s.street === 3, { draw } = strengthOf(h, board);
  const tos = sizesTo || (!L.canRaise ? [] : L.toCall ? [s.curBet * 2.8 + (pot - s.curBet) * .12, L.maxTo] : (iters < 100 ? [.4, 1] : last ? [.33, .66, 1, 1.4] : [.33, .66, 1]).map(f => P.bet + pot * f).concat(L.maxTo - P.bet < pot * 1.6 ? L.maxTo : []));
  const seen = new Set(), sizes = [];
  for (const t of tos) {
    const to = sizesTo ? t : raiseTo(L, t).to; if (seen.has(to)) continue; seen.add(to);
    if (L.toCall && !sizesTo && to === L.maxTo && to - P.bet > pot * 2.2) continue;
    const add = to - P.bet, need = rg.map(r => { const q = s.P[r.i]; return q.allin ? 0 : Math.min(to - q.bet, q.stack); });
    sizes.push({ to, add, need, frac: (to - s.curBet) / (pot + L.toCall), raised: L.toCall > 0 });
  }
  const T = evTable(h, board, rg, rg.map(r => profile(read(r.i))), pot, L.toCall, sizes, iters), opp = rg.length;
  const allin = L.toCall >= P.stack || (L.toCall > 0 && !s.P.some((p, j) => j !== i && !p.folded && !p.allin));
  // 還有後續街時，沒位置比較難把勝率兌現；聽牌中了還能再收一點
  const real = last || allin ? T.eq : L.toCall ? T.eq * (ip ? .97 : .92) + draw * .10 : T.eq * (ip ? .97 : .93) + draw * .04;
  // 過牌不是放棄：後面還有機會再下注，所以有一點保留價值
  const pass = L.toCall ? real * (pot + L.toCall) - L.toCall : (real + (s.street === 1 ? .08 : 0)) * pot;
  if (!last) for (const b of T.bets) if (b.add < P.stack) b.ev += (1 - b.fold) * (draw * .12 + (b.eqc - .5) * (ip ? .22 : .12)) * pot;
  return { eq: T.eq, draw, opp, ip, last, pot, pass, bets: T.bets, fair: 1 / (opp + 1), rg };
}
function postHard(x) {
  const { s, i, L, me, st, lv, read, iters, pot } = x;
  // 上一街的攻方在後面：大多先過牌等他打，過牌範圍才有強牌，不會一過牌就等於投降
  if (L.canCheck && !inPos(s, i)) { const b = s.actions.filter(a => a.street === s.street - 1 && a.t === 'raise').at(-1); if (b && b.i !== i && !s.P[b.i].folded && !s.P[b.i].allin && rnd() < .8) return { t: 'check' }; }
  const o = options(s, i, L, read, Math.round(iters * 1.5)), [ba, bc] = BIAS[me.style], g = () => gauss() * lv.noise * 2 * pot;
  let best = L.canCheck ? { t: 'check' } : { t: 'call' }, v = o.pass + (L.canCheck ? 0 : bc * pot * .5) + g();
  if (!L.canCheck && v < 0) {
    best = { t: 'fold' }; v = 0;
    // 一對一面對下注，自己範圍裡夠前面的牌就要守，否則人家隨便下注都賺
    const foe = o.opp === 1 && me && o.rg[0].i, k = foe === false ? null : x.who(foe);
    if (k && !s.P[i].bet && k.level === 'hard' && k.style !== 'nit') { // 新手和中階很少詐唬，照勝率算就好
      const f = L.toCall / Math.max(1, o.pot - L.toCall), any = x.model && foe === x.seat ? read(foe).any || 0 : 0;
      if (selfRank(s, i, { ...st, val: .95, self: true }) >= 1 - (o.last ? .88 : s.street === 2 ? 1.03 : .97) * (1 + .2 * any) / (1 + f)) { best = { t: 'call' }; v = 0; }
    }
  }
  for (const b of o.bets) {
    const w = b.ev + ba * pot + (o.eq < o.fair ? ba * pot * .5 : 0) + g() - (L.toCall ? .05 * pot : 0);
    if (w > v) { v = w; best = { t: 'raise', to: b.to }; }
  }
  return best;
}
