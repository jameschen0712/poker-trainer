// 標題畫面與手工字標
const L = '#1a1420';
export function title(k) {
  const { f, rnd, lg, path, line, poly, rect, rr, circ, ell, shade, glow, text, vtext, g, refl, tower, bulb, pot, ac, stool, gas, cat, sign, steam, dbl } = k;
  const VX = 450, VY = 590, H = 2.4, P = (X, Y, Z) => [VX + 700 * X / Z, VY - 700 * (Y - H) / Z];
  let a = rect(0, -60, 900, 1000, lg([[0, '#0d0f26'], [.3, '#221d4a'], [.52, '#6a3468'], [.66, '#e07a5a']]));
  let st = ''; for (let i = 0; i < 20; i++) st += `M${f(rnd(150, 750))} ${f(rnd(0, 330))}h2.6v2.6h-2.6z`;
  a += path(st, '#fff3dc', 0, 'opacity=".75"');
  a += glow(450, 560, 330, '#ff8f5a', .6) + g(path('M200 420q60-26 120-8q60-30 130 0q70-20 120 6q60-14 110 8v20H190z', '#a8557c', 0, 'opacity=".4"'), 'class="drift"');
  // 遠樓
  for (const [x, y, w, c, o] of [[300, 430, 40, '#5a3468', {}], [344, 380, 38, '#4e2f66', {}], [560, 400, 40, '#5a3468', {}], [520, 440, 40, '#53306a', {}], [384, 330, 44, '#3b2558', { cap: 18, mast: 40 }], [470, 296, 52, '#352252', { cap: 24, mast: 56 }], [430, 430, 44, '#2f1d49', {}], [528, 470, 40, '#2f1d49', {}], [372, 480, 48, '#2a1a44', {}], [476, 500, 40, '#2a1a44', {}]]) a += tower(x, y, w, 640, c, '#ffcf8a', .42, o);
  // 兩側樓房
  const W = 2.5;
  const q = (s, z0, z1, y0, y1, c, w = 3, ex, X = W) => poly([P(s * X, y0, z0), P(s * X, y1, z0), P(s * X, y1, z1), P(s * X, y0, z1)], c, w, ex);
  // 牆面線條（沿深度）
  const hl = (s, z0, z1, ys, c, w, X = W, ex = '') => line(ys.map(y => { const p = P(s * X, y, z0), r = P(s * X, y, z1); return `M${f(p[0])} ${f(p[1])}L${f(r[0])} ${f(r[1])}`; }).join(''), c, w, ex);
  const vl = (s, zs, y0, y1, c, w, X = W, ex = '') => line(zs.map(z => { const p = P(s * X, y0, z), r = P(s * X, y1, z); return `M${f(p[0])} ${f(p[1])}V${f(r[1])}`; }).join(''), c, w, ex);
  const block = (s, z0, z1, x0, x1, y0, y1, front, side, w = 3.5) => { // 從牆面凸出的方塊
    const A = s * x0, B = s * x1; let o = '';
    if (y0 > H) o += poly([P(A, y0, z0), P(B, y0, z0), P(B, y0, z1), P(A, y0, z1)], '#1c1230', w); if (y1 < H) o += poly([P(A, y1, z0), P(B, y1, z0), P(B, y1, z1), P(A, y1, z1)], front, w);
    return o + poly([P(B, y0, z0), P(B, y1, z0), P(B, y1, z1), P(B, y0, z1)], side, w) + poly([P(A, y0, z0), P(A, y1, z0), P(B, y1, z0), P(B, y0, z0)], front, w);
  };
  const win = (s, z0, z1, y0, y1, lit, bar = 1) => {
    let o = q(s, z0 - .12, z1 + .12, y0 - .1, y1 + .1, '#241a38', 3.5) + q(s, z0, z1, y0, y1, lit || '#2e3560', 2);
    if (lit) o += q(s, z0, z0 + (z1 - z0) * .28, y0, y1, '#b0503c', 0, 'opacity=".55"');
    const zs = [.2, .4, .6, .8].map(t => z0 + (z1 - z0) * t);
    const m = (z, y) => P(s * (W - .12), y, z).map(f).join(' ');
    if (bar) o += dbl(zs.map(z => `M${m(z, y0 - .15)}L${m(z, y1)}`).join(''), 5, '#8f7f96', 2.2, .55) + dbl([y0 - .15, (y0 + y1) / 2, y1].map(y => `M${m(z0 - .1, y)}L${m(z1 + .1, y)}`).join(''), 6, '#8f7f96', 3, .55);
    return o + poly([P(s * W, y1 + .42, z0 - .2), P(s * (W - .5), y1 + .16, z0 - .2), P(s * (W - .5), y1 + .16, z1 + .2), P(s * W, y1 + .42, z1 + .2)], '#3f6f74', 3.5);
  };
  const wall = (s, z0, z1, h, c) => q(s, z0, z1, -.02, h, c, 4.5);
  for (const s of [-1, 1]) {
    a += wall(s, 24, 44, s < 0 ? 5.6 : 6.4, '#6a3a5c') + wall(s, 13, 24, s < 0 ? 7.2 : 6.2, '#4e2d54');
    for (const z of [14.5, 19]) for (const y of [3.4, 5.2]) a += q(s, z, z + 2.6, y, y + 1.1, (z + y * 10 + s) % 3 < 1.6 ? '#ffc766' : '#2e3560', 2.5);
    a += q(s, 14, 22, .1, 2.3, '#ffb35c', 3) + hl(s, 14, 22, [2.3], '#d63a3f', 7);
  }
  a += wall(-1, 7.4, 13, 8.2, lg([[0, '#30244c'], [.6, '#543250'], [1, '#8a4a4c']])) + wall(1, 7.8, 13, 7.4, lg([[0, '#2c2550'], [.6, '#4a3058'], [1, '#7a4452']]));
  a += win(-1, 8.4, 10.4, 3.7, 5.2, '#ffc766') + win(-1, 8.4, 10.4, 6.1, 7.4, 0, 0) + win(1, 8.8, 11, 3.6, 5, 0) + win(1, 8.8, 11, 5.7, 7, '#ffb95c');
  a += q(-1, 8, 12, .05, 2.3, '#ffcf7a', 4) + vl(-1, [9, 10.2], .05, 2.3, L, 4) + q(1, 8.4, 12, .05, 2.4, '#58406a', 4) + hl(1, 8.4, 12, [.35, .7, 1.05, 1.4, 1.75, 2.1], '#2a1f3c', 3);
  a += wall(-1, 3.4, 7.4, 9.4, lg([[0, '#1f1a38'], [.55, '#3d2a4c'], [.8, '#75414a'], [1, '#4a2c44']])) + wall(1, 3.4, 7.8, 9, lg([[0, '#1c1a3c'], [.55, '#33294f'], [.8, '#5e3a55'], [1, '#3a2748']]));
  { let ys = []; for (let y = 2.9; y < 9; y += .8) ys.push(y); a += hl(-1, 3.4, 7.4, ys, '#170f28', 2, W, 'opacity=".45"') + hl(1, 3.4, 7.8, ys, '#170f28', 2, W, 'opacity=".45"'); }
  a += win(-1, 5.1, 6.6, 3.8, 5.2, '#ffb95c') + win(1, 5.2, 6.8, 3.9, 5.3, '#ffc766') + win(-1, 5.1, 6.6, 6.3, 7.6, 0) + win(1, 5.2, 6.8, 6.4, 7.7, 0);
  a += block(1, 7.05, 7.6, W, W - .55, 4.2, 4.75, '#b9b3b8', '#8d8494') + block(-1, 6.85, 7.3, W, W - .5, 3.4, 3.9, '#b9b3b8', '#8d8494');
  // 左店面：麵攤（燈光、棚、菜單）
  a += q(-1, 4, 7.1, .02, 2.45, lg([[0, '#ffe6a8'], [.5, '#ffc062'], [1, '#c8683c']]), 5) + hl(-1, 4, 7.1, [1.75], '#8a4a30', 5) + hl(-1, 4, 7.1, [.95], '#5e2f2c', 6) + q(-1, 4, 7.1, .02, .92, '#8a3a3c', 4) + vl(-1, [5, 6], .02, .92, '#4a1c30', 3);
  a += [4.9, 5.3, 5.75, 6.25, 6.7].map((z, i) => { const p = P(-W, 1.78, z), r = 34 / z * 5; return path(`M${f(p[0] - r * .4)} ${f(p[1])}v-${f(r)}h${f(r * .8)}v${f(r)}z`, ['#d63a3f', '#3f9a68', '#fff0cf', '#4a78a8', '#e8a03c'][i], 2.5); }).join('');
  a += [4.95, 5.45, 5.95, 6.45].map((z, i) => q(-1, z, z + .3, 1.06, 1.62, i % 2 ? '#fff0cf' : '#d63a3f', 2.5)).join('');
  a += [[4.6, 0], [6, 1]].map(([z]) => { const p = P(-W + .35, 2.12, z); return line(`M${f(p[0])} ${f(p[1] - 30)}v20`, L, 3) + bulb(p[0], p[1], 50 / z, '#ffb84d', 520 / z, .6); }).join('');
  // 右：鐵捲門半開
  a += q(1, 4, 7.3, .02, 2.5, '#2a1c3a', 5) + q(1, 4.1, 7.2, .02, 1.1, '#ff9a5c', 3) + q(1, 4.7, 5.4, .02, .7, '#8a4a3a', 3) + q(1, 5.5, 6, .02, .95, '#b5663f', 3) + q(1, 6.1, 7, .02, .6, '#6e3546', 3) + q(1, 4.1, 7.2, 1, 2.45, '#5c6a8c', 4) + hl(1, 4.1, 7.2, [1.2, 1.4, 1.6, 1.8, 2, 2.2], '#2a2c4c', 3);
  const awn = (s, z0, z1, y, d, c1, c2, n) => { let o = ''; for (let i = 0; i < n; i++) { const u = z0 * (z1 / z0) ** (i / n), v = z0 * (z1 / z0) ** ((i + 1) / n), c = i % 2 ? c1 : c2, A = P(s * W, y + .5, u), B = P(s * (W - d), y, u), C = P(s * (W - d), y, v), D = P(s * W, y + .5, v), E = P(s * (W - d), y - .24, u), F = P(s * (W - d), y - .24, v); o += poly([A, B, C, D], c, 3.5) + path(`M${f(B[0])} ${f(B[1])}L${f(E[0])} ${f(E[1])}Q${f((E[0] + F[0]) / 2)} ${f(E[1] * .55 + F[1] * .45 + 9)} ${f(F[0])} ${f(F[1])}L${f(C[0])} ${f(C[1])}z`, c, 3.5); } return o; };
  a += awn(-1, 4, 7.2, 2.35, .9, '#fff0cf', '#d63a3f', 9) + awn(1, 4, 7.4, 2.45, .8, '#fff0cf', '#2f8f86', 9);
  // 巷道地面
  const gy = z => VY + 700 * H / z;
  a += path(`M${P(-W, 0, 40).map(f).join(' ')}L${P(W, 0, 40).map(f).join(' ')}L${P(W, 0, 3).map(f).join(' ')}L910 1660H-10L${P(-W, 0, 3).map(f).join(' ')}z`, lg([[0, '#f0955c'], [.12, '#8f4f5c'], [.3, '#4a3052'], [.55, '#221b38'], [1, '#0c0c18']]));
  // 巷口亮店
  a += rect(406, 588, 88, 44, '#5e2f45', 3) + rect(412, 600, 34, 32, '#ffe08a', 2.5) + rect(452, 600, 36, 32, '#ffc35a', 2.5) + rect(406, 588, 88, 11, '#35a89c', 2);
  a += refl(450, 640, 260, 70, '#ffd08a', .7) + refl(250, 850, 400, 90, '#ff8a4a', .45) + refl(640, 780, 380, 70, '#35c9b8', .45) + refl(705, 860, 380, 80, '#ff4f5e', .42) + refl(180, 960, 460, 90, '#ffcf6a', .3);
  a += line(`M-10 1190L250 1140M910 1230L700 1170M300 ${f(gy(9))}L120 ${f(gy(4.2))}M600 ${f(gy(9))}L790 ${f(gy(4.2))}`, '#0c0a18', 3.5, 'opacity=".5"');
  // 橫伸招牌（由遠而近）
  const bk = (s, x, y, w, h) => line(`M${x} ${y + h * .15}h${s * w}M${x} ${y + h * .85}h${s * w}`, L, 7);
  a += sign(386, 470, 20, 66, '#e2564a', '小吃', '#fff0cf', { v: 1, lw: 2.5, d: 3 }) + sign(500, 452, 21, 70, '#ffcf6a', '米行', '#7a1f38', { v: 1, lw: 2.5, d: 3, right: 1 });
  a += bk(-1, 345, 420, 34, 110) + sign(334, 414, 34, 120, '#1f2f52', '青草茶', '#7df0dc', { v: 1, lw: 3.5, d: 5, glow: '#35c9b8', go: .5 });
  a += bk(1, 560, 400, 40, 130) + sign(536, 396, 38, 138, '#8f1f3f', '大眾浴', '#ffdf9a', { v: 1, lw: 3.5, d: 5, right: 1, glow: '#ff4f5e', go: .5 });
  a += bk(-1, 250, 520, 60, 170) + sign(222, 500, 58, 200, '#ffcf4a', '紅豆湯', '#a8203c', { v: 1, lw: 4.5, d: 8, glow: '#ffb84d', go: .4 });
  a += bk(1, 680, 540, 60, 200) + sign(622, 520, 62, 220, '#142a44', '夜來香', '#6ff0dc', { v: 1, lw: 4.5, d: 8, right: 1, glow: '#35c9b8', go: .55, in: '#ff4f5e' });
  // 橫招（近）
  a += line('M-20 470Q240 560 420 500M910 440Q700 540 500 470M-20 380Q380 520 910 360', '#120d1c', 4);
  // 左右近景雜物
  a += ell(130, 1000, 130, 18, '#0a0716', 0, 'opacity=".5"') + gas(104, 990, 1.35) + gas(160, 1006, 1.35, '#b9a89a') + ell(790, 1010, 130, 18, '#0a0716', 0, 'opacity=".5"') + stool(806, 1002, 1.25, 5) + pot(712, 948, 1.05, '#3f7a9c', '#3f9a68', '#ff6fa0') + pot(206, 926, .95, '#c9603f', '#3f9a68');
  // ── 主角：發光的牌桌 ──
  const tx = 450, ty = 960;
  a += line('M450 446V672', '#120d1c', 5);
  a += glow(tx, 900, 420, '#ffb84d', .5, 330, 'neon') + poly([[398, 740], [502, 740], [760, 1010], [140, 1010]], lg([[0, '#fff0b0', .75], [.6, '#ffd27a', .22], [1, '#ffd27a', 0]]), 0, 'class="neon"');
  a += ell(tx, 1140, 330, 62, lg([[0, '#ffb84d', .5], [1, '#ffb84d', .08]])) + ell(tx, 1126, 230, 34, '#0a0716', 0, 'opacity=".6"');
  a += stool(262, 960, 1.1) + stool(640, 960, 1.1);
  a += path('M430 1010h40l16 104h-72z', '#5e2f2c', 6) + path('M456 1010h14l16 104h-22z', '#2a1424', 0, 'opacity=".6"') + path('M372 1124q78-34 156 0q-4 14-78 14t-78-14z', '#7a3f30', 6);
  a += path(`M${tx - 256} ${ty}v26q22 82 256 84t256-84v-26z`, '#6b2f28', 7) + path(`M${tx + 60} 1062q180-10 196-76v-26h-120z`, '#2a1020', 0, 'opacity=".45"') + line('M212 1000q50 58 238 60', '#c9764a', 4, 'opacity=".8"');
  a += ell(tx, ty, 256, 82, '#b8653a', 7) + `<path d="M210 ${ty - 6}q30-60 240-66q150 2 206 34" fill="none" stroke="#ffcf8a" stroke-width="6"/>` + ell(tx, ty + 2, 222, 65, '#14473f', 5) + ell(tx, ty + 5, 220, 61, k.rg([[0, '#58c79a'], [.45, '#2a8a6c'], [1, '#17594a']])) + ell(tx, ty + 6, 176, 45, 'none', 0, 'stroke="#ffe0a0" style="stroke-width:3" opacity=".5"');
  // 公牌
  const card = (x, y, r, s, n, t, c, sx = 1) => g(path('M-23-29q0-4 4-4h38q4 0 4 4v58q0 4-4 4h-38q-4 0-4-4z', '#fff8e8', 4) + path('M23 6v23q0 4-4 4h-38q-3 0-4-3q30-4 46-24z', '#d9b48f', 0, 'opacity=".45"') + text(-9, -10, n, 23, c) + text(3, 24, t + '\uFE0E', 40, c), `transform="translate(${x} ${y}) rotate(${r}) scale(${s * sx} ${s * .66})"`);
  a += path('M314 976h276l6 14H308z', '#0a2a2a', 0, 'opacity=".45"') + card(338, 962, -4, 1.12, 'A', '♠', L) + card(394, 960, -2, 1.12, 'K', '♠', L) + card(450, 959, 0, 1.12, 'Q', '♠', L) + card(506, 960, 2, 1.12, 'J', '♠', L) + g(path('M-24-30h48v60h-48z', '#c8303c', 4.5) + path('M-17-22h34v44h-34z', 'none', 0, 'stroke="#ffd98a" style="stroke-width:3"') + path('M0-13l9 13l-9 13l-9-13z', '#ffd98a'), 'transform="translate(562 962) rotate(4) scale(1.12 .74)"');
  // 籌碼
  const chips = (x, y, n, c, d, s = 1) => { let o = ell(x + 6, y + 6, 25 * s, 9 * s, '#0a2a2a', 0, 'opacity=".45"'); const id = k.sym('ch' + c, () => path('M-23 0v-7h46v7q-23 15-46 0z', c, 3) + path('M-8 6v-8h13v8z', '#fff3dc') + path('M11 4l12-5v-7h-12z', d, 0, 'opacity=".7"')); for (let i = 0; i < n; i++) o += k.use(id, 0, 0, `translate(${x} ${f(y - i * 8 * s)}) scale(${s})`); const yy = y - n * 8 * s + s; return o + ell(x, yy, 23 * s, 8.5 * s, c, 3) + ell(x, yy, 13 * s, 4.6 * s, '#fff3dc', 2) ; };
  a += chips(300, 918, 6, '#d63a3f', '#7a1f38', .95) + chips(344, 910, 3, '#35a89c', '#1c5c60', .9) + chips(566, 912, 7, '#e8a83c', '#8a5528', .95) + chips(610, 922, 4, '#3f5fa8', '#1f2f62', .95) + chips(434, 1004, 2, '#d63a3f', '#7a1f38', .9) + chips(476, 1008, 4, '#35a89c', '#1c5c60', .9);
  a += ell(560, 1008, 21, 8, '#a99', 0) + path('M544 1004v-28q17-7 34 0v28q-17 9-34 0z', '#e8a84a', 4) + path('M544 984v-10q17-7 34 0v10q-17 6-34 0z', '#fff6e0', 3);
  // 近景兩張空椅＝等你入座；貓先坐了一張
  a += stool(262, 1138, 1.42) + stool(640, 1138, 1.42) + ell(640, 1048, 34, 7, '#6e1030', 0, 'opacity=".6"') + cat(636, 1046, 1.22, '#2a2034');
  // 吊燈
  a += path('M430 672h40l6 18h-52z', '#4a3a4f', 5) + path('M364 748q6-60 86-62q80 2 86 62z', '#1f7a6a', 6.5) + path('M480 690q50 12 56 58h-34q2-34-22-58z', '#0e3a3c', 0, 'opacity=".7"') + line('M382 736q8-34 50-38', '#8ff0d0', 5) + ell(450, 748, 86, 15, '#fff3c8', 6) + glow(450, 756, 150, '#ffe08a', .85, 90, 'lamp') + ell(450, 750, 46, 7, '#fffdf0');
  a += steam(300, 700, 80, '#fff3dc', .14);
  // 上下壓暗：讓字標與按鈕清楚
  a += rect(0, -60, 900, 560, lg([[0, '#0a0a1c', .55], [.7, '#0a0a1c', .25], [1, '#0a0a1c', 0]])) + rect(0, 1150, 900, 460, lg([[0, '#08070f', 0], [.5, '#08070f', .7], [1, '#08070f', .92]]));
  return a;
}

export function logoArt(k) {
  const { lg, path, line, circ, ell, glow, text, g } = k;
  // 100x100 字格手工筆畫
  const HE = 'M37 17H99M85 17V82Q85 95 70 94L64 91M7 92Q20 82 27 62';
  const PAI = 'M17 8V50Q16 78 3 95M35 6V31M17 31H46M17 56H37V95M75 3L68 15M54 18H96V50H54zM54 34H96M75 18V46Q73 59 55 65M47 71H101M82 58V97';
  const YE = 'M5 22H96M33 27Q25 46 5 60M22 48V97M61 27Q55 46 40 58M57 39H85Q80 76 38 97M56 54L67 63M53 68Q70 88 97 96';
  const drop = (x, y, s, r) => `<path d="M0-13C5-4 9 0 9 6A9 9 0 0 1-9 6C-9 0-5-4 0-13z" transform="translate(${x} ${y}) rotate(${r}) scale(${s})"`;
  const face = lg([[0, '#fffbe6'], [.45, '#ffe08a'], [1, '#ff9a3c']], 0, 0, 0, 100, 1);
  const glyph = (d, extra, x, y, s, r) => {
    const lay = (c, w, dx, dy, ex = '') => `<g transform="translate(${dx} ${dy})" stroke="${c}" stroke-width="${w}" fill="none" ${ex}><path d="${d}"/>${extra(c, w)}</g>`;
    return g(lay(L, 25, 1.5, 3) + lay('#8f1638', 17, 2, 5) + lay('#e8364a', 16.5, 0, 1.5) + lay(L, 12.5, 0, 0) + lay(face, 10, 0, 0) + `<path d="${d}" transform="translate(-1.6 -1.8)" fill="none" stroke="#fff" stroke-width="2" opacity=".85"/>`, `transform="translate(${x} ${y}) rotate(${r}) scale(${s})"`);
  };
  const heX = (c, w) => drop(18, 20, 1, -38) + ` fill="${c}" stroke-width="${Math.max(0, w - 9)}"/>` + drop(12, 46, 1, -38) + ` fill="${c}" stroke-width="${Math.max(0, w - 9)}"/>` + `<rect x="43" y="35" width="28" height="36" rx="4" fill="${w > 11 ? c : 'none'}" stroke-width="${w > 11 ? w : 6}"/>`;
  const yeX = (c, w) => `<path d="M46-7A12 12 0 1 0 60 9A13 13 0 0 1 46-7z" fill="${c}" stroke-width="${Math.max(0, w - 9)}"/>`;
  let a = glow(390, 170, 380, '#ff4f5e', .42, 190, 'neon');
  // 背後扇形牌與籌碼
  a += g(path('M-46-64q0-8 8-8h76q8 0 8 8V64q0 8-8 8h-76q-8 0-8-8z', '#35c9b8', 6) + path('M-34-58h68V58h-68z', 'none', 0, 'stroke="#12141f" style="stroke-width:4" opacity=".45"'), 'transform="translate(98 100) rotate(-24)"') + g(path('M-46-64q0-8 8-8h76q8 0 8 8V64q0 8-8 8h-76q-8 0-8-8z', '#fff3dc', 6) + text(-24, -34, 'A', 38, '#d63a3f'), 'transform="translate(676 78) rotate(18)"');
  a += g(circ(4, 5, 50, '#0e0a18') + circ(0, 0, 48, '#2f6fc0', 6) + [0, 60, 120, 180, 240, 300].map(r => `<path d="M-9-46h18l-3 13h-12z" fill="#fff3dc" transform="rotate(${r})"/>`).join('') + circ(0, 0, 29, '#1f3f86', 4), 'transform="translate(706 246)"');
  // 河流霓虹底線
  const rv = 'M60 298Q130 268 200 294T340 294T480 294T620 292Q660 284 690 300', r2 = 'M150 322Q200 304 250 320T350 320T450 320T560 318';
  a += line(rv, L, 22) + line(rv, '#1c7a78', 14) + line(rv, '#35c9b8', 9) + line(rv, '#e0fff4', 3, 'class="neon"') + line(r2, L, 15) + line(r2, '#35c9b8', 6) + line(r2, '#e0fff4', 2, 'class="neon"');
  a += glyph(HE, heX, 52, 62, 2.05, -4) + glyph(PAI, () => '', 280, 40, 2.15, 0) + glyph(YE, yeX, 518, 56, 2.05, 4);
  // 「口」化成一張小牌，牌心黑桃
  a += g(path('M43 39q0-4 4-4h20q4 0 4 4v28q0 4-4 4h-20q-4 0-4-4z', '#fff8e8', 2.5) + path('M57 41C54 47 47 50 47 56q0 5 5 5q3 0 4-2q0 5-3 7h8q-3-2-3-7q1 2 4 2q5 0 5-5c0-6-7-9-10-15z', L), 'transform="translate(52 62) rotate(-4) scale(2.05)"');
  return a;
}
