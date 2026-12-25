/* 《河牌夜》進入點：ctx、路由、彈窗、成就。契約見 docs/UI.md，這裡補充 ctx 多出來的東西：

   ctx.topbar(title, {right, onBack}) → HTMLElement   共用頂列（返回鍵＋標題，right 可放元素），不傳 onBack 就是 ctx.back()
   ctx.el(html) → 第一個元素；ctx.esc(文字) → 跳脫後的 HTML
   ctx.bump(stat, n) / ctx.peak(stat, v)   記成就計數（之後呼叫 persist() 才會檢查並跳出成就提示）
   ctx.persist()      立即存檔，並自動跳出「新成就」提示
   ctx.addHand(h)     只存手牌與統計，回傳新解鎖成就 [{id,name,desc}]；**提示也由這裡自動跳出**，牌桌不用再 toast。不含經驗值，請自己呼叫 game.gradeHand
   ctx.settle(match, result, {story}) result 是 game.settle() 的回傳值（請先呼叫 game.settle 再呼叫這個）。
        經驗條、升級畫面、第一次打贏魔王的劇情與紀念牌都在裡面做完，不用再呼叫 levelUp。之後照回傳值導頁：
        'next' → go('map', {focus:true})；'map' → go('map')；'retry' → 同樣參數再開一場；'boss' → go('play', {mode:'boss', venue})
   save.pending 還在時，go('map') 與開新場次都會先轉到結算畫面（'result'）；結算、劇情、紀念牌全部看完才由 settle.js 清掉
   ctx.markReview(h)  看過檢討（同一手只算一次）　ctx.refresh() 重新讀資料庫，併入其他分頁的手牌與進度
   ctx.levelUp(from,to) 只在有升級時播放；沒有新獎勵時是約 1 秒的橫幅，有新牌背／桌布時會等玩家按確定
   ctx.settings.skin 為 null 代表「跟著場景」：tableSkin(settings.skin || 場景.skin || 'classic')
   ctx.overlay(el, onClose) → close()   疊一層（返回鍵／Esc 會先關它）；onClose 在關閉時呼叫一次
   按鈕音效：外框會自動幫按鈕播 'tap'；自己有聲音的按鈕加 data-sfx=""，要換聲音加 data-sfx="open"
   可捲動：root 預設可直向捲動；牌桌畫面（play、tutorial）不捲動。安全區用 var(--sat) var(--sab) var(--sal) var(--sar)
   導頁：目標畫面若已在返回堆疊裡，會退回到那一層；replay 例外，永遠是疊上去。教學、生涯牌局、重打一離開就不留在返回堆疊
   go('map', {start:true}) 直接開打下一場；第一次做完教學後 go('map') 也會直接進第一場 */
import * as G from '../game.js';
import * as store from '../store.js';
import { createAccount } from './account.js';
import { createUsage, kind } from '../usage.js';

const $ = q => document.querySelector(q);
const app = $('#app'), mods = {};
const SCREENS = { title: './title.js', map: './map.js', play: './table.js', tutorial: './tutorial.js', drill: './drill.js', notes: './notes.js', collection: './collection.js', settings: './settings.js', result: './settle.js' };
const NAMES = { title: '標題', map: '生涯', play: '牌桌', tutorial: '教學', drill: '特訓場', notes: '牌譜', collection: '收藏', settings: '設定', result: '結算' };
const SWEEP = new Set(['play', 'tutorial', 'drill']);
const wait = ms => new Promise(r => setTimeout(r, ms));
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const el = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

// ---------- 模組載入：失敗可重試，壞掉的畫面不影響其他畫面 ----------
const load = (path, retry = 0) => mods[path] ||= import(path + (retry ? `?r=${retry}` : '')).catch(e => { delete mods[path]; throw e; });
let audio = null, fx = null, C = null, Art = null, heard = false;
const audioReady = load('../audio.js').then(m => { audio = m; audio.setVolumes(settings); if (track !== undefined) audio.music(track); audio.onNeedTap(soundTip); if (heard) audio.unlock({ type: 'pointerdown' }); }).catch(() => {});
const fxReady = load('../fx.js').then(m => { fx = m; applySpeed(); }).catch(() => {});
const content = async () => C ||= await load('../content.js');
const art = async () => Art ||= await load('../art/cards.js');

const usage = createUsage({ device: kind() });
const save = store.loadSave(), settings = store.loadSettings(), hands = [];
let track, stale = false, warned = '', opened = false;
const applySpeed = () => fx?.speed({ normal: 1, fast: 1.6, turbo: 2.6 }[settings.speed] || 1);

const ready = (async () => {
  const ok = await store.open(); opened = true; if (!ok) return warnMemory();
  try { const saved = await store.all(), have = new Set(hands.map(h => h.id)); hands.push(...saved.filter(h => !have.has(h.id))); hands.sort((a, b) => b.t - a.t); } catch (e) { console.error(e); }
})();
async function reloadHands() { try { const l = await store.all(), have = new Set(l.map(h => h.id)); for (const h of hands) if (!have.has(h.id)) l.push(h); l.sort((a, b) => b.t - a.t); hands.length = 0; for (const h of l) hands.push(h); stale = false; } catch { /* 下次再試 */ } }

// ---------- ctx ----------
const ctx = {
  save, settings, hands, ready, el, esc, usage,
  store,
  bump: (k, n = 1) => G.bump(save, k, n), peak: (k, v) => G.peak(save, k, v),
  persist() { try { const n = checkAch(); store.saveSettings(settings); store.saveSave(save); audio?.setVolumes(settings); applySpeed(); announce(n); warnMemory(); ctx.cloud?.later(); } catch (e) { console.error(e); } },
  async addHand(h) {
    if (hands.some(x => x.id === h.id)) return [];
    hands.unshift(h); await content().catch(() => {});
    usage.add('hand'); try { countHand(h); } catch (e) { console.error(e); }
    const got = checkAch(); store.saveSave(save); announce(got);
    ctx.cloud.later();
    try { await store.put([h]); warnMemory(); } catch (e) { console.error(e); ctx.toast(store.isFull(e) ? '儲存空間滿了，這手沒有存進去。請到設定匯出備份，再清出空間' : '這手沒有存成功，請到設定匯出備份', 'info', 4200); }
    return got;
  },
  async refresh() { await reloadHands(); store.pull(save); },
  markReview(h) { if (!h || h.rv) return; h.rv = 1; ctx.bump('reviews'); usage.add('review'); ctx.persist(); Promise.resolve(store.put([h])).catch(() => {}); },
  go, back, toast, confirm: ask, topbar, overlay,
  story: async (lines, o) => { try { return await (await load('./story.js')).play(lines, ctx, o); } catch (e) { console.error(e); } },
  async settle(match, result, o = {}) {
    if (!match.counted) usage.add(match.kind === 'boss' ? 'boss' : 'match');
    try { await content(); countMatch(match, result); ctx.persist(); } catch (e) { console.error(e); }
    try { return await (await load('./settle.js')).show(match, result, ctx, o); }
    catch (e) { console.error(e); const s = result.win !== undefined ? (result.win ? '你贏了這場單挑' : '這場單挑輸了') : `這場拿到 ${result.stars} 顆星`; return await ask(`${s}，決策分 ${result.score}。`, { ok: '再打一場', cancel: '回地圖' }) ? 'retry' : 'map'; }
  },
  async levelUp(from, to) { if (to > from) try { await (await load('./settle.js')).levelUp(from, to, ctx); } catch (e) { console.error(e); } },
  music(id) { track = id; audio?.music(id); },
  sfx(name, o) { audio?.sfx(name, o); },
};
ctx.cloud = createAccount({ store, save, settings, hands, ask: (...a) => ask(...a), toast: (...a) => toast(...a), redraw: () => { ctx.persist(); if (!layers.length && ['title', 'map', 'settings', 'collection'].includes(document.body.dataset.screen)) go(document.body.dataset.screen); }, busy: () => ['play', 'tutorial', 'drill'].includes(document.body.dataset.screen) });
export default ctx;
function warnMemory() { const s = store.status(), kind = s.full ? 'full' : 'private'; if (!opened || s.ok || warned === kind) return; warned = kind; toast(s.full ? '瀏覽器的儲存空間滿了，新的紀錄存不進去。請到設定匯出備份，再清出空間' : '這個瀏覽器不能存檔（可能是無痕模式），關掉網頁後紀錄會消失', 'info', 5200); }

// ---------- 成就統計 ----------
const okay = r => r.g === 'good' || r.g === 'ok';
function countHand(h) {
  const b = ctx.bump, rev = h.rev || [], n = h.players.length, net = h.net;
  const pos = (h.button - 0 + n) % n;                              // 0＝玩家是莊家、1＝玩家在 CO（6 人桌）
  b('hands');
  for (const r of rev) {
    const a = h.actions[r.k]; if (!a) continue;
    if (r.g === 'good') {
      b('goodDecisions');
      if (a.t === 'fold') b('goodFolds');
      if (a.t === 'call' && r.street > 0) b('oddsCalls');
      if (a.t === 'raise' && r.street === 3) b('valueBets');
      if (a.t === 'raise' && r.street === 0 && n > 2 && pos <= 1 && !h.actions.slice(0, r.k).some(x => x.t === 'raise')) b('lateOpens');
    }
    if (a.t === 'fold' && r.street === 0) { const [x, y] = h.holes[0], q = [x >> 2, y >> 2].sort((p, z) => p - z); if (q[0] === 0 && q[1] === 5 && (x & 3) !== (y & 3)) b('fold72'); }
  }
  if (net < 0 && rev.length && rev.every(okay)) { b('goodLosses'); if (h.holes[0].every(c => c >> 2 === 12)) b('acesLost'); }
}
function countMatch(m, r) {
  if (m.counted) return; m.counted = true;
  const b = ctx.bump;
  if (m.kind === 'boss') { const k = 'lost.' + m.venue; if (!r.win) ctx.peak(k, 1); else if (save.stats[k]) { b('bossRetryWins'); save.stats[k] = 0; } return; }
  if (m.played < m.hands) return;
  b('matches');
  if (!m.errs.some(e => e.g === 'bad')) b('cleanMatches');
  if (r.score >= 90) b('highScoreMatches');
  let s = m.start, low = s; for (const id of m.ids) { const h = hands.find(x => x.id === id); if (h) low = Math.min(low, s += h.net); }
  if (low < 5000 && m.stacks[0] > 0) b('comebacks');
}
function checkAch() {
  if (!C) { content().catch(() => {}); return []; }
  const vs = G.ORDER_V.map(id => G.venue(save, id));
  ctx.peak('starsTotal', vs.reduce((t, v) => t + v.stars, 0)); ctx.peak('bosses', vs.filter(v => v.boss).length); ctx.peak('level', G.level(save.xp).lv);
  const got = C.ACHIEVEMENTS.filter(a => !save.ach[a.id] && (save.stats[a.stat] || 0) >= a.goal);
  for (const a of got) save.ach[a.id] = Date.now();
  return got;
}
function announce(list) { if (!list.length) return; for (const a of list) { const w = queue.find(q => q[3]); if (w) w[4].push(a.name); else queue.push(['', 'trophy', 3000, '新成就', [a.name]]); } if (!showing) nextToast(); ctx.sfx('unlock'); }

// ---------- 提示 ----------
// iPhone 切出去再回來，要點一下畫面聲音才會恢復；點哪裡都可以，不擋操作
function soundTip(on) { document.querySelector('.a-sndtip')?.remove(); if (!on) return; const t = el('<div class="a-sndtip" role="status"><span>點一下畫面，恢復聲音</span></div>'); document.body.append(t); art().then(A => t.insertAdjacentHTML('afterbegin', A.icon('sound'))).catch(() => {}); }
const queue = []; let showing = false;
function toast(text, iconName, ms = 2200, label = '') { if (queue.some(q => q[0] === text) || queue.now === text) return; queue.push([text, iconName, ms, label]); if (!showing) nextToast(); }
async function nextToast() {
  showing = true;
  while (queue.length) {
    if (queue[0][3]) await wait(60);                               // 同一拍解鎖的併成一則
    let [text, name, ms, label, names] = queue.shift(); if (names) { text = names.slice(0, 3).join('、') + (names.length > 3 ? `等 ${names.length} 個` : ''); if (names.length > 1) label = `新成就 ${names.length} 個`; } queue.now = text;
    const A = name && await art().catch(() => null);
    const t = el(`<div class="a-toast${label ? ' gold' : ''}">${A ? A.icon(name) : ''}<span>${label ? `<small>${esc(label)}</small>` : ''}${esc(text)}</span></div>`);
    $('#toast').append(t); await wait(queue.length > 1 ? Math.min(ms, 1500) : ms); t.classList.add('bye'); await wait(200); t.remove();
  }
  queue.now = null; showing = false;
}

// ---------- 疊層與確認 ----------
const layers = [];
function overlay(node, onClose) {
  const prev = document.activeElement;
  const o = { node, close() { const i = layers.indexOf(o); if (i < 0) return; layers.splice(i, 1); node.classList.add('bye'); setTimeout(() => node.remove(), calm() ? 0 : 180); inert(); if (prev?.isConnected) prev.focus({ preventScroll: true }); onClose?.(); } };
  layers.push(o); $('#layers').append(node); inert(); sentinel();
  if (!node.contains(document.activeElement)) (node.querySelector('[autofocus]') || node).focus?.({ preventScroll: true });
  return o.close;
}
function inert() { app.inert = layers.length > 0; layers.forEach((l, i) => { l.node.inert = i < layers.length - 1; }); }
function ask(text, { ok = '確定', cancel = '取消', danger = false } = {}) {
  return new Promise(done => {
    let v = false;
    const n = el(`<div class="a-modal" role="alertdialog" aria-modal="true" tabindex="-1" aria-label="${esc(text)}"><div class="panel a-ask"><p>${esc(text).replace(/\n/g, '<br>')}</p><div class="a-row">${cancel ? `<button class="btn ghost" data-v="0">${esc(cancel)}</button>` : ''}<button class="btn ${danger ? 'danger' : 'primary'}" data-v="1" autofocus>${esc(ok)}</button></div></div></div>`);
    const close = overlay(n, () => done(v));
    n.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) { v = b.dataset.v === '1'; close(); } else if (e.target === n) close(); });
  });
}
const BACK = '<svg viewBox="0 0 24 24" class="icon" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 5L7.5 12L14.5 19"/></svg>';
function topbar(title, { right, onBack } = {}) {
  const n = el(`<header class="a-top"><button class="a-iconbtn" aria-label="返回" data-sfx="close">${BACK}</button><h1>${esc(title)}</h1><div class="a-top-r"></div></header>`);
  n.firstElementChild.onclick = () => (onBack || back)(); if (right) n.lastElementChild.append(right); return n;
}

// ---------- 路由 ----------
const stack = []; let cleanup = null, token = 0, cur = null, unlockTable = null, learned = false, old = null;
const passing = s => s.screen === 'tutorial' || s.screen === 'result' || (s.screen === 'play' && s.params.mode && s.params.mode !== 'free');
async function go(screen, params = {}) {
  if (!SCREENS[screen]) screen = 'title';
  if (newer && ['title', 'map'].includes(screen) && refreshTo(screen)) return;
  if (screen === 'map' && (params.start || (cur === 'tutorial' && !learned && save.stats.tutorial)) && !(save.match && !save.match.over)) {
    learned = true; try { const K = await load('./shell-kit.js'), n = K.nextStep(save); if (n.kind === 'match') return await K.enter(ctx, 'match', n.v); } catch (e) { console.error(e); }
  }
  const career = screen === 'play' && ['match', 'boss', 'resume'].includes(params.mode);
  if (screen === 'map' || career || screen === 'result') {
    await closeOver(); if (save.pending) { screen = 'result'; params = { ...save.pending }; try { await content(); countMatch(params.match, params.result); ctx.persist(); } catch (e) { console.error(e); } } else if (screen === 'result' && !params.match) { screen = 'map'; params = {}; }
  }
  const my = ++token; busy(true);
  try {
    if (screen !== 'title') await ready;
    if (stale && ['notes', 'title', 'map'].includes(screen)) await reloadHands();
    if (screen === 'play' && ['match', 'boss', 'resume'].includes(params.mode) && !await lockTable()) { if (my === token) { busy(false); await ask('另一個分頁正在打生涯的牌局。先把那邊關掉，再從這裡繼續。', { ok: '知道了', cancel: '' }); if (!cur) go('title'); } return; }
    if (screen === 'play') await met(params).catch(() => {});
  } catch (e) { console.error(e); }
  if (my !== token) return;
  await show(screen, params, my, 0);
}
// 打完卻沒結算的場次（舊存檔，或最後一手存檔後就關掉）先補結算
async function closeOver() { if (!save.match?.over || save.pending) return; try { await content(); G.close(save, save.match, C.VENUES.find(v => v.id === save.match.venue)?.targetScore); ctx.persist(); } catch (e) { console.error(e); } }
async function show(screen, params, my, retry) {
  let mod, err;
  try { mod = await load(SCREENS[screen], retry); } catch (e) { err = e; }
  if (my !== token) return;
  const sweep = SWEEP.has(screen) && cur && cur !== screen && !calm();
  // 舊畫面收尾時可能會清空自己，轉場墊底用的是先拍下的複本
  const was = sweep ? app.querySelector('main:last-of-type') : null, ghost = was?.cloneNode(true), top = was?.scrollTop;
  try { fx?.skip(); cleanup?.(); } catch (e) { console.error(e); } cleanup = null;
  while (layers.length) layers[layers.length - 1].close();
  if (cur === 'play' && !(screen === 'play' && ['match', 'boss', 'resume'].includes(params.mode))) { unlockTable?.(); unlockTable = null; }
  const replay = screen === 'play' && params.mode === 'replay', at = replay ? -1 : stack.findIndex(s => s.screen === screen && s.params.mode !== 'replay');
  if (at >= 0) stack.length = at; for (let i = stack.length; i--;) if (passing(stack[i])) stack.splice(i, 1);
  if (params.under) { stack.push(params.under); delete params.under; } if (screen === 'title') stack.length = 0; if (!stack.length && screen !== 'title') stack.push({ screen: 'title', params: {} });
  stack.push({ screen, params }); cur = screen; document.body.dataset.screen = screen; if (['drill', 'tutorial'].includes(screen) || replay) usage.add(replay ? 'replay' : screen); if (screen === 'tutorial') learned = !!save.stats.tutorial; sentinel();
  const root = el(`<main class="a-screen a-s-${screen}${sweep ? ' a-sweep' : ' a-enter'}" tabindex="-1" aria-label="${NAMES[screen]}"></main>`);
  old?.remove(); old = ghost; if (old) { const o = old; o.inert = true; o.classList.add('a-old'); o.classList.remove('a-enter', 'a-sweep'); app.replaceChildren(o); o.scrollTop = top; app.append(root, el('<div class="a-edge" aria-hidden="true"><i></i><i></i></div>')); const end = e => { if (e && e.target !== root) return; o.remove(); app.querySelector('.a-edge')?.remove(); root.classList.remove('a-sweep'); }; root.addEventListener('animationend', end); setTimeout(end, 1200); } else app.replaceChildren(root);
  document.title = screen === 'title' ? '河牌夜' : `${NAMES[screen]}｜河牌夜`; $('#boot')?.remove(); busy(false);
  if (!err) try { cleanup = await mod.mount(root, ctx, params); if (my !== token && !root.isConnected) { cleanup?.(); cleanup = null; } } catch (e) { err = e; }
  if (err && my === token) broken(root, screen, params, err, retry);
  else root.focus({ preventScroll: true });
}
function broken(root, screen, params, err, retry) {
  console.error(err);
  const home = screen === 'title';
  root.replaceChildren(el(`<div class="a-broken"><div class="panel"><h2>${home ? '遊戲沒有載入完成' : `「${NAMES[screen]}」打不開`}</h2><p>可能是網路斷了，或遊戲剛更新。你的紀錄都還在，不會消失。</p><div class="a-row">${home ? '' : '<button class="btn" data-a="back">回標題</button>'}<button class="btn primary" data-a="${retry ? 'reload' : 'again'}">${retry ? '重新整理' : '再試一次'}</button></div></div></div>`));
  root.onclick = e => { const a = e.target.closest('[data-a]')?.dataset.a; if (a === 'back') go('title'); if (a === 'reload') location.reload(); if (a === 'again') { delete mods[SCREENS[screen]]; stack.pop(); show(screen, params, ++token, Date.now() % 1e6); } };
}
function back() { if (layers.length) return layers[layers.length - 1].close(); if (stack.length < 2) return go('title'); stack.pop(); const s = stack.pop(); go(s.screen, s.params); }
// 手機的返回鍵／手勢：用一格瀏覽紀錄接住，先關疊層，再退回上一個畫面
let armed = !!history.state?.river;
function sentinel() { if (armed || (stack.length < 2 && !layers.length)) return; try { history.pushState({ river: 1 }, ''); armed = true; } catch { /* 內嵌環境不支援 */ } }
addEventListener('popstate', e => { armed = !!e.state?.river; if (armed) return;                 // 往前一頁：不動作
  const quit = !layers.length && cur === 'drill' && app.querySelector('main:last-of-type [data-do=quit]'); if (quit) { quit.click(); sentinel(); return; }      // 特訓一輪中：跟畫面上的離開鍵一樣先問
  if (layers.length || stack.length > 1) { back(); setTimeout(sentinel, 0); } });
addEventListener('keydown', e => { if (e.key === 'Escape' && !e.defaultPrevented) { if (layers.length) { e.preventDefault(); layers[layers.length - 1].close(); } } });
let busyT; function busy(on) { clearTimeout(busyT); if (on) busyT = setTimeout(() => $('#busy').hidden = false, 350); else $('#busy').hidden = true; }
// 同一場生涯只讓一個分頁打，避免重複領獎或蓋掉進度；分頁關掉會自動放開
function lockTable() {
  if (unlockTable || !navigator.locks) return true;
  return new Promise(ok => { navigator.locks.request('river-night-table', { ifAvailable: true }, l => { if (!l) return void ok(false); return new Promise(free => { unlockTable = free; ok(true); }); }).catch(() => ok(true)); });
}
async function met(p) {
  await content(); const v = C.VENUES.find(x => x.id === (p.venue || (p.mode === 'resume' && save.match?.venue)));
  const boss = p.mode === 'boss' || (p.mode === 'resume' && save.match?.kind === 'boss');
  const ids = p.mode === 'free' ? settings.freeSeats : v ? (boss ? [v.boss] : C.LINEUPS[v.id]) : [];
  let n = 0; for (const id of ids) if (!save.seen['c.' + id]) { save.seen['c.' + id] = 1; n++; } if (n) ctx.persist();
}

// ---------- 全域事件 ----------
addEventListener('click', e => {
  const b = e.target.closest?.('button,[role=button],summary,a'); if (!b || b.disabled) return;
  const s = b.dataset.sfx ?? 'tap'; if (s) ctx.sfx(s);
}, true);
for (const e of ['pointerdown', 'keydown', 'click']) addEventListener(e, ev => { heard = true; audio?.unlock(ev); }, { capture: true, passive: true });
store.onOtherTab(isSave => { if (!isSave) { store.pullSettings(settings); audio?.setVolumes(settings); applySpeed(); return; } stale = true; if (store.pull(save) === 'reset') { hands.length = 0; reloadHands(); } });
addEventListener('pagehide', () => { try { store.saveSettings(settings); store.saveSave(save); } catch { /* 盡力 */ } });

// 標題出來後，把其餘模組的檔案一次抓進快取（不執行）。原本要一層一層等，慢速網路約 11 秒才備齊，斷線或太快點進牌桌會打不開。
// 檔名對照來自 tools/stamp.mjs 寫進 index.html 的 import map；開發模式沒有對照表就跳過
async function warm() {
  try {
    const m = JSON.parse(document.querySelector('script[type=importmap]')?.textContent || '{}').imports || {};
    if (navigator.connection?.saveData) return;
    await Promise.all(Object.values(m).filter(u => !u.includes('/vendor/')).map(u => new URL(u, document.baseURI).href).filter(u => !performance.getEntriesByName(u).length).map(u => fetch(u, { priority: 'low' }).then(r => r.arrayBuffer()).catch(() => {})));
  } catch { /* 沒抓到就照舊用到再載 */ }
}

// ---------- 匿名統計（內容見 usage.js） ----------
let active = Date.now(), away = 0; for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { active = Date.now(); }, { capture: true, passive: true });
setInterval(() => { if (!document.hidden && Date.now() - active < 120000) usage.add('min'); }, 60000);
document.addEventListener('visibilitychange', () => { if (document.hidden) { away = Date.now(); usage.flush(true); } else if (Date.now() - away > 1800000) usage.add('open'); });
addEventListener('pagehide', () => { usage.flush(true); });
function startUsage() { if (usage.needTell()) { toast('遊戲會匿名統計使用次數，不記名字和手牌。可以在設定關掉', 'info', 6000); usage.told(); } usage.add('open'); }

// ---------- 新版本 ----------
// 加到主畫面或一直開著的分頁會停在舊版。回到前景時看一下線上的版本碼，不同就在回標題或地圖時順便換新，不打斷牌局
const verOf = html => html.match(/<script type="importmap">([^]*?)<\/script>/)?.[1] || ''; let newer = '', looked = Date.now();
async function lookNew() {
  const now = document.querySelector('script[type=importmap]')?.textContent; if (!now || newer || document.hidden || Date.now() - looked < 180000) return; looked = Date.now();
  try { const v = verOf(await (await fetch(`./?t=${Date.now()}`, { cache: 'no-store' })).text()); if (!v || v === now) return; const k = String(v.length) + v.slice(-40); let was = ''; try { was = sessionStorage.getItem('river-new'); } catch { /* 無痕 */ } if (was === k) return; newer = k; if (cur === 'title' && !layers.length && !ctx.cloud.joining) refreshTo('title'); } catch { /* 沒網路就下次再看 */ }
}
function refreshTo(screen) { if (ctx.cloud.joining) return false; try { sessionStorage.setItem('river-new', newer); store.saveSettings(settings); store.saveSave(save); } catch { return false; } location.replace(location.pathname + (screen === 'map' ? '?screen=map' : '')); return true; }
document.addEventListener('visibilitychange', lookNew); setInterval(lookNew, 600000);

// ---------- 啟動：先畫標題，其他模組等畫面閒下來才一個一個載入 ----------
const bootParams = new URLSearchParams(location.search);
if (bootParams.has('debug')) window.ctx = ctx;
go(bootParams.get('screen') || 'title', { mode: bootParams.get('mode') || undefined, venue: bootParams.get('venue') || undefined });
setTimeout(startUsage, 2500);
content().then(() => ctx.persist()).catch(() => {});
(async () => {
  await Promise.all([ready, audioReady, fxReady]); await wait(900); await warm();
  for (const p of ['./map.js', './story.js', './table.js', './settle.js', './notes.js', './drill.js', './tutorial.js', './collection.js', './settings.js']) { await new Promise(r => window.requestIdleCallback ? requestIdleCallback(r, { timeout: 800 }) : setTimeout(r, 250)); await load(p).catch(() => {}); }
})();
