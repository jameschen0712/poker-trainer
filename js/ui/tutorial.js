// 教學：照 content.TUTORIAL 逐步帶玩。和牌桌共用畫面、操作區與動作演出；只開放正確的操作，隨時可跳過。
import { newHand, act, posOf, rebuild } from '../engine.js';
import { judge } from '../review.js';
import { record } from '../table.js';
import { TUTORIAL as T, VENUES } from '../content.js';
import { icon } from '../art/cards.js';
import { bump, addXp } from '../game.js';
import * as fx from '../fx.js';
import { tension } from '../audio.js';
import { createView, makeFlow, esc, signed, num } from './table-view.js';
import { createPanel, createStage, snap, before, seatOf, PACE, madeText } from './table.js';

export function mount(root, ctx) {
  const V = VENUES[0], set = ctx.settings, sfx = (n, o) => ctx.sfx(n, o), pace = () => PACE[set.speed] || PACE.normal;
  const view = createView(root, { venue: V.id, skin: V.skin, back: set.back || 'wave' }); view.el.classList.add('tutor');
  const players = T.players.map((id, i) => i ? seatOf(id) : { name: '你', style: 'tag', level: 'hard' }); view.names = players.map(p => p.name);
  let S = newHand({ stacks: T.stacks.slice(), button: T.button, holes: T.holes.map(h => h.slice()), board: T.board.slice() }), D = null, at = -1, dead = false, want = null, onGo = null, phase = 'boot', modal = false;
  const make = (cls, html = '') => { const n = document.createElement('div'); n.className = cls; n.innerHTML = html; view.el.append(n); n.hidden = true; return n; };
  const dim = make('t-dim'), rings = [], coach = document.createElement('div'); coach.className = 't-coach'; coach.hidden = true;
  const pane = document.createElement('div'); pane.className = 't-rkpane'; pane.hidden = true; pane.innerHTML = `<ol>${view.ranksHtml('')}</ol>`; view.table.append(pane); coach.setAttribute('role', 'status'); coach.setAttribute('aria-live', 'polite');
  const skip = document.createElement('button'); skip.className = 't-skip'; skip.textContent = '跳過教學'; skip.dataset.do = 'skiptut'; root.querySelector('.t-top').append(skip);
  const panel = createPanel(view, { onAct, onSkip() {}, sfx }), stage = createStage(view, { sfx, pace });
  const go = document.createElement('div'); go.className = 't-go'; go.hidden = true; view.panel.append(go);
  const rev = document.createElement('section'); rev.className = 't-end'; rev.hidden = true; rev.innerHTML = '<div class="t-slab"><div class="t-res" style="padding-top:12px"></div><div class="t-rev"></div></div><div class="t-foot"></div>'; view.panel.after(rev);
  const flow = makeFlow(e => { console.error('[tutorial]', e); if (dead) return; D = snap(S); view.show(D); setTimeout(() => { if (!dead) show(Math.max(0, at)); }, 50); });
  view.setPlayers(players, players.map((_, i) => posOf(S, i))); view.top({ title: '新手教學', count: '一手牌，十個步驟' }); ctx.music(V.music); tension(0);

  // ── 高亮與說明卡位置：每次都量實際位置，改變視窗大小會重算 ──
  let target = null;
  const villain = () => view.seats[T.result.villain], act1 = a => view.panel.querySelector(`[data-act=${a}]`);
  const targetEls = k => ({ hero: [view.hero], pot: [view.pot], board: [root.querySelector('.t-board')], raise: [act1('raise')], action: [act1('call')], ranks: [pane.firstChild], showdown: [villain(), ...view.holeEls(T.result.villain), root.querySelector('.t-board'), view.hero], review: view.mode === 'wide' ? [root.querySelector('.t-side'), rev] : [] })[k] || [];
  // 說明卡：純說明的步驟放在操作區、和「下一步」同一塊；要動手的步驟放左上角，讓出小雯、公牌和手牌
  function place() {
    if (dead) return; const R = view.el.getBoundingClientRect(), box = targetEls(target).map(e => e?.getBoundingClientRect()).filter(r => r?.width).map(r => ({ l: r.left - R.left - 6, t: r.top - R.top - 6, w: r.width + 12, h: r.height + 12 }));
    const show = !coach.hidden && box.length; dim.hidden = !show;
    if (show) dim.style.clipPath = `path(evenodd,"M0 0H${R.width}V${R.height}H0Z${box.map(b => `M${b.l.toFixed(1)} ${b.t.toFixed(1)}h${b.w.toFixed(1)}v${b.h.toFixed(1)}h${(-b.w).toFixed(1)}Z`).join('')}")`;
    const ringed = show ? targetEls(target).length > 2 && target === 'showdown' ? merge(box) : box : [];
    while (rings.length < ringed.length) { const r = make('t-ring'); rings.push(r); }
    rings.forEach((r, i) => { const b = ringed[i]; r.hidden = !b; if (b) Object.assign(r.style, { left: b.l + 'px', top: b.t + 'px', width: b.w + 'px', height: b.h + 'px' }); });
    if (show && target === 'showdown') dim.style.clipPath = `path(evenodd,"M0 0H${R.width}V${R.height}H0Z${ringed.map(b => `M${b.l} ${b.t}h${b.w}v${b.h}h${-b.w}Z`).join('')}")`;
    if (coach.classList.contains('corner')) {
      const tb = view.table.getBoundingClientRect(), hl = view.holeEls(T.result.villain)[0].getBoundingClientRect(), v = villain().getBoundingClientRect(), right = target === 'review' ? tb.right : Math.min(v.left, hl.width ? hl.left : v.left);
      coach.style.left = tb.left - R.left + 6 + 'px'; coach.style.top = tb.top - R.top + 2 + 'px'; coach.style.width = Math.min(target === 'review' ? 430 : 340, right - tb.left - 14) + 'px';
    }
  }
  // 小雯的座位和她亮開的牌合成一框，洞才不會互相抵銷
  function merge(b) { const v = b.slice(0, -2), l = Math.min(...v.map(x => x.l)), t = Math.min(...v.map(x => x.t)); return [{ l, t, w: Math.max(...v.map(x => x.l + x.w)) - l, h: Math.max(...v.map(x => x.t + x.h)) - t }, ...b.slice(-2)]; }
  const ro = new ResizeObserver(() => requestAnimationFrame(place)); ro.observe(view.el);
  view.onMode(m => { const b = root.querySelector('.t-rev'); if (m === 'wide') view.side.after(b); else rev.firstChild.append(b); });
  view.side.innerHTML = `<h3>這桌的人</h3>` + players.slice(1).map((p, i) => `<div class="t-tell">${view.tellHtml(p, i + 1)}</div>`).join('');

  function tell(title, text, step = '', wrong = '') {
    coach.innerHTML = `<h3>${esc(title)}<small>${step}</small></h3><p>${wrong ? `<span class="wrong">${esc(wrong)}</span>` : esc(text)}</p>`; coach.hidden = false; coach.classList.remove('no'); if (wrong) { void coach.offsetWidth; coach.classList.add('no'); } place();
  }
  function button(label, f, extra = '') { panel.hide(); go.innerHTML = `<div class="row"><button class="t-btn main" data-do="go">${label}</button>${extra}</div>`; coach.classList.remove('corner'); coach.removeAttribute('style'); go.prepend(coach); go.hidden = false; view.el.classList.add('goon'); const t0 = performance.now(); onGo = () => { if (performance.now() - t0 < 220) return; onGo = null; f(); }; }
  function corner() { coach.classList.add('corner'); view.el.append(coach); }
  const quiet = text => { go.hidden = true; onGo = null; panel.wait(text, false); coach.hidden = dim.hidden = pane.hidden = true; rings.forEach(r => { r.hidden = true; }); };

  async function play(t, a) {
    if (S.done || S.toAct !== a.i) throw new Error('教學腳本順序不符');
    const b = before(S, D), i = a.i; if (i) { view.mood(i, 'think'); await t.wait(420 * pace().gap); }
    act(S, a.to ? { t: a.t, to: a.to } : { t: a.t }); const rec = S.actions.at(-1); if (i) view.mood(i, 'idle'); D = await stage.act(t, b, S, rec);
    if (S.done || S.street > rec.street) { await stage.collect(t, D); if (!S.done) { await stage.board(t, D, [0, 3, 4, 5][S.street], true); D = snap(S); view.show(D); view.made(madeText(S)); } else await showdown(t); }
  }
  async function showdown(t) {
    const d = { ...snap(S), n: 5, hot: null, win: [], tone: [], said: S.P.map((p, i) => p.folded && i ? '棄牌' : ''), pot: 9150, up: S.P.map((_, i) => !i), stack: S.P.map((p, i) => p.stack - S.won[i]), eq: [] };
    view.made(''); view.show(d); await stage.reveal(t, d, S.P.map((p, i) => i).filter(i => !S.P[i].folded)); D = { ...snap(S), stack: d.stack }; view.show(D); view.mood(T.result.villain, 'shock'); sfx('win'); view.showWin('一對 K', `你贏 ${num(S.net[0])}BB`, true);
    if (pace().fx) await t.guard(fx.potTo(view.pot, view.anchor(0), { amount: 90 }), 1300); D = snap(S); view.show(D);
  }

  // ── 步驟 ──
  function show(k) {
    at = k; phase = 'step'; const st = T.steps[k]; if (!st) return finale();
    flow.run(async t => {
      quiet('');
      // 出錯重來時略過已經演過的動作：用實際動作數對照
      const need = T.steps.slice(0, k).reduce((n, s) => n + (s.before?.length || 0) + (s.do ? 1 : 0) + (s.after?.length || 0), 0), skipN = Math.max(0, S.actions.length - need);
      for (const a of (st.before || []).slice(skipN)) await play(t, a);
      D = snap(S); view.show(D); if (st.id !== 'showdown' && st.id !== 'review') view.made(madeText(S)); const no = `${k + 1} / ${T.steps.length}`;
      if (st.target === 'review') { await review(); t.check(); }
      target = st.target; if (st.do) view.el.classList.remove('goon');
      pane.hidden = st.target !== 'ranks'; view.hideWin();
      if (st.do) { go.hidden = true; corner(); want = st; panel.ask(S, { ...st.do, any: true }); sfx('turn'); }
      else { want = null; button(k === T.steps.length - 1 ? '我懂了' : `下一步 ${icon('next')}`, () => { sfx('tap'); show(k + 1); }); if (st.target === 'review') corner(); }
      tell(st.title, st.text, no);
    });
  }
  function onAct(a) {
    const st = want; if (!st || dead) return;
    if (a.t !== st.do.t) { sfx('bad', { gain: .5 }); panel.ask(S, { ...st.do, any: true }); return tell(st.title, st.text, `${at + 1} / ${T.steps.length}`, st.wrong?.[a.t] || '這次先照著亮起來的按鈕按。'); }
    want = null; phase = 'run';
    flow.run(async t => { quiet(''); fx.burst(view.hero, 'star', { n: 8 }); await play(t, { i: 0, ...st.do }); for (const b of st.after || []) await play(t, b); show(at + 1); });
  }
  async function review() {
    if (!rev.dataset.ok) {
      rev.dataset.ok = 1; const h = record(S, players, { id: 'tutorial', t: Date.now(), mode: 'tutorial' });
      h.rev = S.actions.map((a, k) => a.i ? null : { k, street: a.street, a, ...judge(rebuild(h, k), a, j => players[j], 2500) }).filter(Boolean);
      const box = root.querySelector('.t-rev');
      try { box.replaceChildren((await import('./notes.js')).reviewCards(h, ctx, {})); } catch (e) { console.error(e); box.innerHTML = h.rev.map(r => `<p class="t-plain">${esc(r.why)}</p>`).join(''); }
      rev.querySelector('.t-res').innerHTML = `<b class="t-net up">${signed(S.net[0])}<small>BB</small></b><span class="t-word good">漂亮<small>${h.rev.length} 個決定都不錯</small></span>`;
    }
    if (dead) return; rev.hidden = false; view.el.classList.add('ended', 'open', 'reviewing');
    const f = rev.querySelector('.t-foot'); f.innerHTML = '<button class="t-btn next" data-do="go">我懂了</button>'; 
  }
  function finale() {
    if (phase === 'done') return; phase = 'done'; flow.stop(); rev.hidden = true; root.querySelector('.t-rev').replaceChildren(); view.el.classList.remove('ended', 'open', 'reviewing'); target = null;
    const first = !ctx.save.stats.tutorial; let lv = null; if (first) { bump(ctx.save, 'tutorial'); lv = addXp(ctx.save, 40); } ctx.persist();
    if (pace().fx) fx.confetti({ n: 70 }); sfx('star');
    button('去巷口打第一場', () => leave(lv, 'map'), '<button class="t-btn" data-do="freego">先到自由桌</button>'); tell('會了！', T.outro.replace(/^會了！/, ''), first ? '經驗 +40' : '');
    onFree = () => leave(lv, 'play');
  }
  let onFree = null;
  async function leave(lv, to) { if (dead || modal) return; modal = true; try { if (lv?.up) await Promise.race([ctx.levelUp(lv.from, lv.to), new Promise(r => setTimeout(r, 60000))]); } catch (e) { console.error(e); } modal = false; if (dead) return; ctx.go(to, to === 'play' ? { mode: 'free' } : { focus: true }); }
  async function quit(f) { if (modal || dead) return; if (phase === 'done') return f(); modal = true; const ok = await ctx.confirm('要跳過教學嗎？之後可以從設定再看一次。', { ok: '跳過', cancel: '繼續學' }); modal = false; if (ok && !dead) f(); }
  const skipOut = () => { if (!ctx.save.stats.tutorial) { ctx.save.stats['tutorialSkipped'] = 1; ctx.persist(); } ctx.go('map', { focus: true }); };

  const onClick = e => {
    const b = e.target.closest('button'), d = b?.dataset; if (view.hideInfo() && !b) return;
    if (d?.do === 'ranks') return view.showRanks(''); if (d?.do === 'ranksoff' || e.target.classList.contains('t-ranks')) return void view.hideRanks();
    if (!b) { if (view.table.contains(e.target)) { fx.skip(); flow.skip(); } return; }
    if (d.do === 'go') onGo?.(); else if (d.do === 'freego') onFree?.(); else if (d.do === 'leave') quit(() => ctx.back()); else if (d.do === 'skiptut') quit(skipOut);
    else if (d.seat && phase !== 'run') view.showInfo(players[+d.seat], +d.seat); if (e.detail) b.blur();
  };
  const onKey = e => {
    if (dead || modal || e.repeat || e.ctrlKey || e.metaKey || document.querySelector('#layers')?.childElementCount) return; const k = e.key.toLowerCase(), a = document.activeElement;
    if (k === ' ' || k === 'enter') { if (a?.matches?.('button,summary,a')) return; e.preventDefault(); onGo ? onGo() : (fx.skip(), flow.skip()); } else if (want && { f: 1, c: 1, r: 1 }[k]) { e.preventDefault(); panel.submit({ f: 'fold', c: 'call', r: 'raise' }[k]); }
  };
  root.addEventListener('click', onClick); document.addEventListener('keydown', onKey);
  const dog = setInterval(() => { if (!dead && !modal && !document.hidden && !onGo && !want && phase !== 'done' && performance.now() - flow.beat > 9000) { fx.skip(); console.warn('[tutorial] watchdog'); D = snap(S); view.show(D); advance(); } }, 2500);
  function advance() { let n = 0, k = 0; for (; k < T.steps.length; k++) { const s = T.steps[k]; n += (s.before?.length || 0) + (s.do ? 1 : 0); if (S.actions.length < n || (S.actions.length === n && !s.do && k >= at)) break; n += s.after?.length || 0; } show(Math.min(k, T.steps.length - 1)); }

  flow.run(async t => { await stage.deal(t, S); D = snap(S); tell('歡迎入座', T.intro); button('開始', () => { sfx('tap'); show(0); }); phase = 'step'; });
  if (location.search.includes('debug')) window.tut = { get S() { return S; }, get at() { return at; }, get phase() { return phase; }, get want() { return want; } };
  return () => { if (dead) return; dead = true; flow.stop(); clearInterval(dog); ro.disconnect(); panel.destroy(); fx.skip(); tension(0); root.removeEventListener('click', onClick); document.removeEventListener('keydown', onKey); view.destroy(); delete window.tut; };
}
