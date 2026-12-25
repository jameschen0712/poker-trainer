// 雲端同步核心：不碰畫面，也不直接依賴 Firebase（backend 從外面傳進來，測試用假的）。
// 雲端格式：progress＝{gen, save, prefs, index:{批次id:手數}, marks:{裝置:最後一次寫入}}，手牌分批放在 hands/{批次id}＝{gen,n,data}。
// 每台裝置只寫自己的批次，所以不會互相蓋掉；進度用「上次同步的樣子」當基準做三方合併，兩台裝置同時玩會加起來。
// gen 是世代：在任何一台按「刪除全部」就換新世代，其他裝置看到不同世代會跟著清空。
import { normalize } from './game.js';
const KEY = 'poker-cloud', SIZE = 60, copy = x => JSON.parse(JSON.stringify(x)), canon = x => Array.isArray(x) ? x.map(canon) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map(k => [k, canon(x[k])])) : x, same = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7), PREFS = ['back', 'skin', 'freeSeats'];
const strip = p => { const q = copy(p); q.match = null; q.pending = null; return q; };       // 打到一半的牌局留在本機
const pick = s => Object.fromEntries(PREFS.map(k => [k, s[k] ?? null]));

export function createCloud({ store, save, settings, hands, backend, ls = localStorage, lock = f => navigator.locks ? navigator.locks.request('poker-cloud', f) : f(), busy = () => false }) {
  const read = () => { try { return JSON.parse(ls.getItem(KEY) || 'null') || {}; } catch { return {}; } };
  const write = c => { try { ls.setItem(KEY, JSON.stringify(c)); } catch { throw new Error('storage'); } };
  const link = (uid, name) => { const c = { uid, name, dev: rid() }; write(c); return c; };

  async function run(uid) {
    let c = read(); if (c.uid !== uid) return 'other';
    c.seen ||= {}; c.dev ||= rid(); store.pull(save);
    if (c.reset) {                                                   // 這台刪除了全部：雲端換新世代，再丟掉舊批次
      const gen = rid(), clean = strip(save); await backend.updateProgress(uid, () => ({ gen, save: JSON.stringify(clean), prefs: JSON.stringify(pick(settings)), index: {}, marks: {} }));
      c = { uid, name: c.name, dev: rid(), gen, base: clean, prefs: pick(settings), seen: {} }; write(c); Promise.resolve(backend.dropChunks(uid, d => d.gen === gen)).catch(() => {});
    }
    const R0 = await backend.getProgress(uid);
    if (R0 && c.gen && R0.gen !== c.gen) {                           // 別台刪除過全部：跟著清空（正在打牌就等離開牌桌再說）
      if (busy()) return 'later';
      await store.clear(); hands.length = 0; const q = normalize(JSON.parse(R0.save)); store.resetSave(save, q); c = { uid, name: c.name, dev: rid(), gen: R0.gen, base: strip(q), prefs: c.prefs, seen: {} }; write(c);
    }
    const first = !c.gen || !R0, gen = R0?.gen || rid();
    // 上次寫到一半就被關掉：看雲端有沒有收到，收到了就以當時送出的那份當基準，才不會重複加
    if (c.sent) { if (R0?.marks?.[c.dev] === c.sent.id) c.base = c.sent.save; delete c.sent; }
    // 1. 下載別台的手牌
    const have = new Map((await store.all()).map(h => [h.id, h])), add = [], touch = []; let overlap = 0;
    for (const [id, n] of Object.entries(R0?.index || {})) {
      if (c.seen[id] === n) continue; const d = await backend.getChunk(uid, id); if (!d || d.gen !== gen) continue;
      for (const raw of JSON.parse(d.data)) { const old = have.get(raw?.id); if (old) { overlap++; if (old.cl !== gen) { old.cl = gen; touch.push(old); } continue; } const h = store.cleanHand(raw); if (h) { h.cl = gen; if (raw.rv) h.rv = 1; have.set(h.id, h); add.push(h); } }
      c.seen[id] = d.n;
    }
    if (add.length || touch.length) await store.put([...add, ...touch]);
    if (add.length) { const now = new Set(hands.map(h => h.id)); hands.push(...add.filter(h => !now.has(h.id))); hands.sort((a, b) => b.t - a.t); }
    // 2. 上傳這台新的手牌：補滿目前這批，滿了再開新的
    const todo = [...have.values()].filter(h => h.cl !== gen).sort((a, b) => a.t - b.t), mine = {};
    while (todo.length) {
      let cur = c.open && c.open.gen === gen && c.open.n < SIZE ? [...have.values()].filter(h => h.ch === c.open.id) : [];
      if (!cur.length || cur.length !== c.open.n) { c.seq = (c.seq || 0) + 1; c.open = { id: `${c.dev}-${c.seq}`, gen, n: 0 }; cur = []; }
      const now = todo.splice(0, SIZE - cur.length), list = [...cur, ...now], id = c.open.id;
      await backend.putChunk(uid, id, { gen, n: list.length, data: JSON.stringify(list.map(({ cl, ch, ...h }) => h)) });
      now.forEach(h => { h.cl = gen; h.ch = id; }); await store.put(now); c.open.n = list.length; c.seen[id] = mine[id] = list.length; write(c);
    }
    const flag = [...have.values()].filter(h => h.cl === gen), byId = new Map(flag.map(h => [h.id, h]));
    for (const h of hands) { const f = byId.get(h.id); if (f) { h.cl = f.cl; if (f.ch) h.ch = f.ch; } }
    // 3. 進度：在交易裡合併
    store.pull(save); const snap = strip(save), prefs = pick(settings), base = first ? undefined : c.base, sent = rid(); let out;
    const own = Object.fromEntries(Object.entries(c.seen).filter(([k]) => k.startsWith(c.dev + '-')));
    write({ ...c, gen, sent: { id: sent, save: snap }, base: c.base });
    await backend.updateProgress(uid, R => {
      if (R && R.gen !== gen) throw new Error('gen');
      const theirs = R && normalize(JSON.parse(R.save)), tp = R ? JSON.parse(R.prefs || '{}') : {};
      const save2 = !R ? snap : normalize(base ? store.merge(base, snap, theirs) : overlap ? store.best(theirs, snap) : store.merge(undefined, snap, theirs));
      const prefs2 = Object.fromEntries(PREFS.map(k => [k, R && tp[k] !== undefined && (!c.prefs || same(prefs[k], c.prefs[k])) ? tp[k] : prefs[k]])), index = { ...R?.index, ...own };
      out = { save: strip(save2), prefs: prefs2 };
      if (R && same({ ...theirs, updated: 0 }, { ...out.save, updated: 0 }) && same(tp, prefs2) && same(R.index, index)) return null;
      return { gen, save: JSON.stringify(out.save), prefs: JSON.stringify(prefs2), index, marks: { ...R?.marks, [c.dev]: sent } };
    });
    store.applyCloud(save, snap, out.save);
    const s = store.cleanSettings({ ...settings, ...out.prefs }); let look = false; for (const k of PREFS) if (same(settings[k] ?? null, prefs[k]) && !same(s[k], settings[k])) { settings[k] = s[k]; look = true; } if (look) store.saveSettings(settings);
    delete c.sent; c.gen = gen; c.base = out.save; c.prefs = pick(settings); c.at = Date.now(); write(c);
    return add.length ? 'new' : 'ok';
  }
  let job = null;
  return {
    read, link, unlinked: () => !read().uid,
    sync(uid) { return job ||= Promise.resolve(lock(async () => { try { return await run(uid); } catch (e) { if (e?.message !== 'gen') throw e; return run(uid); } })).finally(() => { job = null; }); },
    markReset() { const c = read(); if (c.uid) write({ ...c, reset: true, sent: undefined }); },
    /** 換成另一個帳號：清掉這台上一個人的紀錄 */
    async switchTo(uid, name) { await store.clear(); hands.length = 0; store.resetSave(save); return link(uid, name); },
  };
}
