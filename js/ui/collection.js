// 收藏：角色圖鑑、回憶（紀念牌與劇情重看）、成就、造型、稱號
import * as G from '../game.js';
import { ACHIEVEMENTS, TITLES, STORY, LINES, LINEUPS } from '../content.js';
import { portrait, fullArt } from '../art/characters.js';
import { cardFace, cardBack, BACKS, SKINS } from '../art/cards.js';
import { tableSkin } from '../art/scenes.js';
import { STYLES } from '../range.js';
import { parse } from '../cards.js';
import { icon, badge, titleOf, VENUES, CHARS, met } from './shell-kit.js';

const TABS = [['cast', '角色'], ['memo', '回憶'], ['ach', '成就'], ['look', '造型'], ['rank', '稱號']];
const LEVEL = { easy: '新手', mid: '中階', hard: '高手' };
let tab = 'cast';
export function mount(root, ctx, params) {
  const { save, settings, esc, el } = ctx, lv = G.level(save.xp); if (TABS.some(t => t[0] === params.tab)) tab = params.tab;
  ctx.music('title'); ctx.persist();
  const col = el(`<div class="a-col"><div class="a-mecard panel">${badge(lv.lv)}<div><b>${esc(titleOf(lv.lv))}</b><div class="bar"><i style="--v:${lv.into / lv.need}"></i></div><small>再 ${lv.need - lv.into} 經驗值升到 ${lv.lv + 1} 級</small></div></div><div class="a-tabs" role="tablist">${TABS.map(([k, t]) => `<button role="tab" data-tab="${k}">${t}</button>`).join('')}</div><div class="a-pane" role="tabpanel"></div></div>`);
  root.append(ctx.topbar('收藏'), col); const pane = col.querySelector('.a-pane');
  const V = {
    cast() { const ids = Object.keys(CHARS), n = ids.filter(id => met(save, id)).length; return `<p class="a-count">遇過 ${n}／${ids.length} 人</p><div class="a-cgrid">${ids.map(id => { const k = met(save, id); return `<button class="a-ccard ${k ? '' : 'dark'}" data-c="${id}" ${k ? '' : 'aria-label="還沒遇過的人"'}>${portrait(id)}<span>${k ? CHARS[id].name : '？？？'}</span></button>`; }).join('')}</div>`; },
    memo() { return `<p class="a-count">七年前沒打完的那手牌</p><div class="a-memos">${VENUES.map((v, i) => { const got = G.venue(save, v.id).boss, fin = v.id === 'cloud' && !save.stats.epilogue; return `<div class="a-memo ${got ? '' : 'dark'}"><span class="a-mcard">${got && !fin ? cardFace(parse(v.keepsake.card)[0]) : cardBack('lantern')}</span><div><small>${v.subtitle}・${v.name}</small><p>${got ? esc(v.keepsake.text) : `打敗${met(save, v.boss) ? CHARS[v.boss].name : '這一夜的魔王'}後拿到`}</p><div class="a-mbtns">${save.seen[`s.${v.id}.before`] ? `<button class="btn small" data-s="${v.id}.before">開場</button>` : ''}${save.seen[`s.${v.id}.boss`] ? `<button class="btn small" data-s="${v.id}.boss">單挑前</button>` : ''}${got ? `<button class="btn small primary" data-s="${v.id}.after">${save.seen[`s.${v.id}.after`] ? '贏了之後' : '看劇情'}</button>` : ''}</div></div></div>`; }).join('')}</div><div class="a-row a-mfoot">${save.seen.prologue ? '<button class="btn" data-s="prologue">重看序章</button>' : ''}${G.venue(save, 'cloud').boss ? '<button class="btn primary" data-s="epilogue">結局</button>' : ''}</div>`; },
    ach() { const got = ACHIEVEMENTS.filter(a => save.ach[a.id]); return `<p class="a-count">完成 ${got.length}／${ACHIEVEMENTS.length}</p><div class="a-achs">${[...ACHIEVEMENTS].sort((a, b) => !!save.ach[b.id] - !!save.ach[a.id]).map(a => { const on = !!save.ach[a.id], n = Math.min(a.goal, save.stats[a.stat] || 0), hid = a.hidden && !on; return `<div class="a-ach ${on ? 'on' : ''}"><i>${icon(on ? 'trophy' : hid ? 'lock' : 'trophy')}</i><div><b>${hid ? '隱藏成就' : esc(a.name)}</b><p>${hid ? '打著打著就會遇到。' : esc(a.desc)}</p>${!on && !hid && a.goal > 1 ? `<div class="a-prog"><span class="bar"><i style="--v:${n / a.goal}"></i></span><small>${n}／${a.goal}</small></div>` : ''}</div>${on ? `<span class="a-ok">${icon('check')}</span>` : ''}</div>`; }).join('')}</div>`; },
    look() {
      const item = (k, x, pic) => { const un = lv.lv >= x.unlockLevel && (!x.boss || G.venue(save, x.boss).boss), need = x.boss ? '打贏魔王' : `${x.unlockLevel} 級`, tip = x.boss ? `打敗${VENUES.find(v => v.id === x.boss).name}的魔王就能用` : `升到 ${x.unlockLevel} 級就能用`, on = (settings[k] ?? null) === x.id; return `<button class="a-look ${on ? 'on' : ''} ${un ? '' : 'locked'}" data-k="${k}" data-id="${x.id ?? ''}" data-lock="${un ? '' : tip}" aria-pressed="${on}" aria-label="${x.name}${un ? '' : `，${tip}`}"><span class="a-l${k}">${pic}</span><b>${x.name}</b><small>${on ? '使用中' : un ? '換上' : `${icon('lock')}${need}`}</small></button>`; };
      return `<h3>牌背</h3><div class="a-looks">${BACKS.map(b => item('back', b, cardBack(b.id))).join('')}</div><h3>桌布</h3><div class="a-looks skins">${item('skin', { id: null, name: '跟著場景', unlockLevel: 1 }, `<span class="a-auto">${icon('table')}</span>`)}${SKINS.map(b => item('skin', b, tableSkin(b.id))).join('')}</div>`;
    },
    rank() { return `<p class="a-count">經驗值看的是決定好不好，不看輸贏</p><ol class="a-ranks">${TITLES.map(t => { const on = lv.lv >= t.level, u = [...BACKS, ...SKINS].filter(x => x.unlockLevel === t.level && t.level > 1).map(x => x.name); return `<li class="${on ? 'on' : ''} ${t.level === Math.min(TITLES.length, lv.lv) ? 'now' : ''}">${badge(t.level)}<span><b>${on || t.level <= lv.lv + 3 ? esc(t.name) : '？？？'}</b>${u.length ? `<small>解鎖 ${u.join('、')}</small>` : ''}</span>${t.level === Math.min(TITLES.length, lv.lv) ? '<em>現在</em>' : ''}</li>`; }).join('')}</ol>`; },
  };
  function draw() { col.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab)); pane.innerHTML = V[tab](); pane.className = 'a-pane slide-up'; if (tab === 'rank') pane.querySelector('.now')?.scrollIntoView({ block: 'center' }); }
  function person(id) {
    const c = CHARS[id], boss = VENUES.find(v => v.boss === id), at = VENUES.filter(v => LINEUPS[v.id].includes(id) || v.boss === id), hs = ctx.hands.filter(h => h.players.some(p => p.cid === id));
    const n = el(`<div class="a-scrim" role="dialog" aria-modal="true" aria-label="${esc(c.name)}" tabindex="-1"><div class="sheet a-person"><button class="a-iconbtn" data-x aria-label="關閉" data-sfx="close">${icon('close')}</button><div class="a-pface ${boss ? 'full' : ''}">${boss ? fullArt(id) : portrait(id, 'happy')}</div><div class="a-pinfo"><small>${esc(c.job)}</small><h2>${esc(c.name)}</h2><p class="a-tagrow"><span class="chip-tag">${STYLES[c.style].name}</span><span class="chip-tag">${LEVEL[c.level]}</span>${boss ? '<span class="chip-tag a-red">魔王</span>' : ''}</p><p>${esc(c.bio)}</p><div class="a-tell"><b>觀察筆記</b><p>${esc(c.tell)}</p></div><p class="dim">「${esc(LINES[id].idle[0])}」</p><p class="dim a-small">出現在：${at.map(v => v.name).join('、')}。同桌過 ${hs.length} 手。</p></div></div></div>`);
    const close = ctx.overlay(n); ctx.sfx('open'); n.addEventListener('click', e => { if (e.target === n || e.target.closest('[data-x]')) close(); else if (e.target.closest('.a-pface svg') && !boss) n.querySelector('.a-pface').innerHTML = portrait(id, ['happy', 'think', 'angry', 'shock', 'allin', 'idle'][Math.floor(Math.random() * 6)]); });
  }
  draw();
  root.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.tab) { tab = d.tab; root.scrollTop = 0; draw(); }
    else if (d.c) { if (met(save, d.c)) person(d.c); else ctx.toast('還沒遇過這個人，生涯往上走就會碰到', 'lock'); }
    else if (d.k) { if (d.lock) return ctx.toast(d.lock, 'lock'); settings[d.k] = d.id || null; ctx.persist(); ctx.sfx('chip'); const y = root.scrollTop; draw(); pane.className = 'a-pane'; root.scrollTop = y; }
    else if (d.s) {
      const S = await import('./settle.js');
      if (d.s === 'prologue') await ctx.story(STORY.prologue, { venue: 'alley' });
      else if (d.s === 'epilogue') await S.ending(ctx);
      else { const [id, part] = d.s.split('.'), v = VENUES.find(x => x.id === id); if (part === 'after') { await S.after(v, ctx); save.seen[`s.${id}.after`] = 1; if (id === 'cloud' && !save.stats.epilogue) await S.ending(ctx); ctx.persist(); } else await ctx.story(STORY[id][part], { venue: id }); }
      if (root.isConnected) { ctx.music('title'); draw(); }
    }
  });
}
