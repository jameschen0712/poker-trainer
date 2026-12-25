// 《河牌夜》聲音入口。所有函式在沒有 WebAudio 或尚未解鎖時都安靜略過，不會丟錯。
import { SONGS, compose } from './audio-songs.js';
import { createEngine } from './audio-synth.js';

const AHEAD = .9, TICK = 140;           // 預排 0.9 秒：主執行緒短暫忙碌（算勝率）也不會斷拍
const vol = { music: .6, sfx: .9 };
const bufs = new Map();                 // 合成好的取樣，重建時沿用，不用重算
let eng = null, ctx = null, want = null, cur = null, token = 0, timer = 0, ten = 0, paused = false, unlockedAt = -1e9, listening = false;

const quiet = (f) => (...a) => { try { return f(...a); } catch { return undefined; } };
const hidden = () => typeof document !== 'undefined' && document.hidden;
const square = (v) => v * v * .4 + v * .6;    // 音量滑桿較符合聽感

function boot() {
  if (eng) return true;
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) return false;
  try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch { /* 不支援 */ }
  try { ctx = new AC({ latencyHint: 'interactive' }); } catch { ctx = new AC(); }
  eng = createEngine(ctx, { bufs });
  eng.sfxBus.gain.value = square(vol.sfx); eng.musicVol.gain.value = square(vol.music);
  const c = ctx; c.onstatechange = quiet(() => { if (c !== ctx) return; if (c.state === 'running') pump(); else if (c.state === 'interrupted' && IOS) away = true; });   // interrupted＝來電、Siri
  return true;
}
// ---------- 切出去再回來（做法沿用《汪汪倖存者》踩過的坑） ----------
// 1. iPhone 回到前景常常「狀態是 running、其實沒聲音」，叫醒沒用，要整個重建。
// 2. 重建只能在 touchend／click 裡做，pointerdown 裡建的會是靜音的。
// 3. 切走又馬上切回來時，suspend 可能比 resume 晚生效，要等它做完。
// 4. 新的 AudioContext 時鐘從 0 開始，跟時間有關的紀錄全部跟著引擎換新。
const IOS = typeof navigator !== 'undefined' && /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent) && typeof document !== 'undefined' && 'ontouchend' in document;
let fails = 0, restAt = 0;                 // 連續重建都沒聲音（例如 LINE 內建瀏覽器）就越隔越久才再試，不要每點一下都卡一次
let stale = false, away = false, sleeping = null, tries = 0, probe = 0, tell = null;
const setStale = (v) => { if (stale === v) return; stale = v; const on = v && !!want && vol.music > 0; try { tell?.(on); } catch { /* 畫面的事不影響聲音 */ } };
/** 需要玩家點一下才能恢復聲音時會呼叫 f(true)，恢復後 f(false) */
export const onNeedTap = (f) => { tell = f; };

function wake() {
  if (!ctx || paused || hidden()) return;
  const c = ctx;
  (sleeping || Promise.resolve()).then(quiet(() => {
    if (c !== ctx || paused || hidden() || c.state === 'closed') return;
    if (c.state === 'running') pump(); else c.resume()?.then?.(pump, () => {});
  }));
}
// 點過之後看時鐘有沒有真的在走；沒有就標記，下一次點擊重建
function check() {
  if (!ctx) return; const c = ctx, t = c.currentTime; clearTimeout(probe);
  probe = setTimeout(quiet(() => { if (c === ctx && !paused && !hidden() && (c.state !== 'running' || c.currentTime === t)) { fails++; if (fails < 3) setStale(true); else { setStale(false); stale = true; restAt = performance.now() + Math.min(120000, 8000 * 2 ** (fails - 3)); } } else if (c === ctx) fails = 0; }), 700);
}
function blip() { const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(0); }
function rebuild() {
  const old = ctx, at = cur && { id: cur.id, bar: cur.bar }; clearTimeout(timer); timer = 0; token++;
  eng = ctx = cur = null; sleeping = null; if (old) old.onstatechange = null;
  try { if (old && old.state !== 'closed') old.close()?.catch?.(() => {}); } catch { /* 已經關了 */ }
  if (!boot()) return;
  unlockedAt = performance.now(); blip(); ctx.resume()?.catch?.(() => {});
  setStale(false); tries = 0; begin(at && at.id === want ? Math.max(0, at.bar - 1) : 0); check();
}
function gesture(e) {
  if (!ctx || paused || hidden()) return;
  const soft = IOS && e?.type === 'pointerdown';                    // iPhone 按下的瞬間還不算解鎖手勢
  if (performance.now() < restAt) return;
  if (stale || ctx.state === 'closed') { if (!soft) rebuild(); return; }
  if (ctx.state === 'running') { tries = 0; return; }
  unlockedAt = performance.now(); blip(); wake();
  if (!soft && ++tries >= 3) rebuild(); else if (!soft) check();
}
function back() {
  if (!ctx || hidden()) return;
  if (away) fails = restAt = 0;
  if (away && IOS) { away = false; setStale(true); }
  away = false; wake(); if (!stale) check();
}
function listen() {
  if (listening || typeof document === 'undefined') return;
  listening = true;
  for (const e of ['pointerdown', 'touchend', 'click', 'keydown']) document.addEventListener(e, quiet(gesture), { passive: true, capture: true });
  document.addEventListener('visibilitychange', quiet(() => (hidden() ? rest() : back())));
  addEventListener('pagehide', quiet(rest)); addEventListener('pageshow', quiet(back));
}
function rest() {
  clearTimeout(timer); timer = 0; clearTimeout(probe); if (!ctx) return;
  if (!paused) away = true;
  if (ctx.state === 'running') { const p = Promise.resolve(ctx.suspend()).catch(() => {}); sleeping = p; p.then(() => { if (sleeping === p) sleeping = null; }); }
}

/** 在使用者手勢（pointerdown/click）的處理函式裡呼叫，並把事件傳進來；可重複呼叫。 */
export const unlock = quiet((e) => {
  if (!eng && IOS && e?.type === 'pointerdown') return;             // iPhone 等手指放開（click）再建立
  if (!boot()) return;
  listen();
  if (ctx.state !== 'running' && !paused && !stale) { unlockedAt = performance.now(); blip(); wake(); }
  if (want && !cur) begin();
});

/** 音效。pan -1..1、gain 0..2、pitch 為頻率倍率；combo/star 另可給 step（0,1,2…）沿五聲音階上升。 */
export const sfx = quiet((name, opts) => {
  if (!eng || paused || hidden() || !vol.sfx) return;
  if (ctx.state !== 'running' && performance.now() - unlockedAt > 400) return;
  eng.sfx(name, opts || {});
});

/** 切換配樂（交叉淡入）；同一首不會重來，null 停止。解鎖前呼叫會記住，解鎖後才播。 */
export const music = quiet((id) => {
  const next = id && SONGS[id] ? id : null;
  if (next === want) return;
  want = next; token++;
  if (eng) begin();
});

function fadeOut(d, sec) {
  const t = ctx.currentTime, g = d.out.gain;
  if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t); else { g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); }
  g.setTargetAtTime(0, t, sec / 4);
  setTimeout(quiet(() => d.stop()), sec * 1000 + 1500);
}
function begin(from = 0) {
  const id = want, my = ++token;
  if (id && vol.music && cur?.id === id) return;
  if (!id || !vol.music) { if (cur) { fadeOut(cur, 1.2); cur = null; } return; }
  const jobs = eng.needs(id);
  const step = quiet(() => {
    if (my !== token || !eng) return;
    const t0 = performance.now();
    while (jobs.length && performance.now() - t0 < 5) jobs.pop()();
    if (jobs.length) { setTimeout(step, 4); return; }
    if (cur) fadeOut(cur, 1.4);
    cur = eng.deck(id);
    eng.setTonic(cur.song.tonic);
    const t = ctx.currentTime + .12;
    Object.assign(cur, { bar: from, at: t, queue: [] });
    cur.out.gain.setValueAtTime(0, t); cur.out.gain.linearRampToValueAtTime(1, t + 1.5);
    applyTension();
    pump();
  });
  step();
}
const pump = quiet(() => {
  clearTimeout(timer); timer = 0;
  if (!cur || paused || hidden() || ctx.state !== 'running') return;
  const now = ctx.currentTime, d = cur;
  if (d.at < now - .5 && !d.queue.length) d.at = now + .05;          // 卡太久：從下一小節接續，不追趕
  while (d.at < now + AHEAD) {
    const c = compose(d.song, d.bar++);
    for (const e of c.events) d.queue.push([d.at + e[0] * d.spb, e, 0]);
    for (const e of c.tension) d.queue.push([d.at + e[0] * d.spb, e, 1]);
    d.at += d.song.beats * d.spb;
  }
  d.queue.sort((a, b) => a[0] - b[0]);
  while (d.queue.length && d.queue[0][0] < now + AHEAD) {
    const [t, e, tense] = d.queue.shift();
    if (t < now - .02 || (tense && ten < .08)) continue;
    d.note(e, Math.max(t, now));
  }
  timer = setTimeout(pump, TICK);
});

/** 緊張度 0..1：濾波收暗、低音脈衝與高音顫弓漸強。換歌會沿用，記得每手結束歸零。 */
export const tension = quiet((x) => { ten = Math.max(0, Math.min(1, +x || 0)); applyTension(); });
function applyTension() {
  if (!eng) return;
  const t = ctx.currentTime;
  eng.tFilter.frequency.setTargetAtTime(17000 * (2600 / 17000) ** ten, t, .5);
  if (cur) cur.tension.gain.setTargetAtTime(ten, t, .5);
}

/** 音量 0..1，可只給其中一個。預設 music .6、sfx .9。 */
export const setVolumes = quiet((v = {}) => {
  for (const k of ['music', 'sfx']) if (Number.isFinite(+v[k]) && v[k] != null) vol[k] = Math.max(0, Math.min(1, +v[k]));
  if (!eng) return;
  const t = ctx.currentTime;
  eng.sfxBus.gain.setTargetAtTime(square(vol.sfx), t, .03);
  eng.musicVol.gain.setTargetAtTime(square(vol.music), t, .08);
  if (!vol.music ? cur : want && !cur) begin();
});

export const suspend = quiet(() => { paused = true; if (ctx) rest(); });
export const resume = quiet(() => { paused = false; wake(); });

export const SFX_NAMES = ['shuffle', 'deal', 'flip', 'chip', 'chips', 'check', 'call', 'raise', 'allin', 'fold', 'turn', 'win', 'bigwin', 'lose', 'good', 'combo', 'bad', 'star', 'level', 'unlock', 'tap', 'open', 'close', 'tick', 'timeup', 'heartbeat', 'boss', 'reveal'];
export const _debug = () => ({ state: ctx?.state, want, playing: cur?.id, bar: cur?.bar, voices: eng?.voiceCount(), queued: cur?.queue.length, stale, ctx });
