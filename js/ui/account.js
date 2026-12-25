// 帳號與同步時機。Firebase 套件只有登入過、或打開登入畫面時才載入
import { createCloud } from '../cloud.js';
export function createAccount({ store, save, settings, hands, ask, toast, redraw, busy, load = () => import('../cloud-backend.js') }) {
  const st = { user: null, phase: 'off', at: 0, msg: '', ready: false }, subs = new Set(), tell = () => subs.forEach(f => { try { f(st); } catch (e) { console.error(e); } });
  let B = null, loading = null, timer = 0, due = 0, retry = 0, joining = false;
  const lazy = {}; for (const k of ['getProgress', 'updateProgress', 'getChunk', 'putChunk', 'dropChunks']) lazy[k] = (...a) => B[k](...a);
  const cloud = createCloud({ store, save, settings, hands, backend: lazy, busy });
  // 事先載入，按下登入時才能立刻跳出 Google 視窗（晚一步就會被瀏覽器擋掉）
  const prepare = () => loading ||= load().then(m => { B = m; st.ready = true; m.onUser(u => { if (joining) return; const c = cloud.read(); if (u && c.uid === u.uid) { st.user = u; st.at = c.at || 0; sync(); } else { st.user = null; st.phase = 'off'; tell(); } }); tell(); return m; }).catch(e => { loading = null; throw e; });
  const WHY = { 'auth/popup-blocked': '瀏覽器擋住了登入視窗。請允許彈出視窗，或用 Safari、Chrome 打開網址再登入', 'auth/network-request-failed': '連不上網路，請稍後再試', 'auth/unauthorized-domain': '這個網址不能登入，請用正式網址', 'auth/operation-not-supported-in-this-environment': '這個瀏覽器不能登入，請用 Safari 或 Chrome 打開', 'auth/web-storage-unsupported': '這個瀏覽器不能存檔，沒辦法登入' };
  async function login() {
    if (joining) return; if (!B) { toast('正在準備登入，請再按一次', 'info'); prepare().catch(() => toast('連不上網路，請稍後再試', 'info')); return; }
    joining = true; let u;
    try { u = await B.login(); } catch (e) { joining = false; if (!/popup-closed|cancelled-popup|user-cancelled/.test(e?.code || '')) { console.error(e); toast(WHY[e?.code] || '登入沒有成功，請再試一次', 'info', 4500); } return; }
    try {
      const c = cloud.read();
      if (c.uid && c.uid !== u.uid) {
        const has = hands.length || save.xp; if (has && !await ask(`這台裝置目前是「${c.name || '另一個帳號'}」的紀錄。\n要換成「${u.name}」嗎？這台上的紀錄會換掉，已經同步到雲端的不會消失。`, { ok: '換帳號', cancel: '取消' })) { await B.logout(); return; }
        await cloud.switchTo(u.uid, u.name);
      } else if (!c.uid) cloud.link(u.uid, u.name);
      st.user = u; st.at = 0; await sync(true); redraw();
    } catch (e) { console.error(e); toast('登入沒有完成，請再試一次', 'info'); } finally { joining = false; tell(); }
  }
  async function logout() { await sync(); try { await B.logout(); } catch (e) { console.error(e); } st.user = null; st.phase = 'off'; clearTimeout(timer); tell(); }
  async function sync(hello) {
    clearTimeout(timer); timer = 0; if (!st.user || !B) return; st.phase = 'busy'; st.msg = ''; tell(); const uid = st.user.uid;
    try {
      const r = await cloud.sync(uid); if (!st.user) return; if (r === 'other') { st.user = null; st.phase = 'off'; return tell(); }
      st.phase = 'ok'; st.at = Date.now(); retry = 0; if (r === 'later') later(30000); if (hello) toast(`${st.user.name}，紀錄已經同步`, 'check', 3000); if (r === 'new' || hello) redraw();
    } catch (e) {
      if (!st.user) return; console.warn('[cloud]', e?.code || e); st.phase = navigator.onLine === false ? 'offline' : 'error';
      st.msg = /resource-exhausted/.test(e?.code) ? '今天的免費額度用完了，明天會自動補上' : ''; later(Math.min(600000, 15000 * 2 ** retry++)); if (hello) toast('已登入，但同步還沒成功，會自動再試', 'info', 3500);
    }
    tell();
  }
  function later(ms = 15000) { if (!st.user || (timer && due <= Date.now() + ms)) return; clearTimeout(timer); due = Date.now() + ms; timer = setTimeout(() => sync(), ms); }   // 已經排好更早的就不往後延
  addEventListener('online', () => sync()); document.addEventListener('visibilitychange', () => { if (!st.user) return; if (document.hidden || Date.now() - st.at > 60000) sync(); });
  if (cloud.read().uid) setTimeout(() => prepare().catch(() => { st.phase = 'offline'; tell(); addEventListener('online', () => prepare().catch(() => {}), { once: true }); }), 1500);
  return { st, login, logout, sync, later, prepare, on(f) { subs.add(f); return () => subs.delete(f); }, linked: () => cloud.read().uid ? cloud.read() : null, erased() { cloud.markReset(); if (st.user) sync(); } };
}
