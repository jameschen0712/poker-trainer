// 教練：從打過的牌整理玩家習慣（給電腦調整用）、決策分與弱點報告。純計算、不碰畫面。
// 手牌格式同 table.record：{players, button, start, holes, board, actions, net, rev?, t?}，玩家固定是 0 號
import { posOf } from './engine.js';
import { preflopSpot, strengthOf, MODEL0 } from './range.js';
const PTS = { good: 100, ok: 85, minor: 45, bad: 0 };
const isErr = r => r.g === 'minor' || r.g === 'bad';
const r3 = x => Math.round(x * 1000) / 1000;

// 一手牌的公開過程掃一遍，列出玩家每個決定當下的情境
export function decisions(h, hero = 0) {
  const s = { n: h.start.length, button: h.button, start: h.start }, out = [], stack = h.start.slice(), bet = new Array(s.n).fill(0);
  let street = 0, preAggr = -1, betOn = false, checked = false;
  const sb = s.n === 2 ? h.button : (h.button + 1) % s.n, blind = (i, x) => { x = Math.min(x, stack[i]); stack[i] -= x; bet[i] += x; };
  blind(sb, 50); blind((sb + 1) % s.n, 100);
  h.actions.forEach((a, k) => {
    if (a.street !== street) { street = a.street; bet.fill(0); betOn = false; checked = false; }
    if (a.i === hero) {
      const d = { k, street, t: a.t, toCall: a.toCall, pot: a.pot, to: a.to, facing: street > 0 && a.toCall > 0, wasAggr: street === 1 && preAggr === hero, betOn, checked, n: s.n };
      if (!street) d.sp = preflopSpot(s, hero, h.actions.slice(0, k), a.toCall, a.curBet, stack[hero]);
      out.push(d);
    }
    const put = a.t === 'call' ? a.toCall : a.t === 'raise' ? a.to - bet[a.i] : 0; stack[a.i] -= put; bet[a.i] += put;
    if (a.t === 'check' && a.i !== hero) checked = true;
    if (a.t === 'raise') { betOn = true; if (!street) preAggr = a.i; }
  });
  return out;
}
const showdown = (h, hero) => { const f = new Set(h.actions.filter(a => a.t === 'fold').map(a => a.i)); return !f.has(hero) && h.start.length - f.size > 1; };

// 玩家習慣模型，給 decide 的第 4 個參數。只用公開動作，以及「有攤牌」的那些手的底牌。
// 樣本少時往預設值收斂；建議傳最近 200–400 手
export function heroModel(hands, seat = 0) {
  const c = { vo: 0, ve: 0, po: 0, pe: 0, to: 0, te: 0, fo: 0, fe: 0, f3: 0, f3n: 0, fb: 0, fbn: 0, fbe: 0, ag: 0, agn: 0, bl: 0, bln: 0, st: 0, stn: 0 };
  for (const h of hands) {
    const ds = decisions(h, seat); if (!ds.length) continue;
    let lastBet = null;
    ds.forEach((d, j) => {
      if (!d.street) {
        const sp = d.sp, all = sp.shove && sp.raises > 0;
        if (j === 0 && !all) { c.vo += d.t === 'call' || d.t === 'raise' ? 1 : 0; c.ve += sp.kind === 'bbopt' ? sp.r : sp.c; }
        if (sp.kind === 'open' || sp.kind === 'limped') { c.po += d.t === 'raise' ? 1 : 0; c.pe += sp.r; }
        if (sp.kind === 'vsopen' && !all) { c.to += d.t === 'raise' ? 1 : 0; c.te += sp.r; c.fo += d.t === 'fold' ? 1 : 0; c.fe += 1 - sp.c; }
        if (sp.kind === 'vs3bet' && sp.iRaised) { c.f3n++; if (d.t === 'fold') c.f3++; }
      } else {
        if (d.facing) { c.fbn++; c.fbe += Math.min(.8, .28 + .37 * d.toCall / Math.max(1, d.pot - d.toCall)); if (d.t === 'fold') c.fb++; }
        if (!d.facing && !d.betOn && d.checked) { c.stn++; if (d.t === 'raise') c.st++; }
        if (d.t !== 'fold') { c.agn++; if (d.t === 'raise') { c.ag++; lastBet = d; } }
      }
    });
    if (lastBet && lastBet.street > 1 && showdown(h, seat)) { // 攤牌時大家都看得到他下注的是什麼
      c.bln++; if (strengthOf(h.holes[seat], h.board.slice(0, lastBet.street + 2)).eff < .55) c.bl++;
    }
  }
  // foldToBet 已扣掉下注大小的影響：面對大注本來就會多棄
  const ratio = (o, e, k) => (o + k) / (e + k), rate = (o, n, p, k) => (o + p * k) / (n + k);
  return { n: hands.length, seat, vpip: r3(ratio(c.vo, c.ve, 5)), pfr: r3(ratio(c.po, c.pe, 4)), threeBet: r3(ratio(c.to, c.te, 2.5)), foldToOpen: r3(ratio(c.fo, c.fe, 6)),
    foldTo3bet: r3(rate(c.f3, c.f3n, MODEL0.foldTo3bet, 6)), foldToBet: r3(Math.max(.05, Math.min(.95, MODEL0.foldToBet + (c.fb - c.fbe) / (c.fbn + 14)))), bluff: r3(rate(c.bl, c.bln, MODEL0.bluff, 8)), aggr: r3(rate(c.ag, c.agn, MODEL0.aggr, 14)), stab: r3(rate(c.st, c.stn, MODEL0.stab, 14)) };
}
export const score = rev => rev?.length ? Math.round(rev.reduce((t, r) => t + (PTS[r.g] ?? 0), 0) / rev.length) : 100;

// ── 弱點報告 ──
const POSL = { BTN: '莊家位', SB: '小盲', BB: '大盲', UTG: 'UTG', HJ: 'HJ', CO: 'CO', HU_BTN: '單挑莊家', HU_BB: '單挑大盲' }, POSO = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB', 'HU_BTN', 'HU_BB'];
const STL = ['翻牌前', '翻牌', '轉牌', '河牌'];
const pre = (...k) => d => !d.street && !d.sp.short && k.includes(d.sp.kind), play = t => t === 'call' || t === 'raise';
// at：會不會遇到這種情況；hit：是不是犯了這個毛病（r 已確定是失誤）
const LEAKS = [
  { id: 'open-loose', title: '第一個進池太鬆', tip: '前面都棄牌時，弱牌也想玩。位置越前面，後面越多人會拿到好牌。', at: pre('open'), hit: (d, r) => play(r.a.t) && r.best.t === 'fold', drill: { kind: 'preflop', filter: { spot: ['open'], want: 'fold' } } },
  { id: 'open-tight', title: '該偷盲時沒出手', tip: '輪到你、前面都棄牌，可以打的牌比你想的多，尤其是莊家位。', at: pre('open'), hit: (d, r) => r.a.t === 'fold', drill: { kind: 'preflop', filter: { spot: ['open'], want: 'raise' } } },
  { id: 'limp', title: '只跟大盲就進池', tip: '要玩就加注。只跟注沒有機會當場收下盲注，還會放人便宜進來。', at: pre('open'), hit: (d, r) => r.a.t === 'call' && r.best.t === 'raise', drill: { kind: 'preflop', filter: { spot: ['open'], want: 'raise' } } },
  { id: 'defend-loose', title: '面對加注跟太多', tip: '別人先加注代表有牌，普通的牌跟進去，翻牌後會很難打。', at: pre('vsopen', 'limped'), hit: (d, r) => play(r.a.t) && r.best.t === 'fold', drill: { kind: 'preflop', filter: { spot: ['vsopen'], want: 'fold' } } },
  { id: 'defend-tight', title: '面對加注棄太多', tip: '夠好的牌值得跟進去看翻牌。大盲已經放了錢，更可以多守一點。', at: pre('vsopen'), hit: (d, r) => r.a.t === 'fold', drill: { kind: 'preflop', filter: { spot: ['vsopen'], want: 'call' } } },
  { id: 'slow-pre', title: '強牌沒有再加注', tip: '頂級牌只跟注，底池做不大，還會放更多人進來搶。', at: pre('vsopen', 'limped', 'bbopt', 'vs3bet'), hit: (d, r) => (r.a.t === 'call' || r.a.t === 'check') && r.best.t === 'raise', drill: { kind: 'preflop', filter: { spot: ['vsopen'], want: 'raise' } } },
  { id: '3bet-loose', title: '被再加注還捨不得丟', tip: '對手再加注時範圍很強，開池用的邊緣牌該放掉了。', at: pre('vs3bet', 'vs4bet'), hit: (d, r) => play(r.a.t) && r.best.t === 'fold', drill: { kind: 'preflop', filter: { spot: ['vs3bet'], want: 'fold' } } },
  { id: '3bet-tight', title: '一被再加注就棄', tip: '太常放棄，對手隨便再加注都賺。好牌要留下來。', at: pre('vs3bet', 'vs4bet'), hit: (d, r) => r.a.t === 'fold', drill: { kind: 'preflop', filter: { spot: ['vs3bet'], want: 'call' } } },
  { id: 'pre-size', title: '翻牌前加注太大', tip: '大到只剩更強的牌會跟你。第一個加注 2.5 倍大盲就夠了。', at: d => !d.street && d.t === 'raise' && !d.sp.short, hit: (d, r) => r.a.t === 'raise' && r.best.t === 'raise', drill: { kind: 'preflop', filter: { spot: ['open'], want: 'raise' } } },
  { id: 'short-loose', title: '短碼時亂出手', tip: '籌碼少的時候，每次進池都等於賭上全部，牌要夠格。', at: d => !d.street && d.sp.short, hit: (d, r) => play(r.a.t) && r.best.t === 'fold', drill: { kind: 'preflop', filter: { spot: ['short'], want: 'fold' } } },
  { id: 'short-tight', title: '短碼時等太久', tip: '籌碼少就要主動全下搶盲注，一直等只會被盲注磨光。', at: d => !d.street && d.sp.short, hit: (d, r) => r.best.t !== 'fold', drill: { kind: 'preflop', filter: { spot: ['short'], want: 'raise' } } },
  { id: 'river-call', title: '河牌好奇心太重', tip: '河牌的大注多半是真的。先算賠率，不要為了看一眼付錢。', at: d => d.street === 3 && d.facing, hit: (d, r) => r.a.t === 'call' && r.best.t === 'fold', drill: { kind: 'spot', filter: { spot: ['rivercatch'], want: 'fold' } } },
  { id: 'call-loose', title: '牌不夠還一直跟', tip: '勝率撐不起價錢時，跟得越久輸得越多。', at: d => (d.street === 1 || d.street === 2) && d.facing, hit: (d, r) => r.a.t === 'call' && r.best.t === 'fold', drill: { kind: 'spot', filter: { spot: ['bbdef', 'draw'], want: 'fold' } } },
  { id: 'fold-tight', title: '太容易被下注嚇跑', tip: '對手下半個底池，你只要四分之一的勝率就能跟。', at: d => d.facing, hit: (d, r) => r.a.t === 'fold', drill: { kind: 'spot', filter: { spot: ['bbdef', 'rivercatch', 'draw'], want: 'call' } } },
  { id: 'raise-bluff', title: '被下注還硬加注', tip: '對手已經說他有牌，沒有好牌或聽牌時，加注只是多輸。', at: d => d.facing, hit: (d, r) => r.a.t === 'raise', drill: { kind: 'spot', filter: { spot: ['bbdef', 'threebet'] } } },
  { id: 'miss-value', title: '大牌忘了收錢', tip: '領先時過牌，等於幫對手省錢。能被差一點的牌跟，就該下注。', at: d => d.street > 0, hit: (d, r) => (r.a.t === 'check' || r.a.t === 'call') && r.best.t === 'raise', drill: { kind: 'spot', filter: { spot: ['thin', 'cbet'], want: 'bet' } } },
  { id: 'bad-bluff', title: '詐唬挑錯時機', tip: '人多、或對手很愛跟的時候，詐唬很難成功。', at: d => d.street > 0 && !d.facing, hit: (d, r) => r.a.t === 'raise' && r.best.t === 'check' && !(r.eq >= .4), drill: { kind: 'spot', filter: { spot: ['cbet', 'thin'], want: 'check' } } },
  { id: 'mid-bet', title: '中等牌硬要下注', tip: '下注後差的會走、好的會留。這種牌過牌比牌比較划算。', at: d => d.street > 0 && !d.facing, hit: (d, r) => r.a.t === 'raise' && r.best.t === 'check', drill: { kind: 'spot', filter: { spot: ['thin'], want: 'check' } } },
  { id: 'bet-size', title: '下注尺寸不對', tip: '尺寸要讓差一點的牌還願意跟，半個到一個底池最常用。', at: d => d.street > 0, hit: (d, r) => r.a.t === 'raise', drill: { kind: 'odds', filter: { type: ['potodds', 'bluff'] } } },
];
const bbs = x => { const v = Math.round(x / 10) / 10; return v >= 10 ? '' + Math.round(v) : Number.isInteger(v) ? '' + v : v.toFixed(1); };
// 舊紀錄沒有 loss 時，用等級和底池大小粗估
const lossOf = (r, d) => !isErr(r) ? 0 : Number.isFinite(r.loss) ? r.loss : (r.g === 'bad' ? .3 : .1) * Math.max(150, Math.min(d.pot, 6000));
function scan(hands) {
  const out = [];
  for (const h of hands) {
    if (!Array.isArray(h.rev) || !h.actions) continue;
    const by = new Map(decisions(h).map(d => [d.k, d]));
    for (const r of h.rev) { const d = by.get(r.k); if (d && r.a && r.best) out.push({ h, d, r, err: isErr(r), loss: lossOf(r, d), leak: isErr(r) ? LEAKS.find(l => l.at(d) && l.hit(d, r)) : null }); }
  }
  return out;
}
const chrono = hands => hands.every(h => Number.isFinite(h.t)) ? hands.slice().sort((a, b) => a.t - b.t) : hands.slice();

// loss 單位是籌碼（100 = 1BB）；rate/errRate/vpip 等都是 0..1
export function weakness(all) {
  const hands = chrono(all.filter(h => h && h.actions && h.start)), X = scan(hands), mk = (key, label) => ({ key, label, n: 0, err: 0, loss: 0 });
  const P = {}, S = STL.map((l, i) => mk(i, l)), add = (o, x) => { o.n++; if (x.err) { o.err++; o.loss += x.loss; } };
  for (const x of X) { const k = (x.d.n === 2 ? 'HU_' : '') + posOf({ n: x.d.n, button: x.h.button }, 0); add(P[k] ||= mk(k, POSL[k]), x); add(S[x.d.street], x); }
  const tidy = o => ({ ...o, loss: Math.round(o.loss) }), need = X.length > 150 ? 3 : 2;
  const leaks = LEAKS.map(l => {
    const hit = X.filter(x => x.leak === l), chance = X.filter(x => l.at(x.d)).length, loss = Math.round(hit.reduce((t, x) => t + x.loss, 0));
    return { id: l.id, title: l.title, detail: `${l.tip}${loss >= 50 ? `到目前大約少賺 ${bbs(loss)}BB。` : ''}`, count: hit.length, rate: chance ? r3(hit.length / chance) : 0, loss, drill: l.drill };
  }).filter(l => l.count >= need && l.rate >= .02).sort((a, b) => b.loss * Math.sqrt(b.rate) - a.loss * Math.sqrt(a.rate));
  const trend = [], step = Math.max(20, Math.ceil(hands.length / 8)), idx = new Map(hands.map((h, i) => [h, i]));
  for (let a = 0; a < hands.length; a += step) {
    let b = Math.min(hands.length, a + step); if (hands.length - b < step / 2) b = hands.length;
    const q = X.filter(x => idx.get(x.h) >= a && idx.get(x.h) < b); if (q.length) trend.push({ from: a + 1, to: b, errRate: r3(q.filter(x => x.err).length / q.length) }); if (b === hands.length) break;
  }
  return { n: hands.length, byPos: POSO.filter(k => P[k]).map(k => tidy(P[k])), byStreet: S.map(tidy), leaks, trend, style: styleOf(hands) };
}
// 某個弱點的實際例子（最痛的排前面），leak 可以是 id 或 leaks 裡的物件
export function examples(hands, leak, max = 3) {
  const id = leak?.id || leak, seen = new Set();
  return scan(hands).filter(x => x.leak?.id === id).sort((a, b) => b.loss - a.loss).map(x => x.h).filter(h => !seen.has(h) && seen.add(h)).slice(0, max);
}
function styleOf(hands) {
  const ring = hands.filter(h => h.start.length > 2), use = ring.length >= 20 || ring.length >= hands.length / 2 ? ring : hands; // 單挑本來就該玩很多手，分開看
  const c = { v: 0, p: 0, t: 0, tn: 0, cb: 0, cbn: 0, f: 0, fn: 0 };
  for (const h of use) {
    const ds = decisions(h), p = ds.filter(d => !d.street); if (p.some(d => play(d.t))) c.v++; if (p.some(d => d.t === 'raise')) c.p++;
    for (const d of ds) {
      if (!d.street && d.sp.raises === 1 && !d.sp.iRaised) { c.tn++; if (d.t === 'raise') c.t++; }
      if (d.wasAggr && !d.betOn) { c.cbn++; if (d.t === 'raise') c.cb++; }
      if (d.facing) { c.fn++; if (d.t === 'fold') c.f++; }
    }
  }
  const q = (a, n) => n ? r3(a / n) : null, m = heroModel(use), st = { vpip: q(c.v, use.length), pfr: q(c.p, use.length), threeBet: q(c.t, c.tn), cbet: q(c.cb, c.cbn), foldToBet: q(c.f, c.fn) };
  const loose = m.vpip > 1.22, tight = m.vpip < .8, soft = m.pfr / m.vpip < .72 && m.aggr < .5, [label, desc] =
    use.length < 15 ? ['還在觀察', '再多打幾手，才看得出你的習慣。'] :
    loose && soft ? ['愛看牌型', '進場多、加注少。少玩一點弱牌，要玩就主動加注。'] : loose ? ['鬆兇型', '玩很多手又敢加注，對手壓力大。小心弱牌打成大底池。'] :
    tight && soft ? ['小心翼翼型', '只玩好牌，而且常常只跟注。對手很容易讀懂你，可以多偷幾次盲注。'] : tight ? ['緊兇型', '挑牌嚴格、出手就加注，很穩。後面的位置可以再放寬一點。'] :
    soft ? ['被動型', '進場比例剛好，但多半只跟注。好牌要主動加注，把錢收進來。'] : ['均衡型', '進場和加注都在合理範圍，接下來把翻牌後的細節顧好。'];
  return { ...st, label, desc };
}
