// 生涯地圖：從巷口往上走到雲頂廳
import * as G from '../game.js';
import { LINEUPS } from '../content.js';
import { portrait } from '../art/characters.js';
import { parse } from '../cards.js';
import { cardFace } from '../art/cards.js';
import { STYLES } from '../range.js';
import { icon, pic, picUrl, VENUES, CHARS, stars, nextStep, enter, met } from './shell-kit.js';

const X = [36, 64, 37, 63, 50];   // 每站卡片中心的橫向位置（%），由下往上
// 每個場景的小動態：[種類, 左%, 上%, 寬 px, 顏色]，都是獨立的小元素
const LIFE = {
  alley: [['glow', 35, 33, 150, '#ff6a4a'], ['glow', 86, 24, 60, '#ff4f5e'], ['puff', 52, 52, 46, '#ffe2bd']],
  rooftop: [['bulb', 20, 26, 26, '#ffd27a'], ['bulb', 46, 34, 26, '#35e0d0'], ['bulb', 74, 25, 26, '#ff8a5c']],
  harbor: [['fog', 0, 60, 190, '#cfeeea'], ['glow', 64, 30, 70, '#ffb84d']],
  theater: [['glow', 50, 16, 170, '#ffce6a'], ['bulb', 50, 52, 60, '#fff0c0']],
  cloud: [['glow', 50, 16, 130, '#ffd873'], ['bulb', 30, 44, 18, '#ffe6a0'], ['bulb', 66, 50, 18, '#c9a6ff']],
};
const life = id => LIFE[id].map(([k, x, y, w, c], i) => `<i class="a-life ${k}" style="left:${x}%;top:${y}%;--s:${w}px;--c:${c};--d:${-i * 1.3}s"></i>`).join('');
const bez = (a, b, t) => a * (1 - t) ** 3 + 3 * a * (1 - t) ** 2 * t + 3 * b * (1 - t) * t * t + b * t ** 3;
const rise = t => 100 * (1 - t) ** 3 + 120 * (1 - t) ** 2 * t + 180 * (1 - t) * t * t;
export function mount(root, ctx, params) {
  const { save, el, esc } = ctx, step = nextStep(save); let sheet = null;
  ctx.music('title');
  // 剛打敗魔王回來：新場景先畫成鎖住，再演「路燈亮、鎖打開」
  const news = VENUES.filter((v, i) => i && G.unlocked(save, v.id) && !save.seen['u.' + v.id]), fresh = news.length === 1 && !G.venue(save, news[0].id).plays ? news[0].id : null;
  if (news.length) { for (const v of news) save.seen['u.' + v.id] = 1; ctx.persist(); }
  const open = id => G.unlocked(save, id), at = Math.max(0, VENUES.findIndex(v => v.id === step.v.id)), total = VENUES.reduce((t, v) => t + G.venue(save, v.id).stars, 0);
  root.append(ctx.topbar('生涯', { right: el(`<span class="chip-tag a-total">${icon('star')}<b>${total}</b>／15</span>`) }));
  const road = el('<div class="a-road"><div class="a-sky"></div></div>'); root.append(road);
  [...VENUES].reverse().forEach((v, r) => {
    const i = 4 - r, s = G.venue(save, v.id), un = open(v.id), hold = v.id === fresh, here = i === at, known = met(save, v.boss) || s.stars >= 2 || s.boss;
    const x = X[i], nx = X[i + 1], up = VENUES[i + 1]?.id, lit = i < 4 && open(up), wait = up === fresh;
    road.append(el(`<section data-v="${v.id}" class="a-stop ${un && !hold ? '' : 'locked'} ${hold ? 'hold' : ''} ${here ? 'here' : ''}" style="--x:${x}%;--acc:${v.accent};--d:${r * .05}s"><div class="a-band" style="background-image:url(${picUrl(v.id)})"></div>
      ${nx ? `<div class="a-path ${lit && !wait ? 'lit' : ''} " aria-hidden="true"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M${x} 100C${x} 40 ${nx} 60 ${nx} 0"/></svg>${[0, 1, 2, 3, 4, 5, 6, 7].map(q => { const t = .06 + q * .126; return `<i style="left:${bez(x, nx, t).toFixed(1)}%;top:${rise(t).toFixed(1)}%;--k:${q}"></i>`; }).join('')}</div>` : ''}
      <button class="a-node pop-in" data-id="${v.id}" aria-label="${esc(v.subtitle)}，${esc(v.name)}，${un ? `${s.stars} 顆星${s.boss ? '，已打敗魔王' : ''}` : '還沒解鎖'}">
        <span class="a-pic">${pic(v.id)}${un ? life(v.id) : ''}${un && !hold ? '' : `<span class="a-lock">${icon('lock')}</span>`}</span>
        <span class="a-plate"><small>${v.subtitle}</small><b>${v.name}</b>${stars(s.stars)}</span>
        <span class="a-bossface ${known ? '' : 'dark'} ${s.boss ? 'beat' : ''}">${portrait(v.boss, s.boss ? 'happy' : 'idle')}${s.boss ? `<i>${icon('check')}</i>` : ''}</span>
        ${here ? '<span class="a-here">你在這裡</span>' : ''}
      </button></section>`));
  });
  const tut = !save.stats.tutorial && !ctx.hands.length;
  root.append(el(`<footer class="a-next"><div><small>下一步</small><p>${esc(step.text)}</p>${tut ? '<button class="a-link" data-act="tut">還不會打？先看兩分鐘教學</button>' : ''}</div><button class="btn ${step.kind === 'boss' ? 'danger' : 'primary'}" data-act="next">${esc(step.kind === 'done' ? '選一桌' : step.label)}</button></footer>`));

  function detail(v) {
    const s = G.venue(save, v.id), un = open(v.id), ready = G.bossReady(save, v.id), b = CHARS[v.boss], m = save.match && !save.match.over && save.match.venue === v.id ? save.match : null, list = LINEUPS[v.id];
    const goal = (t, sub, done) => `<li class="${done ? 'on' : ''}">${icon(done ? 'star' : 'starEmpty')}<span><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</span></li>`;
    const n = el(`<div class="a-scrim" role="dialog" aria-modal="true" aria-label="${esc(v.name)}" tabindex="-1"><div class="sheet a-detail" style="--acc:${v.accent}">
      <div class="a-dpic">${pic(v.id)}<div class="a-dname"><small>${v.subtitle}</small><h2>${v.name}</h2></div><button class="a-iconbtn" data-act="close" aria-label="關閉" data-sfx="close">${icon('close')}</button></div>
      <p class="a-desc">${v.desc}</p>
      ${un ? `<ul class="a-goals">${goal('打完 20 手', '6 人桌，籌碼跨手保留', s.got0 || s.stars === 3)}${goal(`決策分 ${v.targetScore} 以上`, `${s.plays ? `你的最佳 ${s.best} 分。` : '看每一步合不合理，不看輸贏。'}一路棄牌不算，要有足夠的關鍵決定`, s.got1 || s.stars === 3)}${goal('籌碼比開場多', '開場是 100BB', s.got2 || s.stars === 3)}</ul><p class="a-goalnote">同一場達成兩項就有 2 星，可以挑戰魔王。${s.plays ? `目前最佳 ${s.stars} 星。` : ''}</p>
      <h3>同桌的人</h3><div class="a-faces" role="group" aria-label="同桌的人">${list.map((id, i) => `<button data-c="${id}" aria-pressed="${!i}">${portrait(id)}<span>${CHARS[id].name}</span></button>`).join('')}</div><div class="a-tell" aria-live="polite"></div>
      <div class="a-bossrow ${ready || s.boss ? 'on' : ''}"><span class="a-bossface ${ready || s.boss || met(save, v.boss) ? '' : 'dark'}">${portrait(v.boss, s.boss ? 'happy' : 'idle')}</span><div><small>${s.boss ? '已打敗的魔王' : '這一夜的魔王'}</small><b>${ready || s.boss || met(save, v.boss) ? `${b.name}　${b.job}` : '？？？'}</b><p>${s.boss ? esc(v.keepsake.text) : ready ? '單挑 12 手，籌碼比較多的人贏。輸了可以馬上再來。' : `再拿 ${2 - s.stars} 顆星，就能上桌單挑。`}</p></div>${s.boss ? `<span class="a-minicard">${cardFace(parse(v.keepsake.card)[0])}</span>` : ''}</div>`
      : `<div class="a-lockmsg">${icon('lock')}<p>先在${VENUES[VENUES.indexOf(v) - 1].name}打敗${CHARS[VENUES[VENUES.indexOf(v) - 1].boss].name}，這裡的門才會開。</p></div>`}
      <div class="a-dbtns">${!un ? '<button class="btn" data-act="close">知道了</button>' : m ? `<button class="btn primary" data-act="resume">繼續第 ${Math.min(m.played + 1, m.hands)} 手</button>` : `<button class="btn ${ready && !s.boss ? '' : 'primary'}" data-act="match">${s.plays ? '再打一場' : '開打'}</button><button class="btn danger" data-act="boss" ${ready ? '' : 'disabled'}>${icon(ready ? 'swords' : 'lock')}${s.boss ? '再次單挑' : '挑戰魔王'}</button>`}</div></div></div>`);
    const tell = n.querySelector('.a-tell'), show = id => { const c = CHARS[id]; tell.innerHTML = `<b>${c.name}</b><span class="chip-tag">${STYLES[c.style].name}</span><span class="chip-tag">${{ easy: '新手', mid: '中階', hard: '高手' }[c.level]}</span><p>${esc(c.tell)}</p>`; };
    if (tell) show(list[0]);
    sheet = ctx.overlay(n, () => { sheet = null; }); ctx.sfx('open');
    n.addEventListener('click', async e => {
      if (e.target === n) return sheet?.();
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.c) { n.querySelectorAll('[data-c]').forEach(x => x.setAttribute('aria-pressed', x === b)); return show(b.dataset.c); }
      const a = b.dataset.act; if (a === 'close') return sheet?.(); if (a) { sheet?.(); enter(ctx, a, v); }
    });
  }
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-id],[data-act]'); if (!b) return;
    if (b.dataset.id) return detail(VENUES.find(v => v.id === b.dataset.id));
    if (b.dataset.act === 'tut') return ctx.go('tutorial'); 
    if (step.kind === 'done') detail(step.v); else enter(ctx, step.kind, step.v);
  });
  let off = false; const timers = [], at2 = id => root.querySelector(`[data-v=${id}]`), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const go = () => (fresh ? at2(VENUES[VENUES.findIndex(v => v.id === fresh) - 1].id) : root.querySelector('.here'))?.scrollIntoView({ block: 'center' }); go(); const raf = requestAnimationFrame(go);
  if (fresh) reveal(); else if (params.focus) root.querySelector('.here .a-node').classList.add('a-ping');
  // 解鎖演出：路燈逐盞亮 → 鏡頭上移 → 鎖打開。點一下直接看結果
  function reveal() {
    const stop = at2(fresh), path = stop.nextElementSibling?.querySelector('.a-path'), later = (ms, f) => timers.push(setTimeout(() => { if (!off) f(); }, calm ? 0 : ms)); let done = false;
    const end = () => {
      if (done || off) return; done = true; path?.classList.add('lit'); stop.classList.remove('locked', 'hold'); stop.classList.add('opened'); ctx.sfx('unlock');
      import('../fx.js').then(fx => { if (!off) fx.burst(stop.querySelector('.a-pic'), 'star', { n: 18 }); }).catch(() => {}); later(1200, () => stop.querySelector('.a-lock')?.remove());
    };
    path?.classList.add('lighting');
    for (let q = 0; q < 8; q++) later(500 + q * 130, () => { if (!done) ctx.sfx('tick', { pitch: 1 + q * .08, gain: .6 }); });
    later(900, () => { if (!done) stop.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' }); }); later(1750, () => { if (!done) stop.classList.add('shake'); }); later(2150, end);
    road.addEventListener('pointerdown', () => { if (!done) { stop.scrollIntoView({ block: 'center' }); end(); } }, { once: true });
  }
  return () => { off = true; timers.forEach(clearTimeout); cancelAnimationFrame(raf); };
}
