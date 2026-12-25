// 存檔層。手牌在 IndexedDB「poker-trainer」（名稱、store 與舊版相同，不升版：舊分頁還開著時升版會卡住），
// 進度與設定在 localStorage。任何一邊不能用都退回記憶體，畫面用 status() 告知玩家。
// 進度採三方合併：兩個分頁同時玩，經驗值與計數都會加起來，不會互相蓋掉。之後雲端同步從這裡接。
import { rebuild } from './engine.js';
import { fresh, normalize, ORDER_V } from './game.js';

let db = null, lsOk = true, full = false; const mem = new Map();
export const status = () => ({ hands: !!db, save: lsOk, ok: !!db && lsOk && !full, full });      // full＝空間滿了；其餘不 ok 多半是無痕模式
export const isFull = e => /quota/i.test(e?.name || '') || e?.code === 22;

// ---------- 手牌 ----------
const connect = () => new Promise((ok, no) => {
  const r = indexedDB.open('poker-trainer'), timer = setTimeout(() => no(new Error('timeout')), 4000);
  r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('hands')) r.result.createObjectStore('hands', { keyPath: 'id' }); };
  r.onsuccess = () => {
    clearTimeout(timer); const d = r.result;
    if (!d.objectStoreNames.contains('hands')) { d.close(); return no(new Error('no store')); }
    d.onversionchange = () => { d.close(); if (db === d) db = null; }; d.onclose = () => { if (db === d) db = null; };
    ok(d);
  };
  r.onerror = () => { clearTimeout(timer); no(r.error); };
});
let everOpen = false;
export async function open() {
  try { db = await connect(); everOpen = true; navigator.storage?.persist?.().catch(() => {}); } catch { db = null; }
  return !!db;
}
const tx = (mode, f) => new Promise((ok, no) => {
  const t = db.transaction('hands', mode), q = f(t.objectStore('hands'));
  t.oncomplete = () => { if (mode === 'readwrite') full = false; ok(q?.result); }; t.onerror = t.onabort = () => { if (isFull(t.error)) full = true; no(t.error); };
});
// iOS 會在背景關掉連線：失敗時重連一次再試
async function run(mode, f) { if (!db) await reopen(); try { return await tx(mode, f); } catch { await reopen(); return tx(mode, f); } }
async function reopen() { try { db = await connect(); } catch (e) { db = null; throw e; } }
const good = h => h && typeof h.id === 'string' && Array.isArray(h.holes) && Array.isArray(h.actions) && Array.isArray(h.rev) && Array.isArray(h.players);
export const all = async () => (everOpen ? await run('readonly', o => o.getAll()) : [...mem.values()]).filter(good).sort((a, b) => b.t - a.t);
export const put = async list => { if (everOpen) await run('readwrite', o => { list.forEach(h => o.put(h)); }); else list.forEach(h => mem.set(h.id, h)); };
export const clear = async () => { mem.clear(); if (everOpen) await run('readwrite', o => o.clear()); };

// ---------- localStorage ----------
const read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); lsOk = true; } catch (e) { lsOk = false; if (isFull(e)) full = true; } return lsOk; };

const copy = x => JSON.parse(JSON.stringify(x));

// ---------- 設定（沿用舊鍵 poker-settings，舊格式自動轉換） ----------
const KEY = 'poker-settings';
export const DEFAULTS = { music: .6, sfx: .9, speed: 'normal', fastFold: true, reveal: true, hints: true, autoReview: false, back: 'wave', skin: null, freeSeats: ['ade', 'xiaowen', 'prof', 'lili', 'akai'], backup: 0 };
const CIDS = ['ade', 'xiaowen', 'laozhou', 'kiki', 'akai', 'lili', 'prof', 'bear', 'landlady', 'captain', 'jing', 'magician', 'queen'];
const unit = (v, d) => typeof v === 'number' && v >= 0 && v <= 1 ? v : d;
export function cleanSettings(o) {
  const d = DEFAULTS, s = o && typeof o === 'object' && !Array.isArray(o) ? { ...o } : {};
  if (s.v !== 2) { if (typeof s.fast === 'boolean') s.fastFold = s.fast; if (typeof s.tags === 'boolean') s.hints = s.tags; if (s.speed === 'slow') s.speed = 'normal'; }
  const bool = k => typeof s[k] === 'boolean' ? s[k] : d[k], word = v => typeof v === 'string' && /^[a-z]{1,16}$/.test(v);
  const seats = Array.isArray(s.freeSeats) && s.freeSeats.length === 5 && s.freeSeats.every(x => CIDS.includes(x)) && new Set(s.freeSeats).size === 5 ? [...s.freeSeats] : [...d.freeSeats];
  return { v: 2, music: unit(s.music, d.music), sfx: unit(s.sfx, d.sfx), speed: ['normal', 'fast', 'turbo'].includes(s.speed) ? s.speed : d.speed, fastFold: bool('fastFold'), reveal: bool('reveal'), hints: bool('hints'), autoReview: bool('autoReview'),
    back: word(s.back) ? s.back : d.back, skin: word(s.skin) ? s.skin : null, freeSeats: seats, backup: s.backup >= 0 ? +s.backup || 0 : 0,
    ...(s.keepMusic !== undefined && { keepMusic: unit(s.keepMusic, d.music), keepSfx: unit(s.keepSfx, d.sfx) }) };
}
let setBase = null;
export const loadSettings = () => { const s = cleanSettings(read(KEY)); setBase = copy(s); return s; };
/** 三方合併：這個分頁沒改過的欄位，一律以存檔裡的為準（直接改在 s 上） */
export function pullSettings(s) {
  const raw = read(KEY); if (!raw) return; const now = cleanSettings(raw), J = JSON.stringify;
  for (const k of new Set([...Object.keys(now), ...Object.keys(s)])) if (J(s[k]) === J(setBase?.[k])) { if (now[k] === undefined) delete s[k]; else s[k] = now[k]; }
  setBase = copy(now);
}
export function saveSettings(s) { pullSettings(s); const ok = write(KEY, { ...s, v: 2 }); setBase = copy(s); return ok; }

// ---------- 進度 ----------
const SAVE = 'poker-save', obj = x => x && typeof x === 'object' && !Array.isArray(x);
const PEAK = /^(combo|drillCombo|starsTotal|bosses|level|stars|best|lv|run|heat|max.*|first.*)$/;   // 取最大值，其他數字是累加
let base = null, epoch = null;
export function merge(b, mine, theirs, key = '') {
  const same = (x, y) => x === y || JSON.stringify(x) === JSON.stringify(y);
  if (same(mine, b)) return theirs; if (same(theirs, b)) return mine;
  if (key === 'match' || key === 'pending') return mine;
  if (key === 'seen' || key === 'fixed' || key === 'ach') return best(theirs, mine);              // 有沒有過的標記，不累加
  if (typeof mine === 'number' && typeof theirs === 'number') return PEAK.test(key) || typeof b !== 'number' && b !== undefined || mine > 1e11 ? Math.max(mine, theirs) : Math.max(0, theirs + mine - (b || 0));
  if (typeof mine === 'boolean') return mine || !!theirs;
  if (obj(mine) && obj(theirs)) { const o = {}; for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) { const v = merge(obj(b) ? b[k] : undefined, mine[k], theirs[k], k); if (v !== undefined) o[k] = v; } return o; }
  return mine ?? theirs;
}
// 匯入備份用：兩份取好的那邊，同一個檔案匯入兩次也不會重複計算
export function best(a, b, key = '') {
  if (a == null) return b; if (b == null) return a;
  if (typeof a === 'number' && typeof b === 'number') return Math.max(a, b);
  if (typeof a === 'boolean') return a || !!b;
  if (obj(a) && obj(b)) { const o = { ...a }; for (const k of Object.keys(b)) o[k] = best(a[k], b[k], k); return o; }
  return a;
}
const newEpoch = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export function loadSave() {
  const w = read(SAVE); epoch = typeof w?.epoch === 'string' ? w.epoch : newEpoch();
  const p = normalize(w?.save); base = copy(p); return p;
}
const replace = (p, q) => { for (const k of Object.keys(p)) delete p[k]; Object.assign(p, q); };
/** 讀進其他分頁的變更，直接改在 p 上。回傳 'reset' 表示那邊刪除或還原過紀錄 */
export function pull(p) {
  const w = read(SAVE); if (!w || !obj(w.save)) return '';
  const theirs = normalize(w.save);
  if (w.epoch !== epoch) { epoch = w.epoch; replace(p, theirs); base = copy(theirs); return 'reset'; }
  if (theirs.updated === base?.updated) return '';
  const keep = ['match', 'pending'].map(k => [k, p[k], JSON.stringify(p[k])]); replace(p, normalize(merge(base, copy(p), theirs)));
  for (const [k, o, was] of keep) if (o && JSON.stringify(p[k]) === was) p[k] = o;      // 牌桌手上握著同一個物件，不能換掉
  base = copy(theirs); return 'merged';
}
export function saveSave(p) { pull(p); p.updated = Math.max(Date.now(), (base?.updated || 0) + 1); const ok = write(SAVE, { epoch, save: p }); base = copy(p); return ok; }
/** 套用雲端合併結果：snap 是送出時的樣子，同步途中又玩到的部分會保留 */
export function applyCloud(p, snap, merged) {
  pull(p); const { match, pending } = p, now = copy(p); now.match = now.pending = null;
  replace(p, normalize(merge(snap, now, copy(merged)))); p.match = match; p.pending = pending; return saveSave(p);
}
/** 整份換掉（刪除紀錄、還原備份），其他分頁會跟著換 */
export function resetSave(p, q = fresh()) { try { localStorage.removeItem('poker-free-hand'); } catch { /* 無痕模式 */ } epoch = newEpoch(); replace(p, normalize(copy(q))); p.updated = Date.now(); base = copy(p); return write(SAVE, { epoch, save: p }); }
export const onOtherTab = f => addEventListener('storage', e => { if (e.key === SAVE || e.key === KEY) f(e.key === SAVE); });

// ---------- 匯入（檔案內容一律不信任，只挑認得的欄位重組） ----------
const text = (v, n) => typeof v === 'string' ? v.slice(0, n).replace(/[<>&"'`\\]/g, c => ({ '<': '＜', '>': '＞', '&': '＆' }[c] || '')).replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, '') : '';
const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
export function cleanHand(h) {
  try {
    const n = h.players.length;
    if (!/^[\w-]{1,40}$/.test(h.id) || !int(n, 2, 6) || !int(h.t, 1e12, Date.now() + 864e5) || !int(h.button, 0, n - 1)) return null;
    if (h.start.length !== n || !h.start.every(x => int(x, 1, 1e7)) || h.holes.length !== n || !h.holes.every(c => c.length === 2) || h.board.length !== 5) return null;
    const cards = [...h.holes.flat(), ...h.board]; if (!cards.every(c => int(c, 0, 51)) || new Set(cards).size !== cards.length) return null;
    const players = h.players.map(p => { const o = { name: text(p.name, 12) || '玩家', style: p.style, level: p.level }; if (CIDS.includes(p.cid)) o.cid = p.cid; return o; });
    if (!players.every(p => ['tag', 'lag', 'station', 'nit'].includes(p.style) && ['easy', 'mid', 'hard'].includes(p.level))) return null;
    if (h.actions.length > 200) return null;
    const o = { id: h.id, t: h.t, players, button: h.button, start: [...h.start], holes: h.holes.map(c => [...c]), board: [...h.board], actions: h.actions.map(a => ({ i: a.i, t: String(a.t), ...(Number.isFinite(a.to) && { to: a.to }) })) };
    const s = rebuild(o); if (!s.done || s.net[0] !== h.net) return null;
    o.actions = s.actions; o.net = s.net[0]; o.netAll = [...s.net];
    const num01 = v => typeof v === 'number' && v >= 0 && v <= 1 ? v : undefined;
    o.rev = h.rev.slice(0, 60).map(r => {
      const a = s.actions[r.k]; if (!a || a.i !== 0 || !['good', 'ok', 'minor', 'bad'].includes(r.g)) throw 0;
      const q = { k: r.k, street: a.street, a, g: r.g, why: text(r.why, 400) };
      if (['fold', 'check', 'call', 'raise'].includes(r.best?.t)) q.best = { t: r.best.t, ...(Number.isFinite(r.best.to) && { to: r.best.to }) }; else q.best = { t: a.t, to: a.to };
      for (const k of ['eq', 'odds']) q[k] = num01(r[k]); if (r.loss >= 0 && r.loss < 1e7) q.loss = +r.loss; return q;
    });
    if (['free', 'match', 'boss'].includes(h.mode)) o.mode = h.mode; if (ORDER_V.includes(h.venue)) o.venue = h.venue;
    return o;
  } catch { return null; }
}
function deep(v, d = 0) {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.max(-1e13, Math.min(1e13, v)) : 0; if (typeof v === 'boolean' || v === null) return v; if (typeof v === 'string') return text(v, 200);
  if (d > 5) return null; if (Array.isArray(v)) return v.slice(0, 500).map(x => deep(x, d + 1));
  if (obj(v)) { const o = {}; for (const k of Object.keys(v).slice(0, 2000)) if (/^[\w:.-]{1,60}$/.test(k) && !['__proto__', 'constructor', 'prototype'].includes(k)) o[k] = deep(v[k], d + 1); return o; }
  return null;
}
export function cleanSave(p) {
  if (!obj(p)) return null; const q = normalize(deep(p)); q.match = null; q.pending = null; q.xp = Math.min(q.xp, 1e6);
  const num = o => Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v === 'number' && v >= 0)); q.stats = num(q.stats); q.best = { combo: 0, ...num(q.best) }; q.ach = num(q.ach);
  q.venues = Object.fromEntries(ORDER_V.filter(id => obj(q.venues[id])).map(id => { const v = q.venues[id], N = (k, m) => int(v[k], 0, m) ? v[k] : 0; return [id, { stars: N('stars', 3), best: N('best', 100), plays: N('plays', 1e6), boss: v.boss === true, bossTries: N('bossTries', 1e6), ...Object.fromEntries(['got0', 'got1', 'got2'].filter(k => v[k] === true).map(k => [k, true])) }]; }));
  return q;
}
export const pack = (hands, save, settings) => JSON.stringify({ app: 'poker-trainer', v: 2, hands, save, settings });
export function unpack(str) {
  const j = JSON.parse(str); if (!obj(j) || !Array.isArray(j.hands)) throw new Error('not a backup');
  const hands = j.hands.slice(0, 50000).map(cleanHand);
  return { hands: hands.filter(Boolean), skipped: hands.filter(h => !h).length, save: j.save ? cleanSave(j.save) : null, settings: j.settings ? cleanSettings(j.settings) : null };
}
