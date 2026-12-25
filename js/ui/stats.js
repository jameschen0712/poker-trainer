// 管理頁（stats.html）。讀取權限由 Firestore 規則把關，不是靠這個網址沒人知道
import { summarize } from '../report.js';
import { dayOf } from '../usage.js';
const out = document.getElementById('out'), esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const pct = x => x.base ? `${Math.round(x.n / x.base * 100)}%` : '還沒有', of = x => x.base ? `${x.base} 人中有 ${x.n} 人` : '時間還不夠', box = (b, t, s = '') => `<div><small>${t}</small><b>${b}</b><small>${s}</small></div>`;
const W = { again: { yes: '會再玩', maybe: '不一定再玩', no: '不會再玩' }, pay: { yes: '願意付', maybe: '付費看情況', no: '不願意付' } }, D = { ios: 'iPhone／iPad', android: 'Android', pc: '電腦' };
export function render(r) {
  const T = r.total, v = (k, o) => box(['yes', 'maybe', 'no'].map(x => o[x]).join('／'), k, k.startsWith('付') ? '願意／看情況／不願意' : '會／不一定／不會');
  return `<div class="k">${box(r.people, '玩過的裝置', `${r.played} 台打過牌`)}${box(pct(r.next), '隔天回來', of(r.next))}${box(pct(r.week), '一週後還回來', of(r.week))}${v('之後想再玩', r.again)}${v('付 150 元', r.pay)}</div>
  <p class="dim">以裝置計算，同一人用手機和電腦會算兩個。iPhone 太久沒開可能換新代號，回來的人會少算。</p>
  <h2>都在玩什麼</h2><div class="k">${[['hand', '手牌'], ['match', '生涯場次'], ['boss', '魔王單挑'], ['drill', '打開特訓場'], ['review', '看檢討'], ['replay', '重打'], ['tutorial', '教學'], ['min', '總分鐘']].map(([k, t]) => box(T[k], t)).join('')}</div>
  <h2>每天</h2>${r.days.length ? `<table><tr><th>日期</th><th>人數</th><th>新來的</th><th>手牌</th><th>分鐘</th></tr>${r.days.map(d => `<tr><td>${esc(d.day)}</td><td>${d.people}</td><td>${d.fresh}</td><td>${d.hand}</td><td>${d.min}</td></tr>`).join('')}</table>` : '<p>還沒有資料。</p>'}
  <h2>意見（${r.feedback.length}）</h2>${r.feedback.map(f => `<article><small>${esc(f.day)}・${W.again[f.again] || ''}・${W.pay[f.pay] || ''}・打過 ${+f.hands || 0} 手・${D[f.device] || ''}</small>${esc(f.text) || '（沒有留言）'}</article>`).join('') || '<p>還沒有人留言。</p>'}`;
}
async function main() {
  const B = await import('../cloud-backend.js');
  const login = () => { out.innerHTML = '<p>用管理者的 Google 帳號登入，才看得到數字。</p><button>登入</button>'; out.querySelector('button').onclick = () => B.login().catch(e => { console.warn(e); if (!/popup-closed|cancelled/.test(e?.code || '')) out.insertAdjacentHTML('beforeend', '<p>登入沒有成功，請再試一次。</p>'); }); };
  B.onUser(async u => {
    if (!u) return login(); out.innerHTML = '<p>讀取中…</p>';
    try { const [s, f] = await Promise.all([B.listAll('stats'), B.listAll('feedback')]); out.innerHTML = render(summarize(s, f, dayOf())); }
    catch (e) { console.warn(e); const no = /permission-denied/.test(e?.code || ''); out.innerHTML = `<p>${no ? '這個帳號不能看統計。' : '讀取沒有成功，請檢查網路後重新整理。'}</p>${no ? '<button>換帳號</button>' : ''}`; if (no) out.querySelector('button').onclick = async () => { await B.logout(); }; }
  });
}
main().catch(e => { console.error(e); out.innerHTML = '<p>載入沒有完成，請重新整理。</p>'; });
