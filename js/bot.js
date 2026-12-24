// 電腦對手：只看得到自己的底牌、公牌和公開動作
import { rnd } from './cards.js';
import { legal, boardOf, potOf, alive } from './engine.js';
import { STYLES, preflopSpot, styled, pctOf, rangesFor, uniform, equity, strengthOf } from './range.js';
export const LEVELS = { easy: { name: '新手', noise: .11, pn: .30 }, mid: { name: '中階', noise: .085, pn: .22 }, hard: { name: '高手', noise: .015, pn: .04 } };
const gauss = () => (rnd() + rnd() + rnd() - 1.5) * 1.15;
const R = x => Math.round(x / 10) * 10;

export function raiseTo(L, to) {
  to = Math.max(L.minTo, Math.min(L.maxTo, R(to)));
  return { t: 'raise', to: to > L.maxTo * .7 ? L.maxTo : to };
}
export function decide(s, who, iters = 260) {
  const i = s.toAct, L = legal(s), me = who(i), st = STYLES[me.style], lv = LEVELS[me.level], pot = potOf(s);
  const passive = L.canCheck ? { t: 'check' } : { t: 'fold' }, go = L.canCheck ? { t: 'check' } : { t: 'call' };
  if (s.street === 0) {
    const sp = styled(preflopSpot(s, i, s.actions, L.toCall, s.curBet, s.P[i].stack), st);
    const p = pctOf(s.holes[i]) * (1 + gauss() * lv.pn * 1.6);
    if (me.level === 'easy') sp.c *= 1.35;
    if (p < sp.r && L.canRaise) {
      if (sp.raises >= 3 || sp.commit > .35) return raiseTo(L, L.maxTo);
      const ip = !['SB', 'BB'].includes(sp.pos);
      const to = sp.raises === 0 ? (me.level === 'easy' ? 300 : 250) + 100 * sp.limpers + (sp.pos === 'SB' ? 50 : 0) : sp.raises === 1 ? s.curBet * (ip ? 3 : 3.8) : s.curBet * 2.3;
      return raiseTo(L, to);
    }
    return p < sp.c ? go : passive;
  }
  const board = boardOf(s), opp = alive(s).length - 1, fair = 1 / (opp + 1);
  const rg = me.level === 'easy' ? uniform(s, i, board) : rangesFor(s, i, j => who(j).style);
  const eq = equity(s.holes[i], board, rg, iters) + gauss() * lv.noise, { draw } = strengthOf(s.holes[i], board);
  const u = rnd(), P = s.P[i];
  if (L.canCheck) {
    if (!L.canRaise) return { t: 'check' };
    const vb = fair + .10 + (me.level === 'easy' ? .05 : 0);
    const init = s.lastAggr === i;
    let bet = eq > vb && u < st.val, bl = false;
    if (!bet && eq < vb) { bl = u < st.bluff * (init ? 1.5 : .6) * (opp === 1 ? 1 : opp === 2 ? .35 : .12) * (draw > .15 ? 1.5 : s.street === 3 && eq > .3 ? .2 : .85); }
    if (!bet && !bl) return { t: 'check' };
    let f = me.level === 'easy' ? (eq > .8 ? .9 : .4) : [.33, .5, .67, .75][Math.min(3, Math.floor(rnd() * 3) + (s.street > 1 ? 1 : 0))];
    return raiseTo(L, P.bet + pot * f);
  }
  const odds = L.toCall / (pot + L.toCall), big = L.toCall / P.stack;
  if (L.canRaise) {
    if (eq > fair + (big > .4 ? .28 : .33) && u < st.raise) return raiseTo(L, big > .35 ? L.maxTo : s.curBet * (2.7 + rnd() * .5) + (pot - s.curBet) * .15);
    if (opp === 1 && draw > .15 && s.street < 3 && big < .25 && u < st.bluff * .45) return raiseTo(L, s.curBet * 3);
  }
  const need = odds + st.adj + (s.street < 3 ? .01 - draw * .22 : 0);
  return eq > need ? { t: 'call' } : { t: 'fold' };
}
