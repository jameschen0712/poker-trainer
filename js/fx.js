// 河牌夜：動畫特效。所有函式回傳 Promise，任何情況都會 resolve（完成、skip、逾時、元素被移除）。
// 設計：每個特效是一個 task，最終狀態寫在 t.fin()，收尾同步執行；task 結束後未完的流程直接丟棄。
const INK = '#1a1420', CREAM = '#fff3dc', AMBER = '#ffb84d', RED = '#ff4f5e', TEAL = '#35c9b8';
const MAX_NODES = 180, MAX_PARTS = 360;
const { min, max, abs, sin, cos, PI, random, round, hypot, sqrt } = Math;
const clamp = (v, a, b) => max(a, min(b, v));
const rnd = (a, b) => a + random() * (b - a);
const pick = a => a[random() * a.length | 0];
const E = { out: 'cubic-bezier(.16,1,.3,1)', in: 'cubic-bezier(.6,0,.9,.4)', io: 'cubic-bezier(.65,0,.35,1)', back: 'cubic-bezier(.34,1.56,.64,1)', slam: 'cubic-bezier(.7,0,.95,.6)' };

let rate = 1, forced = null, root = null;
const tasks = new Set(), owners = new WeakMap();
const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
const calm = () => forced ?? mq.matches;

// ---------- 核心 ----------
function layer() {
  if (!root) {
    root = document.createElement('div');
    root.id = 'fx-layer';
    root.setAttribute('aria-hidden', 'true');
  }
  if (!root.isConnected) document.body.appendChild(root);
  return root;
}

class Task {
  constructor(resolve) {
    this.resolve = resolve; this.over = false; this.anims = new Set(); this.nodes = []; this.fins = []; this.left = 0;
    tasks.add(this); this.keep(0);
  }
  // 逾時保險：依目前倍速，把期限延到「此刻＋ms＋緩衝」
  keep(ms) {
    if (this.over) return;
    const now = performance.now();
    this.left = max(this.left, now + ms / rate + 500);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.end(), this.left - now);
  }
  retime(k) {
    for (const a of this.anims) a.playbackRate = rate;
    const now = performance.now();
    this.left = now + max(0, this.left - now) * max(1, k);
    this.keep(0);
  }
  fin(fn) { this.fins.push(fn); }
  // 同一元素同一類特效只留最新一個
  own(el, key) {
    let m = owners.get(el);
    if (!m) owners.set(el, m = {});
    const old = m[key];
    if (old && old !== this) old.end();
    m[key] = this;
    this.fin(() => { if (m[key] === this) delete m[key]; });
  }
  add(cls, html = '', parent) {
    const n = document.createElement('div');
    n.className = cls;
    n.innerHTML = html;
    if (this.over) return n;
    if (!parent) {
      parent = layer();
      if (parent.childElementCount > MAX_NODES)
        for (const t of [...tasks]) { if (t !== this && t.nodes.length) t.end(); if (parent.childElementCount < MAX_NODES * .7) break; }
      this.nodes.push(n);
    }
    parent.appendChild(n);
    return n;
  }
  anim(el, frames, ms, o = {}) {
    if (this.over || !el) return this.over ? new Promise(() => {}) : Promise.resolve();
    return new Promise(res => {
      this.keep(ms + (o.delay || 0));
      const a = new Animation(new KeyframeEffect(el === NONE ? null : el, frames, { duration: ms, fill: 'both', easing: 'linear', ...o }), document.timeline);
      this.anims.add(a);
      a.onfinish = () => res();
      a.playbackRate = rate;
      a.play();
    });
  }
  wait(ms) { return this.anim(NONE, null, ms); }
  tick(ms, fn) {
    if (this.over) return new Promise(() => {});
    return new Promise(res => {
      this.keep(ms);
      let p = 0, last = performance.now();
      const step = now => {
        if (this.over) return;
        p = min(1, p + max(0, now - last) * rate / ms); last = now;
        fn(p);
        p < 1 ? requestAnimationFrame(step) : res();
      };
      requestAnimationFrame(step);
    });
  }
  end() {
    if (this.over) return;
    this.over = true;
    clearTimeout(this.timer);
    tasks.delete(this);
    for (const f of this.fins) try { f(); } catch (e) { console.error(e); }
    for (const a of this.anims) { a.onfinish = null; try { a.cancel(); } catch {} }
    for (const n of this.nodes) n.remove();
    this.anims.clear(); this.nodes = []; this.fins = [];
    this.resolve();
  }
}
const NONE = {};

function run(body, quiet) {
  return new Promise(resolve => {
    const t = new Task(resolve);
    const go = calm() ? quiet || (async () => {}) : body;
    // body 先同步跑到第一個 await，最終狀態（fin）一定已登記
    (async () => go(t))().then(() => t.end(), e => { console.error('[fx]', e); t.end(); });
    if (document.hidden) t.end();
  });
}

const isEl = e => e instanceof Element;
// 中心點、未旋轉尺寸、角度；接受元素、{x,y} 或 DOMRect
function box(e) {
  if (!e) return { x: innerWidth / 2, y: innerHeight * .4, w: 0, h: 0, a: 0 };
  if (!isEl(e)) return { x: e.x + (e.width || 0) / 2, y: e.y + (e.height || 0) / 2, w: e.width || 0, h: e.height || 0, a: 0 };
  const r = e.getBoundingClientRect();
  let a = 0, w = r.width, h = r.height;
  if (e.offsetWidth) {
    const cs = getComputedStyle(e), m = /^matrix\(([^,]+),([^,]+)/.exec(cs.transform);
    if (m) a = Math.atan2(+m[2], +m[1]) * 180 / PI;
    if (cs.rotate && cs.rotate !== 'none') a += parseFloat(cs.rotate) || 0;
    const c = abs(cos(a * PI / 180)), s = abs(sin(a * PI / 180));
    const k = r.width / (e.offsetWidth * c + e.offsetHeight * s) || 1;
    w = e.offsetWidth * k; h = e.offsetHeight * k;
  }
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w, h, a };
}
function place(n, x, y, w, h) {
  n.style.cssText += `;left:${x - w / 2}px;top:${y - h / 2}px;width:${w}px;height:${h}px`;
}
const tf = (x, y, r = 0, s = 1) => `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) rotate(${r.toFixed(1)}deg) scale(${s})`;
const punch = (t, el, k = 1.12, ms = 220) => isEl(el) ? t.anim(el, { scale: ['1', String(k), '.97', '1'] }, ms, { easing: 'ease-out' }) : null;
const hit = (o, ...a) => { try { o.onHit && o.onHit(...a); } catch (e) { console.error(e); } };

export function speed(x) {
  if (x === undefined) return rate;
  const old = rate;
  rate = clamp(+x || 1, .1, 20);
  for (const t of tasks) t.retime(old / rate);
  return rate;
}
export function skip() {
  for (const t of [...tasks]) t.end();
  return Promise.resolve();
}
// true/false 強制，null 跟隨系統
export function reduced(v) { if (v !== undefined) forced = v; return calm(); }
export const active = () => tasks.size;

// ---------- 牌 ----------
export function dealCard(fromEl, toEl, html = '', o = {}) {
  if (!isEl(toEl)) return Promise.resolve();
  const setup = t => {
    t.own(toEl, 'card');
    t.fin(() => { if (o.place !== false) toEl.innerHTML = html; toEl.style.visibility = ''; });
  };
  return run(async t => {
    setup(t);
    const A = box(fromEl), B = box(toEl);
    if (toEl.childElementCount) toEl.style.visibility = 'hidden';
    if (!B.w) return;
    const g = t.add('fx-card', `<div class="fx-card-shadow"></div><div class="fx-fit">${html}</div>`);
    place(g, B.x, B.y, B.w, B.h);
    const dx = A.x - B.x, dy = A.y - B.y, d = hypot(dx, dy) || 1;
    const side = (dx >= 0 ? 1 : -1) * min(70, d * .22), nx = dy / d * side, ny = -dx / d * side;
    const spin = (dx >= 0 ? 1 : -1) * (o.spin ?? 300), s0 = clamp(B.w ? 30 / B.w : 1, .45, 1), F = [];
    for (let i = 0; i <= 14; i++) {
      const p = i / 14, u = 1 - (1 - p) ** 2.1, k = 4 * u * (1 - u);
      F.push({ transform: tf(dx * (1 - u) + nx * k, dy * (1 - u) + ny * k, B.a + spin * (1 - u), s0 + (1.1 - s0) * u), offset: p });
    }
    const ms = o.ms || clamp(200 + d * .22, 220, 350);
    t.anim(g, { opacity: [0, 1, 1] }, ms * .4, { delay: o.delay || 0 });
    t.anim(g.firstChild, [{ opacity: 0, transform: 'translate(0,2px)' }, { opacity: .4, transform: 'translate(5px,16px)' }, { opacity: 0, transform: 'translate(0,2px)' }], ms * 1.15, { delay: o.delay || 0 });
    await t.anim(g, F, ms, { delay: o.delay || 0 });
    hit(o);
    const q = s => `translate3d(0,0,0) rotate(${B.a}deg) ${s}`;
    await t.anim(g, { transform: [q('scale(1.1)'), q('scale(1.05,.93)'), q('scale(.985,1.025)'), q('scale(1)')] }, 100, { easing: 'ease-out' });
  }, async t => { setup(t); if (o.place !== false) toEl.innerHTML = html; toEl.style.visibility = ''; await t.anim(toEl, { opacity: [0, 1] }, 120); });
}

export function flip(el, faceHtml = '', o = {}) {
  if (!isEl(el)) return Promise.resolve();
  return run(async t => {
    t.own(el, 'card');
    el.style.visibility = '';
    const back = el.innerHTML, cs = getComputedStyle(el), z = el.style.zIndex;
    const w = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), h = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    t.fin(() => { el.innerHTML = faceHtml; el.style.zIndex = z; });
    if (!(w > 0 && h > 0)) return;
    el.style.zIndex = 6;
    const q = o.slow ? 1.75 : 1; // 慢翻會放大：先用大尺寸畫，再縮到原大小，放大時才不會糊
    el.innerHTML = `<div class="fx-flip" style="width:${w * q}px;height:${h * q}px;margin:${(h - h * q) / 2}px ${(w - w * q) / 2}px"><div class="fx-fit fx-back">${back}<b class="fx-glint"><i></i></b></div><div class="fx-fit fx-front">${faceHtml}<b class="fx-glint"><i></i></b></div></div>`;
    const f = el.firstChild, [g1, g2] = f.querySelectorAll('.fx-glint i');
    const P = (r, s = 1, y = 0, tilt = 0) => `perspective(${w * 9}px) translate3d(0,${y}px,0) rotate(${tilt}deg) scale3d(${s / q},${s / q},${s / q}) rotateY(${r}deg)`;
    const glint = (n, ms, delay = 0) => t.anim(n, [{ transform: 'translateX(-160%) skewX(-18deg)' }, { transform: 'translateX(260%) skewX(-18deg)' }], ms, { delay, easing: 'ease-in-out' });
    if (o.slow) {
      // 河牌：抬起、掀一角、忍住、再翻
      const s = o.lift || 1.42, y = -h * .2;
      glint(g1, 620, 160);
      await t.anim(f, [{ transform: P(0) }, { transform: P(0, s, y, -3) }], 300, { easing: E.out });
      await t.anim(f, [{ transform: P(0, s, y, -3) }, { transform: P(52, s, y, 0) }], 520, { easing: E.io });
      await t.anim(f, { transform: [52, 45, 55, 46, 56, 49].map((r, i) => P(r, s + .01 * i, y, i % 2 ? 1.2 : -1.2)) }, 330);
      t.anim(f, [{ transform: P(49, s + .05, y) }, { transform: P(190, s + .18, y), offset: .75 }, { transform: P(180, s + .1, y) }], 330, { easing: E.out });
      glint(g2, 420, 170);
      await t.wait(150);
      hit(o);
      if (o.burst !== false) burst(el, 'star', { n: 9 });
      await t.wait(380);
      await t.anim(f, [{ transform: P(180, s + .1, y), easing: E.in }, { transform: P(180, .95), offset: .7 }, { transform: P(180) }], 230);
    } else {
      const ms = o.ms || 320;
      glint(g2, ms * .75, ms * .4);
      t.wait(ms * .5).then(() => hit(o));
      await t.anim(f, [{ transform: P(0), easing: 'ease-in' }, { transform: P(90, 1.14, -h * .07), offset: .42, easing: 'ease-out' }, { transform: P(188, 1.06, 0), offset: .8 }, { transform: P(180) }], ms);
      await t.wait(ms * .15);
    }
  }, async t => { t.own(el, 'card'); el.style.visibility = ''; el.innerHTML = faceHtml; hit(o); await t.anim(el, { opacity: [0, 1] }, 140); });
}

// 結束後元素維持 visibility:hidden；下次 dealCard/flip 會自動恢復
export function muck(el, o = {}) {
  const els = isEl(el) ? [el] : [...(el || [])].filter(isEl);
  if (!els.length) return Promise.resolve();
  const setup = t => els.forEach(e => { t.own(e, 'card'); t.fin(() => { e.style.visibility = 'hidden'; }); });
  return run(async t => {
    setup(t);
    const T = o.to ? box(o.to) : { x: innerWidth / 2, y: innerHeight * .4 };
    await Promise.all(els.map((e, i) => {
      const b = box(e), dx = T.x - b.x, dy = T.y - b.y, d = hypot(dx, dy) || 1, L = min(d, o.dist || 150), s = dx < 0 ? -1 : 1;
      const at = k => `${dx / d * L * k}px ${dy / d * L * k}px`;
      return t.anim(e, [
        { translate: '0px 0px', rotate: '0deg', scale: '1', opacity: 1, easing: 'ease-out' },
        { translate: at(-.05), rotate: `${-6 * s}deg`, scale: '1.04', opacity: 1, offset: .2, easing: 'cubic-bezier(.3,.6,.5,1)' },
        { translate: at(.8), rotate: `${s * (70 + i * 30)}deg`, scale: '.85', opacity: .9, offset: .75 },
        { translate: at(1), rotate: `${s * (95 + i * 30)}deg`, scale: '.75', opacity: 0 }], 300, { delay: i * 35 });
    }));
  }, async t => { setup(t); await Promise.all(els.map(e => t.anim(e, { opacity: [1, 0] }, 120))); });
}

// ---------- 籌碼 ----------
const CHIPS = [['#fff3dc', '#cbb796', RED], [RED, '#b32c42', CREAM], [TEAL, '#1f8579', CREAM], ['#4d5fc4', '#303c86', CREAM], [AMBER, '#c47a22', '#7a2b3a'], ['#3b3157', '#231b38', AMBER]];
function chipSvg(i) {
  const [c, d, m] = CHIPS[i % CHIPS.length];
  return `<svg viewBox="0 0 40 30"><path d="M2 12v6c0 6 8 10 18 10s18-4 18-10v-6z" fill="${d}" stroke="${INK}" stroke-width="2"/><path d="M8 20.500v5.500l6 1.700v-6zM26 21.700v6l6-1.700v-5.500z" fill="${m}"/><ellipse cx="20" cy="12" rx="18" ry="10" fill="${c}" stroke="${INK}" stroke-width="2"/><path d="M7 6.500l5 2.500M33 6.500l-5 2.500M7 17.500l5-2.500M33 17.500l-5-2.500" stroke="${m}" stroke-width="5"/><ellipse cx="20" cy="12" rx="9" ry="4.800" fill="${m}"/><path d="M10 5Q15 3.200 20 3.200" stroke="#fff" stroke-width="1.800" opacity=".8" fill="none" stroke-linecap="round"/></svg>`;
}
const chipCount = a => clamp(round(2 + Math.log2(1 + abs(+a || 0))), 3, 9);
const chipKind = (a, i) => { const top = a >= 100 ? 5 : a >= 40 ? 4 : a >= 15 ? 3 : a >= 5 ? 2 : 1; return max(0, top - (i % 3)); };
// 疊成緊密的小堆：第 i 顆的位置
const pile = (i, n) => { const cols = n > 6 ? 3 : n > 3 ? 2 : 1, c = i % cols, r = i / cols | 0; return [(c - (cols - 1) / 2) * 19 + (r % 2 ? 1.2 : -1), (c === 1 && cols === 3 ? 5 : 0) - r * 6 + 4]; };

export function chipsTo(fromEl, toEl, amount = 10, o = {}) {
  return run(async t => {
    const A = box(fromEl), B = box(toEl), n = o.n || chipCount(amount), S = o.size || 27, d = hypot(B.x - A.x, B.y - A.y), up = clamp(d * .3, 26, 90), ms = o.ms || clamp(210 + d * .25, 230, 330), all = [];
    for (let i = 0; i < n; i++) {
      const g = t.add('fx-chip', chipSvg(chipKind(+amount, i))), [px, py] = pile(i, n);
      const x1 = B.x + px * S / 24, y1 = B.y + py * S / 24, x0 = A.x + rnd(-9, 9) - x1, y0 = A.y + rnd(-7, 7) - y1, H = up * rnd(.75, 1.25), sp = rnd(-200, 200), F = [];
      place(g, x1, y1, S, S * .75);
      for (let k = 0; k <= 12; k++) { const u = k / 12; F.push({ transform: tf(x0 * (1 - u), y0 * (1 - u) - 4 * H * u * (1 - u), sp * (1 - u), .8 + .2 * u + .5 * u * (1 - u)), opacity: k ? 1 : 0 }); }
      const delay = i * 19;
      all.push(t.anim(g, F, ms, { delay, easing: 'cubic-bezier(.35,.1,.75,.9)' }).then(() => {
        hit(o, i, n);
        return t.anim(g, { transform: [tf(0, 0), 'translate3d(0,-5px,0) rotate(-5deg)', 'translate3d(0,0,0) scale(1.06,.9)', tf(0, 0)] }, 90);
      }));
    }
    await Promise.all(all);
    punch(t, toEl, 1.1, 170);
    await Promise.all(t.nodes.map(g => t.anim(g, { opacity: [1, 0] }, 90, { delay: 30 })));
  });
}

export function potTo(potEl, seatEl, o = {}) {
  return run(async t => {
    const A = box(potEl), B = box(seatEl), amt = o.amount ?? 60, n = o.n || clamp(chipCount(amt) + 5, 8, 14), S = o.size || 29;
    const dx = B.x - A.x, dy = B.y - A.y, d = hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, all = [];
    for (let i = 0; i < n; i++) {
      const g = t.add('fx-chip', chipSvg(chipKind(+amt, i))), c = i % 4, r = i / 4 | 0;
      const px = (c - 1.5) * S * .74 + (r % 2 ? 1 : -1), py = (c % 2 ? S * .22 : 0) - r * S * .25;
      place(g, A.x + px, A.y + py, S, S * .75);
      // 後面的籌碼晚一點出發，看起來像被手掃過去
      const lag = (n - i) * 7 + rnd(0, 26), tx = dx - px * .55 + rnd(-6, 6), ty = dy - py * .3 + rnd(-5, 5), hop = -rnd(8, 26);
      all.push(t.anim(g, [
        { transform: tf(0, 5, 0, .5), opacity: 0, easing: E.back },
        { transform: tf(0, 0), opacity: 1, offset: .22, easing: 'ease-out' },
        { transform: tf(-ux * 13, -uy * 13, 0, 1.03), opacity: 1, offset: .4, easing: 'cubic-bezier(.55,0,.85,.55)' },
        { transform: tf(tx * .55, ty * .55 + hop, rnd(-25, 25), 1.12), opacity: 1, offset: .74, easing: 'cubic-bezier(.2,.5,.6,1)' },
        { transform: tf(tx, ty, rnd(-40, 40), .95), opacity: 1 }], 520, { delay: lag }));
    }
    await t.wait(500);
    hit(o);
    burst(seatEl, 'coin', { n: clamp(4 + n / 2, 6, 14) });
    punch(t, seatEl, 1.09, 240);
    await Promise.all(all);
    await Promise.all(t.nodes.map((g, i) => t.anim(g, { opacity: [1, 0], scale: ['1', '.5'] }, 130, { delay: i * 5 })));
  });
}

// ---------- 震動 ----------
export function shake(level = 1, o = {}) {
  const el = o.el || document.querySelector('[data-fx-shake]') || document.querySelector('#app,#root,main') || [...document.body.children].find(e => e !== root && !/SCRIPT|STYLE|LINK/.test(e.tagName));
  if (!isEl(el)) return Promise.resolve();
  const L = clamp(level, 0, 3), amp = 1.5 + L * L * 1.3 + L * 1.5, ms = 130 + L * 95;
  return run(async t => {
    t.own(el, 'shake');
    const N = 6 + L * 2 | 0, F = [], a0 = rnd(0, PI * 2);
    for (let i = 0; i <= N; i++) {
      const k = i === N ? 0 : i ? (1 - i / N) ** 1.4 : 0, a = a0 + i * 2.5;
      F.push({ translate: `${(cos(a) * amp * k).toFixed(1)}px ${(sin(a) * amp * k).toFixed(1)}px`, rotate: `${(cos(a * 1.3) * L * .28 * k).toFixed(2)}deg` });
    }
    await t.anim(el, F, ms);
  });
}

// ---------- 共用粒子 canvas ----------
let cv = null, cx = null, looping = false, lastT = 0, dpr = 1;
const parts = [];
const sprites = new Map();
function sprite(key, w, h, draw) {
  let c = sprites.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = w * 2; c.height = h * 2;
    const g = c.getContext('2d');
    g.scale(2, 2); g.translate(w / 2, h / 2); g.lineJoin = g.lineCap = 'round';
    draw(g, w, h);
    c.w = w; c.h = h;
    sprites.set(key, c);
  }
  return c;
}
const starPath = (g, R, r = R * .48, n = 5) => { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = -PI / 2 + i * PI / n, q = i % 2 ? r : R; g.lineTo(cos(a) * q, sin(a) * q); } g.closePath(); };
const paint = (g, fill, lw = 2) => { g.fillStyle = fill; g.fill(); if (lw) { g.strokeStyle = INK; g.lineWidth = lw; g.stroke(); } };
const SP = {
  coin: () => sprite('coin', 22, 22, g => {
    g.beginPath(); g.arc(0, 0, 9, 0, 7); paint(g, AMBER, 2.2);
    g.save(); g.clip(); g.beginPath(); g.arc(4, 5, 9, 0, 7); g.fillStyle = '#e08b2c'; g.globalAlpha = .55; g.fill(); g.restore();
    g.beginPath(); g.arc(0, 0, 5.4, 0, 7); g.strokeStyle = '#a85a1c'; g.lineWidth = 1.5; g.stroke();
    g.beginPath(); g.arc(-1, -1, 6.6, 3.5, 4.7); g.strokeStyle = '#fff'; g.lineWidth = 1.8; g.stroke();
  }),
  star: i => { const c = [AMBER, CREAM, '#ff8a5c'][i % 3]; return sprite('star' + c, 26, 26, g => { starPath(g, 11, 5.4); paint(g, c, 2.2); g.beginPath(); g.moveTo(-3, -3); g.lineTo(-1, -6); g.strokeStyle = '#fff'; g.lineWidth = 1.8; g.stroke(); }); },
  card: i => { const c = [RED, TEAL, '#4d5fc4'][i % 3]; return sprite('card' + c, 20, 26, g => { g.beginPath(); g.roundRect(-7, -10, 14, 20, 2.5); paint(g, CREAM, 2); g.beginPath(); g.roundRect(-4.4, -7.4, 8.8, 14.8, 1.2); paint(g, c, 0); g.beginPath(); g.moveTo(0, -4); g.lineTo(3, 0); g.lineTo(0, 4); g.lineTo(-3, 0); paint(g, CREAM, 0); }); },
  smoke: () => sprite('smoke', 44, 40, g => {
    const blob = (dx, dy, k) => { g.beginPath(); for (const [x, y, r] of [[-9, 3, 9], [0, -5, 11], [10, 2, 9], [1, 6, 9]]) { g.moveTo(x + dx + r * k, y + dy); g.arc(x + dx, y + dy, r * k, 0, 7); } };
    blob(0, 0, 1); g.strokeStyle = INK; g.lineWidth = 4; g.stroke(); g.fillStyle = '#b9a99c'; g.fill();
    g.save(); g.clip(); blob(-2.5, -3, .95); g.fillStyle = CREAM; g.fill(); g.restore();
  }),
  glow: c => sprite('glow' + c, 64, 64, g => { const q = g.createRadialGradient(0, 0, 0, 0, 0, 32); q.addColorStop(0, c); q.addColorStop(.35, c + '88'); q.addColorStop(1, c + '00'); g.fillStyle = q; g.fillRect(-32, -32, 64, 64); }),
  puff: c => sprite('puff' + c, 128, 128, g => { for (let i = 0; i < 26; i++) { const a = i * 2.4, d = sqrt(i / 26) * 40, r = 24 - d * .12, x = cos(a) * d, y = sin(a) * d, q = g.createRadialGradient(x, y, 0, x, y, r); for (let k = 0; k <= 4; k++) q.addColorStop(k / 4, c + round(26 * (1 - d / 62) * (.5 + .5 * cos(k / 4 * PI))).toString(16).padStart(2, '0')); g.fillStyle = q; g.fillRect(-64, -64, 128, 128); } })
};

function sizeCanvas() {
  dpr = min(2, devicePixelRatio || 1);
  const w = round(innerWidth * dpr), h = round(innerHeight * dpr);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
}
function wake() {
  if (!cv) { cv = document.createElement('canvas'); cv.className = 'fx-canvas'; cx = cv.getContext('2d'); }
  if (cv.parentNode !== layer()) root.appendChild(cv);
  if (!looping) { looping = true; cv.style.display = 'block'; sizeCanvas(); lastT = performance.now(); requestAnimationFrame(frame); }
}
function rest() { looping = false; if (cv) { cv.width = cv.height = 1; cv.style.display = 'none'; } }
function drop(i) { const p = parts[i], q = parts.pop(); if (i < parts.length) parts[i] = q; if (--p.grp.n <= 0) p.grp.done(); }
function frame(now) {
  if (!looping) return;
  if (!parts.length || !cv.isConnected) { clearParts(); return rest(); }
  const dt = clamp((now - lastT) / 1000, 0, .05) * rate; lastT = now;
  cx.setTransform(1, 0, 0, 1, 0, 0);
  cx.clearRect(0, 0, cv.width, cv.height);
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    if (p.wait > 0) { p.wait -= dt; continue; }
    p.age += dt;
    if (p.age >= p.life || p.y > innerHeight + 40) { drop(i); continue; }
    const f = Math.exp(-p.drag * dt), u = p.age / p.life;
    p.vx *= f; p.vy = p.vy * f + p.g * dt; p.x += p.vx * dt + (p.sway ? sin(p.age * p.sway + p.r) * 40 * dt : 0); p.y += p.vy * dt; p.r += p.vr * dt;
    cx.globalAlpha = u > .7 ? (1 - u) / .3 : 1;
    if (p.line) {
      const v = hypot(p.vx, p.vy) || 1, L = min(34, v * .05) * (1 - u * .5), s = p.s * (1 - u * .7);
      cx.setTransform(dpr * p.vx / v, dpr * p.vy / v, -dpr * p.vy / v, dpr * p.vx / v, dpr * p.x, dpr * p.y);
      cx.fillStyle = p.line; cx.beginPath(); cx.moveTo(s * 1.6, 0); cx.lineTo(0, s); cx.lineTo(-L, 0); cx.lineTo(0, -s); cx.fill();
      cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(0, 0, s * .55, 0, 7); cx.fill();
    } else {
      const s = dpr * p.s * (p.grow ? .45 + (1 - (1 - u) ** 3) * p.grow : min(1, p.age * 14)), fl = p.fv ? cos(p.age * p.fv + p.f0) : 1, c = cos(p.r), n = sin(p.r);
      cx.setTransform(c * s, n * s, -n * s * fl, c * s * fl, dpr * p.x, dpr * p.y);
      if (p.img) cx.drawImage(p.img, -p.img.w / 2, -p.img.h / 2, p.img.w, p.img.h);
      else { cx.fillStyle = fl < 0 ? p.dark : p.col; cx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); }
    }
  }
  cx.globalAlpha = 1;
  requestAnimationFrame(frame);
}
function clearParts(grp) { for (let i = parts.length - 1; i >= 0; i--) if (!grp || parts[i].grp === grp) drop(i); }
function emit(t, list) {
  return new Promise(done => {
    list = list.slice(0, MAX_PARTS - parts.length);
    if (!list.length || t.over) return done();
    const grp = { n: list.length, done };
    t.keep(max(...list.map(p => p.life + (p.wait || 0))) * 1000 + 200);
    t.fin(() => clearParts(grp));
    for (const p of list) parts.push({ age: 0, r: rnd(0, 6), vr: 0, g: 0, drag: 1, s: 1, vx: 0, vy: 0, wait: 0, ...p, grp });
    wake();
  });
}

export function burst(el, kind = 'spark', o = {}) {
  return run(t => {
    const b = box(el), R = max(b.w, b.h) / 2, n = clamp(o.n || { spark: 22, coin: 14, card: 10, star: 12, smoke: 9 }[kind] || 14, 1, 60), L = [];
    for (let i = 0; i < n; i++) {
      const a = i / n * PI * 2 + rnd(-.25, .25), c = cos(a), s = sin(a), q = rnd(0, .65), p = { x: b.x + c * b.w * q, y: b.y + s * b.h * q };
      if (kind === 'coin') Object.assign(p, { vx: c * rnd(40, 190), vy: -rnd(200, 460), g: 1150, drag: .5, s: rnd(.75, 1.15), life: rnd(.7, 1.05), vr: rnd(-4, 4), fv: rnd(9, 18), f0: rnd(0, 6), img: SP.coin() });
      else if (kind === 'card') Object.assign(p, { vx: c * rnd(120, 280), vy: s * rnd(100, 240) - 130, g: 420, drag: 1.7, s: rnd(.9, 1.3), life: rnd(.8, 1.2), vr: rnd(-8, 8), fv: rnd(6, 12), f0: 0, img: SP.card(i) });
      else if (kind === 'star') Object.assign(p, { vx: c * rnd(90, 400), vy: s * rnd(90, 400) - 40, g: 320, drag: 3.2, s: rnd(.5, 1.05), life: rnd(.5, .8), vr: rnd(-6, 6), img: SP.star(i) });
      else if (kind === 'smoke') Object.assign(p, { x: b.x + c * R * .75, y: b.y + s * R * .4, vx: c * rnd(60, 150), vy: s * 40 - rnd(15, 60), g: -40, drag: 3.6, s: rnd(.55, .95), life: rnd(.4, .65), r: rnd(-.5, .5), vr: rnd(-1, 1), grow: .85, img: SP.smoke() });
      else { const v = rnd(200, 680); Object.assign(p, { vx: c * v, vy: s * v, g: 380, drag: 3.6, s: rnd(2.6, 5.4), life: rnd(.32, .62), line: o.color || pick([AMBER, CREAM, '#ff8a3c']) }); }
      L.push(p);
    }
    return emit(t, L);
  });
}

export function confetti(o = {}) {
  return run(t => {
    const L = [], W = innerWidth, H = innerHeight, n = clamp(o.n || 110, 10, 200), C = [[RED, '#b32c42'], [TEAL, '#1f8579'], [AMBER, '#c47a22'], [CREAM, '#cbb796'], ['#6f7fe0', '#4250a8']];
    const vy = -sqrt(H) * 46;
    for (let i = 0; i < n; i++) {
      const side = i % 2, [col, dark] = C[i % 5], base = { col, dark, w: rnd(6, 10), h: rnd(8, 16), fv: rnd(5, 13), f0: rnd(0, 6), vr: rnd(-4, 4), drag: 1.9, g: 520, sway: rnd(2, 4), life: rnd(1.7, 2.5), wait: rnd(0, .22) };
      L.push({ ...base, x: side ? W + 8 : -8, y: H * .72, vx: (side ? -1 : 1) * rnd(.25, 1.35) * min(W, 760) * 1.25, vy: vy * rnd(.6, 1.15) });
    }
    return emit(t, L);
  });
}

// ---------- 橫幅 ----------
const band = (cls, fill, dark, edge = CREAM) => {
  const z = []; const N = 9;
  for (let i = 0; i <= N; i++) z.push(`${i * 400 / N} ${i % 2 ? 7 : 2}`);
  for (let i = N; i >= 0; i--) z.push(`${i * 400 / N} ${i % 2 ? 98 : 93}`);
  const id = 'fxd' + (++uid);
  return `<div class="fx-band ${cls}"><svg viewBox="0 0 400 100" preserveAspectRatio="none"><polygon points="${z.join(' ')}" fill="${fill}" stroke="${INK}" stroke-width="5" vector-effect="non-scaling-stroke"/><polygon points="0 70 400 52 400 90 0 90" fill="${dark}"/><path d="M0 15H400M0 85H400" stroke="${edge}" stroke-width="3" vector-effect="non-scaling-stroke"/></svg></div>`;
};
let uid = 0;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const chars = (s, cls = '') => { const a = [...String(s)]; return `<div class="fx-title ${cls}" style="--n:${max(2.4, a.length)}">${a.map(c => `<i data-c="${esc(c)}">${c === ' ' ? '&nbsp;' : esc(c)}</i>`).join('')}</div>`; };
const sub = s => s ? `<div class="fx-sub"><span>${esc(s)}</span></div>` : '';
const wedge = (n, r0, r1, w, fill) => { let d = ''; for (let i = 0; i < n; i++) { const a = i / n * PI * 2 + rnd(-.04, .04), q = r0 * rnd(.85, 1.25); d += `M${(cos(a) * q).toFixed(1)} ${(sin(a) * q).toFixed(1)}L${(cos(a - w) * r1).toFixed(1)} ${(sin(a - w) * r1).toFixed(1)} ${(cos(a + w) * r1).toFixed(1)} ${(sin(a + w) * r1).toFixed(1)}Z`; } return `<svg viewBox="-200 -200 400 400" preserveAspectRatio="xMidYMid slice"><path d="${d}" fill="${fill}"/></svg>`; };
const X = (v, r = 0, s = 1) => `translate3d(${v},0,0) rotate(${r}deg) scale(${s})`;
const Y = (v, s = 1) => `translate3d(0,${v},0) scale(${s})`;

const BANNERS = {
  // 全下：斜紅條左右對撞，兩字重砸
  async allin(t, b, text, o) {
    b.innerHTML = `<div class="fx-dim"></div><div class="fx-lines">${wedge(46, 95, 420, .022, CREAM)}</div>${band('b2', '#2a1a3c', '#1a1028', RED)}${band('b1', RED, '#c02c45')}<div class="fx-mid">${chars(text, 'huge')}${sub(o.sub)}</div><div class="fx-flash"></div>`;
    const q = s => b.querySelector(s), L = [...b.querySelectorAll('.fx-title i')];
    t.anim(q('.fx-dim'), { opacity: [0, .62] }, 140);
    t.anim(q('.b2'), { transform: [X('115%', 5), X('0%', 5)] }, 190, { easing: E.out });
    t.anim(q('.b1'), { transform: [X('-115%', -7), X('0%', -7)] }, 200, { delay: 50, easing: E.out });
    t.anim(q('.fx-lines'), [{ opacity: 0, transform: 'scale(1.5)' }, { opacity: .5, transform: 'scale(1)', offset: .3 }, { opacity: .18, transform: 'scale(1.12)' }], 900, { delay: 200, easing: 'ease-out' });
    const gap = min(120, 300 / L.length);
    L.forEach((c, i) => t.anim(c, [{ opacity: 0, transform: `scale(4) rotate(${i % 2 ? 14 : -16}deg)`, easing: E.slam }, { opacity: 1, transform: `scale(.9) rotate(${i % 2 ? 4 : -7}deg)`, offset: .62, easing: 'ease-out' }, { opacity: 1, transform: `scale(1) rotate(${i % 2 ? 2 : -4}deg)` }], 270, { delay: 170 + i * gap }));
    await t.wait(170 + (L.length - 1) * gap + 165);
    hit(o);
    t.anim(q('.fx-flash'), { opacity: [.28, 0] }, 200);
    shake(2.4); burst(q('.fx-title'), 'spark', { n: 54 });
    if (o.sub) t.anim(q('.fx-sub'), [{ opacity: 0, transform: X('60px') }, { opacity: 1, transform: X('0px') }], 200, { delay: 100, easing: E.out });
    t.anim(q('.fx-mid'), { transform: ['scale(1)', 'scale(1.06)'] }, 800, { easing: 'ease-out' });
    await t.wait(o.hold ?? 640);
    t.anim(q('.b1'), { transform: [X('0%', -7), X('120%', -7)] }, 190, { easing: E.in });
    t.anim(q('.b2'), { transform: [X('0%', 5), X('-120%', 5)] }, 190, { easing: E.in });
    t.anim(q('.fx-lines'), { opacity: [.18, 0] }, 120);
    t.anim(q('.fx-title'), { transform: [X('0px'), X('90vw', 0, 1.1)], opacity: [1, 1, 0] }, 200, { easing: E.in });
    if (o.sub) t.anim(q('.fx-sub'), { opacity: [1, 0] }, 100);
    await t.anim(q('.fx-dim'), { opacity: [.62, 0] }, 230);
  },
  // 大勝：金條帶由中線爆開、放射光、逐字彈跳
  async bigwin(t, b, text, o) {
    b.innerHTML = `<div class="fx-dim"></div><div class="fx-rays">${wedge(16, 0, 420, .11, AMBER)}</div>${band('b1', AMBER, '#f0913a', '#fff')}<div class="fx-mid">${chars(text, 'gold')}${sub(o.sub)}</div>`;
    const q = s => b.querySelector(s), L = [...b.querySelectorAll('.fx-title i')];
    t.anim(q('.fx-dim'), { opacity: [0, .68] }, 160);
    t.anim(q('.fx-rays'), { transform: ['rotate(0deg) scale(1.3)', 'rotate(34deg) scale(1.3)'] }, 2300);
    t.anim(q('.fx-rays'), { opacity: [0, .42] }, 260);
    t.anim(q('.b1'), [{ transform: 'scale(1,0)' }, { transform: 'scale(1,1.25)', offset: .65 }, { transform: 'scale(1,1)' }], 260, { easing: 'ease-out' });
    L.forEach((c, i) => t.anim(c, [{ opacity: 0, transform: Y('60%', .3) }, { opacity: 1, transform: 'translate3d(0,-32%,0) scale(1.05,1.2)', offset: .45 }, { opacity: 1, transform: 'translate3d(0,0,0) scale(1.14,.84)', offset: .72 }, { opacity: 1, transform: 'translate3d(0,-5%,0) scale(1)', offset: .87 }, { opacity: 1, transform: Y('0%') }], 420, { delay: 120 + i * 80 }));
    await t.wait(360);
    hit(o);
    burst(q('.fx-title'), 'coin', { n: 34 }); burst(q('.fx-title'), 'spark', { n: 16 });
    if (o.sub) t.anim(q('.fx-sub'), [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1)' }], 260, { delay: 130, easing: E.back });
    await t.wait(300 + L.length * 40);
    L.forEach((c, i) => t.anim(c, { transform: [Y('0%'), Y('-16%', 1.06), Y('0%')] }, 260, { delay: i * 60, easing: 'ease-in-out' }));
    await t.wait(o.hold ?? 820);
    t.anim(q('.fx-rays'), { opacity: [.42, 0] }, 200);
    t.anim(q('.fx-mid'), [{ transform: Y('0px'), opacity: 1 }, { transform: Y('-50px', 1.1), opacity: 0 }], 200, { easing: 'ease-in' });
    t.anim(q('.b1'), { transform: ['scale(1,1)', 'scale(1,0)'] }, 190, { delay: 40, easing: E.in });
    await t.anim(q('.fx-dim'), { opacity: [.68, 0] }, 260);
  },
  // 魔王登場：黑幕上下收合、斜切開、名字慢推；可放立繪 o.art
  async boss(t, b, text, o) {
    b.classList.toggle('has-art', !!o.art);
    b.innerHTML = `<div class="fx-dim"></div><div class="fx-bar top"></div><div class="fx-bar bot"></div>${band('b2', '#5a2a86', '#3f1c66', AMBER)}${o.art ? `<div class="fx-art">${o.art}</div>` : ''}${band('b1', '#1c1430', '#120c22', RED)}<div class="fx-mid">${chars(text, 'boss')}${sub(o.sub)}</div><div class="fx-slash"></div>`;
    const q = s => b.querySelector(s), L = [...b.querySelectorAll('.fx-title i')];
    t.anim(q('.fx-dim'), { opacity: [0, .8] }, 260);
    t.anim(q('.top'), { transform: [Y('-100%'), Y('0%')] }, 300, { easing: E.out });
    t.anim(q('.bot'), { transform: [Y('100%'), Y('0%')] }, 300, { easing: E.out });
    await t.wait(300);
    t.anim(q('.fx-slash'), [{ transform: 'rotate(-9deg) scaleX(0)', opacity: 1 }, { transform: 'rotate(-9deg) scaleX(1)', opacity: 1, offset: .5 }, { transform: 'rotate(-9deg) scale(1,8)', opacity: 0 }], 300, { easing: 'ease-out' });
    await t.wait(140);
    hit(o); shake(1.6);
    t.anim(q('.b2'), [{ transform: 'rotate(-9deg) scale(1,0)' }, { transform: 'rotate(-9deg) scale(1,1)' }], 240, { easing: E.out });
    t.anim(q('.b1'), { transform: [X('-110%', -9), X('0%', -9)] }, 260, { delay: 80, easing: E.out });
    if (o.art) t.anim(q('.fx-art'), [{ transform: X('80%'), opacity: 0 }, { transform: X('4%'), opacity: 1, offset: .16, easing: 'linear' }, { transform: X('-3%'), opacity: 1 }], 2100, { easing: E.out });
    L.forEach((c, i) => t.anim(c, [{ opacity: 0, transform: `translate3d(${70 + i * 26}px,0,0) skewX(-22deg) scale(1.25)` }, { opacity: 1, transform: 'translate3d(0,0,0) skewX(-6deg) scale(1)' }], 380, { delay: 150 + i * 70, easing: E.out }));
    t.anim(q('.fx-title'), { transform: [X('16px'), X('-14px')] }, 2000);
    if (o.sub) t.anim(q('.fx-sub'), [{ opacity: 0, transform: X('-70px') }, { opacity: 1, transform: X('0px') }], 300, { delay: 480, easing: E.out });
    await t.wait(560);
    burst(q('.fx-title'), 'spark', { n: 20, color: RED });
    await t.wait(o.hold ?? 1050);
    t.anim(q('.fx-mid'), { opacity: [1, 0] }, 160);
    if (o.art) t.anim(q('.fx-art'), { opacity: [1, 0] }, 180);
    t.anim(q('.b1'), { transform: [X('0%', -9), X('115%', -9)] }, 220, { easing: E.in });
    t.anim(q('.b2'), { transform: ['rotate(-9deg) scale(1,1)', 'rotate(-9deg) scale(1,0)'] }, 220, { easing: E.in });
    t.anim(q('.top'), { transform: [Y('0%'), Y('-100%')] }, 280, { delay: 60, easing: E.in });
    t.anim(q('.bot'), { transform: [Y('0%'), Y('100%')] }, 280, { delay: 60, easing: E.in });
    await t.anim(q('.fx-dim'), { opacity: [.8, 0] }, 340);
  },
  // 過關：青色條帶刷過，字像印章重重蓋下，彩紙
  async clear(t, b, text, o) {
    const ring = `<svg viewBox="-100 -100 200 200"><path d="${(() => { let d = ''; for (let i = 0; i < 48; i++) { const a = i / 48 * PI * 2, r = i % 2 ? 92 : 84; d += (i ? 'L' : 'M') + (cos(a) * r).toFixed(1) + ' ' + (sin(a) * r).toFixed(1); } return d; })()}Z" fill="${CREAM}" stroke="${INK}" stroke-width="5"/><circle r="73" fill="${RED}" stroke="${INK}" stroke-width="3"/><path d="M-73 8A73 73 0 0 0 73 8Q0 40-73 8" fill="#c02c45"/><circle r="65" fill="none" stroke="${CREAM}" stroke-width="2.5" stroke-dasharray="7 5"/></svg>`;
    b.innerHTML = `<div class="fx-dim"></div>${band('b1', TEAL, '#1f9c8e')}<div class="fx-ring"></div><div class="fx-mid"><div class="fx-stamp">${ring}${chars(text, 'stamp')}</div>${sub(o.sub)}</div>`;
    const q = s => b.querySelector(s);
    t.anim(q('.fx-dim'), { opacity: [0, .5] }, 160);
    t.anim(q('.b1'), { transform: [X('-115%', 0), X('0%', 0)] }, 240, { easing: E.out });
    t.anim(q('.fx-stamp'), [{ opacity: 0, transform: 'scale(3.4) rotate(24deg)', easing: E.slam }, { opacity: 1, transform: 'scale(.88) rotate(-12deg)', offset: .6, easing: 'ease-out' }, { opacity: 1, transform: 'scale(1.05) rotate(-9deg)', offset: .8 }, { opacity: 1, transform: 'scale(1) rotate(-10deg)' }], 400, { delay: 180 });
    await t.wait(420);
    hit(o); shake(2);
    t.anim(q('.fx-ring'), [{ transform: 'scale(.6)', opacity: 1 }, { transform: 'scale(2.1)', opacity: 0 }], 420, { easing: 'ease-out' });
    burst(q('.fx-stamp'), 'smoke', { n: 12 }); confetti();
    if (o.sub) t.anim(q('.fx-sub'), [{ opacity: 0, transform: Y('26px') }, { opacity: 1, transform: Y('0px') }], 240, { delay: 220, easing: E.back });
    await t.wait(o.hold ?? 1250);
    t.anim(q('.fx-mid'), [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(.7)', opacity: 0 }], 180, { easing: E.in });
    t.anim(q('.b1'), { transform: [X('0%'), X('115%')] }, 220, { delay: 50, easing: E.in });
    await t.anim(q('.fx-dim'), { opacity: [.5, 0] }, 290);
  },
  // 等級提升：箭頭由下往上衝，字從條帶裡升起，掃光
  async levelup(t, b, text, o) {
    const ch = `<svg viewBox="0 0 120 90"><path d="M60 6L114 56V84L60 38L6 84V56Z" fill="${AMBER}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/><path d="M60 16L104 57V64L60 26L16 64V57Z" fill="${CREAM}"/></svg>`;
    b.innerHTML = `<div class="fx-dim"></div>${'<div class="fx-chev">'.concat(ch, '</div>').repeat(5)}${band('b1', '#4d5fc4', '#38479c', AMBER)}<div class="fx-mid">${chars(text, 'level')}${sub(o.sub)}</div>`;
    const q = s => b.querySelector(s), L = [...b.querySelectorAll('.fx-title i')];
    t.anim(q('.fx-dim'), { opacity: [0, .5] }, 160);
    b.querySelectorAll('.fx-chev').forEach((c, i) => {
      c.style.left = [50, 17, 83, 33, 67][i] + '%';
      const s = [1.5, .8, .8, .6, .6][i];
      t.anim(c, [{ transform: `translate3d(-50%,70vh,0) scale(${s})`, opacity: 1, easing: E.out }, { transform: `translate3d(-50%,-8vh,0) scale(${s})`, opacity: 1, offset: .55, easing: 'ease-in' }, { transform: `translate3d(-50%,-62vh,0) scale(${s})`, opacity: 0 }], 1100, { delay: [0, 90, 150, 260, 310][i] });
    });
    t.anim(q('.b1'), [{ transform: 'translate3d(0,60vh,0) scale(1,.5)' }, { transform: 'translate3d(0,-14px,0) scale(1,1.12)', offset: .7 }, { transform: 'translate3d(0,0,0) scale(1)' }], 380, { easing: 'ease-out' });
    L.forEach((c, i) => t.anim(c, [{ opacity: 0, transform: 'translate3d(0,120%,0) scale(1,1.5)' }, { opacity: 1, transform: Y('0%') }], 340, { delay: 240 + i * 55, easing: E.back }));
    await t.wait(400);
    hit(o);
    burst(q('.fx-title'), 'star', { n: 22 });
    if (o.sub) t.anim(q('.fx-sub'), [{ opacity: 0, transform: 'scale(2.2)' }, { opacity: 1, transform: 'scale(1)' }], 240, { delay: 160, easing: E.out });
    await t.wait(o.hold ?? 1000);
    t.anim(q('.fx-mid'), [{ transform: Y('0px'), opacity: 1 }, { transform: Y('-90px'), opacity: 0 }], 200, { easing: E.in });
    t.anim(q('.b1'), [{ transform: 'scale(1,1)' }, { transform: 'scale(1,0)' }], 200, { delay: 60, easing: E.in });
    await t.anim(q('.fx-dim'), { opacity: [.5, 0] }, 280);
  }
};
const ALIAS = { 全下: 'allin', 大勝: 'bigwin', 魔王登場: 'boss', 魔王: 'boss', 過關: 'clear', 等級提升: 'levelup', level: 'levelup', win: 'bigwin' };
const slot = {};
export function banner(text, kind = 'allin', o = {}) {
  kind = BANNERS[kind] ? kind : ALIAS[kind] || 'bigwin';
  const open = t => { t.own(slot, 'banner'); return t.add('fx-banner k-' + kind); };
  return run(t => BANNERS[kind](t, open(t), text, o), async t => {
    const b = open(t);
    b.classList.add('calm');
    b.innerHTML = `<div class="fx-dim" style="opacity:.6"></div><div class="fx-mid">${chars(text)}${sub(o.sub)}</div>`;
    hit(o);
    await t.anim(b, { opacity: [0, 1, 1, 0], offset: [0, .12, .85, 1] }, 1100);
  });
}

// ---------- 數字與字 ----------
export function countUp(el, a, b, o = {}) {
  if (!isEl(el)) return Promise.resolve();
  a = +a || 0; b = +b || 0;
  const dec = o.decimals ?? (Number.isInteger(a) && Number.isInteger(b) ? 0 : 1);
  const fmt = o.format || (v => v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }));
  const setup = t => { t.own(el, 'count'); t.fin(() => { el.textContent = fmt(b); }); };
  return run(async t => {
    setup(t);
    el.textContent = fmt(a);
    if (a === b) return;
    await t.tick(o.ms || clamp(260 + Math.log10(1 + abs(b - a)) * 190, 300, 900), p => { el.textContent = fmt(p === 1 ? b : +(a + (b - a) * (1 - (1 - p) ** 3)).toFixed(dec)); });
    hit(o);
    await punch(t, el, 1.16, 170);
  }, async t => setup(t));
}

const TIERS = [[2, CREAM, AMBER], [4, AMBER, '#e0592e'], [7, '#ff8a3c', '#b3243f'], [10, RED, '#6b1f6e'], [15, '#ff7ad9', '#4a2a9c']];
export function combo(n, o = {}) {
  if (!(n >= 2)) return Promise.resolve();
  const lv = TIERS.findLastIndex(x => n >= x[0]), [, c, d] = TIERS[lv];
  const make = t => {
    t.own(slot, 'combo');
    const g = t.add('fx-combo', `<div class="fx-combo-in" style="--c:${c};--d:${d}"><i class="num" data-c="${+n}">${+n}</i><i class="lab" data-c="${esc(o.label || '連擊')}">${esc(o.label || '連擊')}</i></div>`);
    g.style.setProperty('--k', 1 + min(n, 20) * .035);
    if (o.at) { const b = box(o.at); g.style.cssText += `;left:${b.x}px;top:${b.y}px;right:auto;translate:-50% -50%`; }
    return g;
  };
  return run(async t => {
    const g = make(t), k = g.firstChild, tilt = -8;
    await t.anim(k, [{ opacity: 0, transform: `scale(${2.2 + lv * .35}) rotate(${tilt + 14}deg)`, easing: E.slam }, { opacity: 1, transform: `scale(.86) rotate(${tilt - 4}deg)`, offset: .6, easing: 'ease-out' }, { opacity: 1, transform: `scale(1) rotate(${tilt}deg)` }], 230);
    hit(o);
    if (lv >= 1) burst(g, lv >= 3 ? 'star' : 'spark', { n: 8 + lv * 5 });
    if (lv >= 3) shake(lv - 2.2);
    if (lv >= 2) t.anim(k.firstChild, { transform: ['scale(1)', 'scale(1.1)', 'scale(1)'] }, 200, { iterations: 3 });
    await t.wait(o.hold ?? 620);
    await t.anim(k, [{ opacity: 1, transform: `rotate(${tilt}deg)` }, { opacity: 0, transform: `translate3d(0,-34px,0) rotate(${tilt}deg) scale(.9)` }], 220, { easing: 'ease-in' });
  }, async t => { const g = make(t); await t.anim(g, { opacity: [0, 1, 1, 0], offset: [0, .15, .85, 1] }, 900); });
}

// ---------- 對話框 ----------
const bubbles = new Map(); // task -> rect
const lap = (a, b) => max(0, min(a.r, b.r) - max(a.l, b.l)) * max(0, min(a.b, b.b) - max(a.t, b.t));
export function speech(seatEl, text, o = {}) {
  if (!seatEl || !String(text ?? '')) return Promise.resolve();
  // 緊的版面：放不下就換窄一點、多折一行再試
  const make = t => { if (!o.strict) return build(t); for (const mw of [0, 138, 112, 92]) { const g = build(t, mw); if (g) return g; } return null; };
  const build = (t, mw = 0) => {
    if (isEl(seatEl)) t.own(seatEl, 'speech');
    const g = t.add('fx-speech', `<p></p><svg class="fx-tail" viewBox="0 0 26 20"><path d="M3 0Q8 10 5 18Q17 12 23 0" fill="${CREAM}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M1.5 0H24.5" stroke="${CREAM}" stroke-width="4"/></svg>`);
    g.firstChild.textContent = text; if (mw) g.style.maxWidth = mw + 'px';
    if (g.offsetHeight > 50) { const q = document.createRange(); q.selectNodeContents(g.firstChild); g.style.width = Math.ceil(q.getBoundingClientRect().width) + 33 + 'px'; }
    const w = g.offsetWidth, h = g.offsetHeight, s = box(seatEl), W = innerWidth, H = innerHeight, G = 15, M = 8;
    const hw = s.w / 2, hh = s.h / 2, seat = { l: s.x - hw, r: s.x + hw, t: s.y - hh, b: s.y + hh };
    const bad = [];
    for (const e of document.querySelectorAll(o.avoid || 'button,[role=button],input,[data-fx-avoid]')) {
      if (isEl(seatEl) && (e.contains(seatEl) || seatEl.contains(e))) continue;
      const r = e.getBoundingClientRect();
      if (r.width && r.height && r.bottom > 0 && r.top < H) bad.push({ l: r.left - 4, r: r.right + 4, t: r.top - 4, b: r.bottom + 4 });
    }
    const soft = [...document.querySelectorAll('[data-fx-soft]')].filter(e => e !== seatEl && !(isEl(seatEl) && (e.contains(seatEl) || seatEl.contains(e)))).map(e => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; });
    const cand = [], limit = o.reach ?? 60;   // 離說話者太遠就不算數
    for (const k of [0, .3, -.3, .42, -.42]) cand.push(['top', s.x - w / 2 + k * w, seat.t - h - G], ['bottom', s.x - w / 2 + k * w, seat.b + G]);
    cand.push(['right', seat.r + G, s.y - h / 2], ['left', seat.l - G - w, s.y - h / 2]);
    if (o.strict) for (const k of [0, .4, -.4]) cand.push(['left', seat.l + 10 - w, s.y - h / 2 + k * h], ['right', seat.r - 10, s.y - h / 2 + k * h]);   // 半身像兩側本來就有留白
    for (const k of [.35, -.35]) cand.push(['right', seat.r + G, s.y - h / 2 + k * h], ['left', seat.l - G - w, s.y - h / 2 + k * h]);
    for (const r of bad) cand.push(['top', s.x - w / 2, r.t - h - 2], ['bottom', s.x - w / 2, r.b + 2]);
    let best = null;
    cand.forEach(([side, x, y], i) => {
      const l = clamp(x, M, max(M, W - w - M)), tp = clamp(y, M, max(M, H - h - M)), r = { l, t: tp, r: l + w, b: tp + h };
      let c = i * 2 + hypot(l - x, tp - y) * 2 + lap(r, seat) * 1 + hypot(l + w / 2 - s.x, tp + h / 2 - s.y) * .5;
      for (const q of bad) c += lap(r, q) * 40;
      for (const q of soft) c += lap(r, q) * (o.strict ? 40 : .3);
      for (const q of bubbles.values()) c += lap(r, q) * 20;
      if (!best || c < best.c) best = { c, side, r };
    });
    if (o.strict) {   // 會蓋到別人或離太遠：寧可不說
      const r = best.r, gap = max(seat.l - r.r, r.l - seat.r, seat.t - r.b, r.t - seat.b, 0), hitArea = [...bad, ...soft].reduce((a, q) => a + lap(r, q), 0);
      if (gap > limit || hitArea > w * h * .03 || lap(r, seat) > w * h * .25) { g.remove(); return null; }
    }
    const { side, r } = best, tail = g.querySelector('.fx-tail'), v = side === 'top' || side === 'bottom';
    g.style.left = r.l + 'px'; g.style.top = r.t + 'px';
    const tx = clamp(s.x - r.l, 24, w - 24), ty = clamp(s.y - r.t, 18, h - 18);
    tail.style.cssText = v ? `left:${tx - 13}px;${side === 'top' ? 'top:100%;margin-top:-3px' : 'bottom:100%;margin-bottom:-3px;transform:scaleY(-1)'}` : `top:${ty - 10}px;${side === 'right' ? 'right:100%;margin-right:-6px;transform:rotate(90deg)' : 'left:100%;margin-left:-6px;transform:rotate(-90deg)'}`;
    const far = side === 'top' ? seat.t - r.b : side === 'bottom' ? r.t - seat.b : 0;
    if (far > 60 || far < -20) tail.style.display = 'none';
    g.style.transformOrigin = v ? `${tx}px ${side === 'top' ? h + 12 : -12}px` : `${side === 'right' ? -12 : w + 12}px ${ty}px`;
    bubbles.set(t, r);
    t.fin(() => bubbles.delete(t));
    return g;
  };
  const ms = o.ms || clamp(1500 + [...String(text)].length * 45, 1700, 2600);
  return run(async t => {
    const g = make(t); if (!g) return;
    await t.anim(g, [{ opacity: 0, transform: 'scale(.2) rotate(-8deg)' }, { opacity: 1, transform: 'scale(1.1) rotate(2deg)', offset: .6 }, { opacity: 1, transform: 'scale(1)' }], 200, { easing: 'ease-out' });
    await t.wait(ms);
    await t.anim(g, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.92)' }], 200, { easing: 'ease-in' });
  }, async t => { const g = make(t); if (!g) return; await t.anim(g, { opacity: [0, 1, 1, 0], offset: [0, .06, .93, 1] }, ms); });
}

// 收起正在顯示的對話框（結果要出現時讓位）
export function hush() { for (const t of [...bubbles.keys()]) t.end(); }

// ---------- 星星 ----------
export function starReveal(els, o = {}) {
  els = (isEl(els) ? [els] : [...(els || [])]).filter(isEl);
  if (!els.length) return Promise.resolve();
  const setup = t => els.forEach(e => { t.own(e, 'star'); e.style.visibility = 'hidden'; t.fin(() => { e.style.visibility = ''; }); });
  return run(async t => {
    setup(t);
    for (let i = 0; i < els.length; i++) {
      const e = els[i], last = i === els.length - 1 && i > 1;
      e.style.visibility = '';
      await t.anim(e, [{ opacity: 0, scale: '4.2', rotate: `${i % 2 ? 80 : -80}deg`, translate: '0px -50px' }, { opacity: 1, scale: '.82', rotate: '0deg', translate: '0px 0px' }], last ? 300 : 230, { easing: E.slam });
      hit(o, i);
      burst(e, 'star', { n: last ? 20 : 9 }); burst(e, 'spark', { n: 10 }); shake(last ? 2 : 1);
      t.anim(e, { scale: ['.82', '1.2', '.95', '1'] }, 240, { easing: 'ease-out' });
      await t.wait(o.gap ?? 170);
    }
    await t.wait(160);
  }, async t => { setup(t); els.forEach((e, i) => { e.style.visibility = ''; hit(o, i); }); await Promise.all(els.map(e => t.anim(e, { opacity: [0, 1] }, 140))); });
}

// ---------- 場景粒子 ----------
const scenes = new Map(); // canvas -> 控制器
const W1 = (p, d) => { p.x += (p.x < -d.m ? d.w + 2 * d.m : p.x > d.w + d.m ? -d.w - 2 * d.m : 0); };
const img = (g, im, x, y, w, a, h = w) => { if (a > .004) { g.globalAlpha = a; g.drawImage(im, x - w / 2, y - h / 2, w, h); } };
const AMB = {
  alley: { n: 22, m: 60, init: (p, d, i) => { p.k = i < 10 ? 0 : 1; p.u = random(); p.x0 = d.w * (i % 3 === 0 ? .8 : i % 3 === 1 ? .6 : .2) + rnd(-30, 30); p.v = p.k ? rnd(.1, .2) : rnd(.055, .085); p.s = rnd(.8, 1.3); p.f = rnd(0, 6); },
    draw(g, p, d, dt, T) {
      p.u += dt * p.v; if (p.u > 1) { p.u = 0; p.f = rnd(0, 6); }
      const u = p.u;
      if (p.k) img(g, SP.glow('#ff9a3c'), p.x0 + sin(u * 9 + p.f) * 26, d.h * (.6 - u * .5), 9 * p.s, sin(u * PI) * (.7 + .3 * sin(T * 9 + p.f)));
      else img(g, SP.puff('#ffe2bd'), p.x0 + sin(u * 4 + p.f) * 34 + u * 30, d.h * (.55 - u * .5), min(d.w, 520) * (.4 + u * .7) * p.s, sin(u * PI) * .85);
    } },
  rooftop: { n: 46, m: 0, init: (p, d, i) => { p.x = rnd(0, d.w); p.y = d.h * .42 * random() ** 1.3; p.f = rnd(0, 6); p.v = rnd(.6, 2.2); p.s = i % 9 ? rnd(2.5, 6) : rnd(12, 18); p.t = i ? 0 : -rnd(1, 3); p.i = i; },
    draw(g, p, d, dt, T) {
      if (!p.i) { // 流星
        p.t += dt; const u = p.t / .8;
        if (u > 1) { p.t = -rnd(5, 11); p.x = rnd(.3, 1) * d.w; p.y = rnd(.03, .2) * d.h; }
        if (u > 0) { const x = p.x - u * 190, y = p.y + u * 80; g.globalAlpha = sin(min(1, u) * PI); const q = g.createLinearGradient(x, y, x + 76, y - 32); q.addColorStop(0, '#fff'); q.addColorStop(1, '#fff0'); g.strokeStyle = q; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 76, y - 32); g.stroke(); }
        return;
      }
      const a = .35 + .55 * (.5 + .5 * sin(T * p.v + p.f));
      img(g, SP.glow(p.i % 4 ? '#dfe6ff' : '#ffe0a8'), p.x, p.y, p.s, a);
      if (p.s > 11) { g.globalAlpha = a * .8; g.fillStyle = '#fff'; const L = p.s * .75 * a; g.fillRect(p.x - L, p.y - .5, L * 2, 1); g.fillRect(p.x - .5, p.y - L, 1, L * 2); }
    } },
  harbor: { n: 12, m: 300, init: (p, d, i) => { p.x = rnd(-d.m, d.w + d.m); p.y = d.h * (.16 + .05 * i); p.v = rnd(9, 24) * (i % 3 ? 1 : -1); p.s = rnd(.9, 1.5); p.f = rnd(0, 6); },
    draw(g, p, d, dt, T) { p.x += p.v * dt; W1(p, d); img(g, SP.puff('#cfeeea'), p.x, p.y + sin(T * .3 + p.f) * 10, 600 * p.s, .5 + .15 * sin(T * .5 + p.f), 210 * p.s); } },
  theater: { n: 60, m: 10, init: (p, d, i) => { p.x = rnd(0, d.w); p.y = rnd(0, d.h * .75); p.z = i % 8 ? rnd(.4, 1) : 1.9; p.f = rnd(0, 6); p.v = rnd(3, 9); },
    draw(g, p, d, dt, T) {
      p.y -= p.v * dt * .8; p.x += sin(T * .4 + p.f) * 7 * dt; if (p.y < -10) { p.y = d.h * .75; p.x = rnd(0, d.w); }
      // 在兩道光柱裡才明顯
      const k = p.y / d.h, b = max(1 - abs(p.x / d.w - (.22 + k * .42)) / .2, 1 - abs(p.x / d.w - (.78 - k * .42)) / .2, 0);
      img(g, SP.glow('#ffe3b0'), p.x, p.y, 9 * p.z, (.34 + .66 * b) * (.6 + .4 * sin(T * 1.6 + p.f)) * (p.z > 1.5 ? .5 : 1));
    } },
  cloud: { n: 58, m: 10, init: (p, d, i) => { p.x = rnd(0, d.w); p.y = rnd(0, d.h * .8); p.v = rnd(9, 26); p.f = rnd(0, 6); p.s = i % 7 ? rnd(5, 10) : rnd(12, 17); },
    draw(g, p, d, dt, T) {
      p.y += p.v * dt; p.x += sin(T * .7 + p.f) * 12 * dt; if (p.y > d.h * .8) { p.y = -8; p.x = rnd(0, d.w); }
      const w = max(0, sin(T * 2.3 + p.f)) ** 6, a = (.45 + .55 * w) * min(1, (d.h * .8 - p.y) / 120);
      img(g, SP.glow('#ffd27a'), p.x, p.y, p.s * (1 + w), a);
      if (w > .5) { g.globalAlpha = a * .9; g.fillStyle = '#fff6da'; const L = p.s * w * .8; g.fillRect(p.x - L, p.y - .5, L * 2, 1); g.fillRect(p.x - .5, p.y - L, 1, L * 2); }
    } },
  title: { n: 52, m: 50, init: (p, d, i) => { p.i = i; p.x = rnd(0, d.w); p.y = rnd(0, d.h); p.f = rnd(0, 6); p.v = i < 12 ? rnd(5, 12) : rnd(620, 900); p.s = rnd(26, 74); p.c = [RED, TEAL, AMBER][i % 3]; },
    draw(g, p, d, dt, T) {
      if (p.i < 12) { p.y -= p.v * dt; if (p.y < -50) { p.y = d.h + 40; p.x = rnd(0, d.w); } return img(g, SP.glow(p.c), p.x + sin(T * .3 + p.f) * 14, p.y, p.s, .34 + .14 * sin(T * .9 + p.f)); }
      p.y += p.v * dt; p.x -= p.v * dt * .12; if (p.y > d.h + 20) { p.y = -20; p.x = rnd(0, d.w * 1.15); }
      g.globalAlpha = .12 + p.v / 4200; g.strokeStyle = '#dbe6ff'; g.lineWidth = 1; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + 2.4, p.y - 20); g.stroke();
    } }
};
// 省電規則：20–24fps、解析度上限 1 倍（粒子本來就是糊的）；演特效、被彈窗蓋住、切到背景、30 秒沒人碰時都停。
// 畫面跟不上就自動降級：2 正常 → 1 粒子減半＋15fps → 0 靜態一張。<html data-lite> 供 CSS 關掉裝飾動畫。
let quality = (navigator.deviceMemory || 8) <= 3 ? 1 : 2, auto = true, touched = 0;
const lite = () => { if (quality < 2) document.documentElement.dataset.lite = quality; };
const FPS = { title: 24, theater: 15, harbor: 12, alley: 20 }, RES = { alley: .5, harbor: .4 }, REST = 30000;   // 煙霧用低解析度畫再放大，看不出差別
// 手動指定（設定頁的「省電」可以用）；指定後不再自動降級
export const setQuality = q => { auto = false; quality = clamp(q | 0, 0, 2); if (quality > 1) delete document.documentElement.dataset.lite; else lite(); for (const s of scenes.values()) s.play(); return quality; };
export function ambient(venueId, canvas) {
  scenes.get(canvas)?.stop();
  const def = AMB[venueId], ret = stop => Object.assign(Promise.resolve(), { stop });
  if (!def || !canvas?.getContext) return ret(() => {});
  const g = canvas.getContext('2d'), d = { w: 0, h: 0, m: def.m }, ps = [];
  let raf = 0, timer = 0, last = 0, T = 0, on = true, late = 0, seen = 0;
  const k = RES[venueId] || 1;
  const draw = dt => {
    T += dt;
    g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, d.w, d.h);
    const n = quality > 1 ? ps.length : ps.length / 2;
    for (let i = 0; i < n; i++) def.draw(g, ps[i], d, dt, T);
    g.globalAlpha = 1;
  };
  const size = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!on || !w || !h || (w === d.w && h === d.h)) return;
    const first = !d.w;
    if (!first) for (const p of ps) { if (p.x !== undefined) p.x *= w / d.w; if (p.y !== undefined) p.y *= h / d.h; if (p.x0 !== undefined) p.x0 *= w / d.w; }
    d.w = w; d.h = h; canvas.width = round(w * k); canvas.height = round(h * k);
    if (first) for (let i = 0; i < def.n; i++) { const p = {}; def.init(p, d, i); ps.push(p); }
    draw(0);
  };
  const halt = () => { clearTimeout(timer); cancelAnimationFrame(raf); timer = raf = 0; };
  // 用計時器排下一格，兩格之間不佔 requestAnimationFrame（否則瀏覽器每 1/60 秒都要醒來）
  const busy = () => tasks.size > 2 || !!canvas.closest('[inert]');                       // 發牌、橫幅、彈窗時把時間讓出來
  const next = () => { timer = setTimeout(() => { if (busy()) { last = performance.now(); return next(); } late = performance.now(); raf = requestAnimationFrame(loop); }, busy() ? 200 : 1000 / (quality > 1 ? FPS[venueId] || 20 : 15) - 8); };
  const loop = now => {
    raf = timer = 0;
    if (!on) return;
    if (!canvas.isConnected) return stop();
    if (performance.now() - touched > REST) return;                                   // 沒人在看：停在這一格，碰一下就繼續
    const wait = performance.now() - late; seen = seen * .9 + min(wait, 200) * .1;
    if (auto && seen > 60 && T > 2) { seen = T = 0; quality--; lite(); if (!quality) return; }
    const dt = clamp((now - last) / 1000, 0, .1); last = now;
    if (d.w) draw(dt);
    next();
  };
  const play = () => { halt(); if (on && quality && !document.hidden && !calm()) { touched = last = performance.now(); next(); } };
  const nudge = () => { const was = touched; touched = performance.now(); if (on && !timer && !raf && touched - was > REST) play(); };
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(size) : null;
  const stop = () => { if (!on) return; on = false; halt(); ro?.disconnect(); removeEventListener('pointerdown', nudge, true); removeEventListener('keydown', nudge, true); if (scenes.get(canvas)?.stop === stop) scenes.delete(canvas); canvas.width = canvas.height = 1; };
  scenes.set(canvas, { stop, play });
  addEventListener('pointerdown', nudge, { capture: true, passive: true }); addEventListener('keydown', nudge, true);
  ro?.observe(canvas); size(); play();
  return ret(stop);
}

// 倒數環（純 CSS 動畫）：把回傳的 HTML 放進 position:relative 的圓形元素即可
export const countRing = (sec = 10) => `<span class="count-ring" style="--t:${+sec}s"><i><b></b></i><i><b></b></i></span>`;

document.addEventListener('visibilitychange', () => {
  if (document.hidden) { skip(); clearParts(); }
  for (const s of scenes.values()) s.play();
});
addEventListener('pagehide', () => { skip(); clearParts(); });
addEventListener('resize', () => { if (looping) sizeCanvas(); });
mq.addEventListener?.('change', () => { for (const s of scenes.values()) s.play(); });

export default { dealCard, flip, chipsTo, potTo, muck, shake, burst, confetti, banner, countUp, combo, speech, starReveal, ambient, countRing, speed, skip, reduced, active, setQuality };
