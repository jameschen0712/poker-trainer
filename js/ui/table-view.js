// 牌桌畫面：只負責「把一個快照 D 畫出來」和版面計算，不知道規則、也不改牌局。
// D = { board:[牌], n:已翻開張數, pot, bet[], stack[], folded[], allin[], toAct, button, up[](牌面朝上), said[], win[], eq[], hot:Set(亮起的牌), dealt }
import { backdrop, glimmer, tableSkin } from '../art/scenes.js';
import { portrait } from '../art/characters.js';
import { cardFace, cardBack, chipStack, icon } from '../art/cards.js';
import { STYLES } from '../range.js';
import { LEVELS } from '../bot.js';
import { CHARS, HAND_RANKS } from '../content.js';
import { POSNAME } from '../engine.js';
import * as fx from '../fx.js';

export const esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const num = x => { const v = Math.round(x / 10) / 10; return Number.isInteger(v) ? '' + v : v.toFixed(1); };
export const signed = x => (x > 0 ? '+' : x < 0 ? '−' : '±') + num(Math.abs(x));
const lim = (x, a, b) => Math.max(a, Math.min(b, x));
const POSTIP = { BTN: '最後才行動，看得到最多資訊', SB: '先放半個大盲，翻牌後第一個行動', BB: '先放一個大盲，翻牌前最後行動', UTG: '最早行動，只打好牌', HJ: '中間位置，後面還有三四家', CO: '後面只剩莊家，可以多打一點' };
const NAME2ID = Object.fromEntries(Object.values(CHARS).map(c => [c.name, c.id]));
const FALLBACK = ['', 'ade', 'xiaowen', 'laozhou', 'kiki', 'akai'];
export const cidOf = (p, i) => CHARS[p.cid] ? p.cid : NAME2ID[p.name] || FALLBACK[i] || 'ade';

// 對手座位要用哪幾格（以 6 人桌的 1..5 格為準）
const SLOTS = { 2: [3], 3: [2, 4], 4: [2, 3, 4], 5: [1, 2, 4, 5], 6: [1, 2, 3, 4, 5] };

// ───── 流程控制：所有等待都有期限、可跳過、可取消 ─────
const STOP = Symbol('stop');
export function makeFlow(onError) {
  let gen = 0; const waits = new Set();
  const release = f => { for (const w of [...waits]) if (!f || f(w)) w.done(); };
  const api = {
    beat: 0,
    run(fn) {
      const my = ++gen; release(); api.beat = performance.now();
      const live = () => { if (my !== gen) throw STOP; api.beat = performance.now(); };
      const hold = (p, ms, skip) => new Promise(res => {
        const w = { skip, done: () => { clearTimeout(tm); waits.delete(w); res(); } }, tm = setTimeout(() => w.done(), Math.max(0, ms));
        waits.add(w); if (p) Promise.resolve(p).then(w.done, w.done);
      });
      const t = {
        get dead() { return my !== gen; }, check: live,
        async wait(ms, skip = true) { live(); await hold(null, ms, skip); live(); },
        // 等動畫或外部對話；無論如何最多等 ms
        async guard(p, ms = 3000, skip = true) { live(); let v; await hold(Promise.resolve(p).then(x => { v = x; }), ms, skip); live(); return v; },
      };
      return Promise.resolve().then(() => { live(); return fn(t); }).catch(e => { if (e !== STOP && my === gen) onError(e); });
    },
    skip() { release(w => w.skip); },
    stop() { gen++; release(); },
    get waiting() { return waits.size; },
  };
  return api;
}


export function createView(root, { venue = 'alley', skin = 'alley', back = 'wave' }) {
  root.innerHTML = `<div class="t-root" data-venue="${esc(venue)}">
  <div class="t-scene">${backdrop('scene', venue)}</div><canvas class="t-amb" aria-hidden="true"></canvas><div class="t-shade"></div>
  <div class="t-grid" data-fx-shake>
    <header class="t-top"><button class="t-ico" data-do="leave" aria-label="離開牌桌">${icon('back')}</button>
      <div class="t-where"><b class="t-title"></b><span class="t-count"></span></div>
      <div class="t-pill t-score" title="決策分"><small>決策分</small><b>–</b></div>
      <div class="t-pill t-combo" title="連續好決定">${icon('flame')}<b>0</b></div>
      <button class="t-ico t-rk" data-do="ranks" aria-label="牌型大小">${icon('cards')}<small>牌型</small></button>
      <div class="t-lamps" hidden></div><div class="t-tug" hidden><i></i><span></span><span></span></div></header>
    <div class="t-table"><div class="t-felt">${tableSkin(skin)}</div>
      <div class="t-pot" data-fx-avoid><span class="t-potchips"></span><small>底池</small><b>0</b></div>
      <div class="t-board" data-fx-avoid aria-label="公牌">${'<div class="t-card t-slot"></div>'.repeat(5)}</div>
      <div class="t-seats"></div>
      <div class="t-hero" data-fx-avoid><div class="t-hole"><div class="t-card"></div><div class="t-card"></div></div>
        <div class="t-plate"><b class="t-name">你</b><span class="t-pos"></span><b class="t-stack"></b><i class="t-eq"></i><span class="t-made"></span></div><span class="t-said"></span></div>
      <div class="t-bets"></div><i class="t-dealer" aria-hidden="true">D</i><div class="t-win" role="status" hidden><b></b><span></span></div><div class="t-guide" hidden></div><div class="t-note" role="status"></div><div class="t-info" hidden></div></div>
    <div class="t-panel"></div><aside class="t-side"><div class="t-sidebody"></div></aside>
  </div><div class="t-ranks" role="dialog" aria-label="牌型大小" hidden></div></div>`;
  const $ = q => root.querySelector(q), el = $('.t-root'), table = $('.t-table'), seatsEl = $('.t-seats'), hero = $('.t-hero'), pot = $('.t-pot');
  const slots = [...$('.t-board').children], betsEl = $('.t-bets'), dealer = $('.t-dealer');
  let spots = null, seats = [], bets = [], n = 6, D = null, mode = '', onMode = null, size = {};
  const backHtml = cardBack(back);
  const v = { el, table, hero, pot, slots, panel: $('.t-panel'), side: $('.t-sidebody'), info: $('.t-info'), backHtml, get seats() { return seats; }, get D() { return D; }, get mode() { return mode; } };

  // ── 牌：同一張不重畫；動畫中的元素由 fx 收尾，之後 show 會再對齊一次 ──
  const face = (c, w) => cardFace(c, { big: w >= 60 });   // 只有自己的手牌夠大才用插畫牌面
  function setCard(e, c, w = 40) {
    const key = c == null ? '' : c === 'b' ? 'b' : c + (w >= 60 ? 'l' : 's');
    if (e.style.visibility) e.style.visibility = '';
    if (e.dataset.c === key && (key === '' ? !e.firstChild : e.firstElementChild?.tagName === 'svg')) return;
    e.dataset.c = key; e.innerHTML = key === '' ? '' : c === 'b' ? backHtml : face(c, w);
  }
  v.setCard = setCard;
  v.faceHtml = (e, c) => face(c, hero.contains(e) ? e.offsetWidth : 40);

  // ── 座位 ──
  v.setPlayers = (players, positions) => {
    n = players.length; el.dataset.n = n;
    const key = players.map((p, i) => i ? cidOf(p, i) + p.style + p.level : '').join();
    if (seatsEl.dataset.key !== key) {
      seatsEl.dataset.key = key;
      seatsEl.innerHTML = players.slice(1).map((p, k) => {
        const id = cidOf(p, k + 1), side = SLOTS[n][k] < 3 ? 'L' : SLOTS[n][k] > 3 ? 'R' : 'C';
        return `<button class="t-seat side${side}" data-slot="${SLOTS[n][k]}" data-seat="${k + 1}" data-fx-soft aria-label="${esc(p.name)} 的資料"><span class="t-glow"></span><span class="t-av" data-id="${id}"></span>
        <span class="t-hole"><i class="t-card"></i><i class="t-card"></i></span><span class="t-said"></span>
        <span class="t-plate"><span><b class="t-name${/[\u4e00-\u9fff]{4}/.test(p.name) ? ' long' : ''}">${esc(p.name)}</b><span class="t-pos"></span></span><span><b class="t-stack"></b><i class="t-eq"></i><em class="t-style s-${p.style}">${STYLES[p.style]?.name || ''}</em></span></span></button>`;
      }).join('');
      betsEl.innerHTML = players.map(() => '<div class="t-bet"><span></span><b></b></div>').join('');
      seats = [hero, ...seatsEl.children]; bets = [...betsEl.children];
      for (let i = 1; i < n; i++) v.mood(i, 'idle');
      size = {}; layout();
    }
    v.positions(positions);
  };
  v.positions = p => seats.forEach((s, i) => { s.querySelector('.t-pos').textContent = p[i]; });
  const cache = new Map();
  v.mood = (i, m = 'idle') => {
    const a = seats[i]?.querySelector?.('.t-av'); if (!a || a.dataset.m === m) return;
    const id = a.dataset.id, flip = seats[i].classList.contains('sideR'), key = i + id + m; a.dataset.m = m;
    if (cache.size > 90) cache.clear();
    if (!cache.has(key)) cache.set(key, portrait(id, m, { flip }));
    a.innerHTML = cache.get(key);
  };

  // ── 版面：量出牌桌大小後一次算完，任何尺寸都不靠捲動 ──
  function layout() {
    const vw = el.clientWidth, vh = el.clientHeight; if (!vw || !vh) return;
    const m = vw >= 900 && vh >= 540 ? 'wide' : vw > vh && vh < 560 ? 'land' : 'port';
    if (m !== mode) { mode = m; el.dataset.mode = m; onMode?.(m); }
    el.classList.toggle('short', vh < 700 && m === 'port');
    if (!seats.length) return;
    const W = table.clientWidth, H = table.clientHeight; if (!W || !H || (size.W === W && size.H === H && size.n === n)) return;
    size = { W, H, n };
    const flat = W > H * 1.12, duel = n === 2, big = Math.min(W, 620);
    const av = duel ? lim(Math.min(W * .42, H * (flat ? (H < 450 ? .27 : .32) : H < 450 ? .31 : .34)), 84, 230) : flat ? lim(Math.min(W * .125, H * .21), 50, 112) : lim(Math.min(W * .22, H * .175), 58, 116);
    // 公牌只能佔桌面內側：桌邊各留約 9%
    const bc = lim(Math.min((Math.min(big, W * .76) - (flat ? W * .2 : 0) - 16) / 5, H * (flat ? .125 : .118)), 38, 82);
    const hc = lim(Math.min(W * .22, H * (flat ? .17 : .16)), 52, 108), oc = lim(av * (duel ? .3 : .37), 24, duel ? 58 : 42);
    const pw = lim(av * 1.18, 86, 124), ph = 38, sh = av * .9 + ph - 8, heroPlate = 30, hh = hc * 1.4 + heroPlate - 5;
    const st = table.style; for (const [k, x] of Object.entries({ av, bc, hc, oc, pw, ph })) st.setProperty('--' + k, x.toFixed(1) + 'px');
    const mx = Math.max(pw / 2 + 3, W * (flat ? .1 : .115));
    const by = flat ? (duel ? Math.max(sh + 44 + bc * .7, H * .53) : .55 * H) : duel ? Math.max(sh + 46 + bc * .7, H * .53) : Math.max(sh + 58 + bc * .7, H * (H < 450 ? .5 : .475));
    const P = flat
      ? { 1: [mx, H * .62], 2: [W * .25, sh / 2 + 9], 3: [W / 2, sh / 2 + 8], 4: [W * .75, sh / 2 + 9], 5: [W - mx, H * .62] }
      : { 1: [mx, Math.min(by + bc * .7 + 14 + sh / 2, H - sh / 2 - 4)], 2: [mx, Math.max(by - bc * .7 - 10 - sh / 2, sh / 2 + 2)], 3: [W / 2, sh / 2 + 2] };
    if (!flat) { P[4] = [W - mx, P[2][1]]; P[5] = [W - mx, P[1][1]]; }
    const put = (e, x, y) => { e.style.left = x.toFixed(1) + 'px'; e.style.top = y.toFixed(1) + 'px'; };
    const board = $('.t-board'); put(board, W / 2, by);
    const potY = by - bc * .7 - 21; put(pot, W / 2, potY);
    put(hero, W / 2, H - hh / 2 - 3);
    const heroTop = H - hh - 3;
    seats.slice(1).forEach((s, k) => { const q = SLOTS[n][k]; put(s, ...P[q]); s.classList.toggle('mid', q === 3 || (flat && (q === 2 || q === 4))); });
    // 結果大字有兩個位置：公牌上方（底池已推走）或下方，看誰亮牌、哪邊放得下
    const seatB = sh + (flat ? 9 : 5); spots = { above: [(seatB + by - bc * .7) / 2, by - bc * .7 - seatB], below: [(by + bc * .7 + heroTop) / 2, heroTop - by - bc * .7], pot: potY, flat }; const gd = $('.t-guide'); gd.style.maxWidth = flat ? W - 2 * (mx + pw / 2 + 8) + 'px' : ''; gd.style.top = (by - bc * .7 - 6).toFixed(0) + 'px'; $('.t-info').style.top = '2px';
    // 下注籌碼：左右兩側放在自己頭像內側上方，不壓到底池、手牌與公牌
    const L = flat ? mx + pw / 2 - 5 : mx + av / 2 - 7, topOf = q => P[q][1] - sh / 2;
    const B = { 0: [W / 2, (by + bc * .7 + heroTop) / 2], 3: [W / 2, sh + (potY - 14 - sh > 66 ? 42 : 15)] };   // 夠高就讓正上方的注往下錯開一排
    if (flat) Object.assign(B, { 1: [L, Math.min(topOf(1) + 10, by - bc * .7 - 15)], 5: [W - L, Math.min(topOf(1) + 10, by - bc * .7 - 15)], 2: [W * .25, sh + 21], 4: [W * .75, sh + 21], 3: [W / 2, sh + 20] });
    else Object.assign(B, { 1: [L, topOf(1) + 4], 5: [W - L, topOf(1) + 4], 2: [L, Math.max(topOf(2) - 2, 50)], 4: [W - L, Math.max(topOf(2) - 2, 50)] });
    if (duel) B[3] = [W / 2 + pw / 2 + 36, sh - 22];
    table.classList.toggle('tiny', !flat && !duel && H < 450);
    bets.forEach((b, i) => { const q = i ? SLOTS[n][i - 1] : 0; put(b, ...B[q]); b.dataset.side = !q || q === 3 || (flat && (q === 2 || q === 4)) ? 'C' : q < 3 ? 'L' : 'R'; });
    el.style.setProperty('--open', Math.min(vh * .72, vh - (table.getBoundingClientRect().top - el.getBoundingClientRect().top + by + bc * .7 + 8)).toFixed(0) + 'px');
    v.dealerAt = seats.map((s, i) => {
      if (!i) return [W / 2 - hc - 20, H - 52];
      const q = SLOTS[n][i - 1], [x, y] = P[q], left = q === 3 ? -1 : q < 3 ? 1 : -1; return [x + left * (pw / 2 + 9), y + sh / 2 - 12];
    });
    const felt = $('.t-felt').style, top = duel || flat ? sh * .55 : sh * .62;
    felt.top = top + 'px'; felt.height = (H - top + (flat ? H * .1 : H * .07)) + 'px';
    if (flat) { const fw = Math.min(W * .97, H * 2.5), fh = H - top + H * .12; $('.t-felt svg').style.cssText = `position:absolute;width:${fh}px;height:${fw}px;left:50%;top:50%;transform:translate(-50%,-50%) rotate(90deg)`; } else $('.t-felt svg').style.cssText = '';
    if (D) v.show(D);
  }
  v.layout = layout; v.onMode = f => { onMode = f; if (mode) f(mode); };

  // ── 快照 → 畫面（可重複呼叫，永遠是最終真相） ──
  v.show = d => {
    D = d; if (!seats.length) return;
    const hw = parseFloat(table.style.getPropertyValue('--hc')) || 60;
    slots.forEach((e, i) => { setCard(e, i < d.n ? d.board[i] : null); e.classList.toggle('hot', !!d.hot?.has(d.board[i]) && i < d.n); e.classList.toggle('cold', !!d.hot && i < d.n && !d.hot.has(d.board[i])); });
    v.pot_(d.pot);
    seats.forEach((s, i) => {
      const cl = s.classList, show = d.up[i], hs = s.querySelectorAll('.t-hole .t-card');
      cl.toggle('on', d.toAct === i); cl.toggle('out', d.folded[i]); cl.toggle('win', !!d.win?.[i]); cl.toggle('shown', i > 0 && show && !d.folded[i]); cl.toggle('allin', d.allin[i]); cl.toggle('peek', !!d.peek?.[i]);
      hs.forEach((e, k) => {
        setCard(e, !d.dealt || (i && d.folded[i] && !show) ? null : show ? d.holes[i][k] : 'b', i ? 40 : hw);
        e.classList.toggle('hot', show && !!d.hot?.has(d.holes[i][k])); e.classList.toggle('cold', show && !!d.hot && !d.hot.has(d.holes[i][k]));
      });
      s.querySelector('.t-stack').textContent = d.allin[i] && !d.stack[i] ? '全下' : num(d.stack[i]);
      const sa = s.querySelector('.t-said'), said = d.said[i] || ''; if (said && sa.textContent !== said) sa.textContent = said; /* 收起時留著字，讓它整顆淡出 */ sa.className = 't-said' + (said ? ' show' : '') + (d.tone?.[i] ? ' ' + d.tone[i] : '');
      const eq = s.querySelector('.t-eq'); eq.textContent = d.eq?.[i] != null ? Math.round(d.eq[i] * 100) + '%' : '';
      const b = bets[i], amt = d.bet[i];
      if (+b.dataset.v !== amt) { b.dataset.v = amt; b.classList.toggle('show', amt > 0); if (amt) { b.firstChild.innerHTML = chipStack(amt / 100); b.lastChild.textContent = num(amt); } }
    });
    const p = v.dealerAt?.[d.button]; if (p) dealer.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px) translate(-50%,-50%)`;
    dealer.classList.toggle('show', d.button >= 0);
  };
  v.pot_ = amt => { if (pot.dataset.v === String(amt)) return; pot.dataset.v = amt; pot.classList.toggle('empty', !amt); pot.lastChild.textContent = num(amt); pot.firstChild.innerHTML = chipStack(amt / 100); };
  v.holeEls = i => [...seats[i].querySelectorAll('.t-hole .t-card')];
  v.betEl = i => bets[i];
  v.anchor = i => i ? seats[i].querySelector('.t-av') : seats[0].querySelector('.t-plate');
  v.made = t => { const e = hero.querySelector('.t-made'); if (e.textContent !== t) e.textContent = t; };
  v.note = t => { const e = $('.t-note'); e.textContent = t || ''; e.classList.toggle('show', !!t); };
  v.top = o => {
    if (o.title != null) { $('.t-title').textContent = o.title; $('.t-title').classList.toggle('solo', !!o.solo); } if (o.count != null) $('.t-count').textContent = o.count;
    if (o.score != null) $('.t-score b').textContent = o.score; if (o.combo != null) { $('.t-combo b').textContent = o.combo; $('.t-combo').classList.toggle('lit', o.combo >= 3); }
    if (o.lamps) { const e = $('.t-lamps'); e.hidden = false; const h = o.lamps.map(x => `<i class="${x}"></i>`).join(''); if (e.innerHTML !== h) e.innerHTML = h; }
    if (o.tug) { const e = $('.t-tug'), [a, b] = o.tug; e.hidden = false; e.firstChild.style.transform = `scaleX(${a / (a + b || 1)})`; e.children[1].textContent = `你 ${num(a)}`; e.children[2].textContent = `${o.vs || '對手'} ${num(b)}`; }
  };
  v.scoreEl = $('.t-score'); v.comboEl = $('.t-combo');

  // ── 對手小卡 ──
  v.tellHtml = (p, i, more = '') => { const c = CHARS[cidOf(p, i)]; return `<span class="t-av2">${portrait(c.id)}</span><span class="t-bio"><b>${esc(p.name)}</b><small>${esc(c.job)}・${STYLES[p.style]?.name}・${LEVELS[p.level]?.name}</small><span>${esc(p.cid && c.style === p.style ? c.tell : STYLES[p.style]?.desc || '')}</span>${more}</span>`; };
  const posLine = p => p ? `<span class="t-posline"><b>${p}</b> ${esc((POSNAME[p] || '').replace(/^[A-Z]+（|）$/g, ''))}，${POSTIP[p] || ''}</span>` : '';
  // 資訊卡不擋操作：只有卡片本身吃點擊，點別處就收起來
  v.showInfo = (p, i, extra = '') => { const pos = seats[i]?.querySelector('.t-pos').textContent; v.info.innerHTML = `<div class="t-infocard">${i ? v.tellHtml(p, i, posLine(pos) + extra) : `<span class="t-bio"><b>你的位置</b>${posLine(pos)}</span>`}</div>`; v.info.hidden = false; };
  v.hideInfo = () => { if (v.info.hidden) return false; v.info.hidden = true; v.info.innerHTML = ''; return true; };
  // ── 牌型大小表 ──
  const ranks = $('.t-ranks');
  v.ranksHtml = now => HAND_RANKS.map(r => `<li class="${r.name === now ? 'now' : ''}"><b>${esc(r.name)}</b><span class="t-mini">${r.cards.map(c => `<i class="t-card">${cardFace(c)}</i>`).join('')}</span>${r.name === now ? '<em>你現在</em>' : ''}</li>`).join('');
  v.showRanks = now => { ranks.innerHTML = `<div class="t-rkbox"><h3>牌型大小<small>由大到小</small><button class="t-ico" data-do="ranksoff" aria-label="關閉">${icon('close')}</button></h3><ol>${v.ranksHtml(now)}</ol></div>`; ranks.hidden = false; ranks.querySelector('button').focus({ preventScroll: true }); };
  v.hideRanks = () => { if (ranks.hidden) return false; ranks.hidden = true; ranks.innerHTML = ''; return true; };
  // ── 贏的那一拍：大字寫清楚誰用什麼牌贏 ──
  const win = $('.t-win');
  v.showWin = (big, line, mine) => {
    if (spots) { const lowShown = seats.some((s, i) => i && ['1', '5'].includes(s.dataset.slot) && s.classList.contains('shown')), [a, b] = [spots.above[1], spots.below[1]], need = table.clientHeight > 560 ? 74 : 60; const k = b >= need && !lowShown ? 'below' : a >= need ? 'above' : lowShown ? (a >= 36 ? 'above' : 'below') : a > b ? 'above' : 'below'; const tight = k === 'above' && !spots.flat && seats.some((s, i) => i && ['2', '4'].includes(s.dataset.slot) && s.classList.contains('shown')); win.style.left = '50%'; win.style.top = (tight ? spots.pot : spots[k][0]) + 'px'; win.classList.toggle('row', tight || spots[k][1] < need); } table.classList.add('won');
    win.firstChild.textContent = big; win.lastChild.textContent = line; win.hidden = false; win.classList.toggle('mine', !!mine); win.classList.remove('in'); void win.offsetWidth; win.classList.add('in'); };
  v.hideWin = () => { win.hidden = true; table.classList.remove('won'); };
  v.hotEls = () => [...slots, ...table.querySelectorAll('.t-hole .t-card')].filter(e => e.classList.contains('hot'));
  v.guide = html => { const g = $('.t-guide'); g.hidden = !html; g.innerHTML = html || ''; };
  v.portrait = (id, m) => { const key = 'p' + id + m; if (!cache.has(key)) cache.set(key, portrait(id, m)); return cache.get(key); };

  // ── 小動作：偶爾眨眼、招牌閃一下。每次只重畫一小塊 ──
  const calm = () => fx.reduced() || document.documentElement.dataset.lite, idle = setInterval(() => {
    if (document.hidden || calm() || el.closest('[inert]')) return; const s = seats[1 + Math.floor(Math.random() * (n - 1))]?.querySelector?.('.t-av');
    s?.classList.add('blink'); setTimeout(() => s?.classList.remove('blink'), 130);
  }, 1500), dim = glimmer($('.t-scene'), 'scene', venue, () => !calm());
  const ro = new ResizeObserver(() => { try { layout(); } catch (e) { console.error(e); } });
  ro.observe(el); ro.observe(table);
  const amb = fx.ambient(venue, $('.t-amb'));
  v.destroy = () => { clearInterval(idle); dim(); ro.disconnect(); amb.stop(); cache.clear(); root.innerHTML = ''; };
  layout();
  return v;
}
