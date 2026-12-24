// 直式牌桌（600x820，可拉伸）。每款＝桌邊材質＋桌面材質＋花紋
const L = '#1a1420';
const shape = (m, r) => `M${m + r} ${m}H${600 - m - r}Q${600 - m} ${m} ${600 - m} ${m + r}V${820 - m - r}Q${600 - m} ${820 - m} ${600 - m - r} ${820 - m}H${m + r}Q${m} ${820 - m} ${m} ${820 - m - r}V${m + r}Q${m} ${m} ${m + r} ${m}z`;
export const TABLES = {
  classic: { rail: ['#d98a4c', '#8a4a2c', '#4f2520'], hi: '#ffd9a0', felt: ['#2f8f70', '#1c6b57', '#0f3f38'], ln: '#ffe0a0', r: 210 },
  alley: { rail: ['#f0655a', '#c8303c', '#7a1834'], hi: '#ffb8a0', felt: ['#c94a44', '#a52c3a', '#64162e'], ln: '#ffd9b0', r: 120 },
  rooftop: { rail: ['#b8b0c0', '#7f7a96', '#46415f'], hi: '#f0e8f0', felt: ['#3f5fa8', '#2b4080', '#182450'], ln: '#ffd98a', r: 170 },
  harbor: { rail: ['#7fa0a4', '#456a74', '#1f3a48'], hi: '#d8f0ea', felt: ['#2f7f80', '#1d5a62', '#0f343f'], ln: '#ffcf6a', r: 90 },
  theater: { rail: ['#ffe09a', '#c98a34', '#6e3f24'], hi: '#fff4c8', felt: ['#a82a4a', '#7a1838', '#430c26'], ln: '#ffd98a', r: 230 },
  cloud: { rail: ['#4a3a5e', '#221634', '#0f0a1c'], hi: '#d9b0ff', felt: ['#4c2f7c', '#321d58', '#190e34'], ln: '#ffcf7a', r: 210 },
  jade: { rail: ['#8a4a34', '#54261f', '#2c1216'], hi: '#e8a070', felt: ['#4fae8c', '#2a8068', '#124a40'], ln: '#e0fff0', r: 180 },
  ink: { rail: ['#3e3a48', '#1e1b28', '#0c0a12'], hi: '#a8a0b8', felt: ['#5a6070', '#3a3f4e', '#1d202c'], ln: '#e8e0d0', r: 150 },
};
export function table(k, id) {
  const T = TABLES[id] || TABLES.classic, { lg, rg, path, line, rect, circ, ell, text, g, pat, clip, rnd, f, poly } = k;
  const R = T.r, out = shape(12, R), inn = shape(54, R - 38), bed = shape(62, R - 45), bet = shape(112, Math.max(40, R - 92));
  const [a1, a2, a3] = T.rail, [b1, b2, b3] = T.felt;
  let a = path(shape(10, R), '#07050d', 0, 'transform="translate(0 8)" opacity=".55"') + path(out, lg([[0, a1], [.35, a2], [1, a3]]), 9);
  const inOut = clip(out), inBed = clip(bed);
  // ── 桌邊 ──
  const railG = b => g(b, `clip-path="${inOut}"`);
  if (id == 'classic' || id == 'jade') a += railG(path([...Array(26)].map((_, i) => `M0 ${i * 33 + rnd(0, 14) | 0}q150 ${rnd(-30, 30) | 0} 300 0t300 ${rnd(-12, 12) | 0}`).join(''), 'none', 0, `stroke="${a3}" style="stroke-width:3" opacity=".5"`) + path([...Array(12)].map((_, i) => `M0 ${i * 70 + 20}q150 24 300 0t300 6`).join(''), 'none', 0, `stroke="${T.hi}" style="stroke-width:2" opacity=".22"`));
  if (id == 'alley') a += line(shape(33, R - 19), a3, 10, 'opacity=".55"') + line(shape(33, R - 19), '#ff9484', 3, 'transform="translate(-2 -3)" opacity=".7"');
  if (id == 'rooftop') a += railG(rect(0, 0, 600, 820, pat(48, 48, `<path d="M0 0h48v48H0z" fill="#8f88a2"/><path d="M24 2l22 22l-22 22l-22-22z" fill="#3f6fae"/><path d="M24 12l12 12l-12 12l-12-12z" fill="#ffd98a"/><path d="M0 0h12L0 12zM48 0v12L36 0zM0 48V36l12 12zM48 48H36l12-12z" fill="#c8504c"/><path d="M0 0h48v48H0z" fill="none" stroke="${L}" stroke-width="3" opacity=".55"/>`)) + path(out, lg([[0, '#fff', .16], [.4, '#120a24', .25], [1, '#120a24', .6]])));
  if (id == 'harbor') a += railG(rect(0, 0, 600, 820, pat(56, 56, '<path d="M0 56L56 0h-28L0 28zM56 56V28L28 56z" fill="#e0a83c"/>'), 0, 'opacity=".8"') + path(out, lg([[0, '#0e1c28', .1], [1, '#0e1c28', .6]]))) + [[50, 50], [550, 50], [50, 770], [550, 770], [34, 270], [34, 550], [566, 270], [566, 550]].map(([x, y]) => circ(x, y, 11, '#a8c0c0', 4) + line(`M${x - 5} ${y - 4}l10 8`, L, 3)).join('');
  if (id == 'theater') a += line(shape(33, R - 20), '#7a4226', 20) + line(shape(33, R - 20), '#ffe9b0', 13, 'stroke-dasharray="1 24"') + line(shape(33, R - 20), '#c8303c', 7, 'stroke-dasharray="1 24" stroke-dashoffset="12"');
  if (id == 'cloud') a += line(shape(33, R - 20), '#6a4f8c', 24, 'opacity=".45"') + line(shape(24, R - 11), '#e8b04a', 4) + line(shape(33, R - 20), '#150c26', 5, 'stroke-dasharray="2 34" opacity=".7"');
  if (id == 'jade') a += line(shape(33, R - 20), '#e8b860', 4, 'stroke-dasharray="26 12 6 12"');
  if (id == 'ink') a += line(shape(26, R - 13), '#c8303c', 4) + line(shape(40, R - 27), '#5e5870', 3);
  a += line(out, L, 9) + line(shape(19, R - 6), T.hi, 4, 'opacity=".55"') + path(shape(48, R - 33), a3, 5) + path(inn, id == 'theater' || id == 'cloud' ? lg([[0, '#ffe2a0'], [1, '#a8683a']]) : '#0e0a18', 4);
  // ── 桌面 ──
  a += path(bed, rg([[0, b1], [.55, b2], [1, b3]], .5, .42, .72), 3);
  const weave = (o = .13) => path(bed, pat(6, 6, '<path d="M0 0h3v3H0zM3 3h3v3H3z" fill="#000"/><path d="M3 0h3v1H3zM0 3h3v1H0z" fill="#fff"/>'), 0, `opacity="${o}"`);
  let p = '';
  if (id == 'classic') p = weave() + path(bed, pat(80, 80, '<path d="M40 26l9 14l-9 14l-9-14zM0-14l9 14l-9 14l-9-14zM80-14l9 14l-9 14l-9-14zM0 66l9 14l-9 14l-9-14zM80 66l9 14l-9 14l-9-14z" fill="#ffe0a0"/>'), 0, 'opacity=".07"');
  if (id == 'alley') p = path(bed, pat(100, 100, '<path d="M0 0h50v50H0zM50 50h50v50H50z" fill="#fff0cf"/><path d="M75 14q6 8 12 3q-2 8 5 11q-8 3-7 11q-7-5-13 0q1-8-6-11q8-3 9-14z" fill="#ffcf6a"/>'), 0, 'opacity=".1"') + path('M62 401H538V419H62z', '#4a0f28', 0, 'opacity=".55"') + line('M62 401H538', '#ff9a88', 3, 'opacity=".55"') + [130, 440].map(x => path(`M${x} 396h34v28h-34z`, '#c8c0c8', 4) + line(`M${x + 8} 410h18`, L, 3)).join('') + line('M120 150l60-12l40 16M430 660l50 14l30-20M400 210l36 6', '#fff0e0', 2.5, 'opacity=".2"') + path(bed, lg([[0, '#fff', .13], [.3, '#fff', 0]], 0, 0, 1, 1));
  if (id == 'rooftop') p = weave(.16) + path([...Array(34)].map(() => { const x = f(rnd(90, 510)), y = f(rnd(90, 730)); return `M${x} ${y - 6}l1.5 4.5l4.5 1.5l-4.5 1.5l-1.5 4.5l-1.5-4.5l-4.5-1.5l4.5-1.5z`; }).join(''), '#ffe6b0', 0, 'opacity=".32"') + line('M112 150L190 210L260 170M420 640L480 590L500 660M130 640L190 690M400 150L470 200L500 150', '#cfe0ff', 2.5, 'opacity=".2" stroke-dasharray="3 9"');
  if (id == 'harbor') p = path([...Array(8)].map((_, i) => `M62 ${62 + i * 87}H538v84H62z`).join(''), '#5fb0a8', 0, 'opacity=".09"') + line([...Array(8)].map((_, i) => `M62 ${148 + i * 87}H538`).join(''), '#081c26', 5, 'opacity=".55"') + line([...Array(8)].map((_, i) => `M62 ${152 + i * 87}H538M${80 + i * 20} ${90 + i * 87}q120 ${i % 2 ? 14 : -14} 250 0t180 6M${120 + i * 9} ${124 + i * 87}q90-12 170 0t160-4`).join(''), '#a8e0d0', 2, 'opacity=".2"') + path([...Array(8)].map((_, i) => [86, 514].map(x => `M${x - 4} ${102 + i * 87}a4 4 0 1 0 8 0a4 4 0 1 0-8 0z`).join('')).join(''), '#081c26', 0, 'opacity=".6"');
  if (id == 'theater') p = path(bed, pat(90, 120, '<path d="M45 6q30 30 0 60q-30-30 0-60zM45 20q12 16 0 34q-12-18 0-34zM45 72q36-10 34 28q-30 8-34-28zM45 72q-36-10-34 28q30 8 34-28zM0 66q14 16 0 34q-14-18 0-34zM90 66q14 16 0 34q-14-18 0-34z" fill="#ff9a8a" fill-rule="evenodd"/>'), 0, 'opacity=".13"') + path(bed, lg([[0, '#fff', .1], [.2, '#000', .1], [.35, '#fff', .07], [.55, '#000', .1], [.75, '#fff', .07], [1, '#000', .12]], 0, 0, 1, .25));
  if (id == 'cloud') p = line('M62 210q90 20 130-40t120-20t90-90M100 758q20-90 110-100t120-90t208-60M62 470q60-10 90 30t100 10M420 62q10 80 60 110t58 80M330 568q40 60 120 50t88 50', '#ffd98a', 3, 'opacity=".4"') + line('M192 170q-10 60 30 90M210 658q-40-40-20-90M400 60q-30 20-20 60M450 618q0 60 40 90M152 500q-20 40 0 80', '#d0a0ff', 2, 'opacity=".32"') + path('M62 210q90 20 130-40t120-20q-60 60-120 50t-130 30zM210 658q100-10 120-90q60 30 208-60q-60 90-190 90t-138 60z', '#a878e0', 0, 'opacity=".1"');
  if (id == 'jade') p = path('M62 160q120 60 200-10t276 30v90q-150-60-260 0t-216-10zM62 560q90-60 220 0t256-30v110q-150 50-250-10t-226 20z', '#a8f0cc', 0, 'opacity=".13"') + path(bed, pat(72, 72, '<path d="M8 36V8h56v56H22V22h28v28H36V36" fill="none" stroke="#d8ffe8" stroke-width="4"/>'), 0, 'opacity=".085"') + path(bed, lg([[0, '#eafff4', .2], [.25, '#eafff4', 0]], 0, 0, 1, 1));
  if (id == 'ink') p = path('M62 640q50-90 96-60q50-140 110-90q46-60 90 30q60-90 100-10q40-20 80 40V770H62z', '#0e0f18', 0, 'opacity=".4"') + path('M62 700q80-70 160-30q90-90 170-10q70-40 146 10V770H62z', '#07070d', 0, 'opacity=".5"') + path('M62 620q160 30 300 0t176 10v24q-170-20-300 6t-176-6z', '#dfe4ec', 0, 'opacity=".1"') + circ(424, 196, 44, '#e8e0d0', 0, 'opacity=".2"') + path('M130 150q60-20 120 0q40-10 70 6q-60 16-110 8q-50 10-80-14z', '#e8e0d0', 0, 'opacity=".1"') + line('M200 260q8-8 14 0q7-8 14 0M240 238q7-7 12 0q6-7 12 0', '#0a0a12', 3, 'opacity=".6"');
  // 中央紋章：河面上的月
  const em = line('M-74 26q18-14 37 0t37 0t37 0t37 0M-50 42q12-10 25 0t25 0t25 0t25 0', T.ln, 4) + path('M0-64C-10-40-40-28-40-4q0 18 18 18q11 0 16-8q0 6-2 8h16q-2-2-2-8q5 8 16 8q18 0 18-18C40-28 10-40 0-64z', T.ln) + path('M8-34a17 17 0 1 0 12 24a19 19 0 0 1-12-24z', b2);
  p += line(bet, T.ln, 3.5, `opacity=".42"${id == 'alley' ? ' stroke-dasharray="14 12"' : ''}`) + (id == 'theater' || id == 'jade' ? line(shape(122, Math.max(36, R - 102)), T.ln, 1.8, 'opacity=".4"') : '') + g(em, 'transform="translate(300 430) scale(1.05)" opacity=".2"');
  // 內緣陰影與左上暖光
  p += line(bed, '#05030a', 34, 'opacity=".2"') + line(bed, '#05030a', 16, 'opacity=".28"') + ell(250, 250, 300, 260, rg([[0, '#ffd98a', .2], [1, '#ffd98a', 0]]));
  return a + g(p, `clip-path="${inBed}"`);
}
