// 特訓場：選單 → 一輪 10 題 → 結算。教授陪練，難度依表現自動升降
import * as G from '../game.js';
import * as fx from '../fx.js';
import * as drills from '../drills.js';
import { report } from './weak.js';
import { countRing } from '../fx.js';
import { icon } from '../art/cards.js';
import { portrait } from '../art/characters.js';
import { esc, el, num, cards, btn, terms, termOpen, closeTerm } from './learn-kit.js';

const TOTAL = 10, MAXLV = drills.MAX_LEVEL || 10, KINDS = ['preflop', 'spot', 'odds'];
const KIND = {
  preflop: ['起手牌', '這手牌在這個位置，該丟還是該打', 'cards'],
  spot: ['情境', '公牌翻開了，下一步怎麼走', 'table'],
  odds: ['賠率', '要付多少、能贏多少，心算練習', 'chip'],
  mix: ['弱點混合', '從你的牌譜挑題，專補漏洞', 'flame'],
};
const STAT = { preflop: 'drillPreflop', spot: 'drillSpot', odds: 'drillOdds' };
// 教授的話：依狀況挑，不連續重複
const SAY = {
  ready: ['粉筆準備好了，作答。', '十題，不點名，不扣分。', '慢慢想，算清楚再按。'],
  good: ['對，過程也對。', '正確，下一題。', '這題你會了。', '很好，寫得工整。', '答案吻合。'],
  hot: ['連著對，手感來了。', '這節課你來教吧。', '保持這個節奏。', '粉筆快跟不上你了。'],
  bad: ['這題很多人錯，看一下過程。', '差一點，訂正一次就會。', '沒關係，錯的題才有用。', '先看為什麼，再看答案。'],
  time: ['沒關係，先看解答。', '下次先抓大方向，再算細的。', '算不完很正常，多練就會快。'],
  again: ['剛剛錯的那題，再來一次。', '補考。這次應該沒問題。'],
  fixed: ['訂正成功。', '看吧，會了。'],
  still: ['這題記下來，下課再看一次。', '還沒通，沒關係，之後還會再出。'],
};
const lastSay = {}, say = k => { const a = SAY[k]; let i; do i = Math.random() * a.length | 0; while (a.length > 1 && lastSay[k] === i); lastSay[k] = i; return a[i]; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function rec(save, k) {
  const d = save.drills; if (!d[k] || typeof d[k] !== 'object') d[k] = {};
  const r = d[k]; for (const [f, v] of [['lv', 1], ['best', 0], ['n', 0], ['ok', 0], ['run', 0], ['heat', 0], ['rounds', 0]]) if (!Number.isFinite(r[f])) r[f] = v;
  r.lv = clamp(Math.round(r.lv), 1, MAXLV); return r;
}
// heat 累積到 3 升一級、-2 降一級
function adapt(r, ok) {
  r.heat = ok ? Math.max(0, r.heat) + 1 : Math.min(0, r.heat) - 1;
  if (r.heat >= 3) { r.heat = 0; if (r.lv < MAXLV) { r.lv++; return 1; } }
  if (r.heat <= -2) { r.heat = 0; if (r.lv > 1) { r.lv--; return -1; } }
  return 0;
}
const leaksOf = ctx => { try { return (report(ctx.hands || [])?.leaks || []).filter(l => l?.drill?.kind); } catch { return []; } };

export function mount(root, ctx, params = {}) {
  let off = false, leave = () => {}, timers = new Set();
  const later = (f, ms) => { const t = setTimeout(() => { timers.delete(t); if (!off) f(); }, ms); timers.add(t); return t; };
  const W = el('<div class="n-screen n-drill"></div>'); root.append(W);
  root.classList.add('n-chalkroom');
  ctx.music('drill');
  const clean = () => { leave(); leave = () => {}; timers.forEach(clearTimeout); timers.clear(); closeTerm(); };
  const swap = (...nodes) => { clean(); W.replaceChildren(...nodes); root.scrollTop = 0; };

  /* ---------- 選單 ---------- */
  function menu() {
    const v = el(`<div class="n-menu"><section class="n-verdict"><span class="n-bigface">${portrait('prof', 'idle')}</span><div class="n-bubble"><b>今天想練哪一科？</b><p>一輪 10 題，大約 3 分鐘。答錯的題，等一下會再考一次。</p></div></section>
      <div class="n-kinds">${['mix', ...KINDS].map(k => { const [name, desc, ic] = KIND[k], r = rec(ctx.save, k); return `<button type="button" class="n-kind ${k}" data-kind="${k}" data-sfx="open"><span class="ic">${icon(ic)}</span><span class="tx"><b>${name}</b><i>${desc}</i></span><span class="st">${k === 'mix' ? '' : `<em>難度 <b>${r.lv}</b></em>`}<em>最高連對 <b>${r.best}</b></em></span></button>`; }).join('')}</div>
      <label class="n-switch"><span><b>倒數計時</b><i>關掉就能慢慢想，經驗值一樣。</i></span><input type="checkbox" role="switch" ${ctx.save.drills.timer === false ? '' : 'checked'}></label></div>`);
    v.addEventListener('click', e => { const b = e.target.closest('[data-kind]'); if (b) round(b.dataset.kind); });
    v.querySelector('input').addEventListener('change', e => { ctx.save.drills.timer = e.target.checked; ctx.persist(); });
    swap(ctx.topbar('特訓場'), v);
    // 混合題需要弱點；先在背景算好
    later(() => { const l = leaksOf(ctx), i = v.querySelector('.mix i'); if (!l.length) i.textContent = '三科混著出。打過的牌多了，會改出你的弱點'; else i.textContent = `專補：${l.slice(0, 2).map(x => x.title).join('、')}`; }, 120);
  }

  /* ---------- 一輪 ---------- */
  function round(kind, focus = null) {
    if (!KIND[kind]) kind = 'mix';
    const used = new Set(), log = [], miss = [], retryQ = []; // retryQ: {q, at}
    let pos = 0, asked = 0, streak = 0, top = 0, cur = null, answered = true, left = 0, tick = 0, held = 0, right = 0, over = false, nextQ = null;
    const main = rec(ctx.save, kind), timed = () => ctx.save.drills.timer !== false;
    const make = () => {
      let q = null;
      for (let t = 0; t < 8; t++) {
        const leaks = focus ? [focus] : kind === 'mix' ? leaksOf(ctx).slice(0, 3) : [];
        const l = focus || (leaks.length && Math.random() < .7 ? leaks[Math.random() * leaks.length | 0] : null);
        const k = l?.drill?.kind && KINDS.includes(l.drill.kind) ? l.drill.kind : kind === 'mix' ? KINDS[Math.random() * 3 | 0] : kind;
        try { q = drills.next(k, { level: rec(ctx.save, k).lv, leaks: l ? [l] : [], filter: l?.drill?.filter, random: Math.random }); } catch (e) { if (t === 7) console.error(e); continue; }
        if (q && !used.has(q.id)) break;
      }
      if (q) used.add(q.id); return q;
    };
    const view = el(`<div class="n-round"><header class="n-rbar"><button type="button" class="n-x" data-do="quit" aria-label="離開這一輪" data-sfx="close">${icon('close')}</button><div class="n-lamps" role="img" aria-label="第 1 題">${'<i></i>'.repeat(TOTAL)}</div><button type="button" class="n-clock" data-do="timer" data-sfx="tap"></button></header>
      <section class="n-board-wrap"></section>
      <section class="n-teach"><span class="n-bigface"></span><div class="n-bubble" aria-live="polite"></div></section>
      <div class="n-opts" role="group" aria-label="選項"></div>
      <section class="n-sheet" aria-live="polite" hidden></section></div>`);
    swap(view);
    const q$ = s => view.querySelector(s), lamps = [...view.querySelectorAll('.n-lamps i')], clock = q$('.n-clock'), bubble = q$('.n-bubble'), face = q$('.n-bigface'), opts = q$('.n-opts'), sheet = q$('.n-sheet'), teach = q$('.n-teach'), wall = q$('.n-board-wrap');
    const mood = m => { face.innerHTML = portrait('prof', m); };
    let record = false; // 這一輪破紀錄只慶祝一次
    const hold = on => { held = Math.max(0, held + (on ? 1 : -1)); };

    function ask() {
      closeTerm(); held = 0;
      let again = false, q = null;
      const due = retryQ.findIndex(r => r.at <= log.length || pos >= TOTAL);
      if (due >= 0) { q = retryQ.splice(due, 1)[0].q; again = true; }
      else if (pos < TOTAL) { q = nextQ || make(); nextQ = null; pos++; }
      if (!q) return pos >= TOTAL || !asked ? (asked ? finish() : fail()) : finish();
      sheet.hidden = true; sheet.innerHTML = ''; opts.inert = false;
      cur = { q, again, lamp: pos - 1 }; asked++; answered = false;
      if (!again) lamps.forEach((l, i) => l.classList.toggle('now', i === pos - 1));
      q$('.n-lamps').setAttribute('aria-label', again ? '訂正剛剛錯的題' : `第 ${pos} 題，共 ${TOTAL} 題`);
      const rich = terms();
      wall.innerHTML = board(q, again ? '訂正' : '');
      mood(again ? 'think' : 'idle');
      const long = q.prompt.length > 62;
      teach.classList.toggle('wide', long); bubble.innerHTML = `${(asked === 1 || again) && q.prompt.length < 46 ? `<i class="n-aside">${say(again ? 'again' : 'ready')}</i>` : ''}<b>${rich(q.prompt)}</b>`; bubble.scrollTop = 0;
      opts.className = 'n-opts ' + (q.options.length < 4 ? 'long' : '');
      opts.innerHTML = q.options.map((o, i) => `<button type="button" class="n-opt" data-id="${esc(o.id)}" data-sfx=""><kbd>${i + 1}</kbd><span>${esc(o.label)}</span></button>`).join('');
      clock.disabled = false; startClock();
    }
    function startClock() {
      clearInterval(tick); clock.className = 'n-clock'; clock.setAttribute('aria-label', timed() ? '倒數中，按一下改成不計時' : '不計時，按一下開始倒數');
      if (!timed()) { clock.classList.add('idle'); clock.innerHTML = '<small>不計時</small>'; return; }
      if (answered) return;
      const sec = clamp(Math.round(cur.q.seconds || 20), 5, 90); left = sec * 1000;
      clock.innerHTML = `<b>${sec}</b>${countRing(sec)}`; const b = clock.firstChild; let t0 = performance.now(), shown = sec;
      tick = setInterval(() => {
        const t = performance.now(), d = t - t0; t0 = t;
        if (!view.isConnected) return clearInterval(tick);
        if (held || termOpen() || document.hidden || document.querySelector('#layers > *')) { clock.classList.add('hold'); return; }
        clock.classList.remove('hold'); left -= Math.min(d, 400); const s = Math.max(0, Math.ceil(left / 1000));
        if (s !== shown) { shown = s; b.textContent = s; if (s <= 3 && s > 0) ctx.sfx('tick', { gain: .8 }); }
        clock.classList.toggle('hurry', s <= 3);
        if (left <= 0) answer(null);
      }, 100);
    }
    function answer(id) {
      if (answered || !cur || off) return; answered = true; clearInterval(tick); clock.classList.add('hold'); closeTerm();
      const { q, again } = cur, ok = id != null && q.answer.includes(id), r = rec(ctx.save, q.kind in STAT ? q.kind : kind);
      opts.inert = true; clock.disabled = true;
      opts.querySelectorAll('.n-opt').forEach(b => { const y = q.answer.includes(b.dataset.id), me = b.dataset.id === id; b.classList.add(b.dataset.id === q.best ? 'yes' : y ? 'alt' : me ? 'no' : 'dim'); if (me) b.classList.add('me'); });
      const pick = opts.querySelector('.me'), was = main.best;
      let step = 0;
      if (again) {
        const m = miss.find(x => x.q === q); if (m) m.fixed = ok;
      } else {
        log.push(ok); r.n++; tally(ok, r);
        lamps[cur.lamp].className = ok ? 'on' : 'off';
        step = adapt(r, ok); // 只有第一次作答會影響難度
        if (ok) { right++; streak++; top = Math.max(top, streak); r.ok++; if (STAT[q.kind]) ctx.bump(STAT[q.kind]); if (focus) ctx.bump('leakDrills'); }
        else { streak = 0; miss.push({ q, id, fixed: false }); retryQ.push({ q, at: log.length + 2 + (Math.random() * 2 | 0) }); }
      }
      ctx.sfx(ok ? 'good' : id == null ? 'timeup' : 'bad', ok && streak > 1 ? { pitch: 1 + Math.min(streak, 10) * .03 } : {});
      const broke = ok && !again && !record && was >= 3 && main.run > was;
      if (ok) {
        chalk(wall.querySelector('.hero .n-cards') || wall.querySelector('.n-wall')); fx.burst(pick, streak >= 5 ? 'star' : 'spark', { n: 12 });
        if (broke) { record = true; wall.querySelector('.n-wall').append(el(`<div class="n-record">新紀錄<b>${main.run} 連對</b></div>`)); fx.confetti({ n: 60 }); ctx.sfx('star'); }
        else if (!again && streak >= 3) { fx.combo(streak, { label: '連對', at: wall, hold: 420 }); ctx.sfx('combo', { step: streak - 3 }); }
      } else { fx.shake(1); pick?.classList.add('n-nope'); }
      const m = ok ? broke || streak >= 5 ? 'allin' : 'happy' : id == null ? 'shock' : 'think'; mood(m);
      const rich = terms(), lastOne = pos >= TOTAL && !retryQ.length, name = x => esc(q.options.find(o => o.id === x)?.label ?? '');
      const tags = [[q.best, 'yes', '最好'], ...q.answer.filter(x => x !== q.best).map(x => [x, 'alt', '也可以']), ...(ok || id == null ? [] : [[id, 'no', '你選的']])];
      sheet.innerHTML = `<div class="n-atop"><span class="n-bigface">${portrait('prof', m)}</span><div><b class="n-ver ${ok ? 'ok' : 'no'}">${icon(ok ? 'check' : 'close')}${ok ? '答對了' : id == null ? '時間到' : '答錯了'}</b><i class="n-aside">${broke ? '破紀錄了，這頁我要留著。' : again ? say(ok ? 'fixed' : 'still') : ok ? say(streak >= 4 ? 'hot' : 'good') : say(id == null ? 'time' : 'bad')}${step ? `難度${step > 0 ? '升到' : '降到'} ${r.lv}。` : ''}</i></div></div>
        <div class="n-tags">${tags.map(([x, c, t]) => `<span class="${c}"><em>${t}</em>${name(x)}${x === id && c !== 'no' ? '（你選的）' : ''}</span>`).join('')}</div><p class="n-expl" tabindex="-1">${rich(q.explain)}</p>${btn(lastOne ? '看成績' : '下一題', 'data-do="next" disabled', 'primary', 'next')}`;
      // 先讓人看到選項變色，再滑出解說；稍等才能按，避免連點跳掉
      later(() => { sheet.hidden = false; }, 200);
      later(() => { const n = sheet.querySelector('[data-do=next]'); if (n) { n.disabled = false; n.focus({ preventScroll: true }); } }, 420);
      later(() => { if (!nextQ && pos < TOTAL && !over) nextQ = make(); }, 620);
      ctx.persist();
    }
    function tally(ok, r) { // 這個科目自己的連對（跨輪累積）
      if (main !== r) { main.n++; if (ok) main.ok++; }
      main.run = ok ? main.run + 1 : 0; main.best = Math.max(main.best, main.run); ctx.peak('drillCombo', main.run);
    }
    function fail() { swap(ctx.topbar('特訓場'), el(`<div class="n-empty"><span class="n-bigface">${portrait('prof', 'shock')}</span><h2>題庫打不開</h2><p>先回上一頁，再試一次。</p>${btn('回選單', 'data-back', 'primary')}</div>`)); W.querySelector('[data-back]').onclick = menu; }
    function finish() {
      if (over) return; over = true; clearInterval(tick);
      main.rounds++;
      const fixed = miss.filter(m => m.fixed).length, xp = 20 + right * 3 + (top >= 5 ? 4 : 0) + (right === TOTAL ? 6 : 0) + fixed * 1;
      const before = { ...G.level(ctx.save.xp) }, up = G.addXp(ctx.save, xp); ctx.persist();
      result({ kind, focus, right, log, miss, fixed, xp, top, before, up });
    }
    const click = async e => {
      const t = e.target.closest('button'); if (!t || t.disabled) return;
      if (t.dataset.id != null && t.classList.contains('n-opt')) answer(t.dataset.id);
      else if (t.dataset.do === 'next') { if (answered) { t.disabled = true; ask(); } }
      else if (t.dataset.do === 'timer') { if (answered) return; ctx.save.drills.timer = !timed(); ctx.persist(); startClock(); }
      else if (t.dataset.do === 'quit') { if (!log.length) return exit(); hold(true); const y = await ctx.confirm('這一輪還沒做完，現在離開就沒有經驗值。', { ok: '離開', cancel: '繼續作答' }); hold(false); if (y && !off && !over) exit(); }
    };
    const exit = () => { over = true; params.from === 'notes' && focus ? ctx.back() : menu(); };
    const key = e => {
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('#layers > *')) return;
      const n = +e.key; if (!answered && n >= 1 && n <= cur?.q.options.length) { e.preventDefault(); answer(cur.q.options[n - 1].id); }
      else if (answered && !over && (e.key === 'Enter' || e.key === ' ') && !e.target.closest?.('button')) { e.preventDefault(); sheet.querySelector('[data-do=next]:not([disabled])')?.click(); }
    };
    view.addEventListener('click', click); document.addEventListener('keydown', key);
    leave = () => { over = true; clearInterval(tick); document.removeEventListener('keydown', key); };
    ask();
  }

  /* ---------- 結算 ---------- */
  function result({ kind, focus, right, log, miss, fixed, xp, top, before, up }) {
    const p = right / TOTAL, after = G.level(ctx.save.xp), rich = terms(), r = rec(ctx.save, kind);
    const word = p === 1 ? ['滿分，老師請你喝茶。', '十題全對。把這個感覺帶到牌桌上。', 'happy'] : p >= .8 ? ['很好，大部分都通了。', '剩下那幾題看一眼，就更穩了。', 'happy'] : p >= .5 ? ['及格，方向是對的。', '把錯的看過一遍，再來一輪會好很多。', 'idle'] : ['這一輪比較硬。', '先看下面的解說，不急。題目難度會跟著你調整。', 'think'];
    const v = el(`<div class="n-result"><section class="n-verdict"><span class="n-bigface">${portrait('prof', word[2])}</span><div class="n-bubble"><b>${word[0]}</b><p>${word[1]}</p></div></section>
      <section class="n-box n-sum"><div class="n-big"><b>0</b><span>／${TOTAL}</span></div><div class="n-lamps still">${log.map(x => `<i class="${x ? 'on' : 'off'}"></i>`).join('')}</div><p>${esc(focus?.title || KIND[kind][0])}・最長連對 ${top}${miss.length ? `・訂正成功 ${fixed}／${miss.length}` : ''}${kind !== 'mix' && !focus ? `・目前難度 ${r.lv}` : ''}</p>
      <div class="n-xp"><span>Lv <b class="lv">${before.lv}</b></span><i class="n-prog"><u style="transform:scaleX(${before.into / before.need})"></u></i><strong>+<b class="gain">0</b> 經驗</strong></div></section>
      <div class="n-acts n-next">${btn('再練一輪', 'data-r="again"', 'primary', 'replay')}${p >= .8 ? btn('去牌桌試試', 'data-r="play"', '', 'table') : btn('換一科', 'data-r="menu"', '', 'drill')}</div>
      ${miss.length ? `<h2 class="n-h">錯題訂正</h2>${miss.map(m => `<section class="n-miss"><div>${cards(m.q.hero, 'mini')}${m.q.board?.length ? cards(m.q.board, 'mini') : ''}</div><b>${rich(m.q.prompt)}</b><p class="n-ans"><span>你選 ${esc(m.q.options.find(o => o.id === m.id)?.label || '沒作答')}</span><span>答案 ${esc(m.q.options.find(o => o.id === m.q.best)?.label)}</span></p><p>${rich(m.q.explain)}</p></section>`).join('')}` : ''}
      ${p >= .8 ? `<div class="n-acts">${btn('換一科', 'data-r="menu"', 'ghost')}</div>` : ''}</div>`);
    v.addEventListener('click', e => { const t = e.target.closest('button'); if (!t) return; const d = t.dataset.r; if (d === 'again') round(kind, focus); else if (d === 'menu') menu(); else if (d === 'play') ctx.go('play', { mode: 'free' }); });
    swap(ctx.topbar('成績', { onBack: () => focus && params.from === 'notes' ? ctx.back() : menu() }), v);
    ctx.sfx(p >= .8 ? 'star' : 'open');
    if (p === 1) fx.confetti();
    fx.countUp(v.querySelector('.n-big b'), 0, right); fx.countUp(v.querySelector('.gain'), 0, xp);
    const bar = v.querySelector('.n-xp u');
    later(() => { bar.style.transform = `scaleX(${up.up ? 1 : after.into / after.need})`; }, 250);
    if (up.up) later(async () => { await ctx.levelUp(up.from, up.to); if (off || !bar.isConnected) return; v.querySelector('.lv').textContent = after.lv; bar.style.transition = 'none'; bar.style.transform = 'scaleX(0)'; bar.offsetWidth; bar.style.transition = ''; bar.style.transform = `scaleX(${after.into / after.need})`; }, 950);
  }

  const start = params.leak || (params.kind && KIND[params.kind]);
  if (start) round(params.kind || 'mix', params.leak || (params.filter ? { title: KIND[params.kind]?.[0], drill: { kind: params.kind, filter: params.filter } } : null)); else menu();
  return () => { off = true; clean(); fx.skip(); root.classList.remove('n-chalkroom'); W.remove(); };
}

/* ---------- 黑板 ---------- */
// 粉筆手繪圈，圈住答對的手牌
const chalk = box => box?.append(el('<svg class="n-chalk" viewBox="0 0 200 120" preserveAspectRatio="none" aria-hidden="true"><path pathLength="100" d="M34 22C70 4 142 3 175 26C204 48 190 95 142 108C96 121 30 114 12 82C-3 50 22 20 78 11C104 7 130 9 150 15"/></svg>'));
const ORDER = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'];
// 座位照行動順序排一列：誰棄牌、誰下多少、你在哪
function seatStrip(seats) {
  if (!Array.isArray(seats) || seats.length < 2) return '';
  const l = [...seats].sort((a, b) => ORDER.indexOf(a.pos) - ORDER.indexOf(b.pos));
  return `<div class="n-seats" role="img" aria-label="${esc(l.map(s => `${s.hero ? '你在' : ''}${s.pos}${s.folded ? '棄牌' : s.bet ? '放了 ' + num(s.bet) + 'BB' : ''}`).join('、'))}">${l.map(s => `<span class="${s.hero ? 'me' : ''} ${s.folded ? 'out' : ''}"><b>${s.hero ? '你' : esc(s.pos)}</b><i>${s.hero ? esc(s.pos) : s.folded ? '棄牌' : s.bet ? num(s.bet) : /過牌/.test(s.act) ? '過牌' : '・'}</i></span>`).join('')}</div>`;
}
function board(q, label) {
  const pot = +q.pot || 0, call = +q.toCall || 0;
  return `<div class="n-wall">${label ? `<span class="n-no">${label}</span>` : ''}<h2>${esc(q.title)}</h2>
    ${seatStrip(q.seats)}
    ${q.board?.length ? `<div class="n-line"><i>公牌</i>${cards(q.board, 'bd')}</div>` : ''}
    ${q.hero?.length ? `<div class="n-line hero"><i>你的牌</i>${cards(q.hero, 'big')}</div>` : ''}
    ${pot ? `<div class="n-money"><span><i>底池</i><b>${num(pot)}<small>BB</small></b></span>${call ? `<span class="pay"><i>要付</i><b>${num(call)}<small>BB</small></b></span>` : ''}</div>` : ''}</div>`;
}
