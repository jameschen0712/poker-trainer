// 《河牌夜》聲音入口。所有函式在沒有 WebAudio 或尚未解鎖時都安靜略過，不會丟錯。
import { SONGS, compose } from './audio-songs.js';
import { createEngine } from './audio-synth.js';

const AHEAD = .9, TICK = 140;           // 預排 0.9 秒：主執行緒短暫忙碌（算勝率）也不會斷拍
const vol = { music: .6, sfx: .9 };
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
  eng = createEngine(ctx);
  eng.sfxBus.gain.value = square(vol.sfx); eng.musicVol.gain.value = square(vol.music);
  ctx.onstatechange = quiet(() => { if (ctx.state === 'running') pump(); });
  return true;
}
function wake() {
  if (!ctx || paused || hidden() || ctx.state === 'running' || ctx.state === 'closed') return;
  ctx.resume()?.catch?.(() => {});
}
// iOS 從背景或通話回來，偶爾狀態寫著 running 但時鐘不走、完全沒聲音：重新暫停再叫醒
let probe = 0;
function check() {
  if (!ctx) return; const t = ctx.currentTime; clearTimeout(probe);
  probe = setTimeout(quiet(() => { if (!paused && !hidden() && ctx.state === 'running' && ctx.currentTime === t) ctx.suspend().then(() => ctx.resume()).catch(() => {}); }), 600);
}
function listen() {
  if (listening || typeof document === 'undefined') return;
  listening = true;
  // iOS 來電／鎖屏後狀態會變成 interrupted，下一次觸控再叫醒
  for (const e of ['pointerdown', 'touchend', 'keydown']) document.addEventListener(e, quiet(wake), { passive: true, capture: true });
  document.addEventListener('visibilitychange', quiet(() => (hidden() ? rest() : (wake(), pump(), check()))));
  addEventListener('pagehide', quiet(rest));
  addEventListener('pageshow', quiet(() => { wake(); pump(); check(); }));
}
function rest() { clearTimeout(timer); timer = 0; if (ctx?.state === 'running') ctx.suspend()?.catch?.(() => {}); }

/** 在使用者手勢（pointerdown/click）的處理函式裡呼叫；可重複呼叫。 */
export const unlock = quiet(() => {
  if (!boot()) return;
  listen();
  if (ctx.state !== 'running' && !paused) {
    unlockedAt = performance.now();
    const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(0);
    wake();
  }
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
function begin() {
  const id = want, my = ++token;
  if (id && vol.music && cur?.id === id) return;
  if (!id || !vol.music) { if (cur) { fadeOut(cur, 1.2); cur = null; } return; }
  const jobs = eng.needs(id);
  const step = quiet(() => {
    if (my !== token) return;
    const t0 = performance.now();
    while (jobs.length && performance.now() - t0 < 5) jobs.pop()();
    if (jobs.length) { setTimeout(step, 4); return; }
    if (cur) fadeOut(cur, 1.4);
    cur = eng.deck(id);
    eng.setTonic(cur.song.tonic);
    const t = ctx.currentTime + .12;
    Object.assign(cur, { bar: 0, at: t, queue: [] });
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
export const resume = quiet(() => { paused = false; wake(); pump(); });

export const SFX_NAMES = ['shuffle', 'deal', 'flip', 'chip', 'chips', 'check', 'call', 'raise', 'allin', 'fold', 'turn', 'win', 'bigwin', 'lose', 'good', 'combo', 'bad', 'star', 'level', 'unlock', 'tap', 'open', 'close', 'tick', 'timeup', 'heartbeat', 'boss', 'reveal'];
export const _debug = () => ({ state: ctx?.state, want, playing: cur?.id, bar: cur?.bar, voices: eng?.voiceCount(), queued: cur?.queue.length });
