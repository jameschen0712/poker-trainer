// 手牌紀錄：存在瀏覽器 IndexedDB；不能用時退回記憶體。之後雲端同步從這裡接。
let db = null; const mem = new Map();
export async function open() {
  try {
    db = await new Promise((ok, no) => {
      const r = indexedDB.open('poker-trainer', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('hands', { keyPath: 'id' });
      r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
    });
    navigator.storage?.persist?.().catch(() => {});
  } catch { db = null; }
  return !!db;
}
const run = (mode, f) => new Promise((ok, no) => {
  const t = db.transaction('hands', mode), q = f(t.objectStore('hands'));
  t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error);
});
export const all = async () => (db ? await run('readonly', o => o.getAll()) : [...mem.values()]).sort((a, b) => b.t - a.t);
export const put = list => db ? run('readwrite', o => { list.forEach(h => o.put(h)); }) : list.forEach(h => mem.set(h.id, h));
export const clear = () => db ? run('readwrite', o => o.clear()) : mem.clear();
const KEY = 'poker-settings';
export const loadSettings = d => { try { return { ...d, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...d }; } };
export const saveSettings = s => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 無痕模式 */ } };
