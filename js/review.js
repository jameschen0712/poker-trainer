// 檢討：看「當下的決定對不對」，只用當時看得到的資訊，不看對手底牌和結果
import { rebuild, legal, effPot, boardOf, act, clone, posOf, POSNAME } from './engine.js';
import { preflopSpot, pctOf, rangesFor, equity, profile, sampler, pushRange, CA, CB } from './range.js';
import { decide, raiseTo, preflopRaise, entered, facingAllin, options, inPos } from './bot.js';
import { shuffled, rnd, RANKS } from './cards.js';
export const ST = ['翻牌前', '翻牌', '轉牌', '河牌'];
const bb = x => { const v = Math.round(x / 10) / 10; return (Number.isInteger(v) ? v : v.toFixed(1)) + 'BB'; };
const pc = x => Math.round(x * 100) + '%';
export const actText = a => a.t === 'fold' ? '棄牌' : a.t === 'check' ? '過牌' : a.t === 'call' ? '跟注 ' + bb(a.toCall) : (a.allin ? '全下 ' : a.curBet ? '加注到 ' : '下注 ') + bb(a.to);
// 起手牌的口語講法：AK 同花、10-6 不同花、一對 7（一對後面留一個空格，方便接中文）
export const handName = h => {
  const r = h.map(c => c >> 2).sort((a, b) => b - a).map(x => RANKS[x].replace('T', '10'));
  return r[0] === r[1] ? `一對 ${r[0]} ` : `${r.join(r.includes('10') ? '-' : '')} ${(h[0] & 3) === (h[1] & 3) ? '同花' : '不同花'}`;
};
// 中文和英文字母之間留一個空格
export const airy = t => t.replace(/([\u4e00-\u9fff])([A-Za-z])/g, '$1 $2').replace(/([A-Za-z])([\u4e00-\u9fff])/g, '$1 $2');
const posText = (s, i) => s.n === 2 ? (posOf(s, i) === 'BTN' ? '單挑莊家位' : '單挑大盲') : POSNAME[posOf(s, i)].replace(/（.*/, '');

export function reviewHand(h, hero = 0, iters = 1500) {
  const out = [];
  h.actions.forEach((a, k) => { if (a.i === hero) out.push({ k, street: a.street, a, ...judge(rebuild(h, k), a, j => h.players[j], iters) }); });
  return out;
}
// g: good 好 / ok 兩種都可以 / minor 小失誤 / bad 失誤；loss 是估計少賺的籌碼（100 = 1BB）
// styleOf 可回傳風格字串或玩家物件 {style, level}
export function judge(s, a, styleOf, iters = 1500) {
  const L = legal(s), i = s.toAct;
  const out = L.canCheck && a.t === 'fold' ? { g: 'bad', why: '不用付錢就能繼續，別急著丟牌。', best: { t: 'check' }, loss: Math.round(effPot(s, i) * .2) }
    : s.street ? post(s, a, i, L, styleOf, iters) : a.t !== 'raise' && L.toCall && (facingAllin(s, L) || L.toCall >= 1500) ? price(s, a, i, L, styleOf, iters) : pre(s, a, i, L);
  if (out.best.t === 'raise') { const to = Math.round(out.best.to); out.best = { t: 'raise', to, ...(to === L.maxTo ? { allin: true } : {}) }; }
  out.why = airy(out.why); out.loss = out.g === 'good' ? 0 : Math.max(0, Math.round(out.loss || 0));
  return out;
}
function pre(s, a, i, L) {
  const sp = preflopSpot(s, i, s.actions, L.toCall, s.curBet, s.P[i].stack), p = pctOf(s.holes[i]), me = posText(s, i), n = s.P.length;
  const top = `${handName(s.holes[i])}大約是前 ${Math.max(1, Math.ceil(p * 100))}% 的牌`, near = t => Math.abs(p - t) <= Math.min(.08, t * .22 + .012);
  const best = p <= sp.r && L.canRaise ? 'raise' : p <= sp.c ? (L.canCheck ? 'check' : 'call') : L.canCheck ? 'check' : 'fold', free = L.canCheck;
  const who = sp.opener >= 0 ? posText(s, sp.opener) : '', push = sp.shove && sp.raises < 3;
  const rule = push && sp.kind !== 'bbopt' && sp.r > 0 ? `有效籌碼只有 ${bb(sp.eff * 100)}，${sp.c > sp.r * 1.1 ? `大約用前 ${pc(sp.r)} 全下、前 ${pc(sp.c)} 跟著看翻牌` : `不是全下就是棄牌，這裡大約用前 ${pc(Math.max(.01, sp.r))} 全下`}` : {
    open: `${me}第一個進池，大約打前 ${pc(sp.r)}`, limped: `前面有人只跟大盲，${me}大約拿前 ${pc(sp.r)} 加注`, bbopt: '大盲可以免費看牌',
    vsopen: `${who}加注到 ${bb(s.curBet)}，${me}大約玩前 ${pc(sp.c)}`, vs3bet: `被再加注到 ${bb(s.curBet)}，大約只留前 ${pc(sp.c)}`, vs4bet: '加注到第四次以上，只剩最頂的幾手牌能玩' }[sp.kind];
  const rec = best === 'raise' ? preflopRaise(s, L, sp) : { t: best }, unit = Math.max(100, L.toCall);
  const R = (g, why, k = 1) => ({ g, why, best: rec, loss: g === 'bad' ? k * unit * .55 : g === 'minor' ? k * unit * .22 : 0 });
  if (a.t === 'raise') {
    const std = preflopRaise(s, L, { ...sp, shove: false }).to, big = a.to / std, all = a.to === L.maxTo;
    if (best === 'raise') {
      if (sp.shove && !all && !free) return R('ok', `${top}，該出手沒錯。但${rule.split('，')[0]}，直接全下更乾脆，不會被反推到兩難。`);
      if (!sp.shove && big > 2.2 && sp.raises < 2 && !(sp.short && p <= pushRange(sp.pos, sp.hu, sp.eff))) return R('minor', `${top}，加注對，尺寸太大。差的牌全嚇跑，只剩更強的會跟你。`, Math.min(6, big / 2));
      return R('good', `${top}。${rule}，${all ? '全下' : '加注'}很好。`);
    }
    if (near(sp.r) || (sp.kind !== 'open' && p <= sp.c && !(all && !sp.short))) return R('ok', `${top}。${rule}，這樣打有點兇，但說得過去。`);
    return R(p > sp.r * 2 + .05 || (all && a.to > 2500) ? 'bad' : 'minor', `${top}。${rule}，用這手${all ? '全下' : '加注'}太鬆了，被跟多半落後。`, Math.min(8, Math.max(1, a.to / 400)));
  }
  if (a.t === 'fold') {
    if (best === 'fold') return R('good', `${top}。${rule}，丟掉沒錯。`);
    if (near(sp.c)) return R('ok', `${top}。${rule}，剛好在邊緣，丟掉也行。`);
    return R(p <= sp.c * .45 ? 'bad' : 'minor', `${top}。${rule}，這手夠好，丟掉太可惜。`);
  }
  if (a.t === 'check') return best === 'raise' && !near(sp.r) ? R('minor', `${top}，可以加注，讓想便宜看牌的人付錢。`) : R('good', '免費看翻牌，很好。');
  if (sp.kind === 'open') return near(sp.r) && (sp.pos === 'SB' || sp.hu) && !sp.shove ? R('ok', `${top}，補齊大盲還行，加注通常更好。`)
    : p <= sp.r ? R('minor', `${top}。要玩就${sp.shove ? '直接全下' : '加注'}，才有機會當場收下盲注；只跟大盲等於放人便宜進來。`)
      : R(near(sp.r) ? 'minor' : 'bad', `${top}。${rule}，這手直接丟掉，別只跟大盲進池。`);
  if (best === 'raise') return p <= sp.r * .5 ? R('minor', `${top}，強到該${sp.shove ? '全下' : '再加注'}，把底池做大。`) : R('ok', `${top}，跟注或${sp.shove ? '全下' : '再加注'}都可以。`);
  if (best === 'call') return R('good', `${top}。${rule}，跟注剛好。`);
  if (near(sp.c)) return R('ok', `${top}。${rule}，剛好在邊緣，跟一次也行。`);
  return R(p > sp.c * 1.8 + .05 ? 'bad' : 'minor', `${top}。${rule}，跟這手太鬆了。`);
}
const grade = (loss, pot) => loss < Math.max(90, pot * .07) ? (loss < Math.max(25, pot * .02) ? 'good' : 'ok') : loss < Math.max(300, pot * .18) ? 'minor' : 'bad';
const deal = (L, pot, odds) => `跟 ${bb(L.toCall)} 搶 ${bb(pot)}，勝率要 ${pc(odds)} 才划算`;
// 翻牌前面對全下或很大的注：直接用勝率比賠率
function price(s, a, i, L, styleOf, iters) {
  const pot = effPot(s, i), rg = entered(s, rangesFor(s, i, styleOf)), eq = equity(s.holes[i], [], rg, iters), all = facingAllin(s, L), odds = L.toCall / (pot + L.toCall);
  const real = all ? eq : eq * (inPos(s, i) ? .97 : .92), ev = real * (pot + L.toCall) - L.toCall, name = handName(s.holes[i]);
  const say = `${deal(L, pot, odds)}。${name}對上${all ? '對手的全下範圍' : '對手的範圍'}大約有 ${pc(eq)}`, best = { t: ev > 0 ? 'call' : 'fold' }, x = { best, eq, odds };
  const good = a.t === 'call' ? ev : -ev, g = good >= 0 ? 'good' : grade(-good, pot);
  if (good >= 0 || g === 'good') return { g: 'good', why: `${say}，${a.t === 'call' ? '跟得好' : '棄得對'}。`, ...x };
  if (g === 'ok') return { g, why: `${say}，差一點點而已，跟或棄都行。`, ...x, loss: -good };
  return { g, why: `${say}，${a.t === 'call' ? '跟下去長期會虧' : '丟掉太可惜'}。`, ...x, loss: -good };
}
const top = b => b.length ? b.reduce((x, y) => y.ev > x.ev ? y : x) : null;
function post(s, a, i, L, styleOf, iters) {
  const pot0 = effPot(s, i), P = s.P[i], uniq = v => [...new Set(v)];
  const sizes = !L.canRaise ? [] : uniq([...(a.t === 'raise' ? [a.to] : []), ...(L.toCall ? [raiseTo(L, s.curBet * 3).to] : [.33, .6, 1].map(f => raiseTo(L, P.bet + pot0 * f).to))]);
  const o = options(s, i, L, styleOf, iters, sizes), { eq, draw, opp, last, ip, fair, pot } = o, mine = a.t === 'raise' ? o.bets.find(b => b.to === a.to) : null;
  const odds = L.toCall / (pot + L.toCall), win = `你大約有 ${pc(eq)} 勝率`, drawy = draw > .15 && !last, tight = Math.max(90, pot * .07);
  const E = (g, why, best, loss = 0) => ({ g, why, best, eq, odds, loss }), check = { t: 'check' };
  const stn = o.rg.some(r => { const q = profile(styleOf(r.i)); return q.adj <= -.08; });
  if (L.toCall) {
    const ev = o.pass, up = top(o.bets), strong = up && eq > fair + .30 && up.ev > ev, raise = strong ? { t: 'raise', to: up.to } : null, best = raise || { t: ev > 0 ? 'call' : 'fold' }, d = deal(L, pot, odds);
    if (a.t === 'fold') {
      if (ev <= 0) return E('good', `${d}，${win}，棄得漂亮。`, best);
      const g = grade(ev, pot); return g === 'good' || g === 'ok' ? E('ok', `${d}，${win}，很接近，跟或棄都行。`, best) : E(g, `${d}，${win}${drawy ? '（算進聽牌）' : ''}，丟掉太可惜。`, best, ev);
    }
    if (a.t === 'call') {
      if (ev >= 0) {
        if (strong && eq > fair + .36 && up.ev - ev > tight) return E(last ? 'minor' : 'ok', last ? `${win}，領先很多。河牌沒有下一次機會了，加注多收一點。` : `${win}，領先很多，加注能收更多；想設陷阱只跟也行。`, best, last ? up.ev - ev : 0);
        return E('good', `${d}，${win}，跟得划算。`, strong ? best : { t: 'call' });
      }
      const g = grade(-ev, pot); return g === 'good' || g === 'ok' ? E('ok', `${d}，${win}，很接近，跟或棄都行。`, best) : E(g, `${d}，但${win}${drawy ? '（算進聽牌）' : ''}，一直這樣跟會慢慢輸。`, best, -ev);
    }
    const loss = Math.max(0, ev) - mine.ev;
    if (eq > fair + .24) return loss < tight || eq > fair + .33 ? E('good', `${win}，領先就加注收錢，打得好。`, { t: 'raise', to: a.to }) : E('ok', `${win}，加注可以，跟注也很好。`, { t: 'call' });
    const alt = { t: ev > 0 ? 'call' : 'fold' };
    if (drawy && loss < pot * .25) return E('ok', '有聽牌時加注，可以逼對手放棄，被跟也還追得到。偶爾用就好。', alt);
    if (loss < (last ? -tight : 0)) return E('ok', `這次加注是半賭他會棄，算得過去，但${ev > 0 ? '跟注' : '棄牌'}比較穩。`, alt);
    let g = grade(loss, pot); if (g === 'good' || g === 'ok') g = 'minor';
    return eq > fair + .05 ? E(last ? g : 'minor', `${win}，但加注後比你差的會走、比你好的會留下，跟注就好。`, { t: 'call' }, loss) : E(g, `${win}。對手已經下注說他有牌，這時硬加注很難把他嚇跑。`, alt, Math.max(loss, pot * .07));
  }
  const b = top(o.bets.filter(x => x !== mine || o.bets.length === 1 || eq < fair)) || mine, rec = b && { t: 'raise', to: b.to }, value = eq > fair + .12;
  if (a.t === 'check') {
    const gain = b ? b.ev - o.pass : 0;
    if (!value || gain < tight || eq < fair + .16) return E('good', value ? `${win}，過牌控制底池也很好。` : drawy ? '有聽牌，免費看下一張很划算。' : `${win}，沒必要硬撐，過牌很好。`, check);
    const g = last ? (ip ? grade(gain, pot) : 'ok') : eq > fair + .25 && ip ? 'minor' : 'ok';
    if (g === 'ok' || g === 'good') return E('ok', `${win}，下注能多收一點，過牌也說得過去。`, rec, gain);
    return E(g, last ? `${win}，而且你最後行動，過牌就收不到錢了。下注讓差一點的牌付錢。` : `${win}，領先時別讓對手免費追牌，下注把底池做大。`, rec, gain);
  }
  const loss = Math.max(o.pass, value && b ? b.ev : -Infinity) - mine.ev, f = mine.add / pot, g = grade(loss, pot), okay = g === 'good' || g === 'ok';
  if (value) {
    if (f > 1.6 && !okay) return E(g === 'bad' && eq > fair + .3 ? 'minor' : g, `${win}，下注對，但下到底池的 ${f.toFixed(1)} 倍，差的牌不敢跟。`, rec, loss);
    if (okay || eq > fair + .22) return E(okay ? 'good' : 'ok', last && eq < fair + .25 ? `${win}，小贏的牌也敢收錢，這就是薄價值。` : `${win}，領先就下注收錢，很好。`, { t: 'raise', to: a.to });
    return E('minor', `${win}，牌不錯，但${last ? '下注後會跟的多半比你好，過牌比牌就好' : '這個尺寸會跟的多半比你好，過牌或小注就好'}。`, o.pass > b.ev ? check : rec, loss);
  }
  if (drawy && loss < pot * .2) return E('good', '有聽牌就主動下注：對手可能直接放棄，被跟也還追得到。', { t: 'raise', to: a.to });
  if (eq > fair - .10) {
    if (okay && !(last && f > .5)) return E('ok', `${win}，中等牌下小注可以，過牌也行。`, check);
    return E(g === 'bad' && !last ? 'minor' : okay ? 'ok' : g, `${win}，不上不下的牌。${last ? '下注只會趕走更差的、留下更好的，過牌比牌就好。' : '下太大會讓自己難受，過牌或小注就好。'}`, check, loss);
  }
  if (okay && opp === 1 && !stn) return E('ok', `這是詐唬，估計他 ${pc(mine.fold)} 會棄，偶爾打可以，別每次都來。`, check);
  if (opp > 1) return E(okay ? 'minor' : g, `還有 ${opp} 個對手，詐唬要全部人都棄才成功，太難了。`, check, Math.max(loss, pot * .07));
  if (stn) return E(okay ? 'minor' : g, '他很愛跟，不要對他詐唬。等有牌再下注，他會付錢。', check, Math.max(loss, pot * .07));
  return E(g, `這是詐唬，但${f > 1.2 ? '下太大，失敗一次要虧很多' : `他大約只有 ${pc(mine.fold)} 會棄，不太划算`}。`, check, loss);
}

// 從某個決定點，把不同打法各模擬多次，比較平均輸贏（相對於現在就棄牌）
export async function compare(h, k, options, { hero = 0, trials = 200, onProgress, budget = 14 } = {}) {
  const base = rebuild(h, k), rg = rangesFor(base, hero, j => h.players[j]), S = rg.map(r => sampler(r.w));
  const who = j => j === hero ? { style: 'tag', level: 'hard' } : h.players[j] || { style: 'tag', level: 'mid' }, shown = boardOf(base), stat = options.map(() => [0, 0]);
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
