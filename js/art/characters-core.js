// 角色繪圖核心：平滑曲線、筆刷線、賽璐珞分色、五官
export const LINE = '#1a1420', RIM = '#63e3da';
let uid = 0;
const r1 = n => { const v = Math.round(n * 10) / 10; return Object.is(v, -0) ? 0 : v };
const pts = s => s.trim().split(/\s+/).map(t => { const c = t.endsWith('!'), [x, y] = (c ? t.slice(0, -1) : t).split(',').map(Number); return { x, y, c } });

/** 點列 → 平滑貝茲路徑；點後加 ! 為尖角 */
export function S(s, open, q = 1) {
  const r1 = n => { const v = Math.round(n * q * 10) / q / 10; return Object.is(v, -0) ? 0 : v };
  if (typeof s === 'string') { if (/^M/.test(s)) return s; s = pts(s) }
  const n = s.length, tan = s.map((p, i) => {
    if (p.c || (open && (i === 0 || i === n - 1))) return null;
    const a = s[(i - 1 + n) % n], b = s[(i + 1) % n], l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return [(b.x - a.x) / l, (b.y - a.y) / l];
  });
  let cx = r1(s[0].x), cy = r1(s[0].y), d = `M${cx} ${cy}c`, first = 1;
  for (let i = 0; i < (open ? n - 1 : n); i++) {
    const p = s[i], q = s[(i + 1) % n], h = Math.hypot(q.x - p.x, q.y - p.y) * .36, t = tan[i], u = tan[(i + 1) % n];
    const a = t ? [p.x + t[0] * h, p.y + t[1] * h] : null, b = u ? [q.x - u[0] * h, q.y - u[1] * h] : null;
    const A = a || (b ? [p.x + (b[0] - p.x) * .4, p.y + (b[1] - p.y) * .4] : [p.x, p.y]);
    const B = b || (a ? [q.x + (a[0] - q.x) * .4, q.y + (a[1] - q.y) * .4] : [q.x, q.y]);
    for (const [x, y] of [A, B, [q.x, q.y]]) { const X = r1(x - cx), Y = r1(y - cy); d += (first || X < 0 ? '' : ' ') + X + (Y < 0 ? '' : ' ') + Y; first = 0 }
    cx = r1(q.x); cy = r1(q.y);
  }
  return d + (open ? '' : 'z');
}
/** 純色塊 */
export const F = (s, fill, a) => `<path d="${S(s)}" fill="${fill}"${a ? ` opacity="${a}"` : ''}/>`;
/** 有粗細變化的墨線。k: 0 兩端尖、1 起筆粗、-1 收筆粗 */
export function I(s, w = 2.6, col = LINE, k = 0) {
  const p = pts(s), n = p.length, L = [], R = [];
  if (n === 3 && !k) {
    const [a, b, c] = p, l = Math.hypot(c.x - a.x, c.y - a.y) || 1, nx = -(c.y - a.y) / l * w, ny = (c.x - a.x) / l * w, X = 2 * b.x - (a.x + c.x) / 2, Y = 2 * b.y - (a.y + c.y) / 2, f = (x, y) => r1(x) + ' ' + r1(y);
    return `<path d="M${f(a.x, a.y)}Q${f(X + nx, Y + ny)} ${f(c.x, c.y)}Q${f(X - nx, Y - ny)} ${f(a.x, a.y)}" fill="${col}"/>`;
  }
  p.forEach((q, i) => {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, t = i / (n - 1);
    const v = (k > 0 ? 1 - t : k < 0 ? t : Math.sin(Math.PI * t)) * w / 2, nx = -(b.y - a.y) / l * v, ny = (b.x - a.x) / l * v;
    if (v < .01) L.push({ x: q.x, y: q.y, c: 1 });
    else { L.push({ x: q.x + nx, y: q.y + ny, c: q.c }); R.unshift({ x: q.x - nx, y: q.y - ny, c: q.c }) }
  });
  return `<path d="${S(L.concat(R))}" fill="${col}"/>`;
}
/** 等寬線 */
export const T = (s, w = 2.4, col = LINE, x = '') => `<path d="${S(s, 1)}" fill="none" stroke="${col}" stroke-width="${w}" ${x}/>`;
/**
 * 主要部件：底色＋右下陰影＋右緣冷光＋外框（右下較重）
 * o: {sx,sy 陰影位移, rim 顏色|0, rx 冷光寬, in 內部細節, w 線寬, x 額外（不裁切、線下）}
 */
export function P(s, fill, shade, o = {}) {
  const id = 'k' + (++uid).toString(36), u = (x, y, f) => `<use href="#${id}"${x ? ` x="${x}"` : ''}${y ? ` y="${y}"` : ''} ${f}/>`;
  const w = o.w ?? 3.6, rim = o.rim === 0 ? null : o.rim || RIM, sx = o.sx ?? -9, sy = o.sy ?? -4, rx = o.rx ?? 2.6;
  P.id = id; const sw = w === 3.6 ? '' : ` stroke-width="${w}"`; // 根節點預設 3.6
  return `<clipPath id="c${id}"><path id="${id}" d="${S(s, 0, w > 2.9 ? .1 : 1)}"/></clipPath>` +
    (w ? u(1, 1.2, `stroke="${LINE}"${sw}`) : '') +
    `<g clip-path="url(#c${id})">` + u(0, 0, `fill="${rim || shade}"`) + (rim ? u(-rx - w / 2, .6, `fill="${shade}"`) : '') + u(sx, sy, `fill="${fill}"`) + (o.in || '') + '</g>' +
    (w ? u(0, 0, `fill="none" stroke="${LINE}"${sw}`) : '');
}
export const cast = (id, x, y, fill) => `<use href="#${id}" x="${x}" y="${y}" fill="${fill}"/>`;
export const G = (t, s) => `<g transform="${t}">${s}</g>`;

export const SKIN = {
  fair: { b: '#fbd9bd', s: '#e0a08c', h: '#fff0dc', l: '#7a3b3c', r: '#f28f82' },
  mid: { b: '#f2c197', s: '#cd8a6c', h: '#ffe0b8', l: '#6b3430', r: '#e87f68' },
  tan: { b: '#dda071', s: '#ad6a50', h: '#f8c993', l: '#552a2a', r: '#d0644e' },
  dark: { b: '#bd7b52', s: '#884c40', h: '#e3a570', l: '#40201f', r: '#ab4d3d' },
  pale: { b: '#f7dfd6', s: '#c79bab', h: '#fff6ec', l: '#6a3a50', r: '#e08a9a' },
};

export const MOOD = {
  idle: { b: 0, a: 0, o: 1, lx: 0, ly: 0, p: 1, rot: 0, x: 0, y: 0 },
  think: { b: -1, bl: -5, a: .15, o: .88, lx: 3.2, ly: -3, p: 1, rot: 5, x: 3, y: 1 },
  happy: { b: -4, a: -.35, o: 1, arc: 1, lx: 0, ly: 0, p: 1, rot: -5, x: -1, y: -2 },
  angry: { b: 3.5, a: 1.15, o: .78, lid: 1, lx: -.5, ly: .8, p: .8, rot: 0, x: 0, y: 4 },
  shock: { b: -8, a: -.8, o: 1.42, lx: 0, ly: 0, p: .5, rot: 2, x: 2, y: -4 },
  allin: { b: 1.5, a: .85, o: .95, lid: .6, lx: -.6, ly: -.6, p: 1.08, rot: -6, x: -2, y: 2, fire: 1 },
};

/** 單眼。e=[cx,cy,w,h,外眼角上揚]，d=-1 左(遠)眼、1 右(近)眼 */
export function eye(e, d, c, m, sk) {
  let [cx, cy, w, h, t = 0] = e; const E = c.eye, H = h * m.o;
  const ix = cx - d * w / 2, ox = cx + d * w / 2, iy = cy + t * .35, oy = cy - t, lash = E.lash || 2.6;
  if (m.arc || (c.squint && m !== MOOD.shock && m !== MOOD.angry && m !== MOOD.allin)) {
    const k = m.arc ? 1 : .8;
    return I(`${ix},${cy + 2} ${cx - d * w * .22},${cy - h * .42 * k} ${cx + d * w * .2},${cy - h * .4 * k} ${ox},${cy + 2}`, lash + 2.2) +
      (E.fem ? I(`${ox - d * 2},${cy - 1} ${ox + d * 5},${cy - 3}`, 3, LINE, 1) : '');
  }
  const li = (m.lid || 0) * H * .42, yi = iy - H * .72 + li, yo = oy - H * .7 - (m.lid || 0) * .5 + (E.droop || 0);
  const up = `C${r1(ix + d * w * .14)} ${r1(yi)} ${r1(ox - d * w * .3)} ${r1(yo)} ${r1(ox)} ${r1(oy)}`;
  const shape = `M${r1(ix)} ${r1(iy)}${up}C${r1(ox - d * w * .12)} ${r1(cy + H * .56)} ${r1(ix + d * w * .28)} ${r1(cy + H * .56)} ${r1(ix)} ${r1(iy)}Z`;
  const id = 'e' + (++uid).toString(36), R = E.r * (w / 20), ex = cx + d * w * -.02 + m.lx * w / 20 + (E.lx || 0), ey = cy - H * .08 + m.ly * h / 13, pr = R * .52 * m.p;
  const IR = m.p < .6 ? R * .72 : R;
  return `<clipPath id="${id}"><path d="${shape}"/></clipPath><path d="${shape}" fill="${m.fire ? '#fff6dc' : '#fdf8f2'}"/><g clip-path="url(#${id})">` +
    `<ellipse cx="${r1(ex)}" cy="${r1(ey)}" rx="${r1(IR * .93)}" ry="${r1(IR * 1.08)}" fill="${E.d || LINE}"/>` +
    `<ellipse cx="${r1(ex)}" cy="${r1(ey + IR * .34)}" rx="${r1(IR * .68)}" ry="${r1(IR * .62)}" fill="${m.fire ? '#ffb84d' : E.c}"/>` +
    `<ellipse cx="${r1(ex)}" cy="${r1(ey)}" rx="${r1(pr)}" ry="${r1(pr * 1.15)}" fill="${LINE}"/>` +
    `<path d="M${r1(ix)} ${r1(iy)}${up}l0 ${r1(2)}C${r1(ox - d * w * .3)} ${r1(yo + H * .26)} ${r1(ix + d * w * .14)} ${r1(yi + H * .26)} ${r1(ix)} ${r1(iy + 1)}Z" fill="#5b3a55" opacity=".38"/></g>` +
    `<circle cx="${r1(ex - R * .38)}" cy="${r1(ey - R * .38)}" r="${r1(Math.max(1.1, R * .29))}" fill="#fff"/>` +
    // 上眼線：外側較重
    `<path d="M${r1(ix - d * .8)} ${r1(iy + .6)}${up}l${d * (E.fem ? 3.5 : 1.2)} ${E.fem ? r1(-2.2 - (E.wing || 0)) : -.2}C${r1(ox - d * w * .26)} ${r1(yo - lash * 1.15)} ${r1(ix + d * w * .16)} ${r1(yi - lash * .75)} ${r1(ix - d * .8)} ${r1(iy + .6)}Z" fill="${LINE}"/>` +
    (E.fem > 1 ? I(`${ox - d * 3},${r1(yo + H * .3)} ${ox + d * 3},${r1(yo - 2)}`, 2.4, LINE, 1) : '') +
    I(`${r1(ix + d * w * .3)},${r1(cy + H * .4)} ${r1(cx + d * w * .2)},${r1(cy + H * .45)} ${r1(ox - d * 1)},${r1(oy + H * .16)}`, 1.5, sk.l) +
    (E.crease === 0 ? '' : I(`${r1(ix + d * w * .15)},${r1(yi - 1.2)} ${r1(cx + d * w * .12)},${r1((yi + yo) / 2 + H * .1 - lash - 2.6)} ${r1(ox)},${r1(oy - H * .3 - lash - .6)}`, 1.5, sk.l));
}
/** 眉。b={y,w,th,arch,tilt,c} */
export function brow(e, d, c, m) {
  const b = c.brow, [cx, cy, w, h] = e, W = w * (b.w || 1.15), off = m.b + (d < 0 ? m.bl || 0 : 0), a = m.a * (b.k || 1);
  const y = cy - h * .5 - b.y + off, xi = cx - d * W * .5, xo = cx + d * W * .56, yi = y + a * 4.6 + (b.tilt || 0), yo = y - a * 2 - (b.tilt || 0) * .3 + 1.5, xm = cx + d * W * .16, ym = (yi + yo) / 2 - b.arch - (a < 0 ? 1 : 0), t = b.th;
  const n = r1;
  return b.bushy
    ? F(`${n(xi)},${n(yi + t * .5)}! ${n(xi - d)},${n(yi - t * .6)}! ${n(xi + d * W * .2)},${n(yi - t * .55 - b.arch * .4)} ${n(xm)},${n(ym - t * .55)} ${n(xo - d * 3)},${n(yo - t * .5)}! ${n(xo)},${n(yo + t * .1)}! ${n(xo - d * 3)},${n(yo + t * .35)} ${n(xo - d)},${n(yo + t * .9)}! ${n(xm)},${n(ym + t * .5)}`, b.c)
    : F(`${n(xi)},${n(yi + t * .45)}! ${n(xi - d * .5)},${n(yi - t * .4)} ${n(xm)},${n(ym - t * .5)} ${n(xo)},${n(yo)}! ${n(xm)},${n(ym + t * .42)}`, b.c);
}
/** 嘴。c.mouth={x,y,w,lip} */
export function mouth(kind, c, sk) {
  const { x, y, lip, sh } = c.mouth, w = c.mouth.w * (/laugh|snarl|gasp|grin/.test(kind) ? c.mouth.big || 1 : 1), L = r1(x - w * .85), R = r1(x + w * 1.12), D = '#5a1426', id = 'm' + (++uid).toString(36), fl = lip || sk.s;
  const cav = (s, inner, bg = D) => `<clipPath id="${id}"><path d="${S(s)}"/></clipPath>` + (lip ? `<path d="${S(s)}" stroke="${lip}" stroke-width="5.4"/>` : '') +
    `<path d="${S(s)}" fill="${bg}"/><g clip-path="url(#${id})">${inner}</g><path d="${S(s)}" fill="none" stroke="${LINE}" stroke-width="2.3"/>`;
  const lips = (yl, yr, dip) => lip ? F(`${L + 2},${y + yl}! ${x - w * .3},${y - 3.6 + yl * .3} ${x - 1},${y - 2.2} ${x + w * .35},${y - 3.8 + yr * .3} ${R - 2},${y + yr}! ${x + w * .4},${y + 6 + dip} ${x - w * .3},${y + 6 + dip}`, lip) + F(`${x - w * .3},${y + 3.4 + dip * .6} ${x + w * .2},${y + 3.2 + dip * .6} ${x},${y + 5 + dip * .6}`, '#fff', .45) : I(`${x - w * .4},${y + 7 + dip} ${x},${y + 8 + dip} ${x + w * .5},${y + 7 + dip}`, 2.2, sh || sk.s);
  const tick = (px, py, q) => I(`${px - q},${py - 3} ${px + q * .6},${py} ${px - q * .2},${py + 3}`, 2, sk.l);
  const teeth = (yy, n = 5) => { let o = ''; for (let i = 1; i < n; i++) { const tx = L + (R - L) * i / n; o += `M${r1(tx)} ${y - 12}l${i < n / 2 ? .8 : -.6} 28` } return `<path d="${o}" stroke="#b99a9a" stroke-width="1" fill="none"/>` };
  switch (kind) {
    case 'smirk': return lips(1.5, -4, 0) + I(`${L},${y + 1.5} ${x},${y + 2} ${x + w * .6},${y - .8} ${R + 1},${y - 5.5}`, 3.2) + I(`${R},${y - 9} ${R + 4},${y - 5} ${R + 3},${y + .5}`, 2, sk.l);
    case 'smile': return lips(-1.5, -2.5, .5) + I(`${L},${y - 2} ${x - w * .2},${y + 2} ${x + w * .5},${y + 1.6} ${R},${y - 3}`, 3) + tick(R + 1, y - 3.5, 1.5);
    case 'flat': return lips(.4, 0, 0) + I(`${L},${y + .6} ${x},${y} ${R},${y + .3}`, 3);
    case 'frown': return lips(2, 2, 0) + I(`${L},${y + 3} ${x},${y - .8} ${R},${y + 3}`, 3) + I(`${L - 2},${y} ${L - 3},${y + 4}`, 1.8, sk.l);
    case 'side': return lip
      ? F(`${x - w * .75},${y}! ${x - w * .3},${y - 4} ${x},${y - 2.6} ${x + w * .25},${y - 3.6} ${x + w * .5},${y + .5}! ${x - 1},${y + 6}`, lip) + I(`${x - w * .8},${y} ${x - 1},${y + .8} ${x + w * .55},${y + .5}`, 2.6)
      : I(`${x - w * .75},${y + 1.5} ${x - w * .2},${y - 1.8} ${x + w * .3},${y - .2} ${x + w * .7},${y + 2.4}`, 3.6) + I(`${x - w * .3},${y + 6.5} ${x + w * .3},${y + 6.5}`, 2.2, sk.s) + tick(x + w * .85, y + 1, 1.4);
    case 'laugh': return cav(`${L - 1},${y - 5}! ${x - w * .2},${y - 2.6} ${x + w * .4},${y - 3} ${R + 1},${y - 6.5}! ${R - 2},${y + 5} ${x + w * .3},${y + 12.5} ${x - w * .35},${y + 11.5} ${L + 1},${y + 4}`,
      F(`${L - 3},${y - 8} ${R + 3},${y - 10} ${R},${y + .3} ${x},${y + 2.6} ${L},${y + 1}`, '#fffaf0') + `<ellipse cx="${x + 1}" cy="${y + 12}" rx="${w * .65}" ry="5.5" fill="#ee6a72"/>`) + tick(R + 2, y - 6, 1.6);
    case 'snarl': return cav(`${L + 1},${y + 6}! ${L + 2},${y - 1} ${x - w * .2},${y - 4.5} ${x + w * .4},${y - 4.5} ${R - 1},${y - 1.5} ${R + 1},${y + 6.5}! ${x + w * .3},${y + 5} ${x - w * .3},${y + 4.8}`,
      teeth(y, 6) + T(`${L},${y + 2.6} ${x},${y + .6} ${R},${y + 2.8}`, 1.6, '#6b3040'), '#fffaf0') + I(`${x - w * .4},${y + 10} ${x + w * .5},${y + 10}`, 2.2, sk.s) + I(`${R + 1},${y - 6} ${R + 5},${y} ${R + 4},${y + 5}`, 2, sk.l);
    case 'gasp': return cav(`${x - w * .5},${y - 2} ${x + 1},${y - 7} ${x + w * .68},${y - 2} ${x + w * .6},${y + 8} ${x + 1},${y + 13} ${x - w * .42},${y + 8}`,
      F(`${x - w},${y - 12} ${x + w},${y - 12} ${x + w * .7},${y - 3.6} ${x},${y - 2.8} ${x - w * .7},${y - 3.6}`, '#fffaf0') + `<ellipse cx="${x + 1}" cy="${y + 13}" rx="${w * .42}" ry="4.6" fill="#ee6a72"/>`);
    case 'grin': return cav(`${L},${y - 1.5}! ${x - w * .2},${y + .2} ${x + w * .5},${y - 2} ${R + 3},${y - 9}! ${R},${y + 2} ${x + w * .4},${y + 8.5} ${x - w * .3},${y + 8} ${L + 2},${y + 4}`,
      teeth(y, 6) + T(`${L},${y + 2} ${x},${y + 4.4} ${x + w * .6},${y + 2.6} ${R + 4},${y - 5}`, 1.5, '#6b3040') + F(`${x + w * .2},${y - 12} ${R + 6},${y - 14} ${R + 6},${y + 12} ${x + w * .5},${y + 12} ${x + w * .7},${y}`, '#c9a6b0', .45), '#fffaf0') + I(`${R + 1},${y - 13} ${R + 6},${y - 8} ${R + 5},${y - 1}`, 2.2, sk.l);
  }
  return '';
}

/* ── 手 ── 以 60×64 區域畫，再由 G 放置 ── */
const fing = (s, k, nail, o) => P(s, k.b, k.s, { w: 2.8, rim: 0, sx: -3, sy: -2, ...o }) + (nail || '');
const nl = (s, c) => c ? `<path d="${S(s)}" fill="${c}" stroke="${LINE}" stroke-width="1.6"/>` : '';
/** 托下巴沉思手（指尖朝上，貼著臉頰） */
export const handThink = (k, nail, bare) =>
  P(bare ? '-4,104! 10,72 15,56 14,42 17,30 24,24 40,24 50,32 50,46 47,62 54,104!' : '16,66! 14,46 16,32 24,24 40,24 50,32 50,46 46,66!', k.b, k.s, { w: 3, sx: -7, sy: -3 }) +
  fing('16,34 14,18 16,4 21,0 26,4 26,18 27,32', k, nl('18,7 21,-2 25,7 21,10', nail)) +
  fing('22,34 24,27 34,25 44,27 49,32 45,37 34,37 25,39', k) + fing('22,44 25,37 35,36 45,38 49,43 45,47 35,47 25,49', k) + fing('24,53 27,47 36,46 44,48 47,52 43,56 35,56 27,58', k) +
  fing('14,52 10,42 14,32 22,28 29,30 30,35 24,37 22,44 22,54', k, nl('24,29 31,30 31,35 25,35', nail));
/** 兩指夾籌碼高舉 */
export const chipArt = (c = '#ff4f5e', r = 15) => `<circle r="${r}" cx=".9" cy="1.2" fill="${LINE}" stroke="${LINE}" stroke-width="3"/><circle r="${r}" fill="${c}" stroke="${LINE}" stroke-width="2.8"/><circle r="${r * .8}" fill="none" stroke="#fff3dc" stroke-linecap="butt" stroke-width="${r1(r * .3)}" stroke-dasharray="${r1(r * .36)} ${r1(r * .4777)}"/><circle r="${r * .52}" fill="${c}" stroke="#fff3dc" stroke-width="1.4"/><path d="M0-4.6L3.6 0 0 4.6-3.6 0Z" transform="scale(${r / 15})" fill="#ffb84d"/>`;
export const handChip = (k, nail, col, bare) =>
  fing('30,36 25,10 27,-7 32,-11 37,-7 38,10 42,36', k, nl('28,-6 32,-17 36,-6 32,-3', nail)) + fing('41,38 38,12 40,-3 45,-6 49,-1 50,14 51,38', k, nl('41,-1 47,-13 49,0 45,2', nail)) +
  G('translate(26 13)', chipArt(col, 18)) +
  P(bare ? '2,112! 12,80 15,62 12,48 16,37 27,32 43,31 54,38 54,54 49,68 58,112!' : '16,72! 12,52 15,38 27,32 43,31 54,38 54,54 47,72!', k.b, k.s, { w: 3, sx: -7, sy: -3 }) +
  fing('29,43 34,36 45,34 54,37 57,42 52,47 39,48', k) + fing('29,54 34,48 45,46 53,49 55,54 50,58 37,59', k) +
  fing('14,58 9,45 12,32 20,22 28,16 34,19 34,26 27,34 24,43 27,56', k, nl('25,20 34,11 35,22 29,26', nail));

/* ── 心情小道具 ── */
export const drop = (x, y, s = 1) => G(`translate(${x} ${y}) scale(${s})`, `<path d="M0-9C5-2 6 2 5 5A5.4 5.4 0 0 1-5 5C-6 2-5-2 0-9Z" fill="#8fe6ff" stroke="${LINE}" stroke-width="2.2"/><path d="M-2 2q0 4 3 4" stroke="#fff" stroke-width="1.8" fill="none"/>`);
export const vein = (x, y) => G(`translate(${x} ${y})`, `<path d="M-9-3Q-3-3-3-9M3-9Q3-3 9-3M9 3Q3 3 3 9M-3 9Q-3 3-9 3" fill="none" stroke="${LINE}" stroke-width="6.4"/><path d="M-9-3Q-3-3-3-9M3-9Q3-3 9-3M9 3Q3 3 3 9M-3 9Q-3 3-9 3" fill="none" stroke="#ff4f5e" stroke-width="3.4"/>`);
