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
