// 牌譜：手牌清單、逐步回放、檢討卡、弱點報告
import { rebuild, legal, potOf, effPot, boardOf, posOf } from '../engine.js';
import { evaluate, catOf, CAT } from '../cards.js';
import { compare, actText } from '../review.js';
import { icon, chip, cardBack } from '../art/cards.js';
import { portrait } from '../art/characters.js';
import { CHARS, VENUES } from '../content.js';
import * as coach from '../coach.js';
import { esc, el, num, signed, tone, pct, isErr, STREETS, gradeName, gradeIcon, card, cards, btn, terms, closeTerm, reveal } from './learn-kit.js';
import { weakView } from './weak.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), tidy = v => Math.round(v / 10) * 10;
const safe = (f, d = null) => { try { return f(); } catch { return d; } };
const FREE = { id: 'free', name: '自由桌' };
export const venueOf = h => VENUES.find(v => v.id === h.venue) || FREE;
const byName = Object.fromEntries(Object.values(CHARS).map(c => [c.name, c.id]));
const cidOf = p => CHARS[p?.cid] ? p.cid : byName[p?.name];
const revOf = h => Array.isArray(h?.rev) ? h.rev.filter(r => r && h.actions?.[r.k]) : [];
const errMemo = new WeakMap(), errsOf = h => { let n = errMemo.get(h); if (n === undefined) errMemo.set(h, n = revOf(h).filter(isErr).length); return n; };
const bestText = r => r.best ? actText({ ...r.a, allin: false, ...r.best }) : '';

/* ================= 檢討卡 ================= */
let job = null; // 同時間只跑一個模擬
const stopJob = () => { const j = job; job = null; j?.stop(); };

export function reviewCards(h, ctx, { onReplay } = {}) {
  const rev = revOf(h), root = el('<div class="n-review"></div>'), rich = terms();
  if (!rev.length) { root.innerHTML = '<p class="n-empty-line">輪到你之前就結束了，這手沒有決定要檢討。</p>'; return root; }
  const bad = rev.filter(isErr).sort((a, b) => (a.g === 'bad' ? 0 : 1) - (b.g === 'bad' ? 0 : 1) || a.k - b.k), good = rev.filter(r => !isErr(r));
  const sc = safe(() => coach.score(rev)) ?? 0;
  root.innerHTML = `<div class="n-rhead ${bad.length ? '' : 'clean'}"><span class="n-score"><b>${Math.round(sc)}</b><i>決策分</i></span><p>${bad.length ? `<b>${bad.length} 個地方可以更好</b><i>輸贏先放一邊，只看決定。</i>` : `<b>每一步都打得不錯</b><i>${h.net < 0 ? '輸了也沒關係，決定是對的。' : '繼續保持。'}</i>`}</p></div>`
    + bad.map(r => cardHtml(h, r, rich, true)).join('')
    + (good.length ? `${bad.length ? '<h4 class="n-sub">打得好的</h4>' : ''}${good.map(r => cardHtml(h, r, rich, false)).join('')}` : '');
  root.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t || !root.contains(t)) return;
    const box = t.closest('.n-rcard'), r = rev.find(x => x.k === +box?.dataset.k); if (!r) return;
    if (t.dataset.do === 'fold') { const on = box.classList.toggle('open'); t.setAttribute('aria-expanded', on); fill(box, h, r, rich, onReplay); if (!on && job?.box === box) stopJob(); }
    else if (t.dataset.do === 'replay') { if (t.disabled) return; t.disabled = true; setTimeout(() => { t.disabled = false; }, 800); stopJob(); onReplay?.(h, r.k); }
    else if (t.dataset.do === 'cmp') runCompare(box, h, r, ctx);
    else if (t.dataset.do === 'stop') stopJob();
  });
  root.querySelectorAll('.n-rcard.open').forEach(b => fill(b, h, rev.find(x => x.k === +b.dataset.k), rich, onReplay));
  return root;
}
const cardHtml = (h, r, rich, open) => `<section class="n-rcard ${esc(r.g)} ${open ? 'open' : ''}" data-k="${r.k}"><button type="button" class="n-rtop" data-do="fold" aria-expanded="${open}"><span class="st">${STREETS[r.street]}</span><b>${esc(actText(r.a))}</b><span class="n-grade ${esc(r.g)}">${gradeIcon(r.g)}${gradeName(r.g)}</span><span class="n-arrow">${icon('next')}</span></button><div class="n-rbody"></div></section>`;

function fill(box, h, r, rich, onReplay) {
  const b = box.querySelector('.n-rbody'); if (b.dataset.ok || !box.classList.contains('open')) return; b.dataset.ok = 1;
  const s = safe(() => rebuild(h, r.k)), bd = s ? boardOf(s) : [], pot = s ? potOf(s) : r.a.pot, L = s && safe(() => legal(s)), win = s ? safe(() => effPot(s), pot) : pot;
  b.innerHTML = `<div class="n-scene">${cards(h.holes[0], 'mine')}${bd.length ? cards(bd, 'bd') : '<span class="n-nobd">公牌還沒開</span>'}<span class="n-facts"><span>底池 <b>${num(pot)}BB</b></span>${r.a.toCall ? `<span>要付 <b>${num(r.a.toCall)}BB</b></span>` : ''}${pot - win >= 10 ? `<span>你最多能贏 <b>${num(win)}BB</b></span>` : ''}</span></div>
    <p class="n-why">${rich(r.why)}</p>${meter(r)}
    ${isErr(r) && r.best ? `<p class="n-fix"><i>建議打法</i><b>${esc(bestText(r))}</b></p>` : ''}
    <div class="n-acts">${onReplay ? btn('從這裡重打', 'data-do="replay"', 'small primary', 'replay') : ''}${s && L ? btn('比較不同打法', 'data-do="cmp"', 'small', 'chart') : ''}</div><div class="n-cmp" aria-live="polite"></div>`;
}
function meter(r) {
  if (r.eq == null || !(r.odds > 0)) return '';
  const d = Math.round(r.eq * 100) - Math.round(r.odds * 100), ok = d >= 0;
  const bar = (label, v, cls) => `<div class="n-bar ${cls}"><span>${label}</span><i><u style="width:${clamp(v * 100, 1, 100)}%"></u></i><b>${pct(v)}</b></div>`;
  return `<div class="n-meter" role="img" aria-label="你的勝率約 ${pct(r.eq)}，跟注需要 ${pct(r.odds)}">${bar('你的勝率', r.eq, ok ? 'ok' : 'low')}${bar('至少需要', r.odds, 'need')}<p>${d === 0 ? '剛好打平，跟或棄差不多。' : ok ? `多出 ${d} 個百分點，付得起。` : `少了 ${-d} 個百分點，價錢太貴。`}</p></div>`;
}

/* ---------- 比較打法：非同步模擬，可取消 ---------- */
function plans(h, r) {
  const s = rebuild(h, r.k), L = legal(s), pot = potOf(s), o = [{ t: r.a.t, to: r.a.to, tag: '你的打法' }];
  const fit = to => clamp(tidy(to), L.minTo, L.maxTo);
  const can = x => x.t === 'fold' || (x.t === 'check' ? L.canCheck : x.t === 'call' ? L.toCall > 0 : L.canRaise);
  const add = (x, tag = '') => { if (!can(x)) return; const same = o.find(y => y.t === x.t && (x.t !== 'raise' || Math.abs(y.to - x.to) < 60)); if (!same) o.push({ ...x, tag }); };
  if (r.best) add(r.best.t === 'raise' ? { t: 'raise', to: fit(r.best.to) } : { t: r.best.t }, isErr(r) ? '建議' : '');
  if (L.toCall) { add({ t: 'fold' }); add({ t: 'call' }); } else add({ t: 'check' });
  if (o.length < 3 && L.canRaise) add({ t: 'raise', to: fit(L.toCall ? L.minTo * 1.4 : pot * .5) });
  return { o, text: x => actText({ toCall: L.toCall, curBet: s.curBet, allin: x.t === 'raise' && x.to === L.maxTo, to: x.to, t: x.t }) };
}
const LIMIT = 6000, MAXN = 300, STEP = 10;
async function runCompare(box, h, r, ctx) {
  if (job?.box === box) return;
  stopJob();
  const out = box.querySelector('.n-cmp'), b = box.querySelector('[data-do=cmp]'), p = safe(() => plans(h, r));
  if (!p) { out.innerHTML = '<p class="n-hint">這手太舊，沒辦法重新模擬。</p>'; return; }
  const me = job = { box, stop() { out.innerHTML = ''; b.disabled = false; } };
  b.disabled = true;
  out.innerHTML = `<div class="n-sim"><p><span>發牌模擬中…</span><b>0 次</b></p><i class="n-prog"><u></u></i></div><h4 class="n-sub">平均能贏多少</h4><div class="n-evs"></div>${btn('停下來', 'data-do="stop"', 'small ghost')}`;
  out.scrollIntoView?.({ block: 'nearest' });
  const pc = out.querySelector('b'), fillEl = out.querySelector('u'), evs = out.querySelector('.n-evs'), t0 = performance.now();
  // 分小批跑，合併平均與誤差：可以邊跑邊看，差距夠明顯就收工
  const S = p.o.map(o => ({ o, m: 0, q: 0 })); let n = 0, late = false; const OVER = {};
  const live = () => { if (job !== me || !box.isConnected) throw me; if (n && performance.now() - t0 > LIMIT) throw OVER; };
  const view = () => S.map(x => { const m = x.m / n; return { o: x.o, ev: m, err: 1.96 * Math.sqrt(Math.max(0, x.q / n - m * m) / n) }; });
  const gap = l => { const [x, y] = [...l].sort((x, y) => y.ev - x.ev); return y ? (x.ev - y.ev) / (Math.hypot(x.err, y.err) || 1) : 9; };
  const rows = (l, done, close) => {
    const lo = Math.min(0, ...l.map(x => x.ev - x.err)), hi = Math.max(0, ...l.map(x => x.ev + x.err)), W = hi - lo || 1, X = v => (v - lo) / W * 100, mx = Math.max(...l.map(x => x.ev));
    return l.map(x => `<div class="n-ev ${x.ev < 0 ? 'neg' : ''} ${done && x.ev === mx && !close ? 'top' : ''}"><span>${esc(p.text(x.o))}${x.o.tag ? `<em class="${x.o.tag === '建議' ? 'rec' : ''}">${x.o.tag}</em>` : ''}</span><b>${signed(x.ev)}</b><i><u style="left:${X(Math.min(0, x.ev))}%;width:${Math.max(.6, Math.abs(X(x.ev) - X(0)))}%"></u><s style="left:${X(0)}%"></s><q style="left:${X(x.ev - x.err)}%;width:${2 * x.err / W * 100}%"></q></i></div>`).join('');
  };
  await new Promise(f => setTimeout(f, 30));
  try {
    let shown = 0;
    while (n < MAXN) {
      live();
      const part = await compare(h, r.k, p.o, { trials: STEP, onProgress: live }); live();
      if (!part.every(x => Number.isFinite(x.ev))) { if (performance.now() - t0 > LIMIT) throw new Error('no sample'); continue; }
      part.forEach((x, i) => { const v = (x.err / 1.96) ** 2 * STEP; S[i].m += x.ev * STEP; S[i].q += (v + x.ev * x.ev) * STEP; });
      n += STEP;
      const now = performance.now(), l = view(); pc.textContent = n + ' 次'; fillEl.style.transform = `scaleX(${Math.max(n / MAXN, Math.min(1, (now - t0) / LIMIT))})`;
      if (now - shown > 260) { shown = now; evs.innerHTML = rows(l); }
      if (n >= 50 && gap(l) > 1.25) break;
      await new Promise(f => setTimeout(f));
    }
  } catch (e) {
    if (e !== OVER) { if (job === me) { job = null; b.disabled = false; out.innerHTML = e === me ? '' : '<p class="n-hint">模擬沒有成功，再按一次試試。</p>'; } return; }
    late = true;
  }
  job = null; b.disabled = false; b.querySelector('span').textContent = '再模擬一次'; ctx.bump('compares'); ctx.persist();
  const top = view().sort((x, y) => y.ev - x.ev), close = gap(top) < .8, rec = r.best && top.find(x => x.o.t === r.best.t);
  const differ = !close && rec && top[0].o.t !== r.best.t;
  out.innerHTML = `<h4 class="n-sub">平均能贏多少（各打 ${n} 次）</h4><div class="n-evs">${rows(top, true, close)}</div>
    <p class="n-hint">${close ? `<b>前兩名差距在誤差內，算差不多。</b>${late ? '想看得更準，可以再模擬一次。' : ''}` : `<b>${esc(p.text(top[0].o))}比較好。</b>`}細線是誤差範圍。從這一步算起，棄牌是 0。</p>
    ${differ ? '<p class="n-note">和建議不一樣？模擬只看這桌對手，他們會犯錯，所以這樣打也賺；換到更強的桌子，照建議比較穩。</p>' : ''}`;
}

/* ================= 逐步回放 ================= */
const XY = { 6: [[50, 85], [11, 65], [11, 24], [50, 12], [89, 24], [89, 65]], 2: [[50, 85], [50, 12]], 3: [[50, 85], [14, 26], [86, 26]], 4: [[50, 85], [11, 45], [50, 12], [89, 45]], 5: [[50, 85], [11, 60], [22, 17], [78, 17], [89, 60]] };
const BET = ([x, y]) => x === 50 ? [y > 50 ? 50 : 71, y > 50 ? 60 : 21] : [x + (x < 50 ? 20 : -20), y > 50 ? 61 : y + 5];
export function player(h, ctx) {
  const N = h.actions.length, n = h.players.length, rev = revOf(h), end = rebuild(h);
  const first = [0, 1, 2, 3].map(t => t ? h.actions.findIndex(a => a.street === t) : 0), pots = first.map(k => k < 0 ? null : potOf(rebuild(h, k)));
  const root = el(`<div class="n-play"><div class="n-streets" role="group" aria-label="跳到哪一輪">${STREETS.map((t, i) => { const ran = end.runout && i && first[i] < 0; return `<button type="button" data-st="${i}" ${pots[i] == null && !ran ? 'disabled' : ''}>${t}<b>${pots[i] != null ? num(pots[i]) : ran ? num(potOf(end)) : '–'}</b></button>`; }).join('')}</div>
    <div class="n-table"></div><p class="n-cap" aria-live="off"></p>
    <input type="range" min="0" max="${N}" value="0" step="1" aria-label="回放進度">
    <div class="n-ctl">${btn('', 'data-p="prev" aria-label="上一步"', 'small', 'back')}${btn('播放', 'data-p="play"', 'small primary', 'play')}${btn('', 'data-p="next" aria-label="下一步"', 'small', 'next')}</div>
    <label class="n-see"><input type="checkbox"> 看大家的底牌（包含棄牌的人）</label></div>`);
  const T = root.querySelector('.n-table'), cap = root.querySelector('.n-cap'), bar = root.querySelector('input[type=range]'), play = root.querySelector('[data-p=play]');
  const xy = XY[n] || XY[6], faces = h.players.map((p, i) => { const id = i && cidOf(p); return `<span class="n-face">${id ? portrait(id, 'idle') : `<b>${i ? esc(String(p?.name ?? '?').slice(0, 1)) : '你'}</b>`}</span>`; });
  T.innerHTML = `<div class="n-felt"></div><div class="n-mid"><div class="n-board"></div><div class="n-pot"></div></div>${h.players.map((p, i) => `<div class="n-seat ${i ? '' : 'me'}" style="left:${xy[i][0]}%;top:${xy[i][1]}%">${faces[i]}<span class="n-hole"></span><span class="n-who ${i && String(p?.name ?? '').length > 3 ? 'long' : ''}">${i ? esc(p?.name ?? '對手') : '你'}<em>${posOf(end, i)}</em></span><b class="n-stk"></b><span class="n-say"></span></div><span class="n-bet" style="left:${BET(xy[i])[0]}%;top:${BET(xy[i])[1]}%"></span>`).join('')}`;
  const seats = [...T.querySelectorAll('.n-seat')], bets = [...T.querySelectorAll('.n-bet')], bdEl = T.querySelector('.n-board'), potEl = T.querySelector('.n-pot'), tabs = [...root.querySelectorAll('[data-st]')];
  const back = `<span class="n-c">${cardBack(ctx?.settings?.back)}</span>`;
  let k = 0, timer = 0, see = false, bdKey = '';
  const put = (node, html) => { if (node._h !== html) { node._h = html; node.innerHTML = html; } };
  function draw() {
    const s = rebuild(h, k), last = k ? h.actions[k - 1] : null, over = s.done;
    const bd = over ? (s.showdown ? s.board : s.board.slice(0, [0, 3, 4, 5][s.street])) : boardOf(s), key = bd.join();
    if (key !== bdKey) { bdKey = key; bdEl.innerHTML = [0, 1, 2, 3, 4].map(i => card(bd[i])).join(''); }
    potEl.innerHTML = `底池 <b>${num(potOf(s))}</b>`;
    s.P.forEach((p, i) => {
      const e = seats[i], show = i === 0 || see || (over && s.showdown && !p.folded), win = over ? Math.max(0, s.won[i] - (s.back?.[i] || 0)) : 0;
      e.classList.toggle('out', p.folded); e.classList.toggle('on', s.toAct === i); e.classList.toggle('win', win > 0);
      put(e.querySelector('.n-hole'), p.folded && !see && i ? '' : (h.holes[i] || []).map(c => show ? card(c) : back).join(''));
      e.querySelector('.n-stk').textContent = num(p.stack);
      const say = win > 0 ? `贏 ${num(win)}` : over && s.showdown && !p.folded ? CAT[catOf(evaluate([...h.holes[i], ...h.board]))] : last?.i === i ? (last.t === 'raise' ? (last.allin ? '全下' : last.curBet ? '加注' : '下注') : { fold: '棄牌', check: '過牌', call: '跟注' }[last.t]) : p.allin && !over ? '全下' : '';
      e.querySelector('.n-say').textContent = say;
      put(bets[i], p.bet && !over ? `${chip(100)}${num(p.bet)}` : '');
    });
    const st = last ? last.street : 0; tabs.forEach((t, i) => t.setAttribute('aria-pressed', i === (over ? (s.showdown ? 3 : s.street) : s.street)));
    const r = last?.i === 0 && rev.find(x => x.k === k - 1), who = last && (last.i ? esc(h.players[last.i]?.name ?? '對手') : '你');
    cap.innerHTML = !last ? '發牌，盲注已經放好。' : `<span>${STREETS[st]}</span> <b>${who} ${esc(actText(last))}</b>${r ? `<span class="n-grade ${esc(r.g)}">${gradeIcon(r.g)}${gradeName(r.g)}</span>` : ''}${k === N ? `<span class="${tone(h.net)}">你 ${signed(h.net) === '0BB' ? '沒輸沒贏' : signed(h.net)}</span>` : ''}`;
    bar.value = k; bar.style.setProperty('--v', N ? k / N * 100 + '%' : '100%'); bar.setAttribute('aria-valuetext', cap.textContent);
    root.querySelector('[data-p=prev]').disabled = k <= 0; root.querySelector('[data-p=next]').disabled = k >= N;
  }
  const label = on => { play.innerHTML = `${icon(on ? 'pause' : k >= N ? 'replay' : 'play')}<span>${on ? '暫停' : k >= N ? '重播' : '播放'}</span>`; };
  const halt = () => { clearTimeout(timer); timer = 0; label(false); };
  const go = v => { k = clamp(v, 0, N); draw(); };
  const step = () => { timer = 0; if (!root.isConnected) return; if (k >= N) return halt(); go(k + 1); if (k >= N) halt(); else timer = setTimeout(step, ctx?.settings?.speed === 'turbo' ? 550 : 950); };
  root.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.st) { halt(); const f = first[t.dataset.st]; go(f < 0 ? N : f); label(false); }
    else if (t.dataset.p === 'play') { if (timer) halt(); else { if (k >= N) go(0); label(true); timer = setTimeout(step, 350); } }
    else if (t.dataset.p) { halt(); go(k + (t.dataset.p === 'next' ? 1 : -1)); label(false); }
  });
  bar.addEventListener('input', () => { const v = +bar.value; halt(); go(v); label(false); });
  root.querySelector('.n-see input').addEventListener('change', e => { see = e.target.checked; draw(); });
  draw();
  return root;
}

/* ================= 牌譜畫面 ================= */
const FILTERS = [['all', '全部'], ['err', '有失誤'], ['win', '贏'], ['lose', '輸']], BATCH = 40;
const TEST = { all: () => true, err: h => errsOf(h) > 0, win: h => h.net > 0, lose: h => h.net < 0 };
// 重打回來時停在原本的位置
let mem = { tab: 'hands', filter: 'all', venue: 'all', open: null, at: null, top: 0, shown: BATCH };
const DAY = 864e5, day0 = t => new Date(t).setHours(0, 0, 0, 0);
const dayText = t => { const d = Math.round((day0(Date.now()) - day0(t)) / DAY), x = new Date(t); return d === 0 ? '今天' : d === 1 ? '昨天' : `${x.getFullYear() === new Date().getFullYear() ? '' : x.getFullYear() + '/'}${x.getMonth() + 1}/${x.getDate()}`; };

export function mount(root, ctx, params = {}) {
  if (params.tab) mem.tab = params.tab === 'weak' ? 'weak' : 'hands';
  if (params.handId) mem = { ...mem, tab: 'hands', filter: 'all', venue: 'all', open: params.handId, at: null, top: 0 }; delete params.handId; // 重打回來時不要再跳一次
  if (params.filter && TEST[params.filter]) mem.filter = params.filter;
  delete params.tab; delete params.filter;
  const W = el(`<div class="n-screen"><div class="a-tabs n-tabs" role="tablist"><button type="button" role="tab" data-tab="hands">手牌</button><button type="button" role="tab" data-tab="weak">弱點報告</button></div><div class="n-main"></div></div>`);
  W.prepend(ctx.topbar('牌譜', { onBack: () => { if (mem.fromWeak && mem.tab === 'hands') { mem = { ...mem, tab: 'weak', fromWeak: false }; render(); } else { mem.fromWeak = false; ctx.back(); } } })); root.append(W);
  const main = W.querySelector('.n-main'); let list = [], io = null;
  // 用版面座標算，不受轉場動畫的位移影響
  const topOf = e => { if (!e) return null; let y = -root.scrollTop; for (let x = e; x && x !== root; x = x.offsetParent) y += x.offsetTop; return y; };
  let weakOff = null, dead = false;

  function render() {
    stopJob(); closeTerm(); io?.disconnect(); weakOff?.(); weakOff = null;
    W.querySelectorAll('[data-tab]').forEach(t => { const on = t.dataset.tab === mem.tab; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; });
    main.className = 'n-main ' + mem.tab;
    if (mem.tab === 'weak') { main.innerHTML = ''; weakOff = weakView(main, ctx, { openHand: id => { mem = { ...mem, tab: 'hands', filter: 'all', venue: 'all', open: id, at: null, top: 0, fromWeak: true }; render(); } }); root.scrollTop = 0; } else hands();
  }
  function hands() {
    const all = ctx.hands || [], n = all.length;
    if (!n) { main.innerHTML = `<div class="n-empty"><span class="n-bigface">${portrait('prof', 'idle')}</span><h2>筆記還是空的</h2><p>打完的每一手都會自動記在這裡，附上哪一步可以更好。</p>${btn('去打一手', 'data-do="play"', 'primary', 'table')}</div>`; return; }
    let net = 0, dec = 0, bad = 0; for (const h of all) { net += +h.net || 0; for (const r of revOf(h)) { dec++; if (isErr(r)) bad++; } }
    const vs = [FREE, ...VENUES].filter(v => all.some(h => venueOf(h) === v));
    if (mem.venue !== 'all' && !vs.some(v => v.id === mem.venue)) mem.venue = 'all';
    main.innerHTML = `<div class="n-stats"><div><b>${n.toLocaleString('en-US')}</b>手</div><div><b class="${tone(net)}">${(net > 0 ? '+' : net < 0 ? '−' : '') + num(Math.abs(net / n * 100))}</b>每百手 BB</div><div><b>${dec ? pct(1 - bad / dec) : '–'}</b>決定沒失誤</div></div>
      <div class="n-filter"><div class="n-chips" role="group" aria-label="篩選手牌">${FILTERS.map(([k, t]) => `<button type="button" data-f="${k}" aria-pressed="${mem.filter === k}">${t}</button>`).join('')}</div>${vs.length > 1 ? `<select aria-label="場景">${[['all', '所有場景'], ...vs.map(v => [v.id, v.name])].map(([k, t]) => `<option value="${k}" ${k === mem.venue ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>` : ''}</div><div class="n-list"></div>`;
    build(true);
  }
  function build(keep) {
    stopJob(); closeTerm();
    const box = main.querySelector('.n-list'), t = TEST[mem.filter];
    list = (ctx.hands || []).filter(h => t(h) && (mem.venue === 'all' || venueOf(h).id === mem.venue));
    if (!keep) { mem.open = null; mem.shown = BATCH; mem.top = 0; }
    box.innerHTML = list.length ? '' : `<div class="n-none"><p>${mem.filter === 'err' ? '這裡沒有失誤的手牌，打得漂亮。' : '沒有符合的手牌。'}</p>${btn('看全部', 'data-do="clear"', 'small')}</div>`;
    if (!list.length) return;
    const at = mem.open ? list.findIndex(h => h.id === mem.open) : -1; if (at < 0) mem.open = null;
    let shown = 0, day = '';
    const more = el('<button type="button" class="n-more" data-do="more">載入更多</button>');
    const grow = upto => {
      const f = document.createDocumentFragment();
      for (; shown < Math.min(list.length, upto); shown++) { const h = list[shown], d = dayText(h.t); if (d !== day) { day = d; f.append(el(`<h3 class="n-day">${d}</h3>`)); } f.append(row(h, shown)); }
      box.insertBefore(f, more); more.hidden = shown >= list.length; mem.shown = shown;
    };
    box.append(more); box._grow = () => grow(shown + BATCH);
    grow(Math.max(BATCH, keep ? mem.shown : 0, at + 10));
    io?.disconnect(); io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting) && !more.hidden) { grow(shown + Math.max(BATCH, shown >> 2)); io.unobserve(more); io.observe(more); } }, { root, rootMargin: '600px' }); io.observe(more);
    if (at >= 0) { const r = box.querySelector(`[data-i="${at}"]`); toggle(r, true); const put = () => { if (!r.isConnected) return; if (keepAt == null) r.scrollIntoView({ block: 'start' }); else root.scrollTop += topOf(r) - keepAt; }, keepAt = mem.at; mem.at = null; put(); requestAnimationFrame(put); } else if (keep) root.scrollTop = mem.top;
  }
  function row(h, i) {
    const e = errsOf(h), rev = revOf(h), n = h.players?.length || 6;
    return el(`<article class="n-hand" data-i="${i}"><button type="button" class="n-htop" aria-expanded="false" data-do="hand">${cards(h.holes?.[0], 'mini')}<span class="n-info"><span><b>${safe(() => posOf({ n, button: h.button }, 0), '')}</b>${esc(venueOf(h).name)}${h.mode === 'boss' ? '・魔王' : ''}</span><span class="n-dots" aria-hidden="true">${rev.map(r => `<i class="${esc(r.g)}"></i>`).join('')}</span></span><span class="n-res"><b class="${tone(h.net)}">${h.net ? signed(h.net) : '0BB'}</b><span class="${e ? 'e' : ''}">${e ? `${e} 個失誤` : rev.length ? '沒有失誤' : '沒輪到你'}</span></span></button><div class="n-hbody"></div></article>`);
  }
  function toggle(r, on, quiet) {
    if (!r) return; const head = r.querySelector('.n-htop'), y = head.getBoundingClientRect().top, body = r.querySelector('.n-hbody');
    if (on) main.querySelectorAll('.n-hand.open').forEach(o => { if (o !== r) toggle(o, false, true); });
    r.classList.toggle('open', on); head.setAttribute('aria-expanded', on); stopJob(); closeTerm();
    if (on) {
      const h = list[+r.dataset.i]; mem.open = h.id; body.innerHTML = '';
      if (revOf(h).length) ctx.markReview?.(h);
      const p = safe(() => player(h, ctx)); body.append(p || el('<p class="n-hint">這手的動作紀錄不完整，沒辦法回放。</p>'));
      body.append(reviewCards(h, ctx, { onReplay: p ? (hand, k) => { ctx.go('play', { mode: 'replay', hand, k, from: 'notes' }); } : null }));
    } else { body.innerHTML = ''; if (!quiet) mem.open = null; }
    if (!quiet) { const d = head.getBoundingClientRect().top - y; if (Math.abs(d) > 1) root.scrollTop += d; }
  }
  W.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
    if (d.tab) { if (d.tab !== mem.tab) { mem.tab = d.tab; mem.top = 0; mem.open = null; mem.shown = BATCH; render(); } }
    else if (d.f) { mem.filter = d.f; main.querySelectorAll('[data-f]').forEach(x => x.setAttribute('aria-pressed', x === t)); reveal(t); build(); }
    else if (d.do === 'hand') { const r = t.closest('.n-hand'), on = !r.classList.contains('open'); toggle(r, on); if (on) { const y = topOf(r); if (y > 90 && y + r.offsetHeight > root.clientHeight) root.scrollBy({ top: y - 74, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } }
    else if (d.do === 'more') t.parentNode._grow?.();
    else if (d.do === 'clear') { mem.filter = 'all'; mem.venue = 'all'; hands(); }
    else if (d.do === 'play') ctx.go('play', { mode: 'free' });
  });
  W.querySelector('.n-tabs').addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { W.querySelector('[data-tab][aria-selected=false]').click(); W.querySelector('[data-tab][aria-selected=true]').focus(); } });
  main.addEventListener('change', e => { if (e.target.matches('.n-filter select')) { mem.venue = e.target.value; build(); } });
  render();
  return () => { if (dead) return; dead = true; mem.top = mem.tab === 'hands' ? root.scrollTop : 0; mem.at = mem.tab === 'hands' ? topOf(main.querySelector('.n-hand.open')) : null; stopJob(); closeTerm(); io?.disconnect(); weakOff?.(); W.remove(); };
}
