// 檢討：看「當下的決定對不對」，只用當時看得到的資訊，不看對手底牌和結果
import { rebuild, legal, potOf, boardOf, alive, act, clone, newHand, posOf } from './engine.js';
import { preflopSpot, pctOf, rangesFor, equity, strengthOf, handKey, sampler, CA, CB } from './range.js';
import { decide, raiseTo } from './bot.js';
import { shuffled, rnd } from './cards.js';
export const ST = ['翻牌前', '翻牌', '轉牌', '河牌'];
const bb = x => { const v = Math.round(x / 10) / 10; return (Number.isInteger(v) ? v : v.toFixed(1)) + 'BB'; };
const pc = x => Math.round(x * 100) + '%';
export const actText = a => a.t === 'fold' ? '棄牌' : a.t === 'check' ? '過牌' : a.t === 'call' ? '跟注 ' + bb(a.toCall) : (a.allin ? '全下 ' : a.curBet ? '加注到 ' : '下注 ') + bb(a.to);

export function reviewHand(h, hero = 0, iters = 2500) {
  const out = [];
  h.actions.forEach((a, k) => { if (a.i === hero) out.push({ k, street: a.street, a, ...judge(rebuild(h, k), a, j => h.players[j].style, iters) }); });
  return out;
}
// g: good 好 / ok 兩種都可以 / minor 小失誤 / bad 失誤
export function judge(s, a, styleOf, iters) {
  const i = s.toAct, L = legal(s), pot = potOf(s), hole = s.holes[i];
  if (s.street === 0) {
    const sp = preflopSpot(s, i, s.actions, L.toCall, s.curBet, s.P[i].stack), p = pctOf(hole), key = handKey(...hole);
    const top = `${key} 大約是前 ${Math.max(1, Math.ceil(p * 100))}% 的起手牌`;
    if (!(sp.raises && L.toCall >= 1500 && a.t !== 'raise')) {
      const best = p <= sp.r ? 'raise' : p <= sp.c ? (L.canCheck ? 'check' : 'call') : L.canCheck ? 'check' : 'fold';
      const near = t => Math.abs(p - t) <= t * .22 + .012;
      const lim = pc(sp.c), kind = { open: `${sp.pos} 前面沒人進池，大約打前 ${pc(sp.r)}`, limped: `前面有人只跟大盲，${sp.pos} 大約用前 ${pc(sp.r)} 加注`, bbopt: '大盲可以免費看牌', vsopen: `面對 ${sp.opener >= 0 ? posOf(s, sp.opener) : ''} 加注到 ${bb(s.curBet)}，${sp.pos} 大約繼續前 ${lim}`, vs3bet: `面對再加注，大約只繼續前 ${lim}`, vs4bet: '面對第四次以上的加注，只繼續最強的幾手牌' }[sp.kind];
      const rec = best === 'raise' ? { t: 'raise', to: sp.raises === 0 ? 250 + sp.limpers * 100 + (sp.pos === 'SB' ? 50 : 0) : sp.raises === 1 ? s.curBet * (['SB', 'BB'].includes(sp.pos) ? 3.8 : 3) : s.curBet * 2.3 } : { t: best };
      const R = (g, why) => ({ g, why, best: rec });
      if (a.t === 'raise') {
        const mult = sp.raises === 0 ? a.to / (250 + sp.limpers * 100) : a.to / (s.curBet * 3.4);
        if (best === 'raise') {
          if (mult > 2.2 && sp.raises < 2) return R('minor', `${top}，加注沒錯，但尺寸太大。比你差的牌都會棄掉，只剩更強的牌跟你。`);
          return R('good', `${top}。${kind}，加注是好打法。`);
        }
        if (near(sp.r) || (sp.kind !== 'open' && p <= sp.c)) return R('ok', `${top}。${kind}，加注稍微激進，但可以接受。`);
        return R(p > sp.r * 2 + .05 ? 'bad' : 'minor', `${top}。${kind}，這手用來加注太鬆，後面容易拿著弱牌打大池。`);
      }
      if (a.t === 'fold') {
        if (best === 'fold') return R('good', `${top}。${kind}，棄牌正確。`);
        if (L.canCheck) return R('bad', '不用付錢就能看牌，不需要棄牌。');
        if (near(sp.c)) return R('ok', `${top}。${kind}，這手在邊緣，棄牌也可以。`);
        return R(p <= sp.c * .45 ? 'bad' : 'minor', `${top}。${kind}，這手夠強，棄掉太緊了。`);
      }
      if (a.t === 'check') return best === 'raise' && !near(sp.r) ? R('minor', `${top}，可以加注讓較差的牌付錢。`) : R('good', '免費看翻牌，沒問題。');
      if (sp.kind === 'open') return near(sp.r) && sp.pos === 'SB' ? R('ok', `${top}，小盲補齊可以，但加注通常更好。`)
        : p <= sp.r ? R('minor', `${top}。沒人進池時直接加注，才有機會當場收下盲注；只跟注會放後面的人便宜進來。`)
          : R(near(sp.r) ? 'minor' : 'bad', `${top}。${kind}，這手應該棄牌，不要只跟大盲進池。`);
      if (best === 'raise') return p <= sp.r * .5 ? R('minor', `${top}，強到可以再加注，把底池做大。`) : R('ok', `${top}，跟注或再加注都可以。`);
      if (best === 'call') return R('good', `${top}。${kind}，跟注合理。`);
      if (near(sp.c)) return R('ok', `${top}。${kind}，這手在邊緣，跟注也可以。`);
      return R(p > sp.c * 1.8 + .05 ? 'bad' : 'minor', `${top}。${kind}，這手跟注太鬆。`);
    }
  }
  // 翻牌後（以及翻牌前面對大額下注）：勝率對底池賠率
  const board = boardOf(s), rg = rangesFor(s, i, styleOf), opp = rg.length, eq = equity(hole, board, rg, iters);
  const draw = board.length ? strengthOf(hole, board).draw : 0, last = s.street === 3, fair = 1 / (opp + 1);
  const base = `估計勝率約 ${pc(eq)}`, tol = Math.max(120, pot * .06);
  const E = (g, why, best, loss = 0) => ({ g, why, best, eq, odds: L.toCall / (pot + L.toCall), loss });
  const lvl = l => l < tol ? 'ok' : l < Math.max(350, pot * .14) ? 'minor' : 'bad';
  const inPos = !s.P.some((p, j) => j !== i && !p.folded && !p.allin && (j - s.button - 1 + s.n) % s.n > (i - s.button - 1 + s.n) % s.n);
  const betRec = f => ({ t: 'raise', to: raiseTo(L, s.P[i].bet + pot * f).to });
  if (L.toCall) {
    const odds = L.toCall / (pot + L.toCall), allin = L.toCall >= s.P[i].stack || !L.canRaise;
    const real = last || allin ? eq : eq * (inPos ? .97 : .92) + draw * .10;
    const ev = real * (pot + L.toCall) - L.toCall;
    const need = `要付 ${bb(L.toCall)} 去贏 ${bb(pot)}，至少需要 ${pc(odds)} 勝率`;
    const strong = L.canRaise && eq > fair + .33, best = strong ? { t: 'raise', to: raiseTo(L, s.curBet * 3).to } : { t: ev > 0 ? 'call' : 'fold' };
    if (a.t === 'fold') {
      if (ev <= 0) return E('good', `${need}，你${base}，棄牌正確。`, best);
      const g = lvl(ev); return E(g, g === 'ok' ? `${need}，你${base}，很接近，跟或棄都可以。` : `${need}，你${base}${draw > .15 && !last ? '（含聽牌）' : ''}，棄掉太可惜。`, best, ev);
    }
    if (a.t === 'call') {
      if (ev >= 0) return strong && eq > fair + .38 ? E(last ? 'minor' : 'ok', `${base}，已經大幅領先，${last ? '河牌應該加注多收一點' : '加注可以收更多，跟注也能引誘對手繼續下注'}。`, best) : E('good', `${need}，你${base}，跟注划算。`, best);
      const g = lvl(-ev); return E(g, g === 'ok' ? `${need}，你${base}，很接近，跟或棄都可以。` : `${need}，但你${base}${draw > .15 && !last ? '（含聽牌）' : ''}，長期跟下去會虧。`, best, -ev);
    }
    if (eq > fair + .24) return E('good', `${base}，領先很多，加注收價值是好打法。`, best);
    if (draw > .15 && !last) return E('ok', `你有聽牌，加注當半詐唬可以，被跟注也還有機會。`, best);
    if (eq > fair + .08) return E(last ? 'minor' : 'ok', `${base}，加注後比你差的牌多半會棄，通常跟注就好。`, { t: 'call' });
    const risk = a.to - s.P[i].bet;
    return E(risk > pot * .8 ? 'bad' : 'minor', `${base}，又沒有好的聽牌。對手已經下注表示有牌，這時加注詐唬成功率不高。`, best, 0);
  }
  if (a.t === 'fold') return E('bad', '不用付錢就能繼續，不需要棄牌。', { t: 'check' });
  const val = eq > fair + .20;
  if (a.t === 'check') {
    if (eq > fair + .27 && last && inPos) return E(eq > fair + .36 ? 'bad' : 'minor', `${base}，河牌最後一個行動，過牌就收不到錢了，應該下注讓較差的牌跟。`, betRec(.6));
    if (eq > fair + .27 && inPos && !last) return E('minor', `${base}，領先很多。下注可以做大底池，也不讓對手免費追牌。`, betRec(.6));
    return E(val ? 'ok' : 'good', val ? `${base}，下注或過牌都可以。` : `${base}，過牌控制底池合理。`, val ? betRec(.5) : { t: 'check' });
  }
  const add = a.to - s.P[i].bet, f = add / pot;
  if (val) return f > 2 ? E('minor', `${base}，下注沒錯，但下到底池的 ${f.toFixed(1)} 倍太大，較差的牌不敢跟。`, betRec(.7)) : E('good', `${base}，下注收價值是好打法。`, betRec(.6));
  if (draw > .15 && !last) return E('good', `你有聽牌，下注可以直接拿下底池，被跟注也還能追。`, betRec(.5));
  if (eq > fair - .08) return last && f > .4 ? E('minor', `${base}，屬於中等牌。河牌下注會讓更差的牌棄掉、更好的牌跟，過牌比牌比較好。`, { t: 'check' }) : E(f > 1.3 ? 'minor' : 'ok', `${base}，中等牌小注可以，過牌也可以${f > 1.3 ? '，但這個尺寸太大' : ''}。`, { t: 'check' });
  if (opp > 1) return E(f > .6 ? 'bad' : 'minor', `${base}，還有 ${opp} 個對手，詐唬要全部人都棄牌才會成功，很難。`, { t: 'check' });
  const stn = styleOf(rg[0].i) === 'station';
  if (stn) return E(f > .6 ? 'bad' : 'minor', `${base}。對手是跟注站，很少棄牌，不要對他詐唬。`, { t: 'check' });
  return E(f > 1.3 ? 'minor' : 'ok', `這是詐唬。對手只有一個，偶爾這樣打可以${f > 1.3 ? '，但下注太大，失敗時虧太多' : '，但不要每次都做'}。`, { t: 'check' });
}

// 從某個決定點，把不同打法各模擬多次，比較平均輸贏（相對於現在就棄牌）
export async function compare(h, k, options, { hero = 0, trials = 200, onProgress, budget = 14 } = {}) {
  const base = rebuild(h, k), rg = rangesFor(base, hero, j => h.players[j].style), S = rg.map(r => sampler(r.w));
  const who = j => j === hero ? { style: 'tag', level: 'hard' } : h.players[j], shown = boardOf(base), stat = options.map(() => [0, 0]);
  let t0 = Date.now(), n = 0;
  for (let t = 0; t < trials; t++) {
    const used = new Set([...base.holes[hero], ...shown]), holes = base.holes.map((x, j) => j === hero ? x : null); let ok = true;
    for (let j = 0; j < S.length && ok; j++) { let q, tr = 0; do q = S[j](); while ((used.has(CA[q]) || used.has(CB[q])) && ++tr < 60); if (tr >= 60) ok = false; else { holes[rg[j].i] = [CA[q], CB[q]]; used.add(CA[q]); used.add(CB[q]); } }
    if (!ok) continue;
    const deck = shuffled(rnd).filter(c => !used.has(c)), brd = shown.slice(); while (brd.length < 5) brd.push(deck.pop());
    for (let j = 0; j < holes.length; j++) if (!holes[j]) holes[j] = [deck.pop(), deck.pop()];
    options.forEach((o, x) => {
      const s = clone(base); s.holes = holes; s.board = brd; act(s, o);
      while (!s.done) act(s, decide(s, who, 50));
      const v = s.net[hero] + base.P[hero].total; stat[x][0] += v; stat[x][1] += v * v;
    });
    n++;
    if (Date.now() - t0 > budget) { onProgress?.(t / trials); await new Promise(r => setTimeout(r)); t0 = Date.now(); }
  }
  return options.map((o, x) => { const m = stat[x][0] / n; return { o, ev: m, err: 1.96 * Math.sqrt(Math.max(0, stat[x][1] / n - m * m) / n) }; });
}
