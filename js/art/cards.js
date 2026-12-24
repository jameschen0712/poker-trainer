// 《河牌夜》牌面、牌背、籌碼、圖示、徽章。全部輸出 SVG 字串；不使用任何 id，可在同頁無限重複。
const L = '#1a1420', CREAM = '#fff6e2';
const p = (d, f, x = '') => `<path d="${d}"${f ? ` fill="${f}"` : ''}${x ? ' ' + x : ''}/>`;
const flat = (d, f, o) => p(d, f, 'stroke="none"' + (o ? ` opacity="${o}"` : ''));
const ln = (d, c, w, x = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"${x ? ' ' + x : ''}/>`;
const sh = d => flat(d, '#2a0f3a', '.3');
const lit = (d, o = '.35') => flat(d, '#fff', o);
const g = (t, s, x = '') => `<g transform="${t}"${x ? ' ' + x : ''}>${s}</g>`;
// 圓角裁切用 CSS，不需要 clipPath 的 id
const CLIP = 'clip-path:inset(.95% 1.35% round 12.2%/8.7%)';
const svg = (vb, body, label, cls, css) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" class="${cls}"${css ? ` style="${css}"` : ''}${label ? ` role="img" aria-label="${label}"` : ' aria-hidden="true"'}>${body}</svg>`;
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const memo = f => { const m = new Map(); return (...a) => { const k = a.join('|'); if (!m.has(k)) m.set(k, f(...a)); return m.get(k); }; };

/* ---------- 花色與數字字形（路徑） ---------- */
// 花色以原點為中心，約 ±46
const SUIT = [
  'M0-47C12-27 45-9 45 15C45 37 18 40 7 25C8 36 12 42 19 46H-19C-12 42-8 36-7 25C-18 40-45 37-45 15C-45-9-12-27 0-47Z',
  'M0 45C-20 24-46 8-46-15C-46-42-10-48 0-21C10-48 46-42 46-15C46 8 20 24 0 45Z',
  'M0-48Q15-20 39 0Q15 20 0 48Q-15 20-39 0Q-15-20 0-48Z',
  'M-7 18A22 22 0 1 1-19-12A22 22 0 1 1 19-12A22 22 0 1 1 7 18C8 34 12 42 19 46H-19C-12 42-8 34-7 18Z'
];
// 花色高光（左上）
const GLINT = ['M-34 14C-32 0-18-9-9-20', 'M-35-12C-36-24-26-30-18-27', 'M-24-2Q-10-14-4-26', 'M-13-27C-12-33-7-37-1-37'];
const SUITC = ['#1e1a2e', '#df2840', '#1c6fdd', '#118a55'];
const SUITN = ['黑桃', '紅心', '方塊', '梅花'];
// 粗圓筆畫字形，寬 40 高 56（10 為寬字）
const GLYPH = {
  0: 'M20 1C-3 1-3 55 20 55S43 1 20 1Z',
  1: 'M9 11L22 1V55',
  2: 'M3 15C3-4 37-4 37 15C37 28 10 38 3 55H38',
  3: 'M4 1H35L18 22C45 20 44 55 18 55C10 55 4 51 2 45',
  4: 'M29 55V1L2 39H39',
  5: 'M35 1H8L5 26C16 17 38 20 38 37C38 58 10 60 2 47',
  6: 'M30 1C12 10 3 25 3 37A17 17 0 1 0 37 37A17 17 0 1 0 3 37',
  7: 'M2 1H37C25 18 17 35 15 55',
  8: 'M20 1C1 1 1 25 20 25S39 1 20 1ZM20 25C-4 25-4 55 20 55S44 25 20 25Z',
  9: 'M10 55C28 46 37 31 37 19A17 17 0 1 0 3 19A17 17 0 1 0 37 19',
  T: 'M0 10L9 1V55M37 1C18 1 18 55 37 55S56 1 37 1Z',
  J: 'M17 1H33V37C33 60 4 60 3 40',
  Q: 'M20 1C-4 1-4 55 20 55S44 1 20 1ZM24 39L38 57',
  K: 'M4 1V55M36 1L5 33M15 23L37 55',
  A: 'M1 55L20 1L39 55M8 38H32'
};
const RK = '23456789TJQKA';
const rkName = r => r === 8 ? '10' : RK[r];

/* ---------- 小牌 ---------- */
function small(r, s) {
  const c = SUITC[s];
  return p('M17 3H83Q97 3 97 17V123Q97 137 83 137H17Q3 137 3 123V17Q3 3 17 3Z', CREAM, `stroke="${L}" stroke-width="5"`)
    + flat('M94 92V123Q94 134 83 134H17Q8 134 6 126Q70 128 94 92Z', '#f1dcb6')
    + g(r === 8 ? 'translate(14 14)' : 'translate(16 14)scale(1.05 1)', ln(GLYPH[RK[r]], c, 11.5, 'stroke-linecap="round" stroke-linejoin="round"'))
    + g('translate(65 103)scale(.57)', p(SUIT[s], c));
}

/* ---------- 大牌 ---------- */
// 大牌以 200x280 作畫
const PAL = [
  { m: '#6a58cf', d: '#241d4b', b: '#352b6b', l: '#c9baff', a: '#ffb84d', h: '#ffb84d', h2: '#ffcf7d' },
  { m: '#e03a4c', d: '#54122f', b: '#74193a', l: '#ffc0a8', a: '#ffd27a', h: '#ff8a5c', h2: '#ffae7e' },
  { m: '#2f86e8', d: '#0f2a57', b: '#163c78', l: '#a8e2ff', a: '#ffb84d', h: '#35c9b8', h2: '#7fe3d2' },
  { m: '#1fa06b', d: '#0b3a38', b: '#125049', l: '#b4f0b0', a: '#ffd166', h: '#f4d35e', h2: '#fae596' }
];
const SK = '#f6bd90', SK2 = '#fff', HAIR = '#2b2038';
const index = (r, s) => {
  const c = SUITC[s];
  return g(r === 8 ? 'translate(23 27)scale(.72 .78)' : 'translate(25 27)scale(.78)', ln(GLYPH[RK[r]], c, 11.5, 'stroke-linecap="round" stroke-linejoin="round"'))
    + g('translate(40 94)scale(.36)', p(SUIT[s], c));
};
const pip = (s, x, y, k, flip) => g(`translate(${x} ${y})scale(${flip ? -k : k})`, p(SUIT[s], SUITC[s]) + ln(GLINT[s], '#fff', 6, 'stroke-linecap="round" opacity=".45"'));
const CARD = 'M28 5H172Q195 5 195 28V252Q195 275 172 275H28Q5 275 5 252V28Q5 5 28 5Z';
const PIPS = (() => {
  const l = 93, c = 126, r = 159, t = 48, b = 232, m = 140;
  const four = [[l, t], [r, t], [l, b], [r, b]], six = [...four, [l, m], [r, m]];
  const eight = [...four, [l, 109], [r, 109], [l, 171], [r, 171]];
  return [[[c, t], [c, b]], [[c, t], [c, m], [c, b]], four, [...four, [c, m]], six, [...six, [c, 93]], [...six, [c, 93], [c, 187]], [...eight, [c, m]], [...eight, [c, 77], [c, 203]]];
})();
const paper = () => p(CARD, CREAM, `stroke="${L}" stroke-width="6"`) + flat('M192 170V252Q192 272 172 272H28Q9 272 8 252Q150 262 192 170Z', '#f3e0bd');

function number(r, s) {
  const k = r < 2 ? .56 : r < 7 ? .45 : .4;
  return paper() + PIPS[r].map(([x, y]) => pip(s, x, y, k, y > 140)).join('') + index(r, s);
}

// 人頭牌：窗格底＋霓虹光盤＋燈串，角色超出光盤；牌框最後蓋上，不需裁切
const FRAME = CARD + 'M84 17H171Q183 17 183 29V251Q183 263 171 263H29Q17 263 17 251V119H58Q72 119 72 105V29Q72 17 84 17Z';
const backdrop = (q, s) => flat('M10 10H190V270H10Z', q.d)
  + flat('M10 270L62 120H100L78 270ZM190 30L140 90L190 74ZM190 150L150 160L190 210Z', q.b)
  + flat('M44 126a78 78 0 1 1 156 0a78 78 0 1 1-156 0', q.h) + flat('M51 126a71 71 0 0 1 128-42A80 80 0 0 0 58 157Q51 142 51 126Z', q.h2)
  + ln('M66 26Q128 62 190 22', L, 3) + range(4, i => { const x = 86 + i * 27, y = [38, 45, 43, 32][i]; return p(`M${x} ${y}c-9 11-5 17 0 17s9-6 0-17Z`, i % 2 ? '#fff3c9' : q.a, 'stroke-width="3"'); });
const orb = (x, y, w, h) => `M${x - w} ${y}a${w} ${h} 0 1 1 ${2 * w} 0a${w} ${h} 0 1 1-${2 * w} 0`;
const eyes = (x, X, y, w, h) => { const two = (dx, dy, a, b) => orb(x + dx, y + dy, a, b) + orb(X + dx, y + dy, a, b); return flat(two(0, 0, w, h), '#fff') + flat(two(1, 1, w - 2, h - 1.5), L) + flat(two(.5, -3, 2.5, 2.5), '#fff'); };
const hand = (x, y, t = '') => g(`translate(${x} ${y})${t}`, p('M-13-9C-11-16 9-17 13-9C17-2 15 12 7 14C-3 17-14 13-15 4Z', SK) + ln('M-14-1L-3 0M-14 6L-4 6', L, 2.5));

/* J：騎車少年 */
function jack(q, s) {
  const prop = [
    // ♠ 吉他琴頸
    g('translate(-12 4)rotate(20 160 90)', p('M152 40H168V190H152Z', '#8a4f2f') + p('M148 16H172L168 44H152Z', '#c98242') + ln('M144 24H150M170 24H176M144 35H150M170 35H176', L, 4) + ln('M157 46V180M163 46V180', '#ffe2a8', 1.5)),
    // ♥ 珍奶
    '',
    // ♦ 外送箱
    p('M130 92L180 86V200H134Z', '#1a4f9c') + p('M126 84L180 78V102L128 108Z', q.a) + flat('M160 122l12-2v28l-12 2Z', q.l),
    // ♣ 青蔥
    g('translate(-9 0)rotate(12 160 120)', p('M150 190V96L138 40L156 78L160 28L168 78L184 44L172 98V190Z', '#38b26c') + flat('M152 190V132H170V190Z', '#f3f7dc') + ln('M161 90V188', L, 2.5))
  ][s];
  const helmet = p('M69 110C60 54 84 34 113 34C144 34 166 56 157 110L146 112C147 94 141 84 132 82H94C85 85 80 96 81 112Z', q.m)
    + sh('M130 37C152 44 163 66 156 109L147 111C148 92 141 84 133 82C146 68 143 50 130 37Z')
    + lit('M80 66C84 52 92 45 102 42L104 49C94 53 90 60 87 70Z', '.5')
    + p('M75 74Q113 58 153 74L150 88Q113 74 77 88Z', L) + p('M82 66Q96 58 110 63Q111 82 100 85Q86 86 82 66Z', q.l) + p('M144 66Q130 58 116 63Q115 82 126 85Q140 86 144 66Z', q.l)
    + lit('M88 68L96 64L93 80Q89 78 88 68ZM122 65L130 65L126 81Q121 78 122 65Z', '.7');
  return prop
    // 外套
    + p('M22 276C24 222 44 190 88 176L112 190L138 176C176 188 192 222 194 276Z', q.m) + sh('M138 176C176 188 192 222 194 276H150C164 240 156 206 130 186Z')
    + p('M94 172L112 196L132 172L128 156H98Z', '#e39d72') + p('M88 174L98 166L113 192L104 206ZM138 174L128 166L113 192L122 206Z', q.d)
    + ln('M113 200V240', L, 3.5) + ln('M50 200Q44 222 46 240M172 200Q180 222 178 240', q.a, 5)
    // 臉
    + p('M80 100C77 138 92 160 113 161C134 160 149 138 146 100Q113 74 80 100Z', SK) + sh('M146 100C149 138 134 160 113 161C128 148 135 128 130 92Z')
    + p('M84 92Q100 78 134 84Q144 92 143 102Q134 94 124 102Q120 92 112 92Q106 104 96 104Q99 96 94 94Q88 100 84 108Z', ['#2b2038', '#7a3324', '#2b2038', '#4a2c1e'][s], 'stroke-width="3"')
    + eyes(98, 128, 118, 7, 9) + ln('M88 107Q97 101 106 107M120 107Q129 101 138 106', L, 4.5) + ln('M112 122Q109 131 114 132', '#a85a3c', 3)
    + p(s === 1 ? 'M104 141Q113 147 124 141Q120 151 112 150Q106 149 104 141Z' : 'M101 138Q115 146 130 136Q127 153 114 153Q104 152 101 138Z', '#fff', 'stroke-width="3"')
    + flat(orb(89, 132, 5, 3.5) + orb(137, 132, 5, 3.5), '#ee7f62', '.7')
    + helmet + ln('M80 108L96 154M147 108L132 154', L, 4)
    // 機車
    + ln('M44 216L34 178M182 216L188 178', L, 5) + p('M20 172a16 12 0 1 1 32 0a16 12 0 1 1-32 0M174 172a16 12 0 1 1 32 0a16 12 0 1 1-32 0', '#cfe9ee')
    + p('M58 276L64 236Q112 214 162 236L168 276Z', q.a) + flat('M132 226Q150 228 160 237L166 274H142Z', '#c9682f', '.55')
    + ln('M36 220Q112 236 190 220', L, 13) + ln('M40 219Q112 234 186 219', '#8d8aa3', 5)
    + p('M89 244a24 24 0 1 1 48 0a24 24 0 1 1-48 0', '#fff3c9') + flat('M96 244a17 17 0 0 1 22-16A20 20 0 0 0 98 252Z', '#fff')
    + ln('M66 252l10-3M66 262l10-2M160 252l-10-3M160 262l-10-2', L, 3.5)
    + hand(54, 220) + g('translate(172 220)scale(-1 1)', hand(0, 0))
    + (s === 1 ? g('translate(-10 0)', p('M142 178L176 174L172 224H148Z', '#d9945a') + flat('M143 186L175 183L172 221H149Z', '#b86a3a') + p('M139 170L179 166L178 177L141 181Z', '#fff') + ln('M162 168L168 142', q.m, 6) + flat('M151 206a4 4 0 1 1 8 0a4 4 0 1 1-8 0M161 210a4 4 0 1 1 8 0a4 4 0 1 1-8 0M157 197a4 4 0 1 1 8 0a4 4 0 1 1-8 0', L)) : '');
}

/* Q：霓虹旗袍老闆娘 */
function queen(q, s) {
  const hair2 = '#5b4a86';
  const prop = [
    // ♠ 摺扇
    g('translate(58 218)rotate(-14)', p('M0 12L-44-36Q0-84 46-36Z', q.m) + flat('M0 12L-34-26Q0-60 36-26Z', '#2f2560') + ln('M0 12L-28-51M0 12L-10-59M0 12L12-59M0 12L30-50', q.a, 3) + ln('M-41-38Q0-78 43-38', q.l, 4)),
    // ♥ 燈籠
    ln('M52 134V160', L, 4) + p('M52 160C24 160 20 176 20 188S26 214 52 214S86 200 86 188S80 160 52 160Z', '#ff4f5e') + flat('M52 162C40 166 38 178 38 188S42 208 52 212C62 208 66 198 66 188S64 166 52 162Z', '#ffb84d') + ln('M42 162C32 176 32 200 42 213M64 162C74 176 74 200 64 213', L, 2.5) + p('M40 154H66V162H40ZM40 211H66V219H40Z', q.a) + ln('M53 220V244M46 220V238M60 220V238', q.a, 3),
    // ♦ 算盤
    g('translate(54 196)rotate(-12)', p('M-34-30H34V30H-34Z', '#a8683a') + flat('M-26-22H26V22H-26Z', '#fff3dc') + ln('M-16-22V22M0-22V22M16-22V22', L, 2.5) + ln('M-26-8H26', '#a8683a', 5) + ln('M-22-15H-10M-6-15H6M10-15H22M-22 4H-10M-22 13H-10M-6 13H6M10 0H22M10 9H22', q.m, 7, 'stroke-linecap="round"')),
    // ♣ 熱茶
    p('M28 190H82Q82 226 55 226Q28 226 28 190Z', '#fff3dc') + flat('M62 192H80Q80 224 56 224Q70 212 62 192Z', '#d8c3a0') + ln('M31 202Q55 212 79 202', q.m, 5) + p('M28 190a27 7 0 1 1 54 0a27 7 0 1 1-54 0', '#c98a3a') + ln('M46 178Q38 166 47 156T46 134M64 178Q56 166 65 156T64 138', '#fff', 4.5, 'opacity=".8"')
  ][s];
  return p('M66 122C52 66 78 46 114 46C152 46 176 70 164 126C162 148 156 162 146 170H86C74 160 68 146 66 122Z', HAIR)
    // 髮髻
    + p('M88 56C84 28 106 18 120 24C142 20 150 44 138 58Z', HAIR) + ln('M100 48Q112 30 130 34M108 52Q120 42 134 46', hair2, 4)
    // 身體
    + p('M46 276C48 226 60 200 100 184H134C172 198 184 228 186 276Z', q.m) + sh('M134 184C172 198 184 228 186 276H154C160 234 152 206 126 186Z')
    + p('M100 146H132V186Q116 202 100 186Z', '#e8a47a') + p('M96 174Q116 188 136 174L140 194Q116 208 92 194Z', q.m) + ln('M96 176Q116 190 136 176', q.a, 3.5)
    + ln('M118 201C126 222 146 226 164 222', L, 9) + ln('M118 201C126 222 146 226 164 222', q.a, 4) + flat('M112 206a5 5 0 1 1 10 0a5 5 0 1 1-10 0M132 223a5 5 0 1 1 10 0a5 5 0 1 1-10 0', q.a)
    + ln('M66 232Q60 250 60 272M170 232Q176 250 176 272', L, 3)
    + g('translate(122 254)scale(.3)', p(SUIT[s], q.a))
    // 臉
    + p('M84 96C80 132 92 158 115 163C138 158 150 132 146 96Q115 72 84 96Z', SK) + sh('M146 96C150 132 138 158 115 163C132 146 138 122 132 88Z')
    + p('M82 116C76 82 92 66 116 66C142 66 156 84 149 116C146 100 136 88 112 80C106 94 92 98 82 116Z', HAIR) + ln('M92 80Q100 72 112 71M124 72Q138 76 143 88', hair2, 4)
    // 五官
    + flat('M90 116Q98 106 109 115Q100 122 90 116ZM123 115Q134 106 142 116Q132 122 123 115Z', '#fff') + flat('M95 114a5 5.5 0 1 1 10 0a5 5.5 0 1 1-10 0M127 114a5 5.5 0 1 1 10 0a5 5.5 0 1 1-10 0', L)
    + ln('M85 111Q98 103 110 114M122 114Q134 103 147 111', L, 4.5) + ln('M89 101Q98 94 108 99M125 99Q135 94 143 101', L, 3) + flat('M88 107Q98 101 109 111Q98 105 88 110ZM145 107Q134 101 123 111Q134 105 145 110Z', q.m, '.75')
    + ln('M115 122Q112 131 117 132', '#a85a3c', 2.8) + p('M104 143Q110 137 115 140Q121 137 128 143Q122 152 115 152Q108 151 104 143Z', '#d5243f', 'stroke-width="2.5"') + ln('M107 143Q116 146 125 143', L, 2)
    + flat('M128 134a2 2 0 1 1 4 0a2 2 0 1 1-4 0', L) + flat(orb(93, 129, 6, 3.5) + orb(139, 129, 5, 3.5), '#ee7f62', '.6')
    // 耳環與髮簪
    + ln('M82 122V130M149 122V130', L, 3) + p('M76 136a6 8 0 1 1 12 0a6 8 0 1 1-12 0M143 136a6 8 0 1 1 12 0a6 8 0 1 1-12 0', q.l, 'stroke-width="3"')
    + ln('M92 30L152 58', L, 8) + ln('M93 30L151 57', q.a, 3.5) + g('translate(150 64)', p('M-6-6C-15-21 15-21 6-6C21-14 26 11 8 6C17 21-3 26 0 10C-3 26-17 21-8 6C-26 11-21-14-6-6Z', q.l, 'stroke-width="3"') + flat('M-4 0a4 4 0 1 1 8 0a4 4 0 1 1-8 0', q.a))
    + prop
    + (s === 1 ? hand(54, 142) : s === 3 ? hand(82, 212) : s === 2 ? hand(80, 216) : hand(58, 224));
}

/* K：戴冠的廚師頭子 */
function king(q, s) {
  const beard = ['#3a2d4d', '#7d2f22', '#e9e2dc', '#5a3a24'][s], bl = ['#5f4f80', '#ad4c34', '#fff', '#80583a'][s];
  const prop = [
    // ♠ 菜刀
    g('translate(48 200)rotate(-10)', p('M-7-14H7V44H-7Z', '#8a4f2f') + p('M-24-70H22Q26-70 26-64V-14H-24Q-30-40-24-70Z', '#cdd6e4') + flat('M-24-68H-14V-16H-23Q-28-40-24-68Z', '#fff') + p('M12-60a4 4 0 1 1 8 0a4 4 0 1 1-8 0', q.d, 'stroke-width="3"')),
    // ♥ 著火的炒鍋
    p('M50 178C24 176 18 154 32 134C34 146 40 146 42 140C38 122 52 116 54 100C68 112 66 126 72 134C76 130 76 124 74 120C90 142 80 176 50 178Z', '#ff6a3d') + flat('M52 176C36 174 34 160 42 150C46 156 50 152 52 142C64 152 72 174 52 176Z', '#ffd45e') + p('M16 174H88Q84 206 52 206Q22 206 16 174Z', '#4b4560') + lit('M24 182Q30 198 46 201Q32 192 31 182Z', '.3') + p('M84 186L108 206L102 216L78 198Z', '#8a4f2f'),
    // ♦ 大湯勺
    g('translate(50 200)rotate(-12)', ln('M0 36V-46', L, 13) + ln('M0 34V-46', '#cdd6e4', 5) + p('M-26-68H26Q24-38 0-38Q-24-38-26-68Z', '#cdd6e4') + p('M-26-68a26 8 0 1 1 52 0a26 8 0 1 1-52 0', '#f08a3c') + lit('M-20-58Q-16-46-6-43Q-12-50-13-58Z', '.8')),
    // ♣ 烤串
    g('translate(48 200)rotate(-14)', ln('M-12 34V-78M10 34V-78', '#e9c98f', 5) + p('M-22-70H-2V-54H-22ZM0-70H20V-54H0ZM-22-34H-2V-18H-22ZM0-34H20V-18H0Z', '#b5562f') + p('M-23-54H-1V-44H-23ZM-1-54H21V-44H-1Z', '#ffd166') + p('M-22-44H-2V-34H-22ZM0-44H20V-34H0Z', '#49b86c'))
  ][s];
  return p('M14 268C16 218 44 190 86 178H144C172 188 182 206 182 268Z', '#fff3dc') + flat('M150 182C172 190 181 212 181 268H146C160 240 160 206 150 182Z', '#cbb39c')
    + ln('M96 206V270M142 206V270', L, 3) + flat('M100 216a5 5 0 1 1 10 0a5 5 0 1 1-10 0M128 216a5 5 0 1 1 10 0a5 5 0 1 1-10 0M100 240a5 5 0 1 1 10 0a5 5 0 1 1-10 0M128 240a5 5 0 1 1 10 0a5 5 0 1 1-10 0', q.m)
    + p('M80 172Q116 198 152 172L156 192Q118 218 78 192Z', q.m) + p('M112 196L100 222L117 214L134 224L124 196Z', q.m)
    // 臉與耳
    + p('M70 112C60 104 58 128 72 134ZM162 112C172 104 174 128 160 134Z', SK) + p('M72 92C68 140 88 170 116 170C146 170 164 140 160 92Z', SK) + sh('M160 92C164 140 146 170 122 168C140 146 146 120 142 92Z')
    // 鬍子
    + p('M70 118C76 128 84 134 92 132Q104 126 116 132Q130 126 140 132C150 134 156 128 162 118C166 156 146 186 117 190C86 186 66 156 70 118Z', beard) + ln('M84 148Q90 164 100 172M148 148Q142 164 132 172M116 166V178', bl, 4.5)
    + p('M102 146Q117 154 132 146Q128 160 117 160Q106 159 102 146Z', '#fff', 'stroke-width="3"') + p('M116 134C104 128 88 132 82 146C96 150 110 148 116 140C122 148 138 150 152 146C146 132 128 128 116 134Z', beard) + ln('M92 142Q102 138 110 139M124 139Q132 138 142 142', bl, 3.5)
    // 五官
    + eyes(99, 133, 114, 6, 7) + p('M108 124Q116 114 124 124Q126 132 116 132T108 124Z', '#eba277', 'stroke-width="3"')
    + ln('M84 103Q96 95 109 106M123 106Q136 95 148 103', beard === '#e9e2dc' ? '#8d8496' : beard, 8) + (s === 0 ? ln('M140 108L148 128', '#b2543c', 3.5) : '')
    // 頭巾與皇冠
    + p('M66 98C64 76 76 62 116 62C156 62 168 76 166 98Q116 78 66 98Z', q.m) + sh('M144 66C160 72 168 80 166 98Q156 92 146 90Q150 78 144 66Z') + flat('M82 80a4 4 0 1 1 8 0a4 4 0 1 1-8 0M100 74a4 4 0 1 1 8 0a4 4 0 1 1-8 0M122 74a4 4 0 1 1 8 0a4 4 0 1 1-8 0M142 80a4 4 0 1 1 8 0a4 4 0 1 1-8 0', '#fff')
    + p('M78 70L72 28L94 46L116 18L138 46L160 28L154 70Q116 56 78 70Z', '#ffc14a') + flat('M138 48L158 32L152 67Q140 63 130 62Z', '#d9822b') + lit('M78 36L84 64L90 62L86 44Z', '.65')
    + ln('M82 61Q116 48 151 61', '#d9822b', 4) + g('translate(116 46)scale(.2)', p(SUIT[s], q.m, 'stroke-width="12"')) + p('M67 26a5 5 0 1 1 10 0a5 5 0 1 1-10 0M111 16a5 5 0 1 1 10 0a5 5 0 1 1-10 0M155 26a5 5 0 1 1 10 0a5 5 0 1 1-10 0', q.l, 'stroke-width="3"')
    + (s === 1 ? '' : prop) + p('M14 276C14 240 22 222 44 220L76 232L70 276Z', '#fff3dc') + ln('M24 236Q44 230 72 246', q.m, 6)
    + (s === 1 ? prop + hand(104, 212, 'scale(-1 1)') : hand(50, 220));
}
// 合併相鄰同色色塊，縮短輸出
const tidy = s => { let o; do { o = s; s = s.replace(/<path d="([^"]*)" (fill="[^"]*" stroke="none")\/><path d="([^"]*)" \2\/>/g, '<path d="$1$3" $2/>'); } while (o !== s); return s; };
const court = (r, s) => {
  const q = PAL[s];
  return tidy(`<g stroke="${L}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">${backdrop(q, s)}<g transform="${r === 9 ? 'translate(15 27)scale(.9)' : 'translate(9)'}">${[jack, queen, king][r - 9](q, s)}</g></g>`)
    + p(FRAME, CREAM, `fill-rule="evenodd" stroke="${L}" stroke-width="6"`) + index(r, s) + g('translate(165 246)scale(.22)', p(SUIT[s], CREAM, `stroke="${L}" stroke-width="22" paint-order="stroke"`));
};

/* A：大花色＋夜市紋樣 */
function ace(s) {
  const q = PAL[s], c = SUITC[s];
  const rays = range(24, i => { const a = i * Math.PI / 12, k = i % 2 ? 72 : 76, x = Math.cos(a), y = Math.sin(a); return `M${(109 + x * 66).toFixed(0)} ${(156 + y * 66).toFixed(0)}L${(109 + x * k).toFixed(0)} ${(156 + y * k).toFixed(0)}`; });
  const inner = [
    // ♠ 月下屋頂與水塔
    flat('M10-6a11 11 0 1 1-14-14A13 13 0 0 0 10-6Z', '#ffd27a') + flat('M-31 24V12H-22V4H-12V14H-4V8H6V14H12V2H22V12H31V24Q18 32 8 16H-8Q-18 32-31 24Z', '#6a58cf') + flat('M-19 10h4v4h-4ZM15 8h4v4h-4ZM-1 12h4v3h-4ZM-27 17h4v3h-4ZM23 17h4v3h-4Z', '#ffd27a'),
    // ♥ 燈籠
    ln('M0-14V-8M0 18V28', '#ffd27a', 2.5) + flat('M0-8C-17-8-19 0-19 5S-17 18 0 18S19 10 19 5S17-8 0-8Z', '#ffb84d') + flat('M-8-12H8V-7H-8ZM-8 17H8V22H-8Z', '#ffe9b0') + ln('M-6-8Q-13 5-6 18M6-8Q13 5 6 18M0-8V18', c, 2) + ln('M-34-14Q-32 2-20 12M34-14Q32 2 20 12', '#ff9aa0', 2.5),
    // ♦ 浪與魚
    ln('M-22 4q5.5-8 11 0t11 0t11 0t11 0M-14 14q3.5-6 7 0t7 0t7 0t7 0M-6 24q3-5 6 0t6 0', '#a8e2ff', 3) + flat('M-13-10Q0-22 11-10L19-17V-3L11-10Q0 2-13-10Z', '#ffb84d') + flat('M-8-11h3v3h-3Z', L),
    // ♣ 燈泡與葉脈
    ln('M0-34V24M0 0L-22 8M0 0L22 8M0-20L-9-28M0-20L9-28M-13 5L-24-2M13 5L24-2M-13 5L-18 16M13 5L18 16', '#b4f0b0', 2.8) + flat('M-4 0a4 4 0 1 1 8 0a4 4 0 1 1-8 0M-26 8a4 4 0 1 1 8 0a4 4 0 1 1-8 0M18 8a4 4 0 1 1 8 0a4 4 0 1 1-8 0M-4-34a4 4 0 1 1 8 0a4 4 0 1 1-8 0', '#ffd166')
  ][s];
  return paper() + ln(rays, c, 4, 'stroke-linecap="round" opacity=".4"') + flat('M50 156a59 59 0 1 1 118 0a59 59 0 1 1-118 0', q.h2, '.5')
    + g('translate(109 156)scale(1.18)', `<g stroke-linecap="round" stroke-linejoin="round">${p(SUIT[s], c, `stroke="${L}" stroke-width="3.5"`)}${g('scale(.88)', ln(SUIT[s], q.l, 1.6, 'opacity=".7"'))}${inner}</g>`)
    + index(12, s);
}

const face = memo((c, big) => {
  const r = c >> 2, s = c & 3, label = SUITN[s] + ' ' + rkName(r);
  return big ? svg('0 0 200 280', r < 9 ? number(r, s) : r < 12 ? court(r, s) : ace(s), label, 'card-face big', CLIP) : svg('0 0 100 140', small(r, s), label, 'card-face');
});
export const cardFace = (c, { big = false } = {}) => face(c, !!big);

/* ---------- 牌背 ---------- */
export const BACKS = [
  { id: 'wave', name: '海浪', unlockLevel: 1, colors: ['#1f3f7a', '#35c9b8', '#fff3dc'] },
  { id: 'grille', name: '鐵窗花', unlockLevel: 2, colors: ['#1c6b57', '#ffd27a', '#fff3dc'] },
  { id: 'neon', name: '霓虹巷', unlockLevel: 4, colors: ['#1a1636', '#ff4f8b', '#35e0d0'] },
  { id: 'koi', name: '錦鯉', unlockLevel: 5, colors: ['#c8324a', '#fff3dc', '#ffb84d'] },
  { id: 'bamboo', name: '麻將竹', unlockLevel: 8, colors: ['#17855a', '#fff3dc', '#df2840'] },
  { id: 'tile', name: '老花磚', unlockLevel: 10, colors: ['#e8783c', '#2a7f8c', '#fff3dc'] },
  { id: 'lantern', name: '燈籠祭', unlockLevel: 13, colors: ['#7a1a38', '#ff5a4e', '#ffc14a'] },
  { id: 'queen', name: '夜后', unlockLevel: 16, colors: ['#2a1746', '#e8b64c', '#b58cff'] }
];
const twin = s => s + g('rotate(180 50 70)', s);
const lines = (d, c, w) => ln(d, c, w, 'stroke-linecap="round" stroke-linejoin="round"');
const dot = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1-${2 * r} 0Z`;
const medal = (c, rim) => p(dot(50, 70, 25), c, `stroke="${L}" stroke-width="3"`) + ln(dot(50, 70, 21.5), rim, 1.5);
const ART = {
  wave() { // 層疊浪紋＋中央捲浪與月
    const row = r => range(13, y => `M${(y % 2 ? -5 : -15) - r} ${y * 11 + 8}` + range(6, () => `a${r} ${r} 0 0 1 ${2 * r} 0m${20 - 2 * r} 0`)), a = row(10), b = row(6), c = row(2);
    return flat('M0 0H100V140H0Z', '#1f3f7a') + ln(a, '#7fd9e0', 1.8) + ln(b, '#35a9b8', 1.8) + ln(c, '#fff3dc', 1.8) + medal('#12274f', '#ffd27a')
      + flat(dot(58, 60, 7), '#ffd27a') + flat('M29 74Q30 54 46 54Q58 55 57 66Q52 60 47 64Q42 70 52 77Q60 82 71 75Q67 91 50 91.5Q33 91 29 74Z', '#35c9b8') + flat('M31 82Q40 78 48 84T69 82Q63 91.5 50 91.5Q37 91.5 31 82Z', '#1f7fa0')
      + lines('M30 72Q32 55 46 55.5Q56 56 56 64M37 74Q38 64 45 61M44 79Q41 74 42 70', '#fff3dc', 2.2);
  },
  grille() { // 老公寓鐵窗：山形、圓、捲草
    const c = '#ffe2a0';
    return flat('M0 0H100V140H0Z', '#1c6b57') + flat('M8 8H92V132H8Z', '#13493f') + flat('M50 24L78 70L50 116L22 70Z', '#2b8a70') + flat(dot(50, 70, 15), '#ffb84d')
      + lines('M29 8V132M71 8V132M50 8V48M50 92V132M8 70H28M72 70H92', '#0b2e2a', 5) + lines('M29 8V132M71 8V132M50 8V48M50 92V132M8 70H28M72 70H92', c, 2)
      + twin(lines('M50 24L78 70L50 116L22 70ZM50 48C42 40 33 44 35 52S46 54 44 48M50 48C58 40 67 44 65 52S54 54 56 48M29 26C20 14 11 22 15 29S26 30 22 24M71 26C80 14 89 22 85 29S74 30 78 24M29 44C18 38 10 46 15 53S26 52 22 47M71 44C82 38 90 46 85 53S74 52 78 47', c, 2.4))
      + p(dot(50, 70, 17), '', `fill="none" stroke="${c}" stroke-width="2.4"`) + range(8, i => p('M50 70C45 65 46 58 50 56C54 58 55 65 50 70Z', '#fff3dc', `transform="rotate(${i * 45} 50 70)" stroke="#13493f" stroke-width="1"`)) + flat(dot(50, 70, 3.5), '#df2840');
  },
  neon() {
    const tube = (d, c, w = 2.2) => lines(d, c, w * 3.2).replace('fill="none"', 'fill="none" opacity=".28"') + lines(d, c, w) + lines(d, '#fff', w * .35);
    return flat('M0 0H100V140H0Z', '#1a1636') + flat('M8 34H92V37H8ZM8 58H92V60H8ZM8 82H92V84H8ZM8 106H92V108H8ZM30 8H32V34H30ZM66 8H68V34H66ZM18 37H20V58H18ZM80 37H82V58H80ZM30 60H32V82H30ZM66 60H68V82H66ZM18 84H20V106H18ZM80 84H82V106H80ZM30 108H32V132H30ZM66 108H68V132H66Z', '#2a2352')
      + tube('M22 16H78Q84 16 84 22V118Q84 124 78 124H22Q16 124 16 118V22Q16 16 22 16Z', '#ff4f8b')
      + g('translate(50 70)scale(.56)', tube(SUIT[0], '#35e0d0', 4.2)) + tube('M37 75q4.5-6 8.5 0t8.5 0t8.5 0', '#ffd45e', 2)
      + twin(tube('M26 32L36 26H64L74 32', '#ffb84d', 2) + tube('M50 34V37', '#ff4f8b', 2)) + twin(tube('M24 46V94', '#8f6bff', 2));
  },
  koi() {
    const fish = p('M27 74C22 52 36 34 58 36C68 37 73 43 73 48C64 46 54 48 48 56C43 63 41 70 41 80C42 88 47 93 53 95C43 98 36 96 34 91C32 97 27 101 20 101C24 94 28 86 27 74Z', '#fff3dc', `stroke="${L}" stroke-width="2.6"`)
      + flat('M44 38.5C52 36 60 37 64 40C62 47 52 47 46 53C41 49 40 43 44 38.5ZM29 66C35 64 42 66 43 71C41 76 41 80 42 84C36 86 31 82 29 77Z', '#ff6a3d') + p('M36 46C29 40 22 43 19 49C26 48 30 51 32 54ZM50 55C56 58 57 64 54 69C51 64 47 62 45 62Z', '#ffb84d', `stroke="${L}" stroke-width="2.2"`) + flat(dot(65, 43, 1.7), L);
    return flat('M0 0H100V140H0Z', '#c8324a') + twin(lines('M8 22Q18 14 28 22T48 22T68 22T88 22T108 22M-2 30Q8 22 18 30T38 30T58 30T78 30T98 30', '#e8667a', 1.8))
      + flat(dot(50, 70, 39), '#8e1f3a') + ln(dot(50, 70, 35), '#c8324a', 1.5) + g('translate(-1 -1)', fish) + g('rotate(180 50 70)translate(-1 -1)', fish)
      + twin(p('M74 20C66 12 56 18 60 26C66 32 78 30 82 22L73 23Z', '#2f9a6a', `stroke="${L}" stroke-width="2.2"`) + p('M24 16q5-6 8 0q6 4 0 7q-3 7-8 1q-7-3 0-8Z', '#ffc9d0', `stroke="${L}" stroke-width="2"`));
  },
  bamboo() {
    const st = (x, y, c, d) => p(`M${x - 5} ${y - 15}Q${x} ${y - 19} ${x + 5} ${y - 15}L${x + 3.5} ${y}L${x + 5} ${y + 15}Q${x} ${y + 19} ${x - 5} ${y + 15}L${x - 3.5} ${y}Z`, c, `stroke="${L}" stroke-width="2.2"`) + lines(`M${x - 3.5} ${y}H${x + 3.5}`, d, 2.5) + lines(`M${x - 1.5} ${y - 12}V${y - 5}M${x - 1.5} ${y + 5}V${y + 11}`, '#fff', 1.6);
    const G = '#2fb573', D = '#0d5a3e';
    return flat('M0 0H100V140H0Z', '#17855a') + twin(flat('M8 8H40L8 56ZM92 8V30L50 70L8 98V72Z', '#1c9767')) + p('M24 24H76Q82 24 82 30V110Q82 116 76 116H24Q18 116 18 110V30Q18 24 24 24Z', '#0d5a3e') + p('M25 20H75Q82 20 82 27V105Q82 112 75 112H25Q18 112 18 105V27Q18 20 25 20Z', '#fff6e2', `stroke="${L}" stroke-width="2.6"`)
      + st(32, 44, G, D) + st(68, 44, G, D) + st(32, 88, G, D) + st(68, 88, G, D) + st(50, 44, '#e84a55', '#7d1226') + st(50, 88, '#2f86e8', '#123c78') + lines('M26 66H74', '#e2c998', 1.5)
      + p('M50 62L54 66L50 70L46 66Z', '#ffb84d', `stroke="${L}" stroke-width="1.6"`);
  },
  tile() {
    const t = flat('M0 0H28V28H0Z', '#fff3dc') + flat('M0 0H10A10 10 0 0 1 0 10ZM28 0V10A10 10 0 0 1 18 0ZM28 28H18A10 10 0 0 1 28 18ZM0 28V18A10 10 0 0 1 10 28Z', '#2a7f8c') + flat('M0 0H5A5 5 0 0 1 0 5ZM28 0V5A5 5 0 0 1 23 0ZM28 28H23A5 5 0 0 1 28 23ZM0 28V23A5 5 0 0 1 5 28Z', '#ffc14a')
      + flat('M14 14C8 10 9 4 14 1C19 4 20 10 14 14C18 8 24 9 27 14C24 19 18 20 14 14C20 18 19 24 14 27C9 24 8 18 14 14C10 20 4 19 1 14C4 9 10 8 14 14Z', '#e8603c') + ln('M14 14L20 8M14 14L20 20M14 14L8 20M14 14L8 8', '#2f9a6a', 2) + flat(dot(14, 14, 3.2), '#ffc14a') + ln('M0 0H28V28H0Z', '#c9a77a', .8);
    return flat('M0 0H100V140H0Z', '#2a7f8c') + range(2, x => range(3, y => g(`translate(${8 + x * 42} ${7 + y * 42})scale(1.5)`, t)));
  },
  lantern() {
    const lan = (x, y, k, c, h) => g(`translate(${x} ${y})scale(${k})`, ln('M0-40V-14', '#ffc14a', 1.8) + p('M0-14C-17-14-19-5-19 1S-17 16 0 16S19 7 19 1S17-14 0-14Z', c, `stroke="${L}" stroke-width="2.6"`) + flat('M0-13C-8-12-9-4-9 1S-8 14 0 15S9 7 9 1S8-12 0-13Z', h) + ln('M-9-12Q-17 1-9 14M9-12Q17 1 9 14M0-14V16', L, 1.4) + p('M-8-18H8V-13H-8ZM-8 15H8V20H-8Z', '#ffc14a', `stroke="${L}" stroke-width="2"`) + lines('M-4 22V30M0 22V33M4 22V30', '#ffc14a', 1.8));
    return flat('M0 0H100V140H0Z', '#4c1030') + flat(dot(50, 60, 44), '#7a1a38') + flat(dot(50, 60, 32), '#9c2540') + lan(24, 40, .62, '#e8783c', '#ffd27a') + lan(76, 40, .62, '#e8783c', '#ffd27a') + lan(50, 66, 1.15, '#ff4f4e', '#ffb84d')
      + flat('M0 140V112L16 100L32 112V106H44V116L58 104L74 116V108H84L100 118V140Z', '#260a20') + flat('M12 114h5v6h-5ZM20 114h5v6h-5ZM36 114h4v5h-4ZM54 116h8v6h-8ZM78 116h5v6h-5Z', '#ffc14a') + flat(dot(14, 18, 1.2) + dot(40, 14, 1) + dot(62, 20, 1.2) + dot(88, 16, 1) + dot(14, 74, 1.2) + dot(88, 78, 1.2), '#ffd9a0');
  },
  queen() { // 紫金羽屏＋月冠
    const fe = range(9, i => g(`translate(50 78)rotate(${-80 + i * 20})`, p('M0-6C-9-26-9-46 0-54C9-46 9-26 0-6Z', i % 2 ? '#5a34a0' : '#43277e', 'stroke="#e8b64c" stroke-width="1.6"') + flat('M0-34C-5-40-4-47 0-50C4-47 5-40 0-34Z', '#e8b64c') + flat(dot(0, -43.5, 2), '#2a1746') + ln('M0-10V-33', '#b58cff', 1.2)));
    return flat('M0 0H100V140H0Z', '#2a1746') + twin(lines('M12 14H88M12 14V46M88 14V46M18 20H34M66 20H82M18 20V36M82 20V36', '#e8b64c', 1.6) + flat('M50 16L53 21L50 26L47 21Z', '#e8b64c'))
      + g('translate(0 -4)', fe) + lines('M20 96Q50 112 80 96M28 104Q50 116 72 104M38 112Q50 118 62 112', '#e8b64c', 1.8)
      + p(dot(50, 78, 15), '#1a0f30', 'stroke="#e8b64c" stroke-width="2.2"') + flat('M57 70A10 10 0 1 0 60 83A8.5 8.5 0 0 1 57 70Z', '#ffe9b0') + flat('M56 75L57.5 78.5L61 80L57.5 81.5L56 85L54.5 81.5L51 80L54.5 78.5Z', '#b58cff');
  }
};
const RIM = { neon: '#4a3f86', queen: '#e8b64c', lantern: '#ffc98a' };
const backOf = memo(id => svg('0 0 100 140', ART[id]() + p('M14 3H86Q97 3 97 14V126Q97 137 86 137H14Q3 137 3 126V14Q3 3 14 3ZM17 9Q9 9 9 17V123Q9 131 17 131H83Q91 131 91 123V17Q91 9 83 9Z', RIM[id] || CREAM, `fill-rule="evenodd" stroke="${L}" stroke-width="2.5"`)
  + ln('M14 3H86Q97 3 97 14V126Q97 137 86 137H14Q3 137 3 126V14Q3 3 14 3Z', L, 4), '', 'card-back', 'clip-path:inset(1.2% 1.7% round 11.5%/8.2%)'));
export const cardBack = id => backOf(ART[id] ? id : 'wave');

/* ---------- 桌布 ---------- */
export const SKINS = [
  { id: 'classic', name: '經典綠呢', unlockLevel: 1, colors: ['#1c6b57', '#114438', '#ffb84d'] },
  { id: 'alley', name: '巷口紅桌', unlockLevel: 1, boss: 'alley', colors: ['#b8343c', '#6e1a2c', '#ffb84d'] },
  { id: 'rooftop', name: '頂樓夜風', unlockLevel: 1, boss: 'rooftop', colors: ['#33408c', '#1b2252', '#ffd27a'] },
  { id: 'harbor', name: '港邊帆布', unlockLevel: 1, boss: 'harbor', colors: ['#1f7f86', '#0f4650', '#ff8a5c'] },
  { id: 'theater', name: '絨幕酒紅', unlockLevel: 1, boss: 'theater', colors: ['#7d1f3c', '#451026', '#e8b64c'] },
  { id: 'cloud', name: '雲頂紫金', unlockLevel: 1, boss: 'cloud', colors: ['#4a2d82', '#281650', '#e8b64c'] },
  { id: 'jade', name: '翡翠檯', unlockLevel: 3, colors: ['#2fa07a', '#14604c', '#d8f5d0'] },
  { id: 'ink', name: '水墨夜', unlockLevel: 6, colors: ['#2b2e3a', '#14161f', '#fff3dc'] }
];

/* ---------- 籌碼 ---------- */
// [面額(BB), 主色, 暗色, 條紋]
const DENOM = [[.5, '#8f97b8', '#5b6286', '#fff3dc'], [1, '#fff3dc', '#cdb48c', '#2f86e8'], [5, '#e8414f', '#96203a', '#fff3dc'], [20, '#23a589', '#12634f', '#fff3dc'], [100, '#4a3a8c', '#2a2058', '#ffc14a'], [500, '#ffbf47', '#b8701f', '#7d1f3c']];
const denomOf = v => DENOM.reduce((a, d) => v >= d[0] ? d : a, DENOM[0]);
export const chip = memo(value => {
  const [v, c, d, s] = denomOf(+value || 0), t = String(v === .5 ? '' : v);
  const wedge = range(6, i => { const a = i * Math.PI / 3, f = (r, o) => `${(24 + r * Math.cos(a + o)).toFixed(1)} ${(22 + r * Math.sin(a + o)).toFixed(1)}`; return `M${f(19.5, -.2)}A19.5 19.5 0 0 1 ${f(19.5, .2)}L${f(14, .2)}L${f(14, -.2)}Z`; });
  const w = t === '1' ? 22 : 40, n = t.length, k = n > 2 ? .15 : n > 1 ? .21 : .32, tw = n * w + (n - 1) * 14;
  const num = t ? g(`translate(${(24 - tw * k / 2).toFixed(1)} ${(22 - 28 * k).toFixed(1)})scale(${k})`, [...t].map((ch, i) => g(`translate(${i * (w + 14)})`, ln(GLYPH[ch], v === 1 ? '#1c4f9c' : L, 13, 'stroke-linecap="round" stroke-linejoin="round"'))).join('')) : flat('M24 16L30 22L24 28L18 22Z', d);
  return svg('0 0 48 48', p('M3 22V26A21 20 0 0 0 45 26V22Z', d, `stroke="${L}" stroke-width="3" stroke-linejoin="round"`) + flat('M20 42h8v3.5h-8ZM6 34l5 5v3.5l-5-5ZM42 34l-5 5v3.5l5-5Z', s, '.8')
    + p(dot(24, 22, 20.5), c, `stroke="${L}" stroke-width="2.5"`) + flat(wedge, s) + p(dot(24, 22, 13), c === '#fff3dc' ? '#fff' : '#fff6e2', `stroke="${d}" stroke-width="2"`) + num + ln('M8 16A18 18 0 0 1 18 5.5', '#fff', 2.2, 'stroke-linecap="round" opacity=".6"'), '籌碼', 'chip');
});
function pile(x, base, n, [, c, d, s]) {
  const H = 6, top = base - n * H, A = 'a16 7.5 0 0 0 32 0';
  let seams = '', bars = '';
  for (let i = 0; i < n; i++) {
    const y = base - i * H, o = [0, 3, -2, 1, -3, 2][i % 6];
    if (i) seams += `M${x - 16} ${y}${A}`;
    for (const [dx, dy] of [[-10, 5.8], [0, 7.5], [10, 5.8]]) bars += `M${x + dx + o - 2.5} ${(y - H + dy + .8).toFixed(1)}h5v${H - 1.6}h-5Z`;
  }
  return p(`M${x - 16} ${top}V${base}${A}V${top}Z`, d, `stroke="${L}" stroke-width="2.5" stroke-linejoin="round"`) + flat(`M${x - 15} ${top}V${base}Q${x - 14} ${base + 5} ${x - 5} ${base + 7}V${top}Z`, c, '.75') + flat(bars, s) + ln(seams, L, 1.5)
    + p(`M${x - 16} ${top}a16 7.5 0 1 1 32 0a16 7.5 0 1 1-32 0`, c, `stroke="${L}" stroke-width="2.5"`) + flat(`M${x - 3} ${top - 7}h6v3h-6ZM${x - 3} ${top + 4}h6v3h-6ZM${x - 15} ${top - 2}h4.5v4h-4.5ZM${x + 10.5} ${top - 2}h4.5v4h-4.5Z`, s) + p(`M${x - 9} ${top}a9 3.8 0 1 1 18 0a9 3.8 0 1 1-18 0`, '#fff6e2', `stroke="${d}" stroke-width="1.3"`);
}
const stackOf = memo(amt => {
  let left = Math.max(.5, Math.round(amt * 2) / 2);
  const got = [];
  for (let i = DENOM.length - 1; i >= 0; i--) { const n = Math.floor(left / DENOM[i][0] + 1e-9); if (n) { got.push([Math.min(n, 6), DENOM[i]]); left -= n * DENOM[i][0]; } }
  const k = got.slice(0, 3), W = 84, shadow = (x, w) => flat(`M${x - w} 60a${w} 9 0 1 1 ${2 * w} 0a${w} 9 0 1 1-${2 * w} 0`, '#0a0714', '.4');
  // 三疊時最高的放後排；寬 84、高 70，底部對齊
  if (k.length === 3) { const i = k.reduce((b, e, j) => e[0] > k[b][0] ? j : b, 0); k.unshift(...k.splice(i, 1)); }
  const pos = k.length === 1 ? [[42, 58]] : k.length === 2 ? [[24, 57], [60, 58]] : [[42, 45], [21, 58], [62, 59]];
  return svg('0 0 84 70', shadow(W / 2 + 1, k.length === 1 ? 21 : 40) + k.map((e, i) => pile(...pos[i], e[0], e[1])).join(''), '籌碼 ' + amt + ' BB', 'chip-stack');
});
export const chipStack = amountBB => amountBB > 0 ? stackOf(+amountBB) : '';

/* ---------- 圖示：24x24、粗圓線、currentColor ---------- */
// [線條, 半透明填色, 實心填色]
const star = 'M12 3L14.7 8.7L21 9.5L16.4 13.8L17.6 20L12 17L6.4 20L7.6 13.8L3 9.5L9.3 8.7Z';
const spk = 'M4 9.5H7.5L12.5 5V19L7.5 14.5H4Z';
const ICONS = {
  home: ['M3.5 11.5L12 4L20.5 11.5M6 10V20H18V10M10 20V15H14V20', 'M6 10L12 5L18 10V20H6Z'],
  career: ['M7 21V4M7 5C10 3 13 7 18.5 5V13C13 15 10 11 7 13M4 21H10', 'M7 5C10 3 13 7 18.5 5V13C13 15 10 11 7 13Z'],
  table: ['M2.5 11a9.5 5.5 0 1 1 19 0a9.5 5.5 0 1 1-19 0M6 15.5L5 20M18 15.5L19 20M9.5 11H14.5', 'M2.5 11a9.5 5.5 0 1 1 19 0a9.5 5.5 0 1 1-19 0'],
  drill: ['M4 13a8 8 0 1 1 16 0a8 8 0 1 1-16 0M12 5V2.5M9.5 2.5H14.5M12 13L15.5 9.5M18.5 6.5L20 5', 'M4 13a8 8 0 1 1 16 0a8 8 0 1 1-16 0'],
  book: ['M12 6.5C10 4.5 6.5 4 3 4.5V18.5C6.5 18 10 18.5 12 20.5C14 18.5 17.5 18 21 18.5V4.5C17.5 4 14 4.5 12 6.5ZM12 6.5V20', 'M12 6.5C10 4.5 6.5 4 3 4.5V18.5C6.5 18 10 18.5 12 20.5Z'],
  chart: ['M3.5 20.5H20.5M6.5 20V13M12 20V9M17.5 20V4.5', '', ''],
  gear: ['M10 3H14L14.6 5.7L16.8 7L19.5 6.2L21.5 9.7L19.5 11.5V12.5L21.5 14.3L19.5 17.8L16.8 17L14.6 18.3L14 21H10L9.4 18.3L7.2 17L4.5 17.8L2.5 14.3L4.5 12.5V11.5L2.5 9.7L4.5 6.2L7.2 7L9.4 5.7ZM9 12a3 3 0 1 1 6 0a3 3 0 1 1-6 0'],
  sound: [spk + 'M15.5 9Q17.5 12 15.5 15M18.5 6.5Q22 12 18.5 17.5', spk],
  mute: [spk + 'M16 9.5L21 14.5M21 9.5L16 14.5', spk],
  music: ['M9 17.5V5.5L19.5 3.5V15.5M9 9.5L19.5 7.5', '', 'M3.5 17.5a3 2.8 0 1 1 6 0a3 2.8 0 1 1-6 0M14 15.5a3 2.8 0 1 1 6 0a3 2.8 0 1 1-6 0'],
  back: ['M14.5 5L7.5 12L14.5 19'],
  close: ['M6 6L18 18M18 6L6 18'],
  star: [star, '', star], starEmpty: [star],
  lock: ['M5 11H19V20.5H5ZM8 11V8A4 4 0 0 1 16 8V11M12 15V17', 'M5 11H19V20.5H5Z'],
  play: ['M7.5 4.5L19 12L7.5 19.5Z', '', 'M7.5 4.5L19 12L7.5 19.5Z'],
  replay: ['M5 6V11H10M5.5 11A7.5 7.5 0 1 1 5 15'],
  crown: ['M4 18.5L2.5 7.5L8 11.5L12 4.5L16 11.5L21.5 7.5L20 18.5ZM8 15H16', 'M4 18.5L2.5 7.5L8 11.5L12 4.5L16 11.5L21.5 7.5L20 18.5Z'],
  flame: ['M12 21C7 21 4.5 17.5 5 14C5.3 11.5 7 10.5 7.5 8C9 9 9.5 10 9.5 11C11.5 9 12 6 11 3C16 5.5 19.5 9.5 19 14.5C18.7 18.5 16 21 12 21ZM12 21C9.5 20 9.5 17 12 14.5C14.5 17 14.5 20 12 21', 'M12 21C7 21 4.5 17.5 5 14C5.3 11.5 7 10.5 7.5 8C9 9 9.5 10 9.5 11C11.5 9 12 6 11 3C16 5.5 19.5 9.5 19 14.5C18.7 18.5 16 21 12 21Z'],
  trophy: ['M7 4H17V9.5A5 5 0 0 1 7 9.5ZM7 6H3.5Q3.5 11 7.5 11.5M17 6H20.5Q20.5 11 16.5 11.5M12 14.5V18M8 20.5H16M9.5 20.5L10 18H14L14.5 20.5', 'M7 4H17V9.5A5 5 0 0 1 7 9.5Z'],
  dealer: ['M2.8 12a9.2 9.2 0 1 1 18.4 0a9.2 9.2 0 1 1-18.4 0M9 7.5H11.5A4.5 4.5 0 0 1 11.5 16.5H9Z', 'M2.8 12a9.2 9.2 0 1 1 18.4 0a9.2 9.2 0 1 1-18.4 0'],
  check: ['M4.5 12.5L10 18L19.5 6.5'],
  next: ['M9.5 5L16.5 12L9.5 19'],
  info: ['M3 12a9 9 0 1 1 18 0a9 9 0 1 1-18 0M12 11.5V16.5M12 7.5V7.6', 'M3 12a9 9 0 1 1 18 0a9 9 0 1 1-18 0'],
  hint: ['M9 17C9 14.5 5.5 13.5 5.5 9.5A6.5 6.5 0 0 1 18.5 9.5C18.5 13.5 15 14.5 15 17ZM10 20.5H14', 'M9 17C9 14.5 5.5 13.5 5.5 9.5A6.5 6.5 0 0 1 18.5 9.5C18.5 13.5 15 14.5 15 17Z'],
  user: ['M8 8a4 4 0 1 1 8 0a4 4 0 1 1-8 0M4 20.5C4.5 16.5 7.5 14.5 12 14.5S19.5 16.5 20 20.5Z', 'M4 20.5C4.5 16.5 7.5 14.5 12 14.5S19.5 16.5 20 20.5Z'],
  cards: ['M9.5 6.5L18 4L21.5 16L13 18.5ZM7.5 7.5H3V20H11', 'M9.5 6.5L18 4L21.5 16L13 18.5Z'],
  chip: ['M3 12a9 9 0 1 1 18 0a9 9 0 1 1-18 0M8 12a4 4 0 1 1 8 0a4 4 0 1 1-8 0M12 3V8M12 16V21M3 12H8M16 12H21', 'M3 12a9 9 0 1 1 18 0a9 9 0 1 1-18 0'],
  pause: ['M8.5 5.5V18.5M15.5 5.5V18.5'],
  swords: ['M4 4L16.5 16.5M20 4L7.5 16.5M13 19L19 13M11 19L5 13M16.5 16.5L20 20M7.5 16.5L4 20'],
  trash: ['M4.5 7H19.5M9 7V4H15V7M6.5 7L7.5 20.5H16.5L17.5 7M10.5 11V16.5M13.5 11V16.5', 'M6.5 7L7.5 20.5H16.5L17.5 7Z']
};
export const ICON_NAMES = Object.keys(ICONS);
export const icon = memo(name => {
  const [a, soft, solid] = ICONS[name] || ICONS.info, w = name === 'chart' ? 4 : ['back', 'next', 'close', 'check', 'pause', 'replay'].includes(name) ? 3 : 2.3;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" class="icon icon-${name}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${soft ? flat(soft, 'currentColor', '.25') : ''}${solid ? flat(solid, 'currentColor') : ''}${name === 'chart' ? ln('M3.5 20.5H20.5', 'currentColor', 2.3) + p('M6.5 16V13M12 16V9M17.5 16V4.5') : p(a)}</svg>`;
});

/* ---------- 等級徽章：每 5 級換材質 ---------- */
// 名稱、亮、中、暗、數字色
export const TIERS = [
  ['木牌', '#e0a366', '#b87440', '#7c4526', '#fff3dc'], ['紅銅', '#ffb48a', '#d9713f', '#8a3a24', '#fff3dc'], ['白鐵', '#f4f7ff', '#b3bdd1', '#6c7691', '#fff'],
  ['黃金', '#ffeaa0', '#ffbf3f', '#b8701f', '#fff3dc'], ['翡翠', '#b8f5cf', '#2fb58a', '#125c4e', '#fff3dc'], ['霓虹', '#ff9ac4', '#e8327c', '#4a1560', '#fff'], ['夜后', '#c9a6ff', '#5b35a8', '#221040', '#ffd873']
];
export const badge = memo(level => {
  const n = Math.max(1, Math.floor(level) || 1), i = Math.min(TIERS.length - 1, Math.floor((n - 1) / 5)), [name, hi, mid, lo, ink] = TIERS[i];
  const st = `stroke="${L}" stroke-width="3" stroke-linejoin="round"`, t = String(n);
  let x = 0; const ds = [...t].map(ch => { const w = ch === '1' ? 24 : 40, s = g(`translate(${x})`, p(GLYPH[ch])); x += w + 15; return s; }).join(''), k = t.length > 2 ? .3 : t.length > 1 ? .4 : .5;
  const wing = (c, k = 1) => p('M18 24C10 24 4 18 1 10C-1 20 0 28 4 33C2 34 2 34 2 34C4 42 8 46 11 47C12 52 17 56 24 56ZM54 24C62 24 68 18 71 10C73 20 72 28 68 33C70 34 70 34 70 34C68 42 64 46 61 47C60 52 55 56 48 56Z', c, st + (k < 1 ? ` transform="translate(${36 - 36 * k} ${40 - 40 * k})scale(${k})"` : ''));
  const extra = i >= 6 ? wing('#ffc14a') + wing('#ff8fd0', .72) : i >= 3 ? wing(i === 5 ? '#35e0d0' : hi) : i === 2 ? wing(mid, .86) : '';
  const top = i >= 3 ? p('M23 21L19 5L29 11L36 2L43 11L53 5L49 21Z', i === 4 ? '#ffd166' : i === 5 ? '#35e0d0' : '#ffc14a', st) : i ? g('translate(23.4 0)scale(1.05)', p(star, hi, `stroke="${L}" stroke-width="2.8" stroke-linejoin="round"`)) : '';
  const shield = 'M36 9L60 16V38C60 53 50 62 36 68C22 62 12 53 12 38V16Z';
  const grain = [ln('M20 24Q36 20 52 24M19 50Q36 45 53 50', lo, 1.8, 'opacity=".6"'), flat(dot(21, 23, 1.8) + dot(51, 23, 1.8) + dot(36, 60, 1.8), lo), flat('M19 48L51 22V31L24 54Z', '#fff', '.45'), flat('M36 14L42 24L36 21L30 24ZM18 40L25 34L22 46ZM54 40L47 34L50 46Z', '#fff6d0', '.75'), flat('M18 21L36 15.5L36 27L22 34ZM54 38L42 46L36 61Q52 54 54 38Z', '#fff', '.25'), ln('M36 16L54 21V38C54 49 47 56 36 61C25 56 18 49 18 38V21Z', '#35e0d0', 2), flat('M20 24l1.5 3l3 1.5l-3 1.5l-1.5 3l-1.5-3l-3-1.5l3-1.5ZM52 44l1.2 2.5l2.5 1.2l-2.5 1.2l-1.2 2.5l-1.2-2.5l-2.5-1.2l2.5-1.2Z', '#ffd873')][i];
  return svg('0 0 72 72', extra + top + g('translate(4.7 9)scale(.87)', p(shield, lo, st) + flat('M36 12.5L56.5 18.5V38C56.5 50 48 58.5 36 64C24 58.5 15.5 50 15.5 38V18.5Z', mid) + flat('M36 12.5V16.5L19.5 21.5V38C19.5 46 23 52 28 56L25.5 59C19 54 15.5 47 15.5 38V18.5Z', hi) + flat('M36 12.5L56.5 18.5V38C56.5 50 48 58.5 36 64Z', lo, '.28') + grain
    + g(`translate(${(36 - (x - 15) * k / 2).toFixed(1)} ${(38 - 28 * k).toFixed(1)})scale(${k})`, `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="${L}" stroke-width="25">${ds}</g><g stroke="${ink}" stroke-width="12.5">${ds}</g></g>`)), `等級 ${n} ${name}`, 'badge');
});
