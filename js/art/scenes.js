// 《河牌夜》場景美術入口
//   scene(venueId)  900x1600 牌局背景（橫向視窗會自動上移到精華段）
//   thumb(venueId)  400x220 關卡縮圖        titleArt() 標題畫面 900x1600
//   logo()          手工字標 760x350         tableSkin(skinId) 直式牌桌 600x820，可拉伸
// 建議 CSS（只動 opacity / transform）：
//   @keyframes flick{0%,100%{opacity:1}46%{opacity:.96}48%{opacity:.7}50%{opacity:1}72%{opacity:.88}}
//   @keyframes breathe{50%{opacity:.72}}
//   @keyframes drift{50%{transform:translateX(26px)}}
//   .lamp{animation:flick 5s infinite} .neon{animation:breathe 4s ease-in-out infinite}
//   .drift{animation:drift 24s ease-in-out infinite}
//   .lamp:nth-of-type(2n){animation-delay:-2.3s} .neon:nth-of-type(2n){animation-delay:-1.7s}
//   @media(prefers-reduced-motion:reduce){.lamp,.neon,.drift{animation:none}}
import { kit } from './scenes-kit.js';
import { alley } from './scenes-alley.js';
import { rooftop } from './scenes-rooftop.js';
import { harbor } from './scenes-harbor.js';
import { theater } from './scenes-theater.js';
import { cloud } from './scenes-cloud.js';
import { title, logoArt } from './scenes-title.js';
import { table, TABLES } from './scenes-tables.js';
const DRAW = { alley, rooftop, harbor, theater, cloud };
const FULL = '0 0 900 1600', FIT = 'xMidYMid slice';
export const TABLE_IDS = Object.keys(TABLES);
export function scene(id) { const k = kit(41); return k.wrap((DRAW[id] || alley)(k), FULL, FIT, id === 'theater' ? [190, 380, 512] : [150, 330, 435]); }
export function thumb(id) { const k = kit(41), b = k.g((DRAW[id] || alley)(k, 1), `transform="translate(0 ${id === 'theater' ? -3 : -60}) scale(.4444)"`); return k.wrap(b, '0 0 400 220', FIT); }
export function titleArt() { const k = kit(23); return k.wrap(title(k), FULL, FIT, [-30, -50, -75]); }
export function logo() { const k = kit(5); return k.wrap(logoArt(k), '0 0 760 350', 'xMidYMid meet').replace('aria-hidden="true"', 'role="img" aria-label="河牌夜"'); }
export function tableSkin(id) { const k = kit(17); return k.wrap(table(k, id), '0 0 600 820', 'none'); }

// ---------- 畫面用的背景：SVG 轉成圖片，不進 DOM ----------
// 內嵌的大型 SVG 只要裡面有動畫或樣式變動，手機每一格都要重畫整張（Safari 尤其嚴重），還會多出上千個節點。
// backdrop('scene'|'thumb'|'title', id) → <img>；同一張只產生一次，存在記憶體裡（離線也能用）
const MAKE = { scene, thumb, title: titleArt }, urls = new Map();
const blob = (key, make) => { if (!urls.has(key)) urls.set(key, URL.createObjectURL(new Blob([make()], { type: 'image/svg+xml' }))); return urls.get(key); };
export const backdrop = (kind, id = '') => `<img class="sc" src="${blob(kind + id, () => MAKE[kind](id))}" alt="" draggable="false" decoding="sync">`;
// 只留燈光（.neon .lamp）的同一張圖，疊在背景上，偶爾亮一下。只動這一層的 opacity，不會重畫。
function lights(kind, id) {
  const doc = new DOMParser().parseFromString(MAKE[kind](id), 'image/svg+xml'), body = doc.documentElement.lastElementChild;
  const trim = n => { let any = false; for (const c of [...n.children]) { if (/\b(neon|lamp)\b/.test(c.getAttribute('class') || '') || trim(c)) any = true; else c.remove(); } return any; };
  trim(body); return new XMLSerializer().serializeToString(doc);
}
export function glimmer(host, kind, id = '', ok = () => true) {
  let on = true, im = null, timer = setTimeout(start, 1500);
  function start() {
    if (!on || !ok()) return;
    try { im = new Image(); im.className = 'sc lights'; im.alt = ''; im.src = blob('lights' + kind + id, () => lights(kind, id)); host.append(im); beat(); } catch (e) { console.error(e); }
  }
  function beat() {
    timer = setTimeout(() => {
      if (!on) return;
      if (!document.hidden && ok() && !host.closest('[inert]')) im.animate({ opacity: [0, .55, .1, .45, 0] }, { duration: 420 });
      beat();
    }, 2500 + Math.random() * 4500);
  }
  return () => { on = false; clearTimeout(timer); im?.remove(); };
}
