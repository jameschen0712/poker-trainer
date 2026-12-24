// 場景共用畫具：手繪線條、光暈漸層、濕地倒影、窗燈、招牌、台式小物。
export const LINE = '#1a1420';
export const FONT = "'Noto Sans TC','Noto Sans CJK TC','PingFang TC','Microsoft JhengHei',sans-serif";
let N = 0;
const f = n => Math.abs(n) >= 60 ? Math.round(n) : Math.round(n * 10) / 10;

export function kit(seed = 7) {
  const uid = 'sc' + (++N).toString(36) + '_';
  let s = seed, n = 0, defs = '';
  const memo = {};
  const rnd = (a = 0, b = 1) => a + (b - a) * ((s = (s * 16807) % 2147483647) / 2147483647);
  const pick = a => a[Math.floor(rnd() * a.length)];
  const def = (key, make) => memo[key] || (defs += make(memo[key] = uid + (n++)), memo[key]);
  const stop = a => a.map(([o, c, p]) => `<stop offset="${o}" stop-color="${c}"${p == null ? '' : ` stop-opacity="${p}"`}/>`).join('');
  // 漸層：stops=[[offset,color,opacity]]，預設由上往下
  const lg = (st, x1 = 0, y1 = 0, x2 = 0, y2 = 1, u) => `url(#${def('l' + st + [x1, y1, x2, y2, u], i => `<linearGradient id="${i}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"${u ? ' gradientUnits="userSpaceOnUse"' : ''}>${stop(st)}</linearGradient>`)})`;
  const rg = (st, cx = .5, cy = .5, r = .5) => `url(#${def('r' + st + [cx, cy, r], i => `<radialGradient id="${i}" cx="${cx}" cy="${cy}" r="${r}">${stop(st)}</radialGradient>`)})`;
  const clip = d => `url(#${def('c' + d, i => `<clipPath id="${i}"><path d="${d}"/></clipPath>`)})`;
  const pat = (w, h, body, ex = '') => `url(#${def('p' + w + h + body + ex, i => `<pattern id="${i}" width="${w}" height="${h}" patternUnits="userSpaceOnUse" ${ex}>${body}</pattern>`)})`;
  // 重複物件：放進 defs，以 <use> 引用
  const sym = (key, make) => def('s' + key, i => `<g id="${i}">${make()}</g>`);
  const use = (id, x, y, t = '') => `<use href="#${id}" x="${f(x)}" y="${f(y)}"${t && ` transform="${t}"`}/>`;
  const sw = w => w ? ` stroke-width="${f(w)}"` : '';
  const at = e => e ? ' ' + e : '';
  const path = (d, fill, w = 0, ex = '') => `<path d="${d}" fill="${fill}"${sw(w)}${at(ex)}/>`;
  const line = (d, c, w = 3, ex = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${f(w)}"${at(ex)}/>`;
  const pts = a => { const big = Math.max(...a.map(p => Math.abs(p[0]))) > 60, r = big ? Math.round : f; let q; return a.map(p => { const c = [r(p[0]), r(p[1])], o = q ? 'l' + f(c[0] - q[0]) + (c[1] < q[1] ? '' : ' ') + f(c[1] - q[1]) : 'M' + c.join(' '); q = c; return o; }).join('') + 'z'; };
  const poly = (a, fill, w = 0, ex = '') => path(pts(a), fill, w, ex);
  // 手繪感矩形：四角微抖
  const rect = (x, y, w, h, fill, lw = 0, ex = '') => {
    const j = lw ? Math.min(2, w / 30, h / 30) : 0, q = () => rnd(-j, j);
    return poly([[x + q(), y + q()], [x + w + q(), y + q()], [x + w + q(), y + h + q()], [x + q(), y + h + q()]], fill, lw, ex);
  };
  const rr = (x, y, w, h, r, fill, lw = 0, ex = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${r}" fill="${fill}"${sw(lw)}${at(ex)}/>`;
  const circ = (x, y, r, fill, lw = 0, ex = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${sw(lw)}${at(ex)}/>`;
  const ell = (x, y, a, b, fill, lw = 0, ex = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(a)}" ry="${f(b)}" fill="${fill}"${sw(lw)}${at(ex)}/>`;
  const shade = (d, o = .3) => path(d, '#0e0820', 0, `opacity="${o}"`);
  const glow = (x, y, r, c, o = .6, ry = r, cls = '') => cls ? `<g class="${cls}">${glow(x, y, r, c, o, ry)}</g>` : ell(x, y, r, ry, rg([[0, c, 1], [.25, c, .55], [.6, c, .16], [1, c, 0]]), 0, `opacity="${o}"`);
  const text = (x, y, t, size, fill, ex = '') => `<text x="${f(x)}" y="${f(y)}" font-size="${f(size)}" fill="${fill}"${at(ex)}>${t}</text>`;
  const vtext = (x, y, t, size, fill, ex = '', gap = 1.08) => `<g ${ex}>${[...t].map((c, i) => text(x, y + i * size * gap, c, size, fill)).join('')}</g>`;
  const g = (body, ex = '') => `<g ${ex}>${body}</g>`;
  // 直向倒影：一疊水平波紋，越往下越碎、越淡
  const refl = (x, y, len, w, c, o = .5) => {
    let d = '', yy = y;
    while (yy < y + len) {
      const t = (yy - y) / len, ww = w * rnd(.45, 1) * (1 + t * .6), h = 12 + t * 13, x0 = x - ww / 2 + rnd(-w, w) * (.06 + t * .16);
      const i = Math.round; d += `M${i(x0)} ${i(yy)}q${i(ww * .3)}-${i(h)} ${i(ww * .55)}-${i(h * .4)}t${i(ww * .45)} ${i(h * .5)}q-${i(ww * .4)} ${i(h * .9)}-${i(ww)}-1z`;
      yy += 12 + t * 26 + rnd(0, 3);
    }
    return path(d, lg([[0, c, 1], [.45, c, .5], [1, c, 0]]), 0, `opacity="${o}"`);
  };
  // 一片亮著的小窗，合併成單一 path
  const wins = (x, y, cols, rows, dx, dy, w, h, p = .5) => {
    let d = '', px, py;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (rnd() < p) { const X = Math.round(x + c * dx), Y = Math.round(y + r * dy); d += (px == null ? `M${X} ${Y}` : `m${X - px} ${Y - py}`) + `h${w}v${h}h-${w}z`; px = X; py = Y; }
    return d;
  };
  // 遠方樓群
  const tower = (x, y, w, base, col, win, p = .4, o = {}) => {
    const dx = o.dx || 9, dy = o.dy || 12, cs = Math.floor((w - 8) / dx), rs = Math.floor((base - y - 14) / dy);
    return path(`M${x} ${base}V${y}h${w}V${base}z` + (o.cap ? `M${x + w * .2} ${y}v-${o.cap}h${w * .6}v${o.cap}z` : ''), col)
      + path(`M${x + w * .72} ${y}h${f(w * .28)}V${base}h-${f(w * .28)}z`, '#0a0a20', 0, 'opacity=".22"')
      + (cs > 0 && rs > 0 ? path(wins(x + (w - cs * dx) / 2 + 1, y + 10, cs, rs, dx, dy, o.w || 4, o.h || 5, p), win, 0, `opacity="${o.o || .75}"`) : '')
      + (o.mast ? line(`M${x + w / 2} ${y - (o.cap || 0)}v-${o.mast}`, col, 3) + circ(x + w / 2, y - (o.cap || 0) - o.mast, 3, '#ff4f5e', 0, 'class="lamp"') : '');
  };
  // 鎢絲燈泡（含光暈）
  const bulb = (x, y, r = 9, c = '#ffb84d', gr = 90, o = .55) => glow(x, y, gr, c, o)
    + rect(x - r * .45, y - r * 1.9, r * .9, r * 1.1, '#3a2b35', 2) + circ(x, y, r, '#fff3dc', 2.5) + `<path d="M${f(x - r * .4)} ${f(y + r * .2)}l${f(r * .4)} ${f(-r * .5)}l${f(r * .4)} ${f(r * .5)}" fill="none" stroke="${c}" stroke-width="2"/>`;
  // 台式鐵窗
  const cage = (x, y, w, h, o = {}) => {
    const lit = o.lit !== false, inn = lit ? (o.c || '#ffc766') : '#28304f';
    let a = shade(`M${x} ${y + h}h${w + 16}l-6 26H${x + 12}z`, .28);
    a += rect(x, y, w, h, '#2a2036', 5) + rect(x + 8, y + 8, w - 16, h - 16, lit ? lg([[0, '#ffe3a0'], [1, inn]]) : lg([[0, '#3a4a70'], [1, inn]]));
    if (lit && o.curtain) a += path(`M${x + 8} ${y + 8}h${w * .3}q-4 ${h * .5}-${w * .2} ${h - 16}H${x + 8}z`, o.curtain) + path(`M${x + w - 8} ${y + 8}h-${w * .26}q4 ${h * .5} ${w * .18} ${h - 16}h${w * .08}z`, o.curtain) + line(`M${x + 18} ${y + 10}q0 ${h * .4}-4 ${h * .7}M${x + w - 18} ${y + 10}q0 ${h * .4} 4 ${h * .7}`, '#0e0820', 2.5, 'opacity=".3"');
    if (o.who) a += path(`M${x + w * .5} ${y + h - 9}q2-34 16-38q-10-8-6-20q8-13 21-3q8 14-5 23q16 6 17 38z`, '#7b4a3a', 0, 'opacity=".75"');
    a += line(`M${x + w / 2} ${y + 6}V${y + h - 6}M${x + 6} ${y + h * .3}h${w - 12}`, '#4a3b4f', 5);
    // 外凸的窗籠
    const L = x - 7, T = y + h * .1, W = w + 14, B = y + h + 9, nb = Math.max(4, Math.round(W / 15));
    let bars = ''; for (let i = 1; i < nb; i++) bars += `M${f(L + W * i / nb)} ${f(T)}V${f(B)}`;
    let orn = ''; const my = T + (B - T) * .5, k = Math.max(2, Math.round(W / 42)), cw = W / k;
    for (let i = 0; i < k; i++) { const cx = L + cw * (i + .5), q = cw * .36; orn += `M${f(cx - q)} ${f(my)}q${f(q)} 0 ${f(q)} ${f(-q)}q0 ${f(q)} ${f(q)} ${f(q)}q${f(-q)} 0 ${f(-q)} ${f(q)}q0 ${f(-q)} ${f(-q)} ${f(-q)}z`; }
    const bc = o.bar || '#7d6f86';
    const bi = sym('b' + bars, () => `<path d="${bars}"/>`), oi = sym('o' + orn, () => `<path d="${orn}"/>`), us = (i, c, w, e = '') => `<use href="#${i}" fill="none" stroke="${c}" stroke-width="${w}"${e}/>`;
    a += us(bi, LINE, 5, ' opacity=".5"') + us(bi, bc, 2.4) + us(oi, LINE, 5) + us(oi, bc, 2.6) + line(`M${L} ${f(T)}H${L + W}V${f(B)}H${L}z`, LINE, 8) + line(`M${L} ${f(T)}H${L + W}V${f(B)}H${L}z`, bc, 3.5);
    if (o.plant) for (let i = 0; i < o.plant; i++) a += pot(L + 20 + i * 33, B - 1, .55, i % 2 ? '#a8483c' : '#c9764a', i % 2 ? '#3f9a68' : '#2f7f63');
    // 小雨遮
    a += path(`M${x - 14} ${y - 4}L${x - 4} ${y - 22}H${x + w + 4}L${x + w + 14} ${y - 4}z`, o.hood || '#3f6f74', 4.5) + shade(`M${x - 14} ${y - 4}l4-7h${w + 20}l4 7z`, .35);
    return a;
  };
  const pot = (x, y, k = 1, c = '#b5563c', leaf = '#2f8a63', fl) => {
    const sk = f(k);
    const id = sym('pot' + [sk, c, leaf, fl], () => {
    let a = '';
    for (const [dx, dy, r] of [[-22, -52, -40], [20, -56, 38], [-10, -70, -16], [9, -74, 14], [-30, -34, -65], [30, -36, 65]])
      a += `<path d="M0 0q-13-18 0-40q13 22 0 40z" transform="translate(${dx * .5} -28) rotate(${r}) scale(1.05)" fill="${leaf}" stroke-width="${f(3.2 / Math.sqrt(k))}"/>`;
    if (fl) for (const [dx, dy] of [[-20, -60], [4, -72], [22, -54], [-4, -46]]) a += circ(dx, dy, 7, fl, 2.5) + circ(dx, dy, 2.2, '#ffd98a');
    a += path('M-20-30h40l-6 30h-28z', c, 4 / Math.sqrt(k)) + path('M-23-36h46v9h-46z', c, 4 / Math.sqrt(k)) + shade('M8-28h12l-6 28h-10z', .3);
    return a;
    });
    return use(id, 0, 0, `translate(${f(x)} ${f(y)}) scale(${k})`);
  };
  // 冷氣室外機
  const ac = (x, y, k = 1, c = '#b9b3b8') => g(line('M8 62v18l64-4M72 62v16', LINE, 8) + line('M8 62v18l64-4M72 62v16', '#6b5a6d', 3) + path('M0 0h84v62h-84z', c, 5) + shade('M62 2h20v58h-20zM2 50h60v10h-60z', .28) + circ(32, 30, 23, '#3b3346', 3.5) + line('M32 9v42M11 30h42M17 15l30 30M47 15l-30 30', '#8d8494', 1.8) + circ(32, 30, 12, 'none', 0, 'stroke="#8d8494" stroke-width="1.8"') + circ(32, 30, 5, '#8d8494') + line('M67 12h11M67 19h11M67 26h11', '#4a4152', 2.5) + line('M4 4h56', '#efe7e2', 2.5, 'opacity=".7"'), `transform="translate(${x} ${y}) scale(${k})"`);
  // 紅塑膠凳／疊凳
  const stool = (x, y, k = 1, count = 1, c = '#d63a3f', hi = '#ff7a68', dk = '#8e2038') => use(sym('st' + count + c, () => {
    let a = '';
    a += path('M-34-66L-46 0h15l9-40h44l9 40h15L34-66z', c, 5) + path('M34-66L46 0H31l-9-40h-14v-22z', dk) + path('M-22-40h44l-3-13h-38z', dk, 3) + line('M-32-60L-42-5', hi, 3.5);
    for (let i = 0; i < count; i++) { const t = -66 - i * 15; a += path(`M-38 ${t}q0-14 10-14h56q10 0 10 14l2 9h-80z`, c, 5) + path(`M12 ${t - 12}h16q8 0 8 12l2 7H14z`, dk, 0, 'opacity=".75"') + line(`M-31 ${t - 3}q0-7 7-7h26`, hi, 3.5); }
    return a;
  }), 0, 0, `translate(${x} ${y}) scale(${k})`);
  // 有椅背的紅塑膠椅（正背面，近景用）
  const chair = (x, y, k = 1, c = '#b32d3c', dk = '#701a34', hi = '#f0625a') => g(
    path('M-62-104L-78 40h26l14-112h76l14 112h26L62-104z', dk, 5) + path('M-66-96q0-14 14-14h104q14 0 14 14l6 24q0 12-14 12h-116q-14 0-14-12z', c, 5)
    + path('M-60-240q-2-28 26-30h68q28 2 26 30l-6 140h-108z', c, 6) + path('M24-268h10q28 2 26 30l-6 136h-24z', dk, 0, 'opacity=".8"')
    + path('M-32-240h12v104h-10zM-6-242h12v106h-12zM20-240h12l-2 104h-10z', '#2a1026', 4) + line('M-50-108l-3-126q0-24 20-26h50', hi, 5), `transform="translate(${x} ${y}) scale(${k})"`);
  // 瓦斯桶
  const gas = (x, y, k = 1, c = '#c9ccc4') => g(path('M-24-6v-62q0-22 24-22t24 22v62q0 8-24 8t-24-8z', c, 5) + path('M8-88q16 4 16 20v62q0 6-16 7z', '#4b5068', 0, 'opacity=".55"') + line('M-15-14v-52q2-12 9-14', '#fff3dc', 3.5, 'opacity=".75"') + path('M-24-46h48v14h-48z', '#d6503f', 3) + path('M-14-90v-18h28v18', 'none', 0, `stroke="${LINE}" stroke-width="9"`) + line('M-14-90v-18h28v18', c, 3.5) + path('M-5-104h10v14h-10z', '#d9a63c', 2.5), `transform="translate(${x} ${y}) scale(${k})"`);
  // 小貓
  const cat = (x, y, k = 1, c = '#2c2236', rim = '#ffb84d') => g(path('M-16 0q-6-30 6-44q-8-10-5-24l9 7q7-3 14 0l9-7q4 15-5 25q15 14 13 43z', c, 4) + `<path d="M20-3q22 2 20-20q-1-9-8-6" fill="none" stroke="${LINE}" stroke-width="12"/><path d="M20-3q22 2 20-20q-1-9-8-6" fill="none" stroke="${c}" stroke-width="6"/>` + line('M-13-2q-5-26 6-41q-7-8-5-18', rim, 2.5) + path('M-7-52l5 1l-4 3zM10-52l-5 1l4 3z', '#ffd98a', 1), `transform="translate(${x} ${y}) scale(${k})"`);
  // 燈箱招牌（正面），vertical 直書
  const sign = (x, y, w, h, bg, t, col, o = {}) => {
    const d = o.d || 9, vt = o.v, k = o.lw || 4.5;
    const size = o.size || (vt ? Math.min(w * .74, h / ([...t].length * 1.1 + .25)) : Math.min(h * .72, w / ([...t].length * 1.08)));
    let a = o.glow ? glow(x + w / 2, y + h / 2, Math.max(w, h) * .95, o.glow, o.go || .4, 0 || h * .95, 'neon') : '';
    a += poly(o.right ? [[x + w, y], [x + w + d, y - d * .5], [x + w + d, y + h - d * .5], [x + w, y + h]] : [[x, y], [x - d, y - d * .5], [x - d, y + h - d * .5], [x, y + h]], '#241a30', k);
    a += rect(x, y, w, h, bg, k) + (w < 32 ? '' : line(`M${x + 6} ${y + 6}h${w - 12}v${h - 12}h-${w - 12}z`, o.in || col, Math.max(1.6, k * .5), 'opacity=".65"'));
    a += vt ? vtext(x + w / 2, y + (h - [...t].length * size * 1.1) / 2 + size * .9, t, size, col, o.ex, 1.1) : text(x + w / 2, y + h / 2 + size * .36, t, size, col, o.ex || '');
    return a;
  };
  // 同一路徑描兩次（深色外框＋亮線）
  const dbl = (d, w1, c, w2, op = 1) => { const i = sym('d' + d, () => `<path d="${d}"/>`); return `<use href="#${i}" fill="none" stroke-width="${w1}" opacity="${op}"/><use href="#${i}" fill="none" stroke="${c}" stroke-width="${w2}"/>`; };
  const wrap = (...a) => svg(...a).replace(/(^|[^\d.])0\.(?=\d)/g, '$1.').replace(/ x="0" y="0"/g, '').replace(/(d="[^"]*")/g, m => m.replace(/ -/g, '-'));
  const svg = (body, vb, par, shift, extra = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" preserveAspectRatio="${par}" ${extra}aria-hidden="true">${shift ? `<style>@media(min-aspect-ratio:3/4){.${uid}s{transform:translateY(${shift[0]}px)}}@media(min-aspect-ratio:1/1){.${uid}s{transform:translateY(${shift[1]}px)}}@media(min-aspect-ratio:7/5){.${uid}s{transform:translateY(${shift[2]}px)}}</style>` : ''}<defs>${defs}</defs><g ${shift ? `class="${uid}s" ` : ''}stroke="${LINE}" stroke-width="0" stroke-linejoin="round" stroke-linecap="round" font-family="${FONT}" font-weight="900" text-anchor="middle">${body}</g></svg>`;
  // 磚牆紋
  const brick = (d, c, o = .42, w = 48, h = 22) => path(d, pat(w, h * 2, line(`M0 1H${w}M0 ${h + 1}H${w}M10 1v${h}M${w / 2 + 10} ${h + 1}v${h}`, c, 1.6)), 0, `opacity="${o}"`);
  // 裊裊熱氣
  const steam = (x, y, h, c = '#fff3dc', o = .3) => g([0, 1, 2].map(i => line(`M${x + i * 22 - 22} ${y - i * 9}q-22-${h * .22} 0-${h * .4}t-4-${f(h * (.42 + i * .07))}`, c, 9 - i * 2, `opacity="${o}"`)).join(''), 'class="drift"');
  return { dbl, sym, use, defs: () => defs, brick, steam, uid, f, rnd, pick, lg, rg, clip, pat, path, line, poly, rect, rr, circ, ell, shade, glow, text, vtext, g, refl, wins, tower, bulb, cage, pot, ac, stool, chair, gas, cat, sign, wrap };
}
