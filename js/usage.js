// 匿名使用統計與意見回饋。只記每天用了幾次、幾分鐘；不含名字、帳號、手牌內容。可在設定關閉，存檔與統計互不影響。
// 每台裝置一組亂數代號，每天一份文件（重送會蓋過同一份，不會重複加）。直接走 REST，不必載入 Firebase 套件。
// 只有正式網址會送出；規則見 docs/firestore.rules（任何人可寫、只有管理者能讀）
const KEY = 'poker-usage', HOME = 'jameschen0712.github.io';
const BASE = 'https://firestore.googleapis.com/v1/projects/poker-trainer-2723a/databases/(default)/documents/', API = '?key=AIzaSyDzJCM-K8KSMmz1qbocRBXvS6yTt_dx3Ng';
export const COUNTS = ['open', 'min', 'hand', 'match', 'boss', 'drill', 'tutorial', 'review', 'replay'];
const PAY = ['yes', 'maybe', 'no'];
export const dayOf = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const rid = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => (b % 36).toString(36)).join('');
const field = v => typeof v === 'number' ? { integerValue: String(v) } : typeof v === 'boolean' ? { booleanValue: v } : { stringValue: String(v) };
export const encode = o => JSON.stringify({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, field(v)])) });

export function createUsage({ storage = () => localStorage, send = (u, o) => fetch(u, o), now = () => new Date(), live = globalThis.location?.hostname === HOME, gpc = !!globalThis.navigator?.globalPrivacyControl, device = '' } = {}) {
  let last = 0, sent = '', wait = 0;
  const read = () => { try { const o = JSON.parse(storage().getItem(KEY)); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; } };
  const write = o => { try { storage().setItem(KEY, JSON.stringify(o)); return true; } catch { return false; } };
  const isOn = () => { const s = read(); return s.off === undefined ? !gpc : !s.off; };
  const count = (s, k) => Math.min(100000, s.c?.[k] | 0);
  function today(s) { const d = dayOf(now()); if (!/^[a-z0-9]{16}$/.test(s.id || '')) { s.id = rid(16); s.first = d; s.day = ''; } if (s.day !== d) { s.day = d; s.c = {}; if (!(s.first <= d)) s.first = d; } return s; }
  const docOf = s => ({ id: s.id, day: s.day, first: s.first, device, ...Object.fromEntries(COUNTS.map(k => [k, count(s, k)])) });
  const post = (path, method, body) => send(BASE + path + API, { method, body, keepalive: true, headers: { 'Content-Type': 'application/json' } });
  async function flush(force) {
    if (!live || !isOn()) return false; const s = read(); if (!s.told || !s.id || !s.c) return false;
    const body = encode(docOf(s)), t = +now(); if (body === sent || t < wait || (!force && t - last < 300000) || t - last < 10000) return false; last = t;
    try { const r = await post(`stats/${s.id}_${s.day}`, 'PATCH', body); if (!r.ok) throw new Error(r.status); sent = body; return true; } catch { wait = +now() + 600000; return false; }   // 送不出去就晚點再說，絕不影響遊戲
  }
  return {
    isOn, flush,
    /** 第一次要告訴玩家；沒告知前不記也不送 */
    needTell: () => live && isOn() && !read().told,
    told() { const s = read(); s.told = 1; write(s); },
    set(on) { write(on ? { ...read(), off: false, told: 1 } : { off: true }); sent = ''; },   // 關閉時連同代號一起丟掉
    forget() { const s = read(); write(s.off ? { off: true } : { ...(s.off === false && { off: false }), told: s.told }); sent = ''; },
    add(k, n = 1) { if (!isOn() || !COUNTS.includes(k)) return; const s = read(); if (!s.told) return; today(s); s.c[k] = count(s, k) + n; if (write(s)) flush(); },
    /** 意見：玩家自己按送出才會送，與統計開關無關，也不附代號 */
    async feedback({ again, pay, text = '', hands = 0 }) {
      if (![again, pay].every(x => PAY.includes(x))) throw new Error('bad'); if (!live) throw new Error('not live');
      const r = await post(`feedback/${dayOf(now())}_${rid(16)}`, 'PATCH', encode({ day: dayOf(now()), again, pay, text: String(text).trim().slice(0, 500), hands: Math.min(100000, hands | 0), device })); if (!r.ok) throw new Error(r.status);
    },
  };
}
export const kind = (ua = navigator.userAgent) => /iP(hone|ad|od)/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1) ? 'ios' : /Android/.test(ua) ? 'android' : 'pc';
