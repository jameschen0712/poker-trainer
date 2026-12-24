// 特訓題庫：preflop 起手牌、spot 情境（由引擎真的打出來）、odds 賠率數學。同一個 random 會產生同一題
import { rnd, setRng, shuffled, evaluate, catOf, cardStr, RANKS } from './cards.js';
import { newHand, act, legal, potOf, effPot, boardOf, alive, posOf } from './engine.js';
import { preflopSpot, pctOf, strengthOf, STYLES } from './range.js';
import { decide, preflopRaise, raiseTo, inPos } from './bot.js';
import { judge, actText, handName, airy } from './review.js';
export const MAX_LEVEL = 5;
const pick = a => a[Math.floor(rnd() * a.length)], int = (a, b) => a + Math.floor(rnd() * (b - a + 1)), pc = x => Math.round(x * 100) + '%';
const bb = x => { const v = Math.round(x / 10) / 10; return (Number.isInteger(v) ? v : v.toFixed(1)) + 'BB'; };
const NAME = { BTN: '莊家位', SB: '小盲', BB: '大盲', UTG: 'UTG', HJ: 'HJ', CO: 'CO' }, OK = g => g === 'good' || g === 'ok';
const ORDER6 = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'], IDX6 = { BTN: 0, SB: 1, BB: 2, UTG: 3, HJ: 4, CO: 5 };
const villain = { style: 'tag', level: 'mid' };

// kind: 'preflop' | 'spot' | 'odds'；leaks 可傳 coach.weakness().leaks 或弱點 id；filter 有給就一定照它出
export function next(kind, { level = 1, leaks = [], filter = null, random = Math.random } = {}) {
  const prev = rnd; setRng(random);
  try {
    level = Math.max(1, Math.min(MAX_LEVEL, Math.round(level) || 1));
    if (!filter && leaks?.length && rnd() < .65) { const l = leaks.map(x => x?.drill || LEAK_DRILL[x?.id || x]).filter(d => d?.kind === kind); if (l.length) filter = l[Math.min(l.length - 1, Math.floor(rnd() * rnd() * l.length))].filter; }
    const q = (kind === 'preflop' ? preflop : kind === 'spot' ? spot : odds)(level, filter || {});
    return { id: [kind, q.tag, q.hero.concat(q.board).map(cardStr).join(''), q.pot, q.toCall].join('-'), kind, ...q, prompt: airy(q.prompt), explain: airy(q.explain), tag: undefined, level };
  } finally { setRng(prev === Math.random ? null : prev); }
}
const LEAK_DRILL = {
  'open-loose': { kind: 'preflop', filter: { spot: ['open'], want: 'fold' } }, 'open-tight': { kind: 'preflop', filter: { spot: ['open'], want: 'raise' } }, limp: { kind: 'preflop', filter: { spot: ['open'], want: 'raise' } },
  'defend-loose': { kind: 'preflop', filter: { spot: ['vsopen'], want: 'fold' } }, 'defend-tight': { kind: 'preflop', filter: { spot: ['vsopen'], want: 'call' } }, '3bet-loose': { kind: 'preflop', filter: { spot: ['vs3bet'], want: 'fold' } },
  'river-call': { kind: 'spot', filter: { spot: ['rivercatch'], want: 'fold' } }, 'call-loose': { kind: 'spot', filter: { spot: ['bbdef', 'draw'], want: 'fold' } }, 'fold-tight': { kind: 'spot', filter: { spot: ['bbdef', 'rivercatch'], want: 'call' } }, 'miss-value': { kind: 'spot', filter: { spot: ['thin', 'cbet'], want: 'bet' } },
};
const seatsOf = s => s.P.map((p, i) => { const a = s.actions.filter(a => a.i === i && a.street === s.street).at(-1); return { pos: posOf(s, i), hero: i === 0, folded: p.folded, stack: p.stack, bet: p.bet, act: p.folded ? '棄牌' : a ? actText(a) : '' }; });
const table = (s, extra) => ({ hero: s.holes[0].slice(), board: boardOf(s).slice(), pot: effPot(s, 0), toCall: legal(s, 0).toCall, seats: seatsOf(s), ...extra });

// 每個選項都交給檢討去判斷；good/ok 都算對，最好的那個是 best
function solve(s, opts, iters) {
  const J = opts.map(o => ({ o, ...judge(s, o.a, i => i ? villainOf(s, i) : villain, iters) })), ok = J.filter(j => OK(j.g)); if (!ok.length || ok.length === J.length) return null;
  const rank = j => (j.g === 'good' ? 0 : 1) * 1e6 + (j.best.t === j.o.a.t ? 0 : 5e5) + (j.loss || 0) - (j.ev || 0) / 1e5, best = ok.reduce((a, b) => rank(b) < rank(a) ? b : a), wrong = J.filter(j => !OK(j.g));
  return { options: opts.map(({ id, label }) => ({ id, label })), answer: ok.map(j => j.o.id), best: best.o.id, bestT: best.o.a.t, J, why: plain(best.why), hard: wrong.some(j => j.g === 'bad') ? 0 : 1 };
}
// 解說答對答錯都會看到，所以把檢討裡的稱讚換成中性說法
const PLAIN = [['過牌看牌也很好', '過牌看牌就好'], ['打得好', '可以加注'], ['丟掉沒錯', '這手該棄牌'], ['全下很好', '這手可以全下'], ['加注很好', '這手可以加注'], ['跟注剛好', '這手適合跟注'], ['棄得漂亮', '不夠，該棄牌'], ['棄得對', '不夠，該棄牌'], ['跟得划算', '夠了，可以跟注'], ['跟得好', '夠了，可以跟注'], ['領先就加注收錢，打得好', '領先就加注收錢'], ['領先就下注收錢，很好', '領先就下注收錢'], ['過牌很好', '過牌就好'], ['控制底池也很好', '控制底池就好'], ['跟注也很好', '跟注也行'], ['免費看翻牌，很好', '可以免費看翻牌']];
const plain = t => PLAIN.reduce((x, [a, b]) => x.replaceAll(a, b), t);
const who = new WeakMap(), villainOf = (s, i) => who.get(s)?.[i] || villain;

/* ---------- 起手牌 ---------- */
const PRE_LV = { 1: ['open'], 2: ['open', 'open', 'vsopen'], 3: ['open', 'vsopen', 'vsopen', 'hu'], 4: ['open', 'vsopen', 'vs3bet', 'hu', 'short'], 5: ['vsopen', 'vs3bet', 'vs3bet', 'hu', 'huBB', 'short'] };
function preState(type, hole, level) {
  const hu = type === 'hu' || type === 'huBB', d = shuffled(rnd).filter(c => !hole.includes(c)), n = hu ? 2 : 6, stack = type === 'short' ? pick([600, 800, 1000, 1200]) : 10000;
  let me, op = null;
  if (hu) me = type === 'hu' ? 'BTN' : 'BB';
  else if (type === 'open') me = pick(level === 1 ? ['UTG', 'CO', 'BTN'] : ['UTG', 'HJ', 'CO', 'BTN', 'SB']);
  else if (type === 'short') me = pick(['CO', 'BTN', 'SB']);
  else if (type === 'vsopen') { op = pick(['UTG', 'HJ', 'CO', 'BTN', 'SB']); const later = ORDER6.slice(ORDER6.indexOf(op) + 1); me = rnd() < .55 ? 'BB' : pick(later); }
  else { me = pick(['UTG', 'HJ', 'CO', 'BTN']); op = pick(ORDER6.slice(ORDER6.indexOf(me) + 1)); }
  const p = hu ? (me === 'BTN' ? 0 : 1) : IDX6[me], s = newHand({ stacks: Array(n).fill(stack), button: (n - p) % n, holes: [hole, ...Array.from({ length: n - 1 }, () => [d.pop(), d.pop()])], board: d.slice(0, 5) });
  let guard = 0;
  while (guard++ < 20) {
    const i = s.toAct, pos = posOf(s, i), r = s.actions.filter(a => a.t === 'raise').length;
    if (i === 0) { if (type === 'vs3bet' && !r) { act(s, { t: 'raise', to: 250 }); continue; } return { s, me, op }; }
    if (type === 'huBB') act(s, { t: 'raise', to: 250 });
    else if (type === 'vsopen' && pos === op && !r) act(s, { t: 'raise', to: pos === 'SB' ? 300 : 250 });
    else if (type === 'vs3bet' && pos === op && r === 1) act(s, { t: 'raise', to: pos === 'SB' || pos === 'BB' ? 950 : 750 });
    else act(s, { t: 'fold' });
  }
}
// 小提示跟著答案走：[該棄牌, 該跟注, 該加注]
const PRE_TIP = {
  open: ['後面還沒行動的人越多，有人拿到大牌的機會越高。', '', '前面沒人進池就主動加注，常常直接收下盲注。'],
  vsopen: ['對手位置越前面，他的牌越強，你就要越挑。', '夠好但還不到再加注，先跟注看翻牌。', '頂級牌就再加注，讓差一點的牌付錢。'],
  vs3bet: ['再加注的範圍很強，別因為已經放了錢就捨不得。', '會被更好的牌加注嚇跑，不如便宜看翻牌。', 'AK 和一對 Q 以上，值得把底池做大。'],
  hu: ['單挑可以打很寬，但最後面那兩成還是要丟。', '', '單挑時對手也很少有大牌，莊家位可以打得很寬。'],
  huBB: ['大盲守得寬，不代表什麼都跟。', '單挑時對手開得很寬，守太緊會一直被偷。', '單挑再加注，常常能當場收下底池。'],
  short: ['短碼等一手好一點的牌，比硬推划算。', '', '籌碼少的時候，全下能讓對手直接放棄，這就是你的優勢。'],
};
const flip = w => ({ fold: rnd() < .5 ? 'call' : 'raise', call: 'fold', raise: 'fold', bet: 'check', check: 'bet' })[w];
function preflop(level, f) {
  const types = f.spot?.filter(t => PRE_TIP[t]) || [], roll = rnd(), asked = f.want && rnd() < .35 ? flip(f.want) : f.want; let type = pick(types.length ? types : PRE_LV[level]); const lo = [0, 2.2, 1.7, 1.35, 1.2, 1.1][level], hi = [0, 9, 6, 3.2, 2.2, 1.7][level];
  for (let t = 0; t < 500; t++) {
    if (t === 250) type = pick(types.length ? types : PRE_LV[level]);
    const d = shuffled(rnd), { s, me, op } = preState(type, [d[0], d[1]], level), L = legal(s);
    const sp = preflopSpot(s, 0, s.actions, L.toCall, s.curBet, s.P[0].stack), p = pctOf(s.holes[0], sp.ord), want = asked || (t < 200 ? (sp.c > sp.r * 1.15 ? ['raise', 'call', 'fold'] : ['raise', 'fold'])[Math.floor(roll * (sp.c > sp.r * 1.15 ? 3 : 2))] : null); // 先決定要考哪種答案，免得題目幾乎都是棄牌
    const cls = p <= sp.r ? 'raise' : p <= sp.c ? 'call' : 'fold'; if (want && t < 300 && cls !== want && !(want === 'call' && sp.c <= sp.r * 1.1 && cls === 'raise')) continue;
    // 離分界線越近越難
    const gap = Math.min(...[sp.r, sp.c].map(b => { const q = b < 1 ? (p > b ? p / b : (b / Math.max(p, .004))) : 9; return q; })), far = p > sp.c ? Math.max(gap, 1 + (p - sp.c) * 4) : gap;
    if (t < 250 && (far < lo || (level > 2 && far > hi * 1.6))) continue;
    const R = preflopRaise(s, L, sp), opts = [{ id: 'fold', a: { t: 'fold' } }, { id: 'call', a: { t: 'call' } }, ...(L.canRaise ? [{ id: 'raise', a: R }] : [])];
    for (const o of opts) o.label = o.id === 'raise' ? (R.to === L.maxTo ? '全下 ' : '加注到 ') + bb(R.to) : actText({ t: o.a.t, toCall: L.toCall });
    const q = solve(s, opts, 600); if (!q) continue;
    const where = s.n === 2 ? `單挑，你在${me === 'BTN' ? '莊家位' : '大盲'}` : `你在${NAME[me]}`;
    const line = type === 'huBB' ? `對手加注到 ${bb(s.curBet)}` : type === 'hu' ? '輪到你先行動' : type === 'vsopen' ? `${NAME[op]}加注到 ${bb(s.curBet)}，其他人都棄牌` : type === 'vs3bet' ? `你加注到 2.5BB，${NAME[op]}再加注到 ${bb(s.curBet)}` : me === 'UTG' ? '你第一個行動' : '前面都棄牌';
    return table(s, { tag: type + me + (op || ''), title: { open: '第一個進池', vsopen: '面對加注', vs3bet: '被再加注', hu: '單挑先手', huBB: '單挑守大盲', short: '短碼決定' }[type],
      prompt: `${where}${type === 'short' ? `，每個人只剩 ${bb(s.start[0])}` : ''}。${line}，${handName(s.holes[0])}怎麼打？`, options: q.options, answer: q.answer, best: q.best, explain: q.why + PRE_TIP[type][{ fold: 0, call: 1, raise: 2 }[q.bestT]], seconds: [0, 20, 18, 15, 14, 12][level] });
  }
  throw new Error('preflop drill');
}

/* ---------- 情境 ---------- */
const SPOT_LV = { 1: ['cbet', 'bbdef'], 2: ['cbet', 'bbdef', 'draw'], 3: ['cbet', 'bbdef', 'draw', 'thin', 'rivercatch'], 4: ['bbdef', 'thin', 'rivercatch', 'threebet', 'draw'], 5: ['thin', 'rivercatch', 'rivercatch', 'threebet', 'bbdef'] };
// 小提示：[該收手（過牌／棄牌）, 該跟注, 該下注／加注]
const SPOT = {
  bbdef: { title: '大盲防守', tip: ['沒打中又沒聽牌，就別多付一次錢。', '注越小，要守得越寬。', '強牌加注，讓他為聽牌付錢。'] },
  cbet: { title: '翻牌要不要下注', tip: ['下注前先問：差的牌會跟嗎？好的牌會走嗎？', '', '領先或有聽牌時下注，兩種都有賺頭。'] },
  draw: { title: '聽牌怎麼打', tip: ['一張 outs 每看一張牌大約值 2%，不夠付就放掉。', '一張 outs 每看一張牌大約值 2%，夠付就跟。', '牌已經夠強，主動把底池做大。'] },
  thin: { title: '河牌還要不要下注', tip: ['會跟你的牌多半比你好時，直接比牌。', '', '會跟你的牌多半比你差，就該下注。'] },
  rivercatch: { title: '河牌抓詐唬', tip: ['連詐唬都贏不了，或他很少詐唬，就別好奇。', '不必每次都抓對，抓對的次數超過價錢就賺。', '這時已經不是抓詐唬，是收錢。'] },
  threebet: { title: '再加注底池', tip: ['底池大不代表要硬撐，沒中就省下來。', '再加注底池賠率好，頂對以上不要輕易放。', '籌碼相對淺，有頂對以上就敢打。'] },
};
function holeIn(d, lo, hi) { for (let k = 0; k < 300; k++) { const a = int(0, d.length - 1), b = int(0, d.length - 1); if (a === b) continue; const p = pctOf([d[a], d[b]]); if (p >= lo && p <= hi) { const h = [d[a], d[b]]; for (const c of h) d.splice(d.indexOf(c), 1); return h; } } return [d.pop(), d.pop()]; }
// 翻牌前照劇本打到只剩兩個人，翻牌後雙方真的用電腦打，直到出現想考的情況
function play(type, level) {
  const d = shuffled(rnd), hu = level >= 3 && rnd() < .2 && type !== 'threebet', n = hu ? 2 : 6, heroOpens = type === 'cbet' || (type !== 'bbdef' && rnd() < .5);
  const opener = hu ? 'BTN' : pick(type === 'bbdef' ? ['CO', 'BTN', 'HJ', 'UTG'] : ['UTG', 'HJ', 'CO', 'BTN']), other = hu || type === 'bbdef' || type === 'cbet' || rnd() < .6 ? 'BB' : ORDER6.indexOf(opener) < 3 ? 'BTN' : 'BB';
  const me = heroOpens ? opener : other, him = heroOpens ? other : opener, three = type === 'threebet', at = p => hu ? (p === 'BTN' ? 0 : 1) : IDX6[p], button = (n - at(me)) % n, hi = (at(him) - at(me) + n) % n;
  const range = p => three ? (p === opener ? [0, .14] : [0, .075]) : p === opener ? [0, hu ? .75 : { UTG: .17, HJ: .21, CO: .28, BTN: .42 }[p]] : [.03, hu ? .6 : p === 'BB' ? .4 : .17];
  const holes = Array(n).fill(null); holes[0] = holeIn(d, ...range(me)); holes[hi] = holeIn(d, ...range(him)); for (let i = 0; i < n; i++) if (!holes[i]) holes[i] = [d.pop(), d.pop()];
  const s = newHand({ stacks: Array(n).fill(10000), button, holes, board: d.slice(0, 5) }), rare = rnd(), v = rare < .3 ? pick([{ style: 'tag', level: 'easy' }, { style: 'station', level: 'easy' }, { style: 'station', level: 'mid' }]) : { style: level >= 3 ? pick(['tag', 'tag', 'lag', 'nit']) : 'tag', level: 'mid' };
  who.set(s, { [hi]: v });
  while (!s.street && !s.done) {
    const pos = posOf(s, s.toAct), r = s.actions.filter(a => a.t === 'raise').length;
    if (pos === opener && !r) act(s, { t: 'raise', to: 250 }); else if (three && pos === other && r === 1) act(s, { t: 'raise', to: pos === 'BB' ? 950 : 750 });
    else if ((pos === other && r === 1) || (pos === opener && r === 2)) act(s, { t: 'call' }); else act(s, { t: 'fold' });
  }
  const river = type === 'thin' || type === 'rivercatch', from = river ? 3 : 1, to = type === 'cbet' ? 1 : type === 'bbdef' ? (level > 2 ? 2 : 1) : river ? 3 : 2;
  while (!s.done && s.street <= to) {
    if (s.toAct === 0 && s.street >= from) {
      const L = legal(s), { draw, eff } = strengthOf(s.holes[0], boardOf(s)), ok = type === 'cbet' || type === 'thin' ? L.canCheck && L.canRaise && (type === 'cbet' || eff > .5 || rnd() < .15) : type === 'bbdef' || type === 'rivercatch' ? L.toCall > 0 && (type === 'bbdef' || (eff > .3 && eff < .97)) : type === 'draw' ? L.toCall > 0 && draw > .15 : L.canRaise || L.toCall;
      if (ok) return { s, me, him, hi, v, heroOpens, three, hu, L };
    }
    // 河牌題要走得到河牌：對手下注時，英雄別太快跑
    let a = decide(s, i => i === 0 ? { style: 'station', level: 'mid' } : v, 100); if (river && s.street < 3 && a.t === 'raise' && a.to > legal(s).maxTo * .5) a = { t: legal(s).canCheck ? 'check' : 'call' };
    if (s.toAct === 0 && a.t === 'raise' && (legal(s).toCall || !heroOpens)) a = { t: legal(s).canCheck ? 'check' : 'call' }; // 玩家的前情保持自然，不出現奇怪的加注
    act(s, a);
  }
  return null;
}
const STY = v => v.level === 'easy' ? (v.style === 'station' ? '是愛跟的新手，幾乎不棄牌' : '是新手，很少棄牌') : { tag: '', lag: '很兇、常詐唬', station: '很愛跟、少加注', nit: '只玩好牌' }[v.style];
function story(g, type) {
  const { s, me, him, three, hu, heroOpens, v } = g, o = { me: '你', him: hu ? '對手' : NAME[him] }, first = heroOpens ? o.me : o.him, sec = heroOpens ? o.him : o.me, T = [hu ? `單挑，你在${NAME[me]}。` : `你在${NAME[me]}。`];
  T.push(three ? `${first}加注，${sec}再加注，${first}跟注。` : `${first}加注，${sec}跟注。`);
  const st = ['', '翻牌', '轉牌', '河牌'];
  for (let k = 1; k <= s.street; k++) { const a = s.actions.filter(a => a.street === k); if (a.length) T.push(`${st[k]}${a.map(x => (x.i ? o.him : '你') + actText(x)).join('、')}。`); else if (k === s.street) T.push(`${st[k]}你先行動。`); }
  if (STY(v)) T.push(`對手${STY(v)}。`);
  return T.join('') + '怎麼打？';
}
function spot(level, f) {
  const types = f.spot?.filter(t => SPOT[t]) || [], type = pick(types.length ? types : SPOT_LV[level]), roll = rnd(); let keep = null;
  // 先決定想考的答案，比例接近一般牌局會遇到的抉擇；太久找不到就放寬
  const asked = f.want && rnd() < .35 ? flip(f.want === 'raise' ? 'bet' : f.want) : f.want, aim = type === 'cbet' || type === 'thin' ? (roll < .5 ? 'check' : 'raise') : roll < .4 ? 'fold' : roll < .82 ? 'call' : 'raise';
  for (let t = 0; t < 600; t++) {
    if (keep && t > 60) return keep;
    const g = play(type, level); if (!g) continue;
    const { s, L } = g, pot = effPot(s, 0), P = s.P[0]; let opts;
    if (L.toCall) opts = [{ id: 'fold', a: { t: 'fold' } }, { id: 'call', a: { t: 'call' } }, ...(L.canRaise ? [{ id: 'raise', a: raiseTo(L, s.curBet * 3) }] : [])];
    else { const a = raiseTo(L, P.bet + pot * .33), b = raiseTo(L, P.bet + pot * .75); opts = [{ id: 'check', a: { t: 'check' } }, { id: 'bet33', a }, ...(b.to > a.to ? [{ id: 'bet75', a: b }] : [])]; }
    for (const o of opts) { const all = o.a.to === L.maxTo; o.label = o.a.t === 'raise' ? (all ? '全下 ' : L.toCall ? '加注到 ' : '下注 ') + bb(o.a.to) + (!all && !L.toCall ? (o.id === 'bet33' ? '（小注）' : '（大注）') : '') : actText({ t: o.a.t, toCall: L.toCall }); }
    const q = solve(s, opts, 500); if (!q) continue;
    if (q.best === 'check' && q.answer.includes('bet75') && !q.answer.includes('bet33')) continue; // 大注可以、小注不行，太細了不適合當題目
    const res = table(s, { tag: type + g.me, title: SPOT[type].title, prompt: story(g, type), options: q.options, answer: q.answer, best: q.best, explain: q.why + SPOT[type].tip[q.bestT === 'raise' ? 2 : q.bestT === 'call' ? 1 : 0], seconds: [0, 35, 32, 30, 28, 25][level] });
    const want = asked && (asked === 'bet' ? q.bestT === 'raise' : q.bestT === asked || (asked === 'check' && q.bestT === 'fold') || (asked === 'raise' && q.bestT === 'call')), fits = level <= 2 ? !q.hard || q.bestT === 'check' : level >= 4 ? q.hard || rnd() < .25 : true;
    if (asked && !want) { if (t > 40) keep ||= res; continue; }
    if (!asked && t < 60 && q.bestT !== aim && type !== 'threebet') { keep = res; continue; }
    if (fits) return res; keep = res;
  }
  if (keep) return keep; throw new Error('spot drill');
}

/* ---------- 賠率 ---------- */
const ODD_LV = { 1: ['outs', 'potodds'], 2: ['outs', 'potodds', 'hit1'], 3: ['hit1', 'hit2', 'potodds', 'bluff'], 4: ['hit2', 'equity', 'callit', 'bluff'], 5: ['equity', 'callit', 'callit', 'bluff', 'outs'] };
const unseen = (...k) => { const u = new Set(k.flat()); return Array.from({ length: 52 }, (_, c) => c).filter(c => !u.has(c)); };
const made = x => x === 4 || x === 5 || x === 8;
// 下一張能湊成順子或同花的牌（必須用到自己的手牌）
export const outsOf = (h, b) => unseen(h, b).filter(c => made(catOf(evaluate([...h, ...b, c]))) && !(b.length === 4 && made(catOf(evaluate([...b, c])))));
export const equityVs = (h, v, b) => {
  const u = unseen(h, v, b); let w = 0, n = 0; const go = x => { const a = evaluate([...h, ...x]), c = evaluate([...v, ...x]); w += a > c ? 1 : a === c ? .5 : 0; n++; };
  if (b.length === 4) for (const c of u) go([...b, c]); else for (let i = 0; i < u.length; i++) for (let j = i + 1; j < u.length; j++) go([...b, u[i], u[j]]); return w / n;
};
const hit2 = (o, u) => 1 - (u - o) * (u - o - 1) / (u * (u - 1));
function drawHand(len, min, max, cond = () => true) {
  for (let t = 0; t < 20000; t++) { const d = shuffled(rnd), h = [d[0], d[1]], b = d.slice(2, 2 + len); if (catOf(evaluate([...h, ...b])) >= 3) continue; if (min > 3 && strengthOf(h, b).draw < .07) continue; const o = outsOf(h, b).length; if (o >= min && o <= max && cond(h, b, o)) return { h, b, o }; }
  throw new Error('draw');
}
// 數字選項：彼此至少差 gap，混入常見的算錯結果；正解排在第幾個是隨機的
function nums(ans, wrong, gap, unit, lo = 1, hi = 99) {
  wrong = wrong.map(Math.round).filter(x => x >= lo && x <= hi);
  const lows = [], highs = [], put = (l, x) => { if (l.length < 3 && x >= lo && x <= hi && [ans, ...lows, ...highs].every(y => Math.abs(y - x) >= gap)) l.push(x); };
  for (const x of wrong) put(x < ans ? lows : highs, x);
  for (let k = 2; k < 14; k++) { put(lows, Math.round(ans - gap * k * .75)); put(highs, Math.round(ans + gap * k * .8)); }
  const at = pick([0, 1, 2, 3].filter(n => lows.length >= n && highs.length >= 3 - n)), v = [ans, ...lows.slice(0, at), ...highs.slice(0, 3 - at)].sort((a, b) => a - b);
  return { options: v.map(x => ({ id: 'n' + x, label: x + unit })), answer: ['n' + ans], best: 'n' + ans };
}
const SUIT = ['♠', '♥', '♦', '♣'].map(x => x + '\uFE0E'), rk = r => RANKS[r].replace('T', '10');
// 把 outs 是哪幾張講清楚：「剩下的 9 張 ♥」「3 張 8（♥ 的已經算過）」
function outsText(h, b) {
  const o = outsOf(h, b), n = [0, 0, 0, 0]; for (const c of [...h, ...b]) n[c & 3]++; const f = [0, 1, 2, 3].find(x => n[x] === 4 && h.some(c => (c & 3) === x) && o.filter(c => (c & 3) === x).length === 9), rest = o.filter(c => (c & 3) !== f), g = {};
  for (const c of rest) (g[c >> 2] ||= []).push(c); const list = Object.keys(g).map(r => `${g[r].length} 張 ${rk(+r)}`).join('、');
  return f === undefined ? list : `剩下的 9 張 ${SUIT[f]}${list ? `，加上 ${list}（${SUIT[f]} 的已經算過）` : ''}`;
}
const say = c => SUIT[c & 3] + rk(c >> 2);
function odds(level, f) {
  const types = f.type?.filter(t => ODDS[t] && t !== 'call1') || [], type = pick(types.length ? types : ODD_LV[level]);
  for (let t = 0; t < 300; t++) { const q = ODDS[type](level); if (q) return { tag: type + (q.key || ''), villain: undefined, ...q, key: undefined }; }
  throw new Error('odds drill');
}
const money = level => { const pot = (level < 3 ? pick([4, 6, 8, 10, 12, 20]) : int(5, 40)) * 100, f = pick(level < 3 ? [1 / 3, .5, .75, 1, 2] : [1 / 3, .5, .66, .75, 1, 1.5]), bet = Math.max(100, Math.round(pot * f / 50) * 50); return { pot, bet }; };
const drawName = (h, b) => { const s = [0, 1, 2, 3].some(x => [...h, ...b].filter(c => (c & 3) === x).length === 4 && h.some(c => (c & 3) === x)); return s; };
const ODDS = {
  outs(level) {
    const [min, max] = [0, [8, 9], [4, 9], [4, 12], [4, 15], [10, 15]][level], { h, b, o } = drawHand(level > 1 && rnd() < .4 ? 4 : 3, min, max), fl = drawName(h, b);
    return { title: '數 outs', prompt: '下一張有幾張牌，能讓你湊成順子或同花？', hero: h, board: b, pot: 0, toCall: 0, ...nums(o, fl ? [8, 12, 13, 15, 6] : [o === 8 ? 4 : 8, 9, 6, 12], 1, ' 張'), explain: `${outsText(h, b)}，一共 ${o} 張。${fl && o > 9 ? '同時是同花又是順子的牌只能算一次。' : o === 8 ? '兩頭都能成順，各 4 張。' : o === 4 ? '只有一個點數能成順。' : ''}`, seconds: 25 - level * 2 };
  },
  potodds(level) {
    const { pot, bet } = money(level), x = bet / (pot + 2 * bet), a = Math.round(x * 100), d = shuffled(rnd), k = pick([3, 4, 5]);
    return { title: '底池賠率', prompt: `底池 ${bb(pot)}，對手下注 ${bb(bet)}。你至少要有多少勝率，跟注才不虧？`, hero: d.slice(0, 2), board: d.slice(2, 2 + k), pot: pot + bet, toCall: bet, ...nums(a, [bet / (pot + bet) * 100, bet / pot * 100, a - 9], 4, '%'),
      explain: `跟注 ÷ 跟完後的底池：${bb(bet)} ÷ ${bb(pot + 2 * bet)} ≈ ${a}%。別忘了把自己要放的錢也算進底池。`, seconds: 28 - level * 2 };
  },
  hit1(level) {
    const { h, b, o } = drawHand(level > 2 && rnd() < .5 ? 4 : 3, 4, level > 2 ? 15 : 9), u = 52 - 2 - b.length, a = Math.round(o / u * 100);
    return { title: '下一張中牌機率', prompt: `你在等順子或同花。只看下一張（${b.length === 3 ? '轉牌' : '河牌'}），中的機會大約多少？`, hero: h, board: b, pot: 0, toCall: 0, ...nums(a, [o, o * 4, hit2(o, 47) * 100, a / 2], 4, '%'), explain: `${outsText(h, b)}都是 outs，共 ${o} 張。${u} 張沒看過的牌裡中一張：${o} ÷ ${u} ≈ ${a}%。心算就是 outs × 2 再多一點。`, seconds: 25 };
  },
  hit2() {
    const { h, b, o } = drawHand(3, 4, 15), a = Math.round(hit2(o, 47) * 100);
    return { title: '兩張內中牌機率', prompt: `你有 ${o} 張 outs。轉牌、河牌兩張都看得到，至少中一張的機會大約多少？`, hero: h, board: b, pot: 0, toCall: 0, ...nums(a, [o / 47 * 100, o * 2 / 47 * 100 + 8, a * .7, a + 12], 5, '%'), explain: `${outsText(h, b)}都是 outs。翻牌看兩張，心算用 outs × 4：${o} × 4 = ${o * 4}%${o > 9 ? '，outs 很多時要打點折' : ''}，精確值是 ${a}%。`, seconds: 25 };
  },
  equity(level) {
    const { h, b, o } = drawHand(level > 4 && rnd() < .4 ? 4 : 3, 4, 15), base = evaluate([...h, ...b]), top = Math.max(...b.map(c => c >> 2)), u = unseen(h, b), v = [];
    for (const c of u) if (c >> 2 === top) for (const k of u) if (k >> 2 >= 8 && k >> 2 !== top) v.push([c, k]);
    const x = pick(v); if (!x || evaluate([...x, ...b]) <= base || catOf(evaluate([...x, ...b])) !== 1) return null; const e = equityVs(h, x, b), a = Math.round(e * 100);
    return { key: x.map(cardStr).join(''), title: '勝率估計', prompt: `對手亮出 ${say(x[0])} ${say(x[1])}，是頂對。你的勝率大約多少？`, hero: h, board: b, villain: x, pot: 0, toCall: 0, ...nums(a, [a + 14, a - 13, a + 25, 100 - a], 8, '%', 3, 95),
      explain: `順子和同花有 ${o} 張 outs，${b.length === 3 ? `看兩張約 ${o} × 4 = ${o * 4}%` : `看一張約 ${o} × 2 = ${o * 2}%`}，再${a >= o * (b.length === 3 ? 4 : 2) ? '加上湊成對子等其他贏法' : '扣掉中了還輸的情況'}，精確勝率 ${a}%。`, seconds: 28 };
  },
  callit(level, _, yes0 = rnd() < .5) {
    for (let k = 0; k < 60; k++) { const q = ODDS.call1(level); if (q && (q.best === 'call') === yes0) return q; } return null;
  },
  call1(level) {
    const flop = level > 4 && rnd() < .5, { h, b, o } = drawHand(flop ? 3 : 4, 4, 15), { pot, bet } = money(5), need = bet / (pot + 2 * bet), hit = flop ? hit2(o, 47) : o / 46, gap = hit - need;
    if (Math.abs(gap) < (level > 4 ? .025 : .05) || Math.abs(gap) > .22) return null; const yes = gap > 0;
    return { title: '跟，還是棄？', prompt: `底池 ${bb(pot)}，對手${flop ? '全下' : '下注'} ${bb(bet)}。假設湊成順子或同花就會贏，沒中就輸，${flop ? '還能看兩張牌' : '只剩一張牌'}，該跟嗎？`, hero: h, board: b, pot: pot + bet, toCall: bet,
      options: [{ id: 'call', label: `跟注 ${bb(bet)}` }, { id: 'fold', label: '棄牌' }], answer: [yes ? 'call' : 'fold'], best: yes ? 'call' : 'fold', explain: `${outsText(h, b)}都是 outs，共 ${o} 張，中的機會約 ${pc(hit)}；價錢需要 ${bb(bet)} ÷ ${bb(pot + 2 * bet)} ≈ ${pc(need)}。${yes ? '中的機會比較高，跟。' : '中的機會不夠，棄牌。'}`, seconds: 35 };
  },
  bluff(level) {
    const { pot, bet } = money(level), a = Math.round(bet / (pot + bet) * 100), d = shuffled(rnd), h = d.slice(0, 2), b = d.slice(2, 7); if (catOf(evaluate([...h, ...b])) > 0) return null;
    return { title: '詐唬要多常成功', prompt: `河牌你什麼都沒有，想下注 ${bb(bet)} 去搶 ${bb(pot)} 的底池。對手至少要多常棄牌，才不虧？`, hero: h, board: b, pot, toCall: 0, ...nums(a, [bet / (pot + 2 * bet) * 100, pot / (pot + bet) * 100, a + 15], 4, '%'), explain: `下注 ÷（底池 + 下注）：${bb(bet)} ÷ ${bb(pot + bet)} ≈ ${a}%。注越大，需要成功的次數越多。`, seconds: 28 };
  },
};
