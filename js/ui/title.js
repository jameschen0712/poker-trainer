// 標題畫面
import * as G from '../game.js';
import { titleArt, logo } from '../art/scenes.js';

// 燈與招牌的光暈：[x, y, 寬, 顏色]，座標是 titleArt 的 viewBox。光是疊上去的小元素，底圖不重繪
const GLOW = [[450, 730, 520, '#ffd98a'], [205, 610, 260, '#ffb84d'], [690, 630, 260, '#35e0c8']];
function lights(root) {
  const svg = root.querySelector('.a-bg>svg'), box = root.querySelector('.a-lights'), g = svg?.querySelector(':scope>g'); if (!g) return () => {};
  box.innerHTML = GLOW.map(([, , , c], i) => `<i style="--c:${c};--d:${-i * 1.7}s"></i>`).join('');
  const put = () => { const m = g.getScreenCTM(); if (m) [...box.children].forEach((n, i) => { const [x, y, w] = GLOW[i], s = w * m.a; n.style.cssText += `;width:${s}px;height:${s}px;left:${m.a * x + m.e - s / 2}px;top:${m.d * y + m.f - s / 2}px`; }); };
  put(); addEventListener('resize', put); return () => removeEventListener('resize', put);
}
import { icon, badge, titleOf, nextStep, enter } from './shell-kit.js';
import { openFeedback } from './feedback.js';

const MENU = [['map', 'career', '生涯'], ['play', 'table', '自由桌'], ['drill', 'drill', '特訓場'], ['notes', 'book', '牌譜']];
export function mount(root, ctx) {
  const { save, settings } = ctx; let amb = null, on = true;
  root.innerHTML = `<div class="a-bg">${titleArt()}</div><div class="a-lights" aria-hidden="true"></div><canvas class="a-amb" aria-hidden="true"></canvas><div class="a-tshade"></div>
    <div class="a-title"><div class="a-ttop"><button class="a-me" data-go="collection"></button><button class="a-iconbtn" data-act="mute"></button><button class="a-iconbtn" data-go="settings" aria-label="設定">${icon('gear')}</button></div>
    <h1 class="a-logo">${logo()}</h1><div class="a-tmenu"></div><div class="a-acct"></div></div>`;
  const menu = root.querySelector('.a-tmenu'), me = root.querySelector('.a-me'), mute = root.querySelector('[data-act=mute]');
  const quiet = () => !settings.music && !settings.sfx;
  function draw() {
    if (!on) return;
    const L = G.level(save.xp), first = !save.seen.prologue && !ctx.hands.length && !save.xp, n = nextStep(save), fresh = !save.seen.prologue || (!save.seen.asked && !save.stats.tutorial && !ctx.hands.length && !save.xp);
    me.innerHTML = `${badge(L.lv)}<span><b>${titleOf(L.lv)}</b><span class="bar"><i style="--v:${L.into / L.need}"></i></span></span>`;
    me.setAttribute('aria-label', `等級 ${L.lv}，${titleOf(L.lv)}，打開收藏`); me.hidden = first;
    mute.innerHTML = icon(quiet() ? 'mute' : 'sound'); mute.setAttribute('aria-label', quiet() ? '打開聲音' : '關閉聲音');
    menu.innerHTML = first
      ? `<button class="btn primary a-go" data-act="start" data-sfx="open"><b>開始</b><small>雨下得很大，巷口有一桌牌</small></button><div class="a-tquick"><button class="btn ghost small" data-go="play">自由桌</button><button class="btn ghost small" data-go="drill">特訓場</button></div>`
      : `<button class="btn primary a-go" data-act="${fresh ? 'start' : 'next'}" data-sfx="open"><b>${fresh ? '開始生涯' : n.label}</b><small>${fresh ? '新的劇情與五個場景' : n.text}</small></button><div class="a-tgrid">${MENU.map(([s, i, t]) => `<button class="btn ghost" data-go="${s}">${icon(i)}<span>${t}</span></button>`).join('')}</div>`;
  }
  const C = ctx.cloud, acct = root.querySelector('.a-acct');
  function who() { const u = C.st.user, l = C.linked(); acct.innerHTML = u ? `<p class="a-synced">${icon(C.st.phase === 'ok' ? 'check' : 'info')}<span>${C.st.phase === 'busy' ? '同步中' : C.st.phase === 'ok' ? '紀錄已同步' : '等網路恢復再同步'}</span></p>` : l && !C.st.ready ? '' : `<button class="btn ghost small" data-act="login">${icon('user')}<span>用 Google 登入，換手機也接得上</span></button>`; if (ctx.hands.length >= 10) acct.insertAdjacentHTML('beforeend', '<button class="a-fblink" data-act="feedback">說說你的想法</button>'); }
  who(); const off = C.on(who), pre = setTimeout(() => C.prepare().catch(() => {}), 2500);
  let busy = false; const dark = lights(root); draw(); ctx.ready.then(() => { draw(); if (on) who(); }); ctx.music('title');
  import('../fx.js').then(fx => { if (on) amb = fx.ambient('title', root.querySelector('canvas')); }).catch(() => {});
  root.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return; const { go, act } = b.dataset;
    if (go) return ctx.go(go, go === 'play' ? { mode: 'free' } : {});
    if (act === 'login') return C.login();
    if (act === 'feedback') return openFeedback(ctx);
    if (act === 'mute') { if (quiet()) { settings.music = settings.keepMusic ?? .6; settings.sfx = settings.keepSfx ?? .9; } else { settings.keepMusic = settings.music; settings.keepSfx = settings.sfx; settings.music = settings.sfx = 0; } ctx.persist(); return draw(); }
    if (act === 'start') { if (busy) return; busy = true; try { if (await begin(ctx) === false && on) { draw(); ctx.music('title'); } } finally { busy = false; } return; }
    if (act === 'next') { const n = nextStep(save); if (n.kind === 'done') return ctx.go('map', { focus: true }); b.disabled = true; await enter(ctx, n.kind, n.v); b.disabled = false; }
  });
  return () => { off(); clearTimeout(pre); on = false; amb?.stop(); dark(); };
}
async function begin(ctx) {
  const { STORY } = await import('../content.js');
  if (!ctx.save.seen.prologue) { ctx.music('alley'); await ctx.story(STORY.prologue, { venue: 'alley' }); ctx.save.seen.prologue = 1; ctx.persist(); }
  if (ctx.save.stats.tutorial) return ctx.go('map', { focus: true });
  const learn = await askNew(ctx); if (learn === null) return false;   // Esc、上一頁、點旁邊：只關掉詢問，留在標題
  ctx.save.seen.asked = 1; ctx.persist(); ctx.go(learn ? 'tutorial' : 'map', learn ? {} : { start: true });
}
// 三種結果：true 要教學、false 會打、null 沒回答
function askNew(ctx) {
  return new Promise(done => {
    let v = null; const n = ctx.el(`<div class="a-modal" role="alertdialog" aria-modal="true" tabindex="-1" aria-label="你打過德州撲克嗎"><div class="panel a-ask"><p>你打過德州撲克嗎？<br>沒打過的話，阿德會帶你走一遍，大約兩分鐘。</p><div class="a-row"><button class="btn ghost" data-v="0">我會，開打</button><button class="btn primary" data-v="1" autofocus>第一次，教我</button></div></div></div>`);
    const close = ctx.overlay(n, () => done(v)); n.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) { v = b.dataset.v === '1'; close(); } });
  });
}
