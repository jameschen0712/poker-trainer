// 檢討：看「當下的決定對不對」，只用當時看得到的資訊，不看對手底牌和結果
import { rebuild, legal, effPot, boardOf, act, clone, posOf, POSNAME } from './engine.js';
import { preflopSpot, pctOf, rangesFor, equity, profile, sampler, pushRange, CA, CB } from './range.js';
import { decide, raiseTo, preflopRaise, entered, facingAllin, options, inPos } from './bot.js';
import { shuffled, rnd, setRng, RANKS } from './cards.js';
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
// 回傳 {g, why, best, loss, w, eq?, odds?, maxWin}
// g: good 好 / ok 兩種都可以 / minor 小失誤 / bad 失誤；loss 是估計少賺的籌碼（100 = 1BB）；w 難度權重 .25～2
// styleOf(座位) 可回傳玩家物件 {style, level}（建議，說明會考慮對手強弱）或只有風格字串
// 同一手牌的同一個決定，每次評都要一樣：模擬用牌面算出來的固定亂數，評完換回去
export function judge(s, a, styleOf, iters = 1500) {
  let x = 2166136261; const mix = v => { x = Math.imul(x ^ (v + 1), 16777619) >>> 0; };
  [...s.holes[s.toAct], ...boardOf(s), s.button, s.street, s.actions.length, s.curBet].forEach(mix);
  const was = rnd; setRng(() => { x = (x + 0x6d2b79f5) >>> 0; let t = Math.imul(x ^ x >>> 15, 1 | x); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; });
  try { return judgeNow(s, a, styleOf, iters); } finally { setRng(was); }
}
function judgeNow(s, a, styleOf, iters) {
  const L = legal(s), i = s.toAct;
  const out = L.canCheck && a.t === 'fold' ? { g: 'bad', why: '不用付錢就能繼續，別急著丟牌。', best: { t: 'check' }, loss: Math.round(effPot(s, i) * .2), w: 1 }
    : s.street ? post(s, a, i, L, styleOf, iters) : a.t !== 'raise' && L.toCall && (facingAllin(s, L) || L.toCall >= 1500) ? price(s, a, i, L, styleOf, iters) : pre(s, a, i, L);
  if (out.best.t === 'raise') { const to = Math.round(out.best.to); out.best = { t: 'raise', to, ...(to === L.maxTo ? { allin: true } : {}) }; }
  out.why = airy(out.why); out.loss = out.g === 'good' ? 0 : Math.max(0, Math.round(out.loss || 0));
  // 失誤至少算一個完整的決定，不會因為題目簡單就變便宜
  if (!s.street && a.t === 'fold' && L.toCall <= 300) out.w = Math.min(out.w, .32); // 便宜的時候丟牌看不出什麼本事
  const w = Math.max(out.w ?? 1, out.g === 'bad' ? (s.street || L.toCall > 300 ? 1.2 : a.t === 'fold' ? .45 : .7) : out.g === 'minor' ? (s.street || L.toCall > 300 ? .8 : a.t === 'fold' ? .3 : .45) : 0); out.w = Math.round(Math.max(.25, Math.min(2, w)) * 20) / 20;
  out.maxWin = effPot(s, i); return out;
}
// 「100 手裡大約排第 36」；後段的牌直接說比較差
const rank = (h, p) => p > .6 ? `${handName(h)}比大多數起手牌差` : `${handName(h)}在 100 手裡大約排第 ${Math.max(1, Math.ceil(p * 100))}`;
const freeCap = (limpers, hu) => hu ? .45 : .35 / (1 + .3 * Math.max(0, limpers - 1)); // 大盲免費看牌時，加注至少要這麼前面
function pre(s, a, i, L) {
  const sp = preflopSpot(s, i, s.actions, L.toCall, s.curBet, s.P[i].stack), hole = s.holes[i], p = pctOf(hole, sp.ord), me = posText(s, i);
  const top = rank(hole, p), near = t => Math.abs(p - t) <= Math.min(.08, t * .22 + .012), free = L.canCheck, again = sp.raises ? '再加注' : '加注';
  const best = p <= sp.r && L.canRaise ? 'raise' : p <= sp.c ? (free ? 'check' : 'call') : free ? 'check' : 'fold';
  const who = sp.opener >= 0 ? posText(s, sp.opener) : '', push = sp.shove && sp.raises < 3, wide = sp.c > sp.r * 1.1 && !free, crowd = sp.callers ? `，已經有 ${sp.callers} 個人跟` : '', pr = pc(Math.max(.01, sp.r)), pcall = pc(sp.c);
  const rule = push && !free ? `有效籌碼只有 ${bb(sp.eff * 100)}，${wide ? `大約用前 ${pr} 全下、前 ${pcall} 跟著看翻牌` : `不是全下就是棄牌，這裡大約用前 ${pr} 全下`}` : {
    open: `${me}第一個進池，大約打前 ${pr}`, limped: `前面有人只跟大盲，${me}大約拿前 ${pr} 加注${wide ? `、前 ${pcall} 跟著看` : ''}`, bbopt: `大盲可以免費看牌，${sp.limpers > 2 ? '人這麼多，' : ''}要很好的牌才加注`,
    vsopen: `${who}加注到 ${bb(s.curBet)}${crowd}，${me}大約玩前 ${pcall}`,
    vs3bet: `被再加注到 ${bb(s.curBet)}，AK、一對 Q 以上${s.n === 2 ? '這類牌' : ''}可以再加注，${p <= sp.r ? '這手就是其中之一' : `大約前 ${pcall} 可以跟`}`,
    vs4bet: `加注到第四次以上，AK、一對 Q 以上敢全下，${p <= sp.r ? '這手就是其中之一' : `其他大約前 ${pcall} 可以跟`}` }[sp.kind];
  const rec = best === 'raise' ? preflopRaise(s, L, sp) : { t: best };
  // 難度權重：離分界線越遠越簡單
  const edge = best === 'fold' ? (p - sp.c) / (.06 + sp.c * .45) : best === 'raise' ? (sp.r - p) / Math.max(.02, sp.r * .8) : best === 'check' ? (free && p < sp.r * 1.5 ? .5 : 2) : Math.min(sp.c - p, 9) / Math.max(.04, sp.c * .8);
  const hot = Math.min(1, .62 + Math.max(0, s.curBet - 100) / 1200); // 第一個進池最平常，面對大注才是考驗
  const w = best === 'fold' || best === 'check' ? Math.max(.25, (1.25 - 1.1 * edge) * hot) : Math.max(.55, 1.3 - .6 * edge) * hot + (a.t === 'fold' ? 0 : Math.min(.7, L.toCall / 2500) + .1);
  const R = (g, why, loss = 0) => ({ g, why, best: rec, loss, w }), over = Math.max(0, p - sp.c);
  if (a.t === 'raise') {
    const std = preflopRaise(s, L, { ...sp, shove: false }).to, big = a.to / std, all = a.to === L.maxTo, put = a.to / (s.P[i].bet + s.P[i].stack), nuts = pctOf(hole, 'big') <= (s.n === 2 ? .05 : .027);
    const cost = sp.shove && all ? Math.max(20, (p - sp.r) * (sp.hu ? 120 : 260) * Math.max(1, sp.eff / 10)) : Math.max(100, Math.min(a.to * .3, 2500)); // 短碼推寬一點，其實差不多
    if (!sp.short && put > .4 && !nuts) return R('bad', `${top}。這一下把 ${pc(put)} 的籌碼押進去了，被跟的時候對手幾乎都比你好。${best === 'raise' ? `加注到 ${bb(rec.to)} 就夠。` : `這裡${best === 'fold' ? '棄牌' : free ? '免費看牌' : '跟注'}就好。`}`, cost);
    if (free && p > freeCap(sp.limpers, sp.hu) && !sp.shove) return R(big > 2.2 ? 'bad' : 'minor', `${top}。大盲可以免費看牌${sp.limpers > 2 ? '，而且人很多' : ''}，不用拿這種牌花錢把底池做大。`, big > 2.2 ? cost : 60);
    if (best === 'raise') {
      if (sp.shove && !all && !free) return R('ok', `${top}，該出手沒錯。但有效籌碼只有 ${bb(sp.eff * 100)}，直接全下更乾脆，不會被反推到兩難。`);
      const fine = sp.short && pctOf(hole, 'push') <= pushRange(sp.pos, sp.hu, sp.eff);
      if (!sp.shove && !fine && big > 1.6 && !(sp.raises > 1 && nuts)) return big > 2.2 ? R('minor', `${top}，加注對，但尺寸太大，${bb(std)} 左右就夠。差的牌全嚇跑，只剩更強的會跟你。`, Math.min(600, a.to * .12)) : R('ok', `${top}，加注對，尺寸稍微大了點，${bb(std)} 左右就夠。`);
      return R('good', `${top}。${rule}，${all ? '全下' : '加注'}很好。`);
    }
    if (sp.raises > 1 && !sp.shove) return p <= sp.r * 1.3 ? R('ok', `${top}。${rule}，這手再加注有點兇，但說得過去。`) : R(big > 2.2 ? 'bad' : 'minor', `${top}。${rule}。再加注上去，差的牌會走、留下的都比你好，${best === 'fold' ? '棄牌' : '跟注'}就好。`, Math.min(cost, 300));
    if ((near(sp.r) || (sp.kind !== 'open' && p <= sp.c && !(all && !sp.short))) && (big <= 1.6 || (all && sp.short))) return R('ok', `${top}。${rule}，這樣打有點兇，但說得過去。`);
    if (big > 1.6 && p <= sp.c && sp.kind !== 'open') return R(big > 2.2 ? 'bad' : 'minor', `${top}。這種牌偶爾可以加注，但下到 ${bb(a.to)} 太大了，失敗一次虧很多。`, big > 2.2 ? cost : 80);
    return R(p > sp.r * 2 + .05 && cost >= 60 || (big > 2.2 && !sp.shove) || (all && a.to > 2500) ? 'bad' : 'minor', `${top}。${rule}，用這手${all ? '全下' : '加注'}太鬆了，被跟多半落後。`, cost);
  }
  if (a.t === 'fold') {
    if (best === 'fold') return R('good', `${top}。${rule}，丟掉沒錯。`);
    if (near(sp.c)) return R('ok', `${top}。${rule}，剛好在邊緣，丟掉也行。`);
    return R(p <= sp.c * .45 && p < .25 ? 'bad' : 'minor', `${top}。${rule}${p <= sp.r && sp.raises > 1 ? '' : '，這手夠好'}，丟掉太可惜。`, Math.min(250, 100 * (1 - p / sp.c)) * Math.max(1, L.toCall / 400));
  }
  if (a.t === 'check') return best === 'raise' && !near(sp.r) && p <= freeCap(sp.limpers, sp.hu) ? R('minor', `${top}，可以加注，讓想便宜看牌的人付錢。`, 70) : R('good', '免費看翻牌，很好。');
  const cheap = Math.max(20, L.toCall * Math.min(1, over * 1.1));
  if (sp.kind === 'open') return near(sp.r) && (sp.pos === 'SB' || sp.hu) && !sp.shove ? R('ok', `${top}，補齊大盲還行，加注通常更好。`)
    : p <= sp.r ? R('minor', `${top}。要玩就${sp.shove ? '直接全下' : '加注'}，才有機會當場收下盲注；只跟大盲等於放人便宜進來。`, 40)
      : R(near(sp.r) || cheap < 45 ? 'minor' : 'bad', `${top}。${rule}，這手直接丟掉，別只跟大盲進池。`, cheap);
  if (best === 'raise') return p <= sp.r * .5 && sp.kind !== 'vs3bet' && sp.kind !== 'vs4bet' ? R('minor', `${top}，強到該${sp.shove ? '全下' : again}，把底池做大。`, 80) : R('ok', `${top}，跟注或${sp.shove || rec.to === L.maxTo ? '全下' : again}都可以。${sp.kind === 'vs3bet' ? '只跟能藏住牌力，再加注能把底池做大。' : ''}`);
  if (best === 'call') return R('good', `${top}。${rule}，跟注剛好。`);
  if (near(sp.c)) return R('ok', `${top}。${rule}，剛好在邊緣，跟一次也行。`);
  return R(p > sp.c * 1.8 + .05 && cheap >= 45 ? 'bad' : 'minor', `${top}。${rule}，跟這手太鬆了。`, cheap); // 只付一點點的時候，差距很小，不算大錯
}
const grade = (loss, pot) => loss < Math.max(90, pot * .07) ? (loss < Math.max(25, pot * .02) ? 'good' : 'ok') : loss < Math.max(300, pot * .18) ? 'minor' : 'bad';
const eqp = x => Math.max(1, Math.min(99, Math.round(x * 100))) + '%'; // 沒有 0% 或 100% 的把握
const deal = (L, pot, odds) => `跟 ${bb(L.toCall)} 搶 ${bb(pot)}，勝率要 ${pc(odds)} 才划算`;
const have = (eq, odds, tail = '') => `你大約有 ${eqp(eq)} 勝率${tail}${eqp(eq) === pc(odds) ? '，幾乎打平' : ''}`;
// 差距小於模擬本身的誤差時，最多只算小失誤
const noisy = (loss, L, pot, iters) => loss < 1.96 * Math.sqrt(.25 / iters) * (pot + L.toCall) * 1.4;
// 每個決定的難度：越接近打平、底池越大越重
const weigh = (gap, pot, stake) => Math.max(.3, 1.25 - Math.min(1, Math.abs(gap) / Math.max(150, pot * .35)) * .85) + Math.min(.75, Math.max(pot, stake * 1.5) / 9000);
// 翻牌前面對全下或很大的注：直接用勝率比賠率
function price(s, a, i, L, styleOf, iters) {
  const pot = effPot(s, i), rg = entered(s, rangesFor(s, i, styleOf)), eq = equity(s.holes[i], [], rg, iters), all = facingAllin(s, L), odds = L.toCall / (pot + L.toCall);
  const real = all ? eq : eq * (inPos(s, i) ? .97 : .92), ev = real * (pot + L.toCall) - L.toCall, name = handName(s.holes[i]), obvious = pctOf(s.holes[i], 'push') > .6 && ev < 0;
  const say = `${deal(L, pot, odds)}。${name}對上${all ? '對手的全下範圍' : '對手的範圍'}大約有 ${eqp(eq)}${eqp(eq) === pc(odds) ? '，幾乎打平' : ''}`;
  const sp = preflopSpot(s, i, s.actions, L.toCall, s.curBet, s.P[i].stack), jam = !all && L.canRaise && pctOf(s.holes[i], 'big') <= (s.n === 2 ? .036 : .026);
  const best = jam ? preflopRaise(s, L, { ...sp, shove: true }) : { t: ev > 0 ? 'call' : 'fold' }, x = { best, eq, odds, w: obvious ? .35 : weigh(ev, pot, L.toCall) };
  const good = a.t === 'call' ? ev : -ev; let g = good >= 0 ? 'good' : grade(-good, pot); if (g === 'bad' && noisy(-good, L, pot, iters)) g = 'minor';
  if (jam && a.t === 'call') return { g: ev >= 0 ? 'ok' : g, why: `${say}。這手強到可以直接全下，跟注也行。`, ...x, loss: Math.max(0, -good) };
  if (good >= 0 || g === 'good') return { g: 'good', why: `${say}，${a.t === 'call' ? '跟得好' : '棄得對'}。`, ...x };
  if (g === 'ok') return { g, why: `${say}，差一點點而已，跟或棄都行。`, ...x, loss: -good };
  return { g, why: `${say}，${a.t === 'call' ? '跟下去長期會虧' : '丟掉太可惜'}。`, ...x, loss: -good };
}
const top = b => b.length ? b.reduce((x, y) => y.ev > x.ev ? y : x) : null;
// 很少棄牌的對手：跟注站和新手（超緊的新手例外，他一看到下注就躲）
const sticky = p => profile(p).adj <= -.06;
function post(s, a, i, L, styleOf, iters) {
  const pot0 = effPot(s, i), P = s.P[i], uniq = v => [...new Set(v)];
  const sizes = !L.canRaise ? [] : uniq([...(a.t === 'raise' ? [a.to] : []), ...(L.toCall ? [raiseTo(L, s.curBet * 3).to] : [.33, .6, 1].map(f => raiseTo(L, P.bet + pot0 * f).to))]);
  const o = options(s, i, L, styleOf, iters, sizes), { eq, draw, opp, last, ip, fair, pot } = o, mine = a.t === 'raise' ? o.bets.find(b => b.to === a.to) : null;
  const odds = L.toCall / (pot + L.toCall), win = `你大約有 ${eqp(eq)} 勝率`, drawy = draw > .15 && !last, tight = Math.max(90, pot * .07), stake = mine ? mine.add : L.toCall;
  const clear = Math.min(1, Math.abs(eq - fair) / .38), w = L.toCall ? weigh(o.pass, pot, stake) + (eq > odds && eq < .85 ? .1 : 0) : (a.t === 'check' && eq < fair + .12 ? .28 : Math.max(.4, 1.05 - clear * .5)) + Math.min(.75, Math.max(pot, stake) / 9000);
  const E = (g, why, best, loss = 0) => ({ g: g === 'bad' && noisy(loss, L, pot, iters) ? 'minor' : g, why, best, eq, odds, loss, w, ...(mine ? { ev: Math.round(mine.ev) } : {}) }), check = { t: 'check' };
  const sk = o.rg.find(r => sticky(styleOf(r.i))), pl = sk && styleOf(sk.i), stn = !!sk, they = !sk ? '' : pl.level === 'easy' ? (pl.style === 'station' ? '他是愛跟的新手，幾乎不棄牌' : '他是新手，很少棄牌') : '他很愛跟，很少棄牌';
  // 上一街主動下注的人還在、而且等一下才輪到他：強牌先過牌給他打是標準打法
  const before = s.actions.filter(x => x.street === s.street - 1 && x.t === 'raise').at(-1), boss = !L.toCall && !ip && before && before.i !== i && !s.P[before.i].folded && !s.P[before.i].allin;
  // 前面幾街都沒人下注、一路過牌過來
  let quiet = 0; for (let k = s.street - 1; k > 0 && !s.actions.some(x => x.street === k && x.t === 'raise'); k--) quiet++;
  if (L.toCall) {
    const ev = o.pass, up = top(o.bets), strong = up && eq > fair + .30 && up.ev > ev, raise = strong ? { t: 'raise', to: up.to } : null, best = raise || { t: ev > 0 ? 'call' : 'fold' }, d = deal(L, pot, odds), mineEq = have(eq, odds, drawy ? '（算進聽牌）' : '');
    if (a.t === 'fold') {
      if (ev <= 0) return E('good', `${d}，${have(eq, odds)}，棄得漂亮。`, best);
      const g = grade(ev, pot); return g === 'good' || g === 'ok' ? E('ok', `${d}，${have(eq, odds)}。很接近，跟或棄都行。`, best) : E(g, `${d}，${mineEq}，丟掉太可惜。`, best, ev);
    }
    if (a.t === 'call') {
      if (ev >= 0) {
        if (strong && eq > fair + .36 && up.ev - ev > tight) return E(last ? 'minor' : 'ok', last ? `${win}，領先很多。河牌沒有下一次機會了，加注多收一點。` : `${win}，領先很多，加注能收更多；想設陷阱只跟也行。`, best, last ? up.ev - ev : 0);
        return E('good', `${d}，${have(eq, odds)}，跟得划算。`, strong ? best : { t: 'call' });
      }
      const g = grade(-ev, pot); return g === 'good' || g === 'ok' ? E('ok', `${d}，${have(eq, odds)}。很接近，跟或棄都行。`, best) : E(g, `${d}，但${mineEq}，一直這樣跟會慢慢輸。`, best, -ev);
    }
    const loss = Math.max(0, ev) - mine.ev;
    if (eq > fair + .24) return loss < tight || eq > fair + .33 ? E('good', `${win}，領先就加注收錢，打得好。`, { t: 'raise', to: a.to }) : E('ok', `${win}，加注可以，跟注也很好。`, { t: 'call' });
    const alt = { t: ev > 0 ? 'call' : 'fold' };
    if (drawy && loss < pot * .25) {
      const why = opp > 1 ? `後面還有 ${opp} 個對手，很難讓所有人都放棄` : stn ? they : s.street === 2 ? '只剩一張牌可以追' : '';
      if (!why) return E('ok', '有聽牌時加注，可以逼對手放棄，被跟也還追得到。偶爾用就好。', alt);
      return eq > fair - .06 ? E('ok', `${why}，這次加注主要靠中牌贏，不是靠嚇跑人。${ev > 0 ? '跟注' : '棄牌'}比較穩。`, alt) : E('minor', `${why}，拿聽牌加注的好處變小了，${ev > 0 ? '便宜跟著看就好' : '價錢不對就棄牌'}。`, alt, Math.max(loss, pot * .07));
    }
    if (loss < (last ? -tight : 0) && !stn) return E('ok', `這次加注是半賭他會棄，算得過去，但${ev > 0 ? '跟注' : '棄牌'}比較穩。`, alt);
    let g = grade(loss, pot); if (g === 'good' || g === 'ok') g = 'minor';
    if (eq > fair + .05 && !last && loss < Math.max(25, pot * .02)) return E('ok', `${win}，跟注和加注差不多。加注能收更多，但也會嚇跑比你差的牌。`, { t: 'call' }, loss);
    return eq > fair + .05 ? E(last ? g : 'minor', `${win}，但加注後比你差的會走、比你好的會留下，跟注就好。`, { t: 'call' }, loss) : E(g, `${win}。${stn ? they + '，' : '對手已經下注說他有牌，'}這時硬加注很難把他嚇跑。`, alt, Math.max(loss, pot * .07));
  }
  const b = top(o.bets.filter(x => x !== mine || o.bets.length === 1 || eq < fair)) || mine, rec = b && { t: 'raise', to: b.to }, value = eq > fair + .12;
  if (a.t === 'check') {
    const gain = b ? b.ev - o.pass : 0;
    if (b && quiet && eq > .84 && eq > fair + .3 && (last || s.street === 2)) {
      const bad = last && quiet > 1 && eq > .92;
      return E(bad ? 'bad' : 'minor', `${win}。前面都沒人下注，等他先打已經等不到了，${last ? '河牌再過牌就一毛都收不到。' : '現在就要自己下注把底池做大。'}`, rec, Math.max(gain, pot * (bad ? .3 : .12)));
    }
    if (boss && eq > fair + .16) return E('good', `${win}。攻方在你後面，先過牌等他下注，再加注或跟注，這樣最賺。`, check);
    if (!value || gain < tight || eq < fair + .16) return E('good', value ? `${win}，過牌控制底池也很好。` : drawy ? (ip ? '有聽牌，免費看下一張很划算。' : '有聽牌，先過牌看對手怎麼打。') : `${win}，沒必要硬撐，過牌很好。`, check);
    const g = eq < fair + .2 ? 'ok' : last ? (ip ? grade(gain, pot) : eq > fair + .35 ? 'minor' : 'ok') : eq > fair + .25 && ip ? 'minor' : 'ok';
    if (g === 'ok' || g === 'good') return E('ok', `${win}，下注能多收一點，過牌也說得過去。`, rec, gain);
    return E(g, last ? (ip ? `${win}，而且你最後行動，過牌就收不到錢了。下注讓差一點的牌付錢。` : `${win}，河牌沒有下一次機會了，別只等他下注，自己先下注收錢。`) : `${win}，領先時別讓對手免費追牌，下注把底池做大。`, rec, gain);
  }
  const loss = Math.max(o.pass, value && b ? b.ev : -Infinity) - mine.ev, f = mine.add / pot, g = grade(loss, pot), okay = g === 'good' || g === 'ok';
  if (value) {
    if (f > 1.6 && !okay) return E(g === 'bad' && eq > fair + .3 ? 'minor' : g, `${win}，下注對，但下到底池的 ${f.toFixed(1)} 倍，差的牌不敢跟。`, rec, loss);
    if (boss && !quiet) return E(okay || eq > fair + .3 ? 'ok' : 'minor', `${win}。可以下注，但攻方在你後面，先過牌等他下注通常更賺。`, check, okay ? 0 : loss);
    if (okay || eq > fair + .22) return E(okay ? 'good' : 'ok', last && eq < fair + .25 ? `${win}，小贏的牌也敢收錢，這就是薄價值。` : `${win}，領先就下注收錢，很好。`, { t: 'raise', to: a.to });
    if (o.pass - mine.ev < tight && f < 1) return E('ok', `${win}，下注可以，${b.ev > o.pass + tight ? `下 ${bb(b.add)} 左右會更好` : '過牌也行'}。`, b.ev > o.pass ? rec : check);
    const chk = o.pass >= b.ev; return E('minor', `${win}，牌不錯，但${chk ? '下注後會跟的多半比你好，過牌就好' : `這個尺寸不對，下 ${bb(b.add)} 左右比較好`}。`, chk ? check : rec, loss);
  }
  if (drawy && loss < pot * .2) return !stn && opp === 1 ? E('good', '有聽牌就主動下注：對手可能直接放棄，被跟也還追得到。', { t: 'raise', to: a.to }) : E('ok', `有聽牌可以下注把底池做大，但${opp > 1 ? '人多' : '他很少棄牌'}，要靠中牌才贏，過牌看牌也很好。`, check);
  if (eq > fair - .10) {
    if (okay && !(last && f > .5)) return E('ok', `${win}，中等牌下小注可以，過牌也行。`, check);
    return E(g === 'bad' && !last ? 'minor' : okay ? 'ok' : g, `${win}，不上不下的牌。${last ? '下注只會趕走更差的、留下更好的，過牌比牌就好。' : '下太大會讓自己難受，過牌或小注就好。'}`, check, loss);
  }
  if (opp > 1) return E(okay ? 'minor' : g, `還有 ${opp} 個對手，詐唬要全部人都棄才成功，太難了。`, check, Math.max(loss, pot * .07));
  if (stn) return E(okay ? 'minor' : g, `${they}，不要對他詐唬。等有牌再下注，他會付錢。`, check, Math.max(loss, pot * .07));
  if (okay) return E('ok', `這是詐唬，估計他 ${eqp(mine.fold)} 會棄，偶爾打可以，別每次都來。`, check);
  return E(g, `這是詐唬，但${f > 1.2 ? '下太大，失敗一次要虧很多' : `他大約只有 ${eqp(mine.fold)} 會棄，不太划算`}。`, check, loss);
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
