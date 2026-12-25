// 牌桌主畫面：free / match / boss / resume / replay。
// 原則：牌局（S）永遠先同步走完規則並存檔，動畫只是把結果演出來；動畫壞掉、被跳過或逾時，都用 snap(S) 對齊真相後繼續。
import { act, legal, potOf, effPot, posOf, rebuild, newHand } from '../engine.js';
import { evaluate, catOf, CAT, RANKS, rnd } from '../cards.js';
import { decide, facingAllin } from '../bot.js';
import { judge } from '../review.js';
import { strengthOf } from '../range.js';
import { deal, record, secure } from '../table.js';
import { VENUES, CHARS, LINEUPS, LINES } from '../content.js';
import { FIRST_HANDS } from '../content-learn.js';
import * as G from '../game.js';
import * as fx from '../fx.js';
import { tension } from '../audio.js';
import { icon } from '../art/cards.js';
import { fullArt } from '../art/characters.js';
import { heroModel } from '../coach.js';
import { createView, makeFlow, esc, num, signed, cidOf } from './table-view.js';

const HERO = { name: '你', style: 'tag', level: 'hard' }, FREE_KEY = 'poker-free-hand';
const isErr = r => r.g === 'bad' || r.g === 'minor';
const lim = (x, a, b) => Math.max(a, Math.min(b, x));
const RN = c => RANKS[c >> 2].replace('T', '10');
export const seatOf = id => { const c = CHARS[id] || CHARS.ade; return { name: c.name, style: c.style, level: c.level, cid: c.id }; };
export const PACE = { normal: { think: 620, gap: 1, fx: true }, fast: { think: 230, gap: .5, fx: true }, turbo: { think: 25, gap: .08, fx: false } };

// ───── 快照：由牌局算出「現在畫面該長什麼樣子」 ─────
export function snap(S) {
  const n = S.done && !S.showdown ? [0, 3, 4, 5][S.street] : S.done ? 5 : [0, 3, 4, 5][S.street];
  const said = S.P.map((p, i) => {
    if (p.folded) return i ? '棄牌' : ''; if (S.done) return S.showdown && i ? CAT[catOf(evaluate([...S.holes[i], ...S.board]))] : '';
    if (p.allin) return i ? '全下' : ''; const a = S.actions.findLast(x => x.i === i); return a && a.street === S.street && (i || a.t === 'check') ? sayAct(a) : '';
  });
  const win = S.done ? S.won.map((w, i) => w - S.back[i] > 0) : [];
  return { board: S.board, holes: S.holes, n, pot: S.done ? 0 : potOf(S), bet: S.P.map(p => S.done ? 0 : p.bet), stack: S.P.map(p => p.stack), folded: S.P.map(p => p.folded), allin: S.P.map((p, i) => !S.done && (p.allin || S.actions.some(a => a.i === i && a.allin && a.t === 'raise'))),
    toAct: S.toAct, button: S.button, up: S.P.map((p, i) => i === 0 || (S.done && S.showdown && !p.folded)), said, tone: S.P.map((p, i) => win[i] ? 'gold' : p.folded ? 'dim' : ''), win, eq: [], dealt: true,
    hot: S.done && S.showdown ? hotCards(S, win) : null };
}
const sayAct = a => a.t === 'fold' ? '棄牌' : a.allin ? '全下' : { check: '過牌', call: '跟注', raise: a.curBet ? '加注' : '下注' }[a.t];
// 贏家用到的五張牌
export function best5(cs) {
  let b = -1, r = cs; for (let i = 0; i < 7; i++) for (let j = i + 1; j < 7; j++) { const f = cs.filter((_, k) => k !== i && k !== j), v = evaluate(f); if (v > b) { b = v; r = f; } } return r;
}
function hotCards(S, win) { const s = new Set(); win.forEach((w, i) => { if (w && !S.P[i].folded) best5([...S.holes[i], ...S.board]).forEach(c => s.add(c)); }); return s; }
// 全下亮牌後的勝率（牌都公開了，可以直接算）
export function runEq(holes, live, board, iters = 500) {
  const used = new Set([...live.flatMap(i => holes[i]), ...board]), deck = []; for (let c = 0; c < 52; c++) if (!used.has(c)) deck.push(c);
  const w = holes.map(() => null); live.forEach(i => { w[i] = 0; }); const need = 5 - board.length, N = need ? iters : 1;
  for (let k = 0; k < N; k++) {
    for (let j = 0; j < need; j++) { const r = j + Math.floor(rnd() * (deck.length - j)); [deck[j], deck[r]] = [deck[r], deck[j]]; }
    const b = board.concat(deck.slice(0, need)), v = live.map(i => evaluate([...holes[i], ...b])), top = Math.max(...v), t = v.filter(x => x === top).length;
    live.forEach((i, q) => { if (v[q] === top) w[i] += 1 / t / N; });
  }
  return w;
}
// 自己目前的牌型。公牌自己就湊成的（大家都有）要講清楚，不能說成是你的
const core = v => { const c = catOf(v), r = v % (1 << 20); return c * 2 ** 21 + (c === 1 || c === 3 ? r >> 16 : c === 2 || c === 7 ? r >> 4 : r); };
export function madeText(S) {
  const b = S.board.slice(0, [0, 3, 4, 5][S.street]), h = S.holes[0];
  if (!b.length) return h[0] >> 2 === h[1] >> 2 ? `一對 ${RN(h[0])}` : '';
  const all = [...h, ...b], v = evaluate(all), c = catOf(v), bv = evaluate(b); if (!c) return '高牌';
  if (core(v) === core(bv) && catOf(bv)) return c === 1 ? '公牌一對' : `公牌${CAT[c]}`;
  if (c === 1) return `一對 ${RN(all.find((x, i) => all.some((y, j) => j !== i && y >> 2 === x >> 2)))}`;
  return CAT[c];
}

// ───── 下注面板 ─────
export function sizeOptions(S) {
  const L = legal(S), P = S.P[0], pot = potOf(S), pre = S.actions.filter(a => !a.street), raises = pre.filter(a => a.t === 'raise').length, limp = pre.filter(a => a.t === 'call').length;
  const to = f => P.bet + L.toCall + (pot + L.toCall) * f; let o, def;
  if (S.street) { o = [['1/3 池', to(1 / 3)], ['1/2 池', to(.5)], ['3/4 池', to(.75)], ['滿池', to(1)]]; def = 1; }
  else if (raises) { const oop = S.n > 2 ? ['SB', 'BB'].includes(posOf(S, 0)) : posOf(S, 0) === 'BB'; o = [['2.3 倍', S.curBet * 2.3], ['3 倍', S.curBet * 3], ['4 倍', S.curBet * 4]]; def = raises > 1 ? 0 : oop ? 2 : 1; }
  else { o = [2.5, 3, 4].map(v => { const x = v * 100 + limp * 100; return [num(x) + 'BB', x]; }); def = posOf(S, 0) === 'SB' ? 1 : 0; }
  // 10BB 以上取到 0.5，數字好讀
  o = o.map(([a, v]) => [a, v >= 1000 ? Math.round(v / 50) * 50 : Math.round(v / 10) * 10]).filter(([, v]) => v >= L.minTo && v < L.maxTo * .92);
  const pick = o[Math.min(def, o.length - 1)]; o.push(['全下', L.maxTo]);
  return { L, opts: o, def: pick ? pick[1] : L.minTo };
}
export function createPanel(view, { onAct, onSkip, sfx, hints = () => true }) {
  const el = view.panel; let S = null, L = null, val = 0, armed = '', armT = 0, openAt = 0, locked = true, step = 50, only = null;
  el.innerHTML = `<div class="t-idle"><div class="t-actor"><span class="t-face" hidden></span><span class="t-atext"><span class="t-idletxt"></span><span class="t-think"><i></i><i></i><i></i></span><span class="t-obs"></span></span></div><button class="t-btn dark" data-do="skip">${icon('next')}<span>快轉</span></button></div>
  <div class="t-act" hidden><div class="t-info1"><span class="t-need"></span><span class="t-odds"></span></div>
   <div class="t-sizes"></div>
   <div class="t-slide"><button class="t-btn step" data-do="less" aria-label="少一點">−</button><input type="range" min="0" max="1000" step="1" aria-label="加注大小"><button class="t-btn step" data-do="more" aria-label="多一點">＋</button></div>
   <div class="t-main"><button class="t-btn fold" data-act="fold" data-sfx="">棄牌</button><button class="t-btn call" data-act="call" data-sfx=""></button><button class="t-btn raise" data-act="raise" data-sfx=""></button></div></div>`;
  const $ = q => el.querySelector(q), idle = $('.t-idle'), actEl = $('.t-act'), sl = $('input'), sizes = $('.t-sizes'), B = Object.fromEntries([...el.querySelectorAll('[data-act]')].map(b => [b.dataset.act, b]));
  const toSl = v => L.maxTo === L.minTo ? 1000 : Math.round(Math.sqrt((v - L.minTo) / (L.maxTo - L.minTo)) * 1000);
  const fromSl = x => { if (x >= 995) return L.maxTo; if (x <= 0) return L.minTo; return lim(Math.round((L.minTo + (L.maxTo - L.minTo) * (x / 1000) ** 2) / step) * step, L.minTo, L.maxTo); };
  const disarm = () => { armed = ''; clearTimeout(armT); for (const k in B) B[k].classList.remove('armed'); };
  function paint(slider = true) {
    if (!S || !L) return;
    const big = L.toCall >= S.P[0].stack; B.fold.disabled = L.canCheck || (only && only.t !== 'fold' && !only.any);
    B.call.innerHTML = armed === 'call' ? `<b>再按一次</b><small>確定跟注 ${num(L.toCall)}</small>` : L.canCheck ? '<b>過牌</b>' : `<b>${big ? '全下跟注' : '跟注'}</b><small>${num(L.toCall)}</small>`;
    B.raise.hidden = !L.canRaise; const all = val >= L.maxTo;
    B.raise.classList.toggle('allin', all); B.raise.innerHTML = armed === 'raise' ? `<b>再按一次</b><small>全下 ${num(val)}</small>` : `<b>${all ? '全下' : S.curBet ? '加注到' : '下注'}</b><small>${num(val)}</small>`;
    sizes.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === val));
    if (slider) sl.value = toSl(val); sl.style.setProperty('--f', (sl.value / 10) + '%'); sl.setAttribute('aria-valuetext', num(val) + 'BB');
  }
  const set = (v, slider) => { v = lim(v, L.minTo, L.maxTo); if (only?.to) v = only.to; if (v !== val) { val = v; disarm(); } paint(slider); };
  // 按鈕剛出現的一瞬間不收，避免點到上一個畫面的位置；一次決定只送出一次
  function submit(t) {
    if (locked || !S || S.done || S.toAct !== 0) return false;
    const now = performance.now(); if (now - openAt < 230) return false;
    if (t === 'call' && L.canCheck) t = 'check'; if (t === 'fold' && L.canCheck) return false; if (t === 'raise' && !L.canRaise) return false;
    const risky = !only && ((t === 'raise' && val >= L.maxTo) || (t === 'call' && L.toCall >= 1500 && facingAllin(S, L)));
    if (risky && armed !== t) { disarm(); armed = t; armT = setTimeout(() => { disarm(); paint(); }, 3500); B[t].classList.add('armed'); B[t].dataset.at = now; sfx('tick'); paint(); return false; }
    if (risky && now - B[t].dataset.at < 260) return false;
    locked = true; disarm(); el.classList.add('sent'); onAct(t === 'raise' ? { t, to: val } : { t }); return true;
  }
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset;
    if (d.act) submit(d.act); else if (d.do === 'skip') onSkip();
    else if (!L || locked) return; else if (d.v) set(+d.v);
    else if (d.do === 'less' || d.do === 'more') { const s = d.do === 'more' ? 1 : -1; set(val === L.maxTo && s < 0 ? Math.floor((L.maxTo - 1) / step) * step : Math.round(val / step) * step + s * step); }
  });
  sl.addEventListener('input', () => { if (L && !locked) set(fromSl(+sl.value), !!only); });
  return {
    submit, get open() { return !locked; }, get value() { return val; }, set,
    // lock：教學用，只開放指定動作 {t,to}
    ask(state, lock = null) {
      S = state; only = lock; const o = sizeOptions(S); L = o.L; step = L.maxTo < 2500 || !S.street ? 50 : 100; val = lock?.to || o.def; disarm(); el.classList.remove('sent');
      const pot = effPot(S, 0); idle.hidden = true; actEl.hidden = false; el.dataset.k = 'act';
      $('.t-need').innerHTML = L.toCall ? `要付 <b>${num(L.toCall)}</b>，底池 <b>${num(potOf(S))}</b>` : `不用付錢，底池 <b>${num(potOf(S))}</b>`;
      $('.t-odds').innerHTML = L.toCall && hints() ? `跟注需要 <b>${Math.round(L.toCall / (pot + L.toCall) * 100)}%</b> 勝率` : '單位 BB';
      sizes.innerHTML = L.canRaise ? o.opts.map(([a, v]) => `<button class="t-btn size" data-v="${v}">${a}</button>`).join('') : ''; sizes.hidden = $('.t-slide').hidden = !L.canRaise;
      actEl.classList.toggle('noraise', !L.canRaise); openAt = performance.now(); locked = false; paint();
    },
    // actor：{face, note} 正在想的人和一句觀察筆記
    wait(text, canSkip, actor = null) {
      locked = true; S = null; L = null; disarm(); actEl.hidden = true; idle.hidden = false; el.dataset.k = 'idle'; el.classList.remove('sent');
      const x = $('.t-idletxt'); if (x.textContent !== text) x.textContent = text; $('[data-do=skip]').hidden = !canSkip; $('.t-think').hidden = !text;
      const f = $('.t-face'), ob = $('.t-obs'); f.hidden = !actor; if (actor && f.innerHTML !== actor.face) f.innerHTML = actor.face; if (ob.textContent !== (actor?.note || '')) ob.textContent = actor?.note || ''; idle.classList.toggle('who', !!actor);
    },
    hide() { locked = true; disarm(); idle.hidden = actEl.hidden = true; el.dataset.k = ''; },
    destroy() { clearTimeout(armT); locked = true; },
  };
}

// ───── 動作演出（牌桌與教學共用） ─────
export function createStage(view, { sfx, pace, onBig }) {
  const g = () => pace().gap, on = () => pace().fx && !document.hidden, pan = i => { const v = view.seats[i]; if (!i || !v) return 0; const r = v.offsetLeft / (view.table.clientWidth || 1); return lim((r - .5) * 1.2, -.7, .7); };
  const st = {
    async deal(t, S) {
      const d = snap(S); d.dealt = false; d.toAct = -1; view.note(''); view.made(''); view.show(d); fx.skip();
      if (on()) {
        const from = view.pot, ps = [], order = S.P.map((_, k) => (S.button + 1 + k) % S.n); let j = 0; sfx('shuffle'); await t.wait(220 * g());
        for (let r = 0; r < 2; r++) for (const i of order) { const e = view.holeEls(i)[r]; e.dataset.c = 'b'; ps.push(fx.dealCard(from, e, view.backHtml, { delay: j++ * 42 * Math.max(.6, g()) })); }
        for (let k = 0; k < Math.min(j, 6); k++) { sfx('deal', { pan: pan(order[k % S.n]) * .7 }); await t.wait(42); }
        await t.guard(Promise.all(ps), 1600);
        const hs = view.holeEls(0); hs.forEach((e, k) => { if (e.dataset.c !== 'b' || !e.firstChild) return; ps.push(fx.flip(e, view.faceHtml(e, S.holes[0][k]))); e.dataset.c = ''; }); sfx('flip');
        await t.guard(Promise.all(ps), 700);
      } else sfx('deal');
      t.check(); view.show(snap(S)); view.made(madeText(S));
    },
    // before：動作前的快照；S 已經走完這一步
    async act(t, before, S, rec) {
      const i = rec.i, diff = S.P[i].total - (before.total[i]), d = before, seat = view.seats[i];
      d.toAct = -1; d.said[i] = i || rec.t === 'check' ? sayAct(rec) || '' : ''; d.tone[i] = rec.t === 'raise' ? 'hot' : rec.t === 'fold' ? 'dim' : ''; d.stack[i] -= diff; d.bet[i] += diff; d.pot += diff; d.allin[i] = S.P[i].allin || !!rec.allin;
      if (rec.t === 'fold') {
        sfx('fold', { pan: pan(i) }); if (i) view.mood(i, 'idle');
        if (on()) await t.guard(fx.muck(view.holeEls(i), { to: view.pot }), 420);
        d.folded[i] = true; d.up[i] = i === 0; if (i === 0) view.hero.classList.add('out');
      } else if (rec.t === 'check') sfx('check', { pan: pan(i) });
      else {
        sfx(rec.allin ? 'allin' : rec.t === 'raise' ? 'raise' : 'call', { pan: pan(i) });
        // 籌碼飛到了，數字才跟著加
        if (on() && diff) { view.show({ ...d, pot: d.pot - diff, bet: d.bet.map((b, k) => k === i ? b - diff : b) }); let hit; const p = new Promise(r => { hit = r; }); await t.guard(Promise.race([p, fx.chipsTo(view.anchor(i), view.betEl(i), diff / 100, { onHit: () => hit() })]), 600); }
        if (rec.allin && i) view.mood(i, 'allin');
      }
      t.check(); view.show(d);
      if (rec.allin && rec.t !== 'fold' && !before.shouted) { before.shouted = true; tension(.8); if (on()) await t.guard(fx.banner('全下', 'allin', { sub: i ? view.names[i] : '你', hold: pace().gap < 1 ? 220 : 520 }), 2400); await onBig?.(t, i); }
      else await t.wait((rec.t === 'fold' ? 90 : 200) * g());
      return d;
    },
    async collect(t, d) {   // 底池數字包含桌上的注，收進來時總數不變
      if (!d.bet.some(Boolean)) return d;
      if (on()) { const ps = d.bet.map((b, i) => b ? fx.chipsTo(view.betEl(i), view.pot, b / 100, { n: 3 }) : null).filter(Boolean); d.bet = d.bet.map(() => 0); view.show(d); sfx('chips'); await t.guard(Promise.all(ps), 700); }
      d.bet = d.bet.map(() => 0); d.said = d.said.map((s, i) => d.folded[i] ? s : d.allin[i] && i ? '全下' : ''); d.tone = d.tone.map((x, i) => d.folded[i] ? 'dim' : ''); view.show(d); return d;
    },
    async board(t, d, to, slow = false) {
      while (d.n < to) {
        const a = d.n, b = a ? a + 1 : 3, cards = view.slots.slice(a, b);
        if (on()) {
          const ps = cards.map((e, k) => { e.dataset.c = ''; return fx.dealCard(view.pot, e, view.backHtml, { delay: k * 60, spin: 90 }); }); sfx('deal'); await t.guard(Promise.all(ps), 900);
          const river = slow && b === 5; if (!river) sfx('flip');
          await t.guard(Promise.all(cards.map((e, k) => { const f = fx.flip(e, view.faceHtml(e, d.board[a + k]), { slow: river, onHit: () => { if (river) sfx('reveal'); } }); e.dataset.c = ''; return f; })), river ? 2600 : 1000);
        } else sfx('flip');
        d.n = b; t.check(); view.show(d); await t.wait(120 * g()); if (d.n < to) await t.wait(500 * g());
      }
      return d;
    },
    async reveal(t, d, list) {
      list = list.filter(i => !d.up[i]); if (!list.length) return d;
      if (on()) { const ps = []; for (const i of list) { view.seats[i].classList.add('shown'); view.holeEls(i).forEach((e, k) => { ps.push(fx.flip(e, view.faceHtml(e, d.holes[i][k]))); e.dataset.c = ''; }); } sfx('reveal'); await t.guard(Promise.all(ps), 1100); }
      for (const i of list) d.up[i] = true; t.check(); view.show(d); return d;
    },
  };
  return st;
}
export const before = (S, D) => ({ ...snap(S), total: S.P.map(p => p.total), shouted: D?.shouted, eq: [], hot: null, win: [] });

let notesMod = null; const loadNotes = () => notesMod ||= import('./notes.js').catch(() => { notesMod = null; return null; });

export function mount(root, ctx, params = {}) {
  const save = ctx.save, set = ctx.settings, sfx = (n, o) => ctx.sfx(n, o), pace = () => PACE[set.speed] || PACE.normal, turbo = () => set.speed === 'turbo';
  let mode = params.mode || 'free', M = null, V = null, players = [], S = null, live = null, replay = null, home = null, ended = null, phase = 'boot', modal = 0, dead = false;
  let button = 0, combo = save.stats.comboNow || 0, sess = { n: 0, pts: 0, wt: 0 }, model = null, modelAt = -1, pendingLv = null, sayAt = 0, sayBusy = false, bigSaid = false, readyAt = 0, reviewed = new Set(), openRev = false, beatN = 0, D = null, autoFlow = false;
  const from = params.from;

  // ── 進場參數 ──
  if (mode === 'resume') { M = save.match; if (!M || !Array.isArray(M.players) || !VENUES.some(v => v.id === M.venue)) { save.match = null; ctx.persist(); queueMicrotask(() => ctx.go('map')); return () => {}; } mode = M.kind; if (!M.wt && M.dec) M.wt = M.dec; /* 舊版沒有權重 */ }
  else if (mode === 'match' || mode === 'boss') {
    V = VENUES.find(v => v.id === params.venue) || VENUES[0];
    const ps = [HERO, ...(mode === 'boss' ? [V.boss] : LINEUPS[V.id]).map(seatOf)];
    M = G.startMatch(mode, V.id, ps, mode === 'boss' ? V.bossHands : V.hands, Math.floor(secure() * ps.length)); M.low = 10000; M.lamps = [];
    if (mode === 'match' && V.id === 'alley' && !save.stats.guided) { save.stats.guided = 1; M.guide = true; M.button = 0; }
    save.match = M; ctx.persist();
  } else if (mode === 'replay' && !params.hand) { queueMicrotask(() => ctx.back()); return () => {}; }
  const vid = M?.venue || params.venue || params.hand?.venue || [...G.ORDER_V].reverse().find(id => G.unlocked(save, id)) || 'alley';
  V = VENUES.find(v => v.id === vid) || VENUES[0];
  const boss = mode === 'boss';

  const view = createView(root, { venue: V.id, skin: set.skin || V.skin || 'classic', back: set.back || 'wave' });
  view.names = []; if (boss) view.el.classList.add('boss'); view.el.classList.toggle('nohint', set.hints === false);
  const flow = makeFlow(e => { console.error('[table]', e); recover(); });
  const panel = createPanel(view, { onAct: heroAct, onSkip: fastForward, sfx, hints: () => set.hints !== false });
  const stage = createStage(view, { sfx, pace });
  const endEl = document.createElement('section'); endEl.className = 't-end'; endEl.hidden = true;
  endEl.innerHTML = '<div class="t-slab"><button class="t-grab" data-do="toggle" aria-expanded="false"></button><div class="t-res"></div><div class="t-rev" tabindex="-1"></div></div><div class="t-foot"></div>';
  view.panel.after(endEl); const E = q => endEl.querySelector(q), revEl = E('.t-rev');
  view.onMode(m => { if (m === 'wide') view.side.after(revEl); else E('.t-slab').append(revEl); if (ended) markReviewed(); });
  ctx.music(boss ? 'boss' : V.music || V.id); tension(0); loadNotes();

  const defer = f => queueMicrotask(() => { if (!dead) f(); });
  const wrap = async p => { modal++; try { return await p; } finally { modal--; } };

  // ── 頂列 ──
  function top() {
    const g = replay ? null : M, sc = g ? (g.dec ? G.matchScore(g) : '–') : sess.wt ? Math.round(sess.pts / sess.wt) : '–';
    view.top({ solo: boss && !replay, title: replay ? '重打' : boss ? CHARS[V.boss].name : M ? V.name : '自由桌', count: replay ? '換個打法' : M ? `第 ${Math.min(M.hands, M.played + (ended ? 0 : 1)) || 1} / ${M.hands} 手` : `第 ${sess.n + (ended ? 0 : 1)} 手`, score: sc, combo,
      lamps: M && !boss ? Array.from({ length: M.hands }, (_, i) => M.lamps?.[i] || (i < M.played ? 'none' : i === M.played ? 'now' : '')) : null, tug: boss ? M.stacks : null, vs: boss ? CHARS[V.boss].name : '' });
  }
  // 自由桌未完成的手牌只歸一個分頁；另一個分頁照樣能打，只是不接手、也不寫那份存檔
  let ownFree = false, freeLock = null;
  function lockFree() {
    if (!navigator.locks) { ownFree = true; return Promise.resolve(); }
    return new Promise(ok => { const ac = new AbortController(), tm = setTimeout(() => { ac.abort(); ok(); }, 700);
      navigator.locks.request('river-night-free', { signal: ac.signal }, () => { clearTimeout(tm); if (dead || ac.signal.aborted) return; ownFree = true; ok(); return new Promise(r => { freeLock = r; }); }).catch(() => { clearTimeout(tm); ok(); }); });
  }
  // 這手是不是已經在別處記過了
  function counted(id) {
    if (ctx.hands.some(h => h.id === id)) return true; if (M || !ownFree || !stored) return false;
    try { const h = JSON.parse(localStorage.getItem(FREE_KEY) || 'null'); return h?.id !== id; } catch { return false; }
  }
  let stored = false;
  // ── 進行中的手牌存檔：每個動作後都寫，重新整理會回到同一步 ──
  function saveLive() {
    if (!live || replay) return;
    const h = { id: live.id, button: S.button, start: S.start, holes: S.holes, board: S.board, actions: S.actions, players };
    if (M) { M.hand = h; save.match = M; ctx.persist(); } else if (ownFree) try { localStorage.setItem(FREE_KEY, JSON.stringify(h)); stored = true; } catch { /* 無痕模式 */ }
  }
  function clearLive() { if (M) M.hand = null; else if (!replay && ownFree) try { localStorage.removeItem(FREE_KEY); } catch { /* 同上 */ } }
  function takeLive() {
    let h = null; try { h = M ? M.hand : ownFree ? JSON.parse(localStorage.getItem(FREE_KEY) || 'null') : null; if (!h) return false; const s = rebuild(h); if (h.players.length !== s.n) throw 0; S = s; players = h.players; button = h.button; live = { id: h.id }; stored = true; return true; }
    catch (e) { console.warn('進行中的手牌無法還原', e); clearLive(); return false; }
  }

  // ── 一手的開始 ──
  function nextHand() {
    if (dead) return;
    ended = null; replay = null; home = null; openRev = false; hideEnd(); guideOff(); bigSaid = false; view.hero.classList.remove('out');
    if (M) { if (M.over) return finishMatch(); if (takeLive()) return begin(true); players = M.players; button = M.button; const g = guided(); S = g ? newHand({ stacks: M.stacks, button, holes: g.holes.map(x => x.slice()), board: g.board.slice() }) : deal(players, button, secure, M.stacks); }
    else { if (takeLive()) return begin(true); const ids = Array.isArray(set.freeSeats) && set.freeSeats.length === 5 ? set.freeSeats : LINEUPS.free; players = [HERO, ...ids.map(seatOf)]; button = sess.n || autoFlow ? (button + 1) % 6 : Math.floor(secure() * 6); S = deal(players, button, secure); }
    autoFlow = true; live = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7) }; saveLive(); begin(false);
  }
  // ── 第一場前四手：牌組是排好的，對手照常自己決定；阿德在公牌的位置講一句 ──
  const guided = () => M?.guide && !boss && !replay && M.played < FIRST_HANDS.length ? FIRST_HANDS[M.played] : null;
  function guideOn() { const g = guided(); if (!g || S.street || S.actions.some(a => !a.i)) return; view.guide(`<span class="t-face">${view.portrait('ade', 'happy')}</span><span><small>阿德帶你打前四手（${M.played + 1} / ${FIRST_HANDS.length}）</small>${esc(g.say)}</span>`); }
  function guideOff() { view.guide(''); }
  // ── 對手觀察：只統計公開動作 ──
  const obs = {}, notes = { k: {} };
  function watch(h) { h.players.forEach((p, i) => { if (!i || !p.cid) return; const o = obs[p.cid] ||= { n: 0, v: 0, r: 0 }, a = h.actions.filter(x => x.i === i && !x.street); o.n++; if (a.some(x => x.t === 'call' || x.t === 'raise')) o.v++; if (h.actions.some(x => x.i === i && x.t === 'raise')) o.r++; }); }
  function noteOf(i) {
    const p = players[i], c = CHARS[cidOf(p, i)], o = obs[p.cid], id = live?.id || 'replay'; if (notes.id !== id) { notes.id = id; notes.k = {}; } if (notes.k[i]) return notes.k[i];
    const tips = c.tell.split('。').filter(Boolean).map(x => x + '。'); if (o?.n >= 4) tips.push(`最近 ${o.n} 手，進池 ${o.v} 手、加注過 ${o.r} 手。`);
    return notes.k[i] = tips[Math.floor(Math.random() * tips.length)];
  }
  const actorOf = i => ({ face: view.portrait(cidOf(players[i], i), 'think'), note: set.hints !== false ? safeNote(i) : '' });
  function safeNote(i) { try { return noteOf(i) || ''; } catch (e) { console.warn('[table] note', e); return ''; } } // 裝飾文字出錯也不能卡住牌局
  function sit() { view.setPlayers(players, players.map((_, i) => posOf(S, i))); view.names = players.map(p => p.name); for (let i = 1; i < players.length; i++) view.mood(i, 'idle'); sideTells(); }
  function begin(resumed) {
    phase = 'run'; sit(); top(); D = null; tension(0); panel.wait(introSay ? '魔王入座' : '發牌', false);
    flow.run(async t => {
      if (resumed) { introSay = false; view.show(snap(S)); view.made(madeText(S)); guideOn(); if (S.actions.length) view.note('接著剛剛那手牌'); await t.wait(500 * pace().gap); view.note(''); }
      else {
        await stage.deal(t, S); guideOn();
        if (introSay) { introSay = false; say(1, 'bossIntro', 1, true); }
        else if (guided()) { /* 阿德在講話，其他人先安靜 */ }
        else if (M && !M.played && !boss) say(1 + Math.floor(Math.random() * (S.n - 1)), 'greet', 1); else say(1 + Math.floor(Math.random() * (S.n - 1)), 'idle', .05);
      }
      await loop(t);
    });
  }
  // 玩家習慣：給高手對手參考，每 5 手更新一次
  function getModel() {
    if (!players.some((p, i) => i && p.level === 'hard')) return null;
    if (!model || Math.abs(ctx.hands.length - modelAt) >= 5) { modelAt = ctx.hands.length; try { model = ctx.hands.length >= 10 ? heroModel(ctx.hands.slice(0, 300)) : null; } catch (e) { console.error(e); model = null; } } return model;
  }
  const botAct = () => { let a; try { a = decide(S, i => players[i], 260, getModel()); } catch (e) { console.error(e); const L = legal(S); a = { t: L.canCheck ? 'check' : 'fold' }; } return a; };

  // ── 主迴圈 ──
  async function loop(t) {
    phase = 'run';
    while (!S.done) {
      if (S.toAct === 0) return heroTurn();
      const i = S.toAct, p = players[i], d = snap(S), folded = S.P[0].folded; view.show(d);
      if (pace().fx) panel.wait(folded ? '這手讓他們打完' : `${p.name}在想`, folded, folded ? null : actorOf(i)); else panel.wait('', folded);
      const wasThink = pace().think * (folded ? .45 : 1); if (wasThink > 60) view.mood(i, 'think');
      // 思考時間只看個性、街次與面對的注，不看牌力
      const L = legal(S), k = { tag: 1, lag: .72, station: .85, nit: 1.3 }[p.style] || 1, heavy = L.toCall > 0 ? lim(L.toCall / (potOf(S) + 1), 0, 1) : 0;
      await t.wait(wasThink * k * (.65 + Math.random() * .6 + (S.street ? .25 : 0) + heavy * .7));
      await step(t, botAct());
    }
    await finish(t);
  }
  async function step(t, a) {
    const b = before(S, D), i = S.toAct, h = S.holes[i], brd = S.board.slice(0, b.n); act(S, a); const rec = S.actions.at(-1); saveLive();
    if (i && rec.t !== 'fold' && !rec.allin) view.mood(i, tellMood(i, rec, h, brd));
    D = await stage.act(t, b, S, rec); chatter(i, rec);
    if (S.done || S.street > rec.street) {
      D.total = null; await stage.collect(t, D);
      if (!S.done) { await stage.board(t, D, [0, 3, 4, 5][S.street], !S.P[0].folded && !turbo()); view.made(madeText(S)); const sh = D.shouted; D = snap(S); D.shouted = sh; view.show(D); tension(lim(potOf(S) / 9000, 0, .6)); }
    }
  }
  function heroTurn() {
    phase = 'hero'; const d = snap(S); if (D?.shouted) d.shouted = true; view.show(d); D = d; view.made(set.hints !== false ? madeText(S) : ''); panel.ask(S); sfx('turn');
  }
  function heroAct(a) {
    if (dead || phase !== 'hero' || !S || S.done || S.toAct !== 0) return;
    phase = 'run'; view.hideInfo(); guideOff(); panel.wait('', false);
    flow.run(async t => {
      await step(t, a);
      if (a.t === 'fold' && !S.done && (set.fastFold || turbo())) return rush(t);
      panel.wait('', false); await loop(t);
    });
  }
  // 快轉：規則照跑，畫面只給結果
  async function rush(t) {
    panel.wait('快轉中', false); const sh = D?.shouted;
    for (let k = 0; !S.done; k++) { if (S.toAct === 0) return heroTurn(); act(S, botAct()); if (k % 3 === 2) await t.wait(0); }
    D = snap(S); D.shouted = sh; saveLive(); view.show(D); await finish(t, true);
  }
  function fastForward() { if (phase === 'run' && S && !S.done && S.P[0].folded) flow.run(t => { fx.skip(); return rush(t); }); }
  function speedUp() { if (phase === 'hero' || phase === 'end' || phase === 'boot') return; fx.skip(); flow.skip(); }

  // ── 一手的結束 ──
  async function finish(t, quick = false) {
    phase = 'finish'; panel.wait('', false); const heroIn = !S.P[0].folded, lv = S.P.map((p, i) => i).filter(i => !S.P[i].folded), last = S.actions.at(-1);
    if (!quick) {
      const n0 = D?.n ?? 0; view.made(''); panel.wait(S.runout && n0 < 5 ? '全下，等牌翻開' : S.showdown ? '比牌' : '', false);
      let d = { ...snap(S), pot: potOf(S), allin: S.P.map(p => p.allin && S.runout), n: S.runout ? Math.min(n0, 5) : S.showdown ? 5 : [0, 3, 4, 5][S.street], hot: null, win: [], tone: [], said: S.P.map((p, i) => p.folded && i ? '棄牌' : ''), up: S.P.map((_, i) => i === 0), stack: S.P.map((p, i) => p.stack - S.won[i]), eq: [] };
      view.show(d);
      if (S.showdown) {
        if (S.runout && n0 < 5) {   // 全下：先亮牌，再逐張開
          tension(1); await t.wait(200 * pace().gap); await stage.reveal(t, d, lv);
          let hb = 0; const beat = () => { sfx('heartbeat', { gain: .8 }); };
          while (d.n < 5) {
            d.eq = runEq(S.holes, lv, S.board.slice(0, d.n)); view.show(d); beat(); const sure = Math.max(...lv.map(i => d.eq[i])) >= .95, slow = heroIn && !sure; await t.wait((slow ? 900 : 380) * pace().gap); if (slow && d.n >= 3 && !hb++) { beat(); await t.wait(500 * pace().gap); }
            await stage.board(t, d, d.n ? d.n + 1 : 3, slow && pace().fx);
          }
          d.eq = []; tension(.3);
        } else { await t.wait(180 * pace().gap); await stage.reveal(t, d, lv); }
        await t.wait(260 * pace().gap);
      }
      const f = snap(S); D = { ...f, stack: d.stack, pot: potOf(S), said: S.showdown ? f.said : d.said }; view.show(D);
      for (let i = 1; i < S.n; i++) if (!S.P[i].folded) view.mood(i, f.win[i] ? 'happy' : S.showdown ? (S.P[i].stack ? 'angry' : 'shock') : 'idle');
      panel.wait('', false); if (S.showdown && heroIn) view.made(madeText(S)); await winBeat(t, f, d.stack); endTalk(winners(), lv, last);
    } else { sfx(S.net[0] < -1000 ? 'chips' : 'fold'); winText(); }
    tension(0); t.check(); D = snap(S); view.show(D);
    if (replay) return replayEnd();
    const h = commit(); if (!h) return nextHand();
    const err = h.rev.filter(isErr).length;
    if (set.fastFold && S.P[0].folded && !err && !M?.over && !pendingLv) { view.note(h.rev.length ? '好棄牌，下一手' : '下一手'); phase = 'finish'; await t.wait((quick ? 420 : 700) * Math.max(.1, pace().gap)); view.note(''); return defer(nextHand); }
    showEnd(h, true);
  }
  // ── 贏的那一拍：成牌依序彈起 → 大字 → 籌碼湧入、數字跳動。大池約 1.6 秒、一般 0.7 秒、沒攤牌 0.4 秒，點一下就跳過 ──
  const winners = () => S.won.map((w, i) => w - S.back[i] > 0 ? i : -1).filter(i => i >= 0);
  function winText() {
    const ws = winners().sort((a, b) => S.won[b] - S.won[a]), who = i => i ? players[i].name : '你', amt = i => num(S.net[i] > 0 ? S.net[i] : S.won[i] - S.back[i]), top = S.showdown ? CAT[catOf(evaluate([...S.holes[ws[0]], ...S.board]))] : ws[0] ? '收下底池' : '沒人跟';
    const sameHand = ws.every(i => !S.showdown || evaluate([...S.holes[i], ...S.board]) === evaluate([...S.holes[ws[0]], ...S.board]));
    fx.hush(); view.showWin(top, ws.length === 1 ? `${who(ws[0])}${S.net[ws[0]] > 0 ? '贏' : '拿回'} ${amt(ws[0])}BB` : sameHand ? `平分：${ws.map(who).join('、')}` : ws.map(i => `${who(i)} ${amt(i)}`).join('、'), ws.includes(0));
  }
  async function winBeat(t, f, from) {
    const ws = winners(), big = potOf(S) >= 4000 && S.showdown, g = Math.max(.5, pace().gap), mine = f.win[0], net = S.net[0];
    if (!pace().fx || document.hidden) { winText(); sfx(mine ? 'win' : 'chips'); await t.wait(60); return; }
    if (S.showdown) { const els = view.hotEls(), gap = (big ? 95 : 34) * g; els.forEach((e, k) => { try { e.animate([{ transform: 'none' }, { transform: 'translateY(-12px) scale(1.14)', offset: .45 }, { transform: 'none' }], { duration: 300 * g, delay: k * gap, easing: 'ease-out' }); } catch { /* 沒動畫也照走 */ } }); await t.wait(els.length * gap + (big ? 160 : 40) * g); }
    winText(); sfx(mine ? (big && net >= 4000 ? 'bigwin' : 'win') : net <= -1500 && !S.P[0].folded ? 'lose' : 'chips'); if (big) fx.shake(mine ? 1.2 : .6);
    const count = () => { view.pot_(0); ws.forEach(i => fx.countUp(view.seats[i].querySelector('.t-stack'), from[i], S.P[i].stack, { format: num, ms: big ? 520 : 260 })); if (mine && net >= 4000) fx.confetti({ n: 80 }); };
    let hit; const p = new Promise(r => { hit = r; }), chips = Promise.all(ws.map(i => fx.potTo(view.pot, view.anchor(i), { amount: S.won[i] / 100, n: big ? undefined : 6, onHit: () => hit() })));
    await t.guard(Promise.race([p, chips]), S.showdown ? 900 : 400); count(); await t.wait((big ? 480 : 0) * g);
  }
  // 計分與存檔：同步一口氣做完，中途不可能只存一半
  function commit() {
    const L = live; if (!L) return ended; live = null;
    const h = record(S, players, { id: L.id, t: Date.now() }); h.netAll = S.net.slice(); h.mode = M ? M.kind : 'free'; h.venue = V.id; h.rev = [];
    S.actions.forEach((a, k) => { if (a.i) return; try { const r = judge(rebuild(h, k), a, j => players[j], turbo() ? 900 : 2500); h.rev.push({ k, street: a.street, a, g: r.g, why: r.why, best: r.best, eq: r.eq && +r.eq.toFixed(3), odds: r.odds && +r.odds.toFixed(3), loss: r.loss == null ? undefined : Math.round(r.loss), w: r.w }); } catch (e) { console.error('[review]', e); } });
    if (counted(L.id)) { console.info('[table] 這手已經記過，不重複計分'); info = { xp: 0 }; clearLive(); ended = h; top(); return h; }
    const was = combo, g = G.gradeHand(save, h.rev, combo); combo = g.combo; save.stats.comboNow = combo; h.rev.forEach(r => { const w = r.w > 0 ? r.w : 1; sess.pts += G.PTS[r.g] * w; sess.wt += w; }); watch(h); sess.n++;
    if (g.up) pendingLv = [pendingLv ? pendingLv[0] : g.from, g.to];
    if (M && !M.ids.includes(h.id)) { M.xp += g.xp; G.afterHand(M, h); M.low = Math.min(M.low ?? 10000, M.stacks[0]); (M.lamps ||= [])[M.played - 1] = !h.rev.length ? 'none' : h.rev.some(r => r.g === 'bad') ? 'bad' : h.rev.some(r => r.g === 'minor') ? 'minor' : 'good'; }
    if (M?.over) G.close(save, M, V.targetScore);   // 最後一手存檔時就結算，沒看結算就離開也不會遺失
    clearLive(); ctx.persist(); Promise.resolve().then(() => ctx.addHand(h)).catch(e => console.error(e));
    ended = h; ended.info = undefined; info = { xp: g.xp, was }; top(); return h;
  }
  let info = { xp: 0, was: 0 }, introSay = false;
  function hideEnd() { endEl.hidden = true; view.hideWin(); view.hideInfo(); view.el.classList.remove('ended', 'open'); revEl.replaceChildren(); E('.t-res').replaceChildren(); fx.skip(); }
  // 一句話同時看輸贏和決定，兩件事分開講
  function verdict(h, e) {
    const bb = h.net / 100, pick = a => a[(h.board[0] + h.board[1]) % a.length];
    if (!h.rev.length) return ['', '這手沒輪到你', '大家都棄牌了'];
    if (!e) return ['good', bb >= 20 ? pick(['好棋，收得漂亮', '這手打得真好']) : bb > 0 ? pick(['好棋', '漂亮', '穩']) : bb <= -20 ? '每一步都對，只是牌沒來' : bb < 0 && h.actions.some(a => !a.i && a.t === 'fold') ? pick(['丟得好', '放手也是好決定']) : bb < 0 ? '輸了，但打得對' : '打得對', `${h.rev.length} 個決定都不錯`];
    const m = `${e} 個決定可以更好`;
    return ['try', bb <= -30 ? '這手很傷，但找得到原因' : bb < 0 ? pick(['這手有更好的打法', '看一下，下次會更順']) : !bb ? '這手可以再想想' : bb >= 20 ? '贏了，還能更穩' : '贏了，還能更好', m];
  }
  function showEnd(h, fresh) {
    phase = 'end'; panel.hide(); ended = h; const e = h.rev.filter(isErr).length, w = view.mode === 'wide', good = h.rev.length && !e, cls = h.net > 0 ? 'up' : h.net < 0 ? 'down' : '';
    D = endSnap(); view.show(D); winText(); const [tone, big, small] = verdict(h, e);
    E('.t-res').innerHTML = `<b class="t-net ${cls}">${signed(h.net)}<small>BB</small></b><span class="t-word ${tone}">${big}<small>${small}</small></span>${info.xp && fresh ? `<span class="t-gain">+${info.xp}<small>經驗</small></span>` : ''}`;
    E('.t-foot').innerHTML = `${h.rev.length ? `<button class="t-btn dark rev" data-do="toggle">${e ? '<i class="t-dot"></i>' : icon('book')}<span></span></button>` : ''}<button class="t-btn next" data-do="next">${M?.over ? '看結算' : '下一手'}${icon('next')}</button>`;
    revLabel = e ? `${e} 個可以更好` : '看檢討'; endEl.hidden = false; view.el.classList.add('ended'); readyAt = performance.now() + 300; top(); fillReview(h); setOpen(false);
    if (!fresh) return;
    if (good) { sfx('good'); if (combo >= 2 && pace().fx) { const r = view.table.getBoundingClientRect(); fx.combo(combo, { at: { x: r.right - 66, y: r.bottom - 34 } }); sfx('combo', { step: Math.min(12, combo - 2) }); } } else if (e) sfx('bad', { gain: .4 });
    if (pace().fx) flyXp();
    if (e && !w && set.autoReview) flow.run(async t => { await t.wait(750, false); if (phase === 'end' && ended === h) setOpen(true); });
  }
  let revLabel = '看檢討';
  // 結束時沒攤開的牌預設蓋著，點頭像才看（設定「結束後亮牌」開著時）
  function endSnap() { const d = snap(S); d.peek = []; if (set.reveal !== false) d.said = d.said.map((x, i) => i && !d.up[i] ? '棄牌' : x); return d; }
  function flyXp() {
    const a = E('.t-gain'), b = view.scoreEl; if (!a || !b || document.hidden) return; const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(); if (!p.width) return;
    const c = a.cloneNode(true); c.className = 't-fly'; c.style.cssText = `left:${p.left}px;top:${p.top}px`; view.el.append(c);
    const x = c.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(-26px) scale(1.15)', opacity: 1, offset: .35 }, { transform: `translate(${q.left - p.left}px,${q.bottom - p.top}px) scale(.5)`, opacity: .2 }], { duration: 850, easing: 'cubic-bezier(.4,0,.3,1)' });
    x.onfinish = x.oncancel = () => c.remove(); setTimeout(() => c.remove(), 1500);
  }
  async function fillReview(h) {
    revEl.replaceChildren(); const N = await loadNotes(); if (dead || ended !== h) return;
    try { if (!N) throw new Error('notes 未載入'); revEl.replaceChildren(N.reviewCards(h, ctx, { onReplay: startReplay })); }
    catch (e) { console.error(e); revEl.innerHTML = h.rev.map(r => `<p class="t-plain">${esc(r.why)}</p>`).join(''); }
    markReviewed();
  }
  function markReviewed() { if (ended && !replay && ended.rev?.length && (view.mode !== 'port' || openRev) && !reviewed.has(ended.id)) { reviewed.add(ended.id); ctx.markReview(ended); } }
  function setOpen(v) {
    openRev = v; view.el.classList.toggle('open', v); E('.t-grab').setAttribute('aria-expanded', v); E('.t-grab').setAttribute('aria-label', v ? '收起檢討' : '展開檢討'); const b = E('.t-foot .rev span'); if (b) b.textContent = v ? '收起' : revLabel; if (v) { markReviewed(); revEl.scrollTop = 0; }
  }
  async function goNext() {
    if (dead || phase !== 'end' || modal || performance.now() < readyAt) return; phase = 'next'; flow.stop();
    if (pendingLv) { const [a, b] = pendingLv; pendingLv = null; try { await wrap(Promise.race([ctx.levelUp(a, b), new Promise(r => setTimeout(r, 90000))])); } catch (e) { console.error(e); } if (dead) return; }
    nextHand();
  }
  // ── 整場結束 ──
  async function finishMatch() {
    if (dead) return; phase = 'settle'; panel.hide(); hideEnd(); const m = M, r = G.close(save, m, V.targetScore); m.hand = null; ctx.persist();
    let c = 'map'; try { c = await wrap(ctx.settle(m, r)); } catch (e) { console.error(e); }
    if (save.pending?.match === m) { G.donePending(save); ctx.persist(); }
    if (dead) return;
    if (c === 'retry') ctx.go('play', { mode: m.kind, venue: m.venue }); else if (c === 'boss') ctx.go('play', { mode: 'boss', venue: m.venue }); else ctx.go('map', c === 'next' ? { focus: true } : {});
  }
  // ── 重打 ──
  function startReplay(h, k) {
    if (dead || modal) return; if (!replay && ended) home = { h: ended, players, S };
    let s; try { s = rebuild(h, k); } catch (e) { console.error(e); ctx.toast('這手牌無法重打', 'info'); return; }
    G.bump(save, 'replays'); ctx.persist(); replay = { h, k }; ended = null; hideEnd(); players = h.players; S = s; live = null; bigSaid = true; view.hero.classList.remove('out'); begin2();
  }
  function begin2() { phase = 'run'; sit(); top(); D = null; panel.wait('', false); flow.run(async t => { view.show(snap(S)); view.made(madeText(S)); view.note('從這一步重打'); await t.wait(700 * pace().gap); view.note(''); await loop(t); }); }
  function replayEnd() {
    phase = 'end'; panel.hide(); const h = replay.h, k = replay.k, d = S.net[0]; D = endSnap(); view.show(D); winText();
    // 只評重打的那一步；改好了給一次性經驗
    const j = h.rev.findIndex(r => r.k === k), old = h.rev[j], a = S.actions[k]; let g = null, r = null;
    if (old && a && !replay.done) { try { ctx.persist(); /* 先併入其他分頁的進度，同一步才不會領兩次 */ g = judge(rebuild({ start: S.start, button: S.button, holes: S.holes, board: S.board, actions: S.actions }, k), a, j => players[j], 2500); r = G.replayReward(save, h.id, j, old.g, g.g); if (r.up) pendingLv = [pendingLv ? pendingLv[0] : r.from, r.to]; ctx.persist(); } catch (e) { console.error(e); } replay.done = { g, r }; } else if (replay.done) ({ g, r } = replay.done);
    const GN = { good: '好', ok: '可以', minor: '小失誤', bad: '失誤' };
    E('.t-res').innerHTML = `${g ? `<span class="t-turn"><i class="g-${old.g}">${GN[old.g]}</i>${icon('next')}<i class="g-${g.g}">${GN[g.g]}</i></span>` : ''}<span class="t-word ${r?.better ? 'good' : ''}">${!g ? '重打完成' : r.better ? '這一步改好了' : g.g === old.g ? '評價一樣' : isErr(g) ? '再想想看' : '這樣也行'}<small>這次 ${signed(d)}BB，原本 ${signed(h.net)}BB。結果只是其中一種，看決定就好</small></span>${r?.xp ? `<span class="t-gain">+${r.xp}<small>經驗</small></span>` : ''}`;
    E('.t-foot').innerHTML = `<button class="t-btn dark" data-do="again">${icon('replay')}<span>再重打</span></button><button class="t-btn next" data-do="replayback">${home ? '回到檢討' : from === 'result' ? '回結算' : from === 'notes' ? '回牌譜' : '返回'}</button>`;
    if (r?.xp) { sfx('good'); flyXp(); } else sfx('tap');
    endEl.hidden = false; setOpen(false); view.el.classList.add('ended'); readyAt = performance.now() + 300;
  }
  async function showLv() { if (!pendingLv) return; const [a, b] = pendingLv; pendingLv = null; try { await wrap(Promise.race([ctx.levelUp(a, b), new Promise(r => setTimeout(r, 90000))])); } catch (e) { console.error(e); } }
  async function replayBack() {
    flow.stop(); view.hideWin(); panel.hide(); if (pendingLv) { await showLv(); if (dead) return; } if (!home) return leaveTo(); const o = home; replay = null; home = null; players = o.players; S = o.S; sit(); D = snap(S); view.hero.classList.toggle('out', S.P[0].folded); showEnd(o.h, false); if (view.mode === 'port') setOpen(true);
  }

  // ── 台詞與表情：只依公開資訊；新手偶爾會從表情洩底（刻意設計的教學點） ──
  function tellMood(i, rec, h, brd) {
    if (players[i].level !== 'easy' || rec.t !== 'raise' || Math.random() > .55) return 'idle';
    try { const e = brd.length ? strengthOf(h, brd).eff : 0; return e > .88 ? 'happy' : brd.length && e < .4 ? 'shock' : 'idle'; } catch { return 'idle'; }
  }
  function say(i, ev, p = 1, force = false) {
    if (dead || turbo() || !i || !view.seats[i] || document.hidden || Math.random() > p) return; const now = performance.now(); if (sayBusy || now < sayAt && !force) return;
    const list = LINES[cidOf(players[i], i)]?.[ev]; if (!list?.length) return;
    sayBusy = true; sayAt = now + (set.speed === 'fast' ? 9000 : 7000); const a = view.seats[i].querySelector('.t-av');
    Promise.race([fx.speech(a, list[Math.floor(Math.random() * list.length)], { strict: true, reach: 52, avoid: '.t-top,.t-board .t-card:has(svg),.t-pot,.t-hero,.t-panel,.t-end,.t-plate,.t-bet.show,.t-guide:not([hidden]),.t-win:not([hidden]),.t-seat:not(.out) .t-hole,.t-said.show' }), new Promise(r => setTimeout(r, 4000))]).catch(() => {}).then(() => { sayBusy = false; });
  }
  function chatter(i, rec) {
    if (replay) return; const k = boss ? 1.8 : 1, pot = potOf(S);
    if (rec.allin && rec.t === 'raise' && i) return say(i, 'allin', 1, true);
    if (i && rec.t === 'raise') return say(i, !S.P[0].folded && Math.random() < .3 ? 'taunt' : 'raise', .2 * k);
    if (i && rec.t === 'fold') return say(i, 'fold', .07 * k);
    if (!i && rec.t === 'fold' && S.lastAggr > 0 && rec.toCall > 200) return say(S.lastAggr, 'heroFold', .3 * k);
    if (pot > 3500 && !bigSaid) { bigSaid = true; const o = S.P.map((p, j) => j).filter(j => j && j !== i); const j = o[Math.floor(Math.random() * o.length)]; if (j && S.P[j].folded) view.mood(j, 'shock'); say(j, 'bigpot', .6); }
  }
  function endTalk(ws, lv, last) {
    if (replay) return; const w = ws.find(Boolean), k = boss ? 1.7 : 1, lostHero = !S.P[0].folded && !ws.includes(0), weak = i => S.showdown && catOf(evaluate([...S.holes[i], ...S.board])) === 0;
    const river = S.actions.findLast(a => a.t === 'raise' && a.street > 1);
    if (S.showdown && river && !ws.includes(river.i) && weak(river.i)) return river.i ? say(river.i, 'bluffCaught', .9) : say(w, 'heroBluff', .9);
    if (ws.includes(0)) { const l = lv.find(i => i && !ws.includes(i)); return say(l, 'lose', .4 * k); }
    say(w, 'win', (lostHero ? .4 : .15) * k);
  }
  function sideTells() { const k = players.map(p => p.name).join(); if (view.side.dataset.k === k) return; view.side.dataset.k = k; view.side.innerHTML = `<h3>${boss ? '今晚的對手' : '這桌的人'}</h3>` + players.slice(1).map((p, i) => `<div class="t-tell">${view.tellHtml(p, i + 1)}</div>`).join(''); }

  // ── 出錯或停擺時的保險：對齊真相，從目前狀態接著跑 ──
  let fails = 0;
  function recover() {
    if (dead) return; if (++fails > 40) return; fx.skip();
    try {
      if (!S) return nextHand();
      if (phase === 'end' || phase === 'hero') { view.show(snap(S)); return; }
      if (S.done) { if (replay) return replayEnd(); D = snap(S); view.show(D); const h = commit() || ended; return h ? showEnd(h, false) : nextHand(); }
      D = null; flow.run(async t => { view.show(snap(S)); await t.wait(60); await loop(t); });
    } catch (e) { console.error('[recover]', e); setTimeout(() => { if (!dead) nextHand(); }, 400); }
  }
  const dog = setInterval(() => {
    if (dead || document.hidden || modal) return;
    if (phase === 'hero' && !panel.open && S && !S.done && S.toAct === 0) return heroTurn();
    if ((phase === 'run' || phase === 'finish') && performance.now() - flow.beat > 9000) { console.warn('[table] watchdog'); recover(); }
  }, 2500);

  // ── 離開 ──
  function leaveTo() { if (from === 'notes' || mode === 'replay') ctx.back(); else ctx.go(from || (M ? 'map' : 'title')); }
  async function leave() {
    if (modal || dead) return; if (replay) return replayBack(); const mid = S && !S.done && !replay;
    if ((M && !M.over) || (mid && !S.P[0].folded)) { const ok = await wrap(ctx.confirm(M ? '先離開這場牌？進度會留著，下次從同一步接著打。' : '這手還沒打完，要離開嗎？下次會從這一步接著打。', { ok: '離開', cancel: '繼續打' })); if (!ok || dead) return; }
    leaveTo();
  }

  // ── 輸入 ──
  const onClick = e => {
    const b = e.target.closest('button'), d = b?.dataset;
    const closed = view.hideInfo(); if (d?.do === 'ranks') { view.showRanks(S && !S.done && S.street && S.P ? madeText(S).replace(/^公牌/, '').replace(/ .*/, '') : S?.done && S.showdown ? CAT[catOf(evaluate([...S.holes[0], ...S.board]))] : ''); return; }
    if (d?.do === 'ranksoff' || e.target.classList.contains('t-ranks')) return void view.hideRanks();
    if (!b && phase !== 'run' && phase !== 'finish' && e.target.closest('.t-hero .t-plate')) return void (closed || !S?.P || view.showInfo(HERO, 0));
    if (closed && !b) return;
    if (!b || revEl.contains(b)) { if (!b && view.table.contains(e.target)) speedUp(); return; }
    if (d.do === 'leave') leave(); else if (d.do === 'next') goNext(); else if (d.do === 'toggle') { if (phase === 'end' && !replay) { flow.stop(); setOpen(!openRev); } }
    else if (d.do === 'again') { if (replay && performance.now() > readyAt) startReplay(replay.h, replay.k); } else if (d.do === 'replayback') { if (replay && performance.now() > readyAt) replayBack(); }
    else if (d.seat) { const i = +d.seat; if (phase === 'run' || phase === 'finish') speedUp(); else if (phase === 'end' && set.reveal !== false && D && !D.up[i]) { D.up[i] = true; D.peek[i] = true; D.said[i] = ''; view.show(D); sfx('flip'); } else if (players[i]) view.showInfo(players[i], i); }
    if (e.detail) b.blur();
  };
  const onKey = e => {
    if (dead || modal || e.repeat || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('#layers')?.childElementCount) return;
    if (e.key === 'Escape' && (view.hideRanks() || view.hideInfo())) return void e.preventDefault(); if (!view.el.querySelector('.t-ranks').hidden) return;
    const k = e.key.toLowerCase(), a = document.activeElement, onBtn = a && a !== document.body && a.matches('button,summary,a,select,textarea,input:not([type=range])');
    if (k === ' ' || k === 'enter') { if (onBtn) return; e.preventDefault(); if (phase === 'end') { if (replay) replayBack(); else goNext(); } else if (phase !== 'hero') speedUp(); return; }
    if (phase !== 'hero' || (onBtn && a.matches('textarea,select'))) return;
    if (k === 'f') panel.submit('fold'); else if (k === 'c') panel.submit('call'); else if (k === 'r') panel.submit('raise'); else return; e.preventDefault();
  };
  const onVis = () => { if (!document.hidden && !dead && D && phase !== 'run' && phase !== 'finish') view.show(D); };
  root.addEventListener('click', onClick); document.addEventListener('keydown', onKey); document.addEventListener('visibilitychange', onVis);

  // ── 魔王登場 ──
  async function intro(t) {
    const b = CHARS[V.boss]; players = M.players; S = { n: 2, button: M.button }; view.setPlayers(players, players.map((_, i) => posOf(S, i))); view.names = players.map(p => p.name); sideTells(); S = null; top(); panel.wait('魔王入座', false);
    sfx('boss'); await t.guard(fx.banner('魔王登場', 'boss', { sub: `${b.job} ${b.name}`, art: fullArt(V.boss) }), 5000); introSay = true;
  }
  top();
  if (mode === 'replay') { home = null; startReplay(params.hand, params.k || 0); }
  else if (boss && !M.played && !M.hand && !turbo()) flow.run(async t => { phase = 'intro'; try { await intro(t); } finally { if (!t.dead) defer(nextHand); } });
  else if (M) defer(nextHand); else lockFree().then(() => defer(nextHand));

  if (location.search.includes('debug')) window.tbl = { get S() { return S; }, get M() { return M; }, get phase() { return phase; }, get combo() { return combo; }, view, panel, flow, save, get live() { return live; }, get ended() { return ended; } };
  return () => {
    if (dead) return; dead = true; flow.stop(); clearInterval(dog); freeLock?.(); panel.destroy(); tension(0); fx.skip();
    root.removeEventListener('click', onClick); document.removeEventListener('keydown', onKey); document.removeEventListener('visibilitychange', onVis);
    view.destroy(); if (window.tbl) delete window.tbl;
  };
}
