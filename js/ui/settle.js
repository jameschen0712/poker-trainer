// 結算（場次／魔王單挑）、升級、紀念牌演出
import * as G from '../game.js';
import * as fx from '../fx.js';
import { STORY, LINES, TITLES } from '../content.js';
import { scene, tableSkin } from '../art/scenes.js';
import { portrait } from '../art/characters.js';
import { cardFace, cardBack, BACKS, SKINS } from '../art/cards.js';
import { parse } from '../cards.js';
import { actText, ST } from '../review.js';
import { icon, badge, titleOf, venueOf, signed, num, CHARS } from './shell-kit.js';

const wait = ms => new Promise(r => setTimeout(r, ms)), pick = a => a[Math.floor(Math.random() * a.length)];
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const GRADE = [[92, '神來一筆'], [84, '打得漂亮'], [75, '很穩'], [65, '有進步空間'], [0, '回頭看看檢討']];

export async function show(m, r, ctx, o = {}) {
  const v = venueOf(m.venue), boss = m.kind === 'boss', b = CHARS[v.boss], { save, esc, el } = ctx, s = G.venue(save, v.id);
  if (r.parts) { const q = save.venues[v.id]; r.parts.forEach((x, i) => { if (x && q) q['got' + i] = true; }); ctx.persist(); }
  const L1 = G.level(save.xp), L0 = G.level(Math.max(0, save.xp - r.bonus)), canBoss = !boss && s.stars >= 2 && !s.boss;
  const errs = m.errs.map(e => { const h = ctx.hands.find(x => x.id === e.id), q = h?.rev[e.j]; return q && { h, q, n: m.ids.indexOf(e.id) + 1 }; }).filter(Boolean).sort((x, y) => (x.q.g === 'bad' ? 0 : 1) - (y.q.g === 'bad' ? 0 : 1) || x.n - y.n);
  const row = (k, val, cls = '') => `<div class="a-stat ${cls}"><small>${k}</small>${val}</div>`;
  const n = el(`<div class="a-settle ${boss ? 'boss' : ''}" role="dialog" aria-modal="true" aria-label="結算" tabindex="-1" style="--acc:${v.accent}"><div class="a-bg">${scene(v.id)}</div><div class="a-sshade"></div><div class="a-sscroll"><div class="a-scol">
    ${boss ? `<div class="a-sboss">${r.win ? portrait(v.boss, 'shock') : portrait(v.boss, 'happy')}<p>${esc(pick(LINES[v.boss][r.win ? 'bossLose' : 'bossWin']))}</p></div>` : ''}
    <div class="panel a-spanel"><header><small>${v.subtitle}・${v.name}</small><h2>${boss ? (r.win ? `贏了${b.name}！` : `${b.name}守住了`) : m.stacks[0] <= 0 ? '籌碼用完了' : '打完收工'}</h2></header>
    ${boss ? '' : `<div class="a-bigstars" role="img" aria-label="${r.stars} 顆星">${[0, 1, 2].map(i => `<span>${icon('starEmpty')}${r.parts[i] ? `<i>${icon('star')}</i>` : ''}<em class="${r.parts[i] ? 'on' : ''}">${['打完全場', `決策分 ${r.target}`, '贏到籌碼'][i]}</em></span>`).join('')}</div>`}
    <div class="a-stats">${row('決策分', `<b data-score>0</b><em>${GRADE.find(g => r.score >= g[0])[1]}</em>`, 'main')}${row('籌碼輸贏', `<b class="${r.net > 0 ? 'up' : r.net < 0 ? 'down' : ''}" data-net>0BB</b><em>打了 ${m.played} 手</em>`)}</div>
    <div class="a-xp"><span class="a-xbadge">${badge(L0.lv)}</span><div><p><b data-title>${titleOf(L0.lv)}</b><span>經驗值 +${r.bonus}${m.xp ? `<small>（牌桌上另外拿了 ${m.xp}）</small>` : ''}</span></p><div class="bar"><i style="--v:${L0.into / L0.need}"></i></div></div></div>
    <p class="a-stip">${boss ? (r.win ? (r.first ? `${b.name}好像有東西要給你。` : '又贏一次。這桌你熟了。') : `觀察筆記：${esc(b.tell)}`) : canBoss ? `${b.name}願意跟你單挑了。` : m.stacks[0] <= 0 ? '輸光沒有懲罰，隨時可以再來。先看看下面哪一手可以改。' : r.stars < 2 ? '再達成一項就有 2 星，可以挑戰魔王。' : s.stars < 3 ? '同一場三項都達成，就是三星。' : '這個場景已經滿星了。'}</p></div>
    <div class="panel a-errs"><h3>${errs.length ? `這場可以改進的 ${errs.length} 個地方` : '這場沒有失誤'}</h3>${errs.length ? errs.slice(0, 6).map((e, i) => `<button class="a-err ${e.q.g}" data-e="${i}" data-sfx="open"><i></i><span><small>第 ${e.n} 手・${ST[e.q.street]}</small><b>${esc(actText(e.h.actions[e.q.k] || e.q.a))}</b></span><span class="a-fix">${e.q.best ? `建議 ${esc(actText({ ...e.q.a, allin: false, ...e.q.best }))}` : '看檢討'}</span>${icon('next')}</button>`).join('') + (errs.length > 6 ? `<p class="dim a-moreerr">其他 ${errs.length - 6} 個在牌譜裡。</p>` : '') : `<p class="dim">${m.dec ? '每一步都站得住腳。' : '這場幾乎沒輪到你做決定。'}</p>`}</div></div></div>
    <footer class="a-sbtns">${boss && r.win ? '<button class="btn primary" data-r="next">繼續</button>'
      : boss ? '<button class="btn" data-r="map">回地圖</button><button class="btn danger" data-r="retry">再挑戰一次</button>'
      : `<button class="btn" data-r="map">回地圖</button>${canBoss ? `<button class="btn" data-r="retry">再打一場</button><button class="btn danger" data-r="boss">挑戰${b.name}</button>` : '<button class="btn primary" data-r="retry">再打一場</button>'}`}</footer></div>`);

  return new Promise(done => {
    let res = 'map', over = false, rush = false;
    const close = ctx.overlay(n, () => { over = true; fx.skip(); if (!leaving) finish('map'); }); let leaving = false;
    async function finish(x) {
      if (leaving) return; leaving = true; res = x;
      try {
        if (r.up) await levelUp(r.from, r.to, ctx);
        if (boss && r.first) { const k = `s.${v.id}.after`; if (!over) close(); await after(v, ctx); save.seen[k] = 1; ctx.persist(); if (v.id === 'cloud') await ending(ctx); res = 'next'; }
        if (x === 'boss') { const k = `s.${v.id}.boss`; if (!save.seen[k]) { await ctx.story(STORY[v.id].boss, { venue: v.id }); save.seen[k] = 1; ctx.persist(); } }
      } catch (e) { console.error(e); }
      if (!over) close(); done(res);
    }
    const scoreEl = n.querySelector('[data-score]'), netEl = n.querySelector('[data-net]'), xb = n.querySelector('.a-xp'), fill = xb.querySelector('.bar>i');
    const net = x => (x > 0 ? '+' : x < 0 ? '−' : '') + num(Math.abs(x)) + 'BB';
    // 每一段演完就定格；點畫面任何地方可以加速
    (async () => {
      const got = [...n.querySelectorAll('.a-bigstars i')]; got.forEach(e => { e.style.visibility = 'hidden'; });
      ctx.sfx(boss ? (r.win ? 'bigwin' : 'lose') : r.stars ? 'win' : 'lose'); if (boss && r.win && !calm()) fx.confetti();
      if (!rush) await wait(420); if (over) return;
      if (got.length) { got.forEach(e => { e.style.visibility = ''; }); const p = fx.starReveal(got, { onHit: i => ctx.sfx('star', { step: i }) }); if (rush) fx.skip(); await p; if (r.stars === 3) { ctx.sfx('bigwin'); fx.confetti(); } }
      if (over) return; const p2 = Promise.all([fx.countUp(scoreEl, 0, r.score), fx.countUp(netEl, 0, r.net, { format: net })]); if (rush) fx.skip(); await p2; scoreEl.textContent = r.score; netEl.textContent = net(r.net);
      if (over) return; ctx.sfx('good');
      if (r.up) { fill.style.setProperty('--v', 1); await wait(rush ? 60 : 620); fill.style.transition = 'none'; fill.style.setProperty('--v', 0); xb.querySelector('.a-xbadge').innerHTML = badge(L1.lv); xb.querySelector('[data-title]').textContent = titleOf(L1.lv); xb.querySelector('.a-xbadge').classList.add('pop-in'); ctx.sfx('level'); void fill.offsetWidth; fill.style.transition = ''; }
      fill.style.setProperty('--v', L1.into / L1.need);
    })().catch(console.error);
    n.addEventListener('click', e => {
      const t = e.target.closest('[data-r],[data-e]'); if (!t) { rush = true; fx.skip(); return; }
      if (t.dataset.r) return finish(t.dataset.r);
      openReview(errs[+t.dataset.e].h, ctx);
    });
  });
}

async function openReview(h, ctx) {
  const n = ctx.el(`<div class="a-scrim" role="dialog" aria-modal="true" aria-label="檢討" tabindex="-1"><div class="sheet a-rsheet"><div class="a-rhead"><h3>這手的檢討</h3><button class="a-iconbtn" aria-label="關閉" data-sfx="close" data-x>${icon('close')}</button></div><p class="a-rhand">${h.holes[0].map(c => `<span>${cardFace(c)}</span>`).join('')}<b class="${h.net > 0 ? 'up' : h.net < 0 ? 'down' : ''}">${signed(h.net)}</b></p><div class="a-rbody"><p class="dim">載入中…</p></div></div></div>`);
  const close = ctx.overlay(n); n.addEventListener('click', e => { if (e.target === n || e.target.closest('[data-x]')) close(); });
  const body = n.querySelector('.a-rbody');
  try { const { reviewCards } = await import('./notes.js'); body.replaceChildren(reviewCards(h, ctx, {})); }
  catch (e) { console.error(e); body.innerHTML = h.rev.map(r => `<p><b>${ST[r.street]}　${ctx.esc(actText(h.actions[r.k]))}</b><br>${ctx.esc(r.why)}</p>`).join(''); }
}

/** 打贏魔王後：劇情 → 紀念牌翻開。圖鑑裡的「回憶」也用這個 */
export async function after(v, ctx) { ctx.music(v.music); await ctx.story(STORY[v.id].after, { venue: v.id }); await keepsake(v, ctx); }
export async function ending(ctx) { ctx.music('title'); await ctx.story(STORY.epilogue, { venue: 'alley' }); ctx.bump('epilogue'); ctx.persist(); }
export function keepsake(v, ctx) {
  return new Promise(done => {
    const i = G.ORDER_V.indexOf(v.id), last = v.id === 'cloud';
    const n = ctx.el(`<div class="a-modal a-keep" role="dialog" aria-modal="true" aria-label="拿到紀念牌" tabindex="-1" style="--acc:${v.accent}"><div class="a-krays" aria-hidden="true"></div><div class="a-kin"><small>第 ${i + 1} 張牌，共 5 張</small><button class="a-kcard" aria-label="翻開這張牌" data-sfx="">${cardBack('lantern')}</button><p class="a-ktext">點一下翻開</p><button class="btn primary" hidden>收進口袋</button></div></div>`);
    const c = n.querySelector('.a-kcard'), t = n.querySelector('.a-ktext'), ok = n.querySelector('.btn'); let open = false;
    const close = ctx.overlay(n, done);
    const turn = async () => {
      if (open) return; open = true; ctx.sfx('reveal'); await fx.flip(c, cardFace(parse(v.keepsake.card)[0], { big: true })); c.setAttribute('aria-label', '紀念牌'); fx.burst(c, 'star', { n: 18 });
      t.textContent = last ? '蓋著交給你的那張。翻開它，是跟大家一起的時候。' : v.keepsake.text; ok.hidden = false; ok.focus({ preventScroll: true });
    };
    if (last) { open = true; t.textContent = v.keepsake.text; ok.hidden = false; }      // 最後一張要等結局才翻
    n.addEventListener('click', e => { if (e.target.closest('.btn')) close(); else turn(); });
    if (!last) setTimeout(() => { if (n.isConnected) turn(); }, 2600);
  });
}

export async function levelUp(from, to, ctx) {
  if (!(to > from)) return;
  const inRange = x => x.unlockLevel > from && x.unlockLevel <= to, items = [...BACKS.filter(inRange).map(x => ({ ...x, k: 'back', t: '牌背' })), ...SKINS.filter(inRange).map(x => ({ ...x, k: 'skin', t: '桌布' }))];
  ctx.sfx('level');
  if (!items.length) return fx.banner(`等級 ${to}`, 'levelup', { sub: titleOf(to) !== titleOf(from) ? `新稱號：${titleOf(to)}` : '' });
  return new Promise(done => {
    const n = ctx.el(`<div class="a-modal a-lvup" role="dialog" aria-modal="true" aria-label="升到 ${to} 級" tabindex="-1"><div class="panel"><div class="a-lbadge pop-in">${badge(to)}</div><h2>升到 ${to} 級</h2><p>新稱號：<b>${ctx.esc(titleOf(to))}</b></p><div class="a-lgot">${items.map((x, i) => `<div class="pop-in" style="--d:${.15 + i * .1}s"><span class="a-l${x.k}">${x.k === 'back' ? cardBack(x.id) : tableSkin(x.id)}</span><small>${x.t}</small><b>${x.name}</b><button class="btn small" data-k="${x.k}" data-id="${x.id}">換上</button></div>`).join('')}</div><button class="btn primary" data-ok autofocus>繼續</button></div></div>`);
    const close = ctx.overlay(n, done); ctx.sfx('unlock'); fx.burst(n.querySelector('.a-lbadge'), 'star', { n: 20 });
    n.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.k) { ctx.settings[b.dataset.k] = b.dataset.id; ctx.persist(); n.querySelectorAll(`[data-k=${b.dataset.k}]`).forEach(x => { x.textContent = x === b ? '已換上' : '換上'; x.disabled = x === b; }); } else close(); });
  });
}
