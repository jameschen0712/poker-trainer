// 樂器與音效合成。短促的聲音用模態合成（多個衰減共振）預先算成 AudioBuffer，播放只花一個節點；長音用振盪器。
import { SONGS, compose } from './audio-songs.js';

const SR = 32000, TAU = Math.PI * 2;
export const hz = (m) => 440 * 2 ** ((m - 69) / 12);

// parts: [頻率, 振幅, 衰減秒數(到 1/e)]
function modal(sr, dur, parts, atk = .001, out = new Float32Array(Math.ceil(sr * dur)), at = 0) {
  const s0 = Math.floor(at * sr);
  for (const [f, a, d] of parts) {
    if (f > sr * .45 || f <= 0) continue;
    const w = TAU * f / sr, r = Math.exp(-1 / (d * sr)), c = 2 * r * Math.cos(w), r2 = r * r;
    let y2 = 0, y1 = a * Math.sin(w) * r;
    const n = Math.min(out.length, s0 + Math.ceil(d * 8 * sr));
    for (let i = s0 + 1; i < n; i++) { out[i] += y1 * Math.min(1, (i - s0) / sr / atk); const y = c * y1 - r2 * y2; y2 = y1; y1 = y; }
  }
  return out;
}
// 帶通噪音，env(t) 為包絡，lo/hi 可為函式
function noise(sr, dur, lo, hi, env, rnd, out = new Float32Array(Math.ceil(sr * dur)), at = 0) {
  let l1 = 0, l2 = 0, h1 = 0;
  const s0 = Math.floor(at * sr), n = Math.min(out.length - s0, Math.ceil(dur * sr));
  const co = (f) => 1 - Math.exp(-TAU * f / sr);
  for (let i = 0; i < n; i++) {
    const t = i / sr, kh = co(typeof hi === 'function' ? hi(t) : hi), kl = co(typeof lo === 'function' ? lo(t) : lo);
    l1 += kh * (rnd() * 2 - 1 - l1); l2 += kh * (l1 - l2); h1 += kl * (l2 - h1);
    out[s0 + i] += (l2 - h1) * env(t);
  }
  return out;
}
// 去直流、收尾淡出、正規化
function norm(x, peak = 1, sr = SR) {
  let m = 1e-9;
  for (const v of x) m = Math.max(m, Math.abs(v));
  const k = peak / m, fade = Math.min(x.length, sr * .01);
  for (let i = 0; i < x.length; i++) x[i] *= k * Math.min(1, (x.length - 1 - i) / fade);
  return x;
}
const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i + 1));
const ad = (a, d) => (t) => Math.min(1, t / a) * Math.exp(-Math.max(0, t - a) / d);

// 有音高的取樣樂器：f → 波形
const TONAL = {
  ep: (f) => norm(modal(SR, 2.4, [[f, 1, .85], [f * 1.0015, .5, .9], [f * 2, .2, .4], [f * 3, .09, .22], [f * 5, .035, .1], [f * 8, .03, .05]], .003)),
  vib: (f) => { const x = modal(SR, 2.6, [[f, 1, .95], [f * 3.98, .16, .3], [f * 9.9, .03, .06]], .002); for (let i = 0; i < x.length; i++) x[i] *= 1 - .16 * (1 - Math.cos(TAU * 4.6 * i / SR)) / 2; return norm(x); },
  bass: (f) => { const x = modal(SR, 1.7, seq(8, (n) => [f * n, [1, .8, .55, .36, .22, .12, .07, .04][n - 1], .62 / (1 + .45 * (n - 1))]), .004); return norm(modal(SR, 1.7, [[190, .25, .02], [420, .1, .01]], .001, x)); },
  gtr: (f) => norm(modal(SR, 1.9, seq(12, (n) => [f * n * (1 + n * n * 4e-5), Math.sin(n * Math.PI * .21) / n, .75 * (330 / f) ** .3 / (1 + .5 * (n - 1))]), .002)),
  pno: (f) => norm(modal(SR, 2.2, seq(9, (n) => [f * n * Math.sqrt(1 + n * n * 3e-4), 1 / n ** 1.55, 1.05 * (330 / f) ** .4 / (1 + .4 * (n - 1))]).concat(seq(3, (n) => [f * n * 1.0008, .4 / n ** 1.5, 1.2 / n])), .002)),
  mar: (f) => norm(modal(SR, .9, [[f, 1, .22], [f * 3.95, .2, .06], [f * 9.2, .06, .018]], .0015)),
  cel: (f) => norm(modal(SR, 1.9, [[f, 1, .62], [f * 2, .1, .35], [f * 4, .2, .2], [f * 6.8, .035, .06]], .001)),
  pizz: (f) => norm(modal(SR, .9, seq(8, (n) => [f * n, 1 / n ** 1.2, .2 / (1 + .4 * (n - 1))]).concat([[260, .15, .03]]), .003)),
  pluck: (f) => norm(modal(SR, .9, seq(12, (n) => [f * n, 1 / n, .3 / (1 + .5 * (n - 1))]), .002)),
  tpulse: (f) => norm(modal(SR, .5, [[f, 1, .1], [f * 2, .7, .08], [f * 3, .3, .05], [f * 4, .12, .03]], .004)),
};
// 振盪器樂器 w 波形, d 失諧(音分), a/r 起音放音, f 濾波 [起, 終, 秒], v 顫音深度(音分)
const OSC = {
  pad: { w: 'sawtooth', d: [-7, 7], a: .5, r: .7, g: .5 },
  lead: { w: 'sawtooth', d: [-5, 5], a: .03, r: .16, g: .5, f: [2600, 1500, .3], v: 7 },
  sbass: { w: 'sawtooth', d: [0], a: .006, r: .06, f: [1000, 260, .12] },
  sub: { w: 'triangle', d: [0], a: .012, r: .07 },
  org: { w: 'square', d: [0], a: .004, r: .06, g: .7 },
  mel: { w: 'square', d: [0, 4], a: .04, r: .12, g: .5, v: 9 },
  horn: { w: 'sawtooth', d: [-4, 4], a: .5, r: 1.2, g: .5 },
  clar: { w: 'clar', d: [0], a: .045, r: .1, v: 8 },
  acc: { w: 'sawtooth', d: [-9, 8], a: .025, r: .07, g: .5, v: 3 },
  trem: { w: 'sawtooth', d: [-6, 6], a: .25, r: .3, g: .5, am: 9 },
  ttrem: { w: 'sawtooth', d: [-8, 8], a: .3, r: .35, g: .5, am: 8 },
  spic: { w: 'sawtooth', d: [-6, 6], a: .008, r: .09, g: .6 },
  brass: { w: 'sawtooth', d: [-6, 6], a: .05, r: .16, g: .5, v: 5 },
};
// 鼓與噪音素材（單一音高，部分有多個版本）
const CHIP = [[2650, 1, .022], [3820, .8, .03], [4710, .55, .02], [6240, .45, .014], [7900, .2, .009], [1240, .35, .012]];
const chipHit = (sr, x, at, a, rnd) => {
  const k = .9 + rnd() * .22;
  modal(sr, 0, CHIP.map(([f, g, d]) => [f * k * (1 + (rnd() - .5) * .07), a * g * (.6 + rnd() * .6), d * (.8 + rnd() * .5)]), .0004, x, at);
};
const RAW = {
  kick: () => { const x = new Float32Array(SR * .32); let p = 0; for (let i = 0; i < x.length; i++) { const t = i / SR; p += TAU * (50 + 95 * Math.exp(-t / .028)) / SR; x[i] = Math.sin(p) * Math.exp(-t / .1) * Math.min(1, t / .002); } return x; },
  snare: (r) => noise(SR, .28, 900, 7000, ad(.001, .055), r, modal(SR, .28, [[185, .28, .05], [290, .16, .035]], .001)),
  brush: (r) => noise(SR, .26, 1100, 5200, ad(.012, .06), r),
  hat: (r) => noise(SR, .09, 6500, 14000, ad(.001, .018), r),
  shk: (r) => noise(SR, .1, 4200, 9500, ad(.018, .02), r),
  rim: () => modal(SR, .12, [[820, 1, .014], [1690, .7, .01], [2480, .3, .006]], .0006),
  ride: (r) => noise(SR, .8, 5500, 12000, ad(.001, .05), r, modal(SR, .8, [[3170, .055, .2], [4420, .05, .24], [5310, .045, .18], [6870, .035, .15], [8130, .02, .1]], .001)),
  tom: () => { const x = new Float32Array(SR * .5); let p = 0; for (let i = 0; i < x.length; i++) { const t = i / SR; p += TAU * (78 + 40 * Math.exp(-t / .04)) / SR; x[i] = (Math.sin(p) + .25 * Math.sin(p * 1.59)) * Math.exp(-t / .13) * Math.min(1, t / .003); } return x; },
  tri: () => modal(SR, 1.6, [[2480, .5, .5], [4130, .6, .4], [6320, .3, .25]], .001),
  // 音效素材
  chip: (r) => { const x = new Float32Array(SR * .2); chipHit(SR, x, .001, 1, r); chipHit(SR, x, .022 + r() * .02, .35, r); return x; },
  slide: (r) => noise(SR, .5, 900, 4200, (t) => Math.sin(Math.PI * Math.min(1, t / .5)) ** 1.5 * (.7 + .3 * Math.sin(t * 160 + 3 * Math.sin(t * 50))), r),
  paper: (r) => { const x = noise(SR, .16, 1500, (t) => 3500 + 26000 * t, (t) => Math.min(1, t / .03) ** 2 * Math.exp(-Math.max(0, t - .05) / .02) * (.75 + .25 * Math.sin(t * 900)), r); modal(SR, 0, [[310, .16, .012], [640, .08, .007]], .001, x, .085); return noise(SR, .02, 1500, 7000, ad(.0005, .003), r, x, .085); },
  snap: (r) => { const x = noise(SR, .16, 1200, 5200, (t) => (t < .045 ? (t / .045) ** 2 * .22 : 0), r); noise(SR, .06, 700, 8500, ad(.0004, .006), r, x, .048); return modal(SR, 0, [[880, .5, .009], [1730, .34, .006], [410, .4, .013]], .0006, x, .048); },
  riffle: (r) => { const x = new Float32Array(SR * 1.15); let t = .02; for (let i = 0; i < 34; i++) { const a = .35 + .65 * Math.sin(Math.PI * i / 34); noise(SR, .02, 1500, 6000 + r() * 2500, ad(.0005, .0035), r, x, t); modal(SR, 0, [[700 + r() * 500, .1 * a, .005]], .0005, x, t); t += .012 + .012 * Math.abs(i - 17) / 17 + r() * .004; } noise(SR, .3, 900, 4200, (q) => .28 * Math.sin(Math.PI * Math.min(1, q / .3)) ** 2, r, x, .74); noise(SR, .03, 900, 6000, ad(.0005, .006), r, x, 1.05); return x; },
  knock: (r) => { const x = modal(SR, .22, [[128, 1, .035], [236, .7, .024], [415, .35, .013], [980, .12, .005]], .0012); return noise(SR, .02, 400, 2600, ad(.0006, .004), r, x, 0); },
  tick: () => modal(SR, .06, [[1480, 1, .007], [2950, .35, .004], [740, .3, .006]], .0008),
  wood: () => modal(SR, .1, [[620, 1, .014], [1310, .45, .008], [2350, .15, .004]], .0012),
  boom: () => { const x = new Float32Array(SR * 1.3); let p = 0; for (let i = 0; i < x.length; i++) { const t = i / SR; p += TAU * (42 + 75 * Math.exp(-t / .07)) / SR; x[i] = (Math.sin(p) + .45 * Math.sin(2 * p) + .3 * Math.sin(3 * p) + .18 * Math.sin(5 * p) * Math.exp(-t / .12)) * Math.exp(-t / .3) * Math.min(1, t / .004); } return x; },
  heart: () => { const x = new Float32Array(SR * .5); [[0.005, 1], [.19, .7]].forEach(([at, a]) => { let p = 0; for (let i = 0; i < SR * .28; i++) { const t = i / SR; p += TAU * (52 + 40 * Math.exp(-t / .03)) / SR; const j = i + Math.floor(at * SR); if (j < x.length) x[j] += a * (Math.sin(p) + .6 * Math.sin(2 * p) + .45 * Math.sin(3 * p) + .3 * Math.sin(5 * p)) * Math.exp(-t / .055) * Math.min(1, t / .006); } }); return x; },
  whoosh: (r) => noise(SR, .34, (t) => 250 + 1500 * t, (t) => 900 + 7000 * t, (t) => Math.sin(Math.PI * Math.min(1, t / .34)) ** 2, r),
  shimmer: (r) => modal(SR, 1.4, seq(1, () => [1, 0, .1]), .01, seq(16, (i) => i).reduce((x, i) => modal(SR, 0, [[2093 * [1, 1.122, 1.26, 1.498, 1.682][i % 5] * (i % 3 ? 1 : 2), .5 + r() * .5, .16]], .002, x, i * .05 + r() * .03), new Float32Array(SR * 1.4))),
  // 環境底噪（首尾交疊成無縫循環）
  vinyl: (r) => { const x = loop(noise(SR, 6.5, 250, 2200, () => .1, r)); for (let i = 0; i < 46; i++) { const at = Math.floor(r() * (x.length - 200)), a = .15 + r() ** 4 * .85; for (let j = 0; j < 40; j++) x[at + j] += a * Math.exp(-j / 7) * (j % 2 ? -.6 : 1); } return x; },
  wind: (r) => loop(noise(SR, 8.5, 160, (t) => 700 + 380 * Math.sin(TAU * t / 8), (t) => .7 + .3 * Math.sin(TAU * t / 4), r)),
  water: (r) => loop(noise(SR, 8.5, 110, (t) => 650 + 450 * Math.sin(TAU * t / 4), (t) => .5 + .5 * Math.sin(TAU * t / 4) ** 2, r)),
};
function loop(x) { const n = SR / 2, y = x.slice(0, x.length - n); for (let i = 0; i < n; i++) { const k = i / n; y[i] = x[i] * Math.sqrt(k) + x[y.length + i] * Math.sqrt(1 - k); } return y; }
const VARIANTS = { chip: 6, paper: 4, slide: 2, hat: 3, shk: 2, brush: 2, snap: 2, riffle: 2 };

export function createEngine(ctx, { rnd = Math.random, offline = false } = {}) {
  const bufs = new Map();
  const toBuf = (x) => { const b = ctx.createBuffer(1, x.length, SR); b.getChannelData(0).set(x); return b; };
  const memo = (k, f) => { let b = bufs.get(k); if (!b) bufs.set(k, b = toBuf(f())); return b; };
  // 取樣每 4 個半音做一個，其餘用播放速率補
  const zone = (n) => Math.round(n / 4) * 4;
  const tonal = (inst, n) => memo(`${inst}${zone(n)}`, () => TONAL[inst](hz(zone(n))));
  const raw = (name, v = Math.floor(rnd() * (VARIANTS[name] || 1))) => memo(`${name}/${v}`, () => norm(RAW[name](rnd)));

  const G = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const F = (type, f, to, q = .5) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; if (to) n.connect(to); return n; };
  const P = (p, to) => {
    if (!ctx.createStereoPanner) return to;
    const n = ctx.createStereoPanner(); n.pan.value = Math.max(-1, Math.min(1, p)); n.connect(to); return n;
  };

  // ── 主輸出：壓縮 → 補償 → 軟性限幅（天花板約 -1.6dBFS）──
  const clip = ctx.createWaveShaper(), N = 4097, curve = new Float32Array(N);
  for (let i = 0; i < N; i++) { const x = i / (N - 1) * 2 - 1, a = Math.abs(x), k = .55, c = .83; curve[i] = Math.sign(x) * (a < k ? a : k + (c - k) * Math.tanh((a - k) / (c - k))); }
  clip.curve = curve; clip.connect(ctx.destination);
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -9; comp.knee.value = 8; comp.ratio.value = 6; comp.attack.value = .004; comp.release.value = .16;
  comp.connect(G(.72, clip));
  const master = G(1, comp);
  const sfxBus = G(1, master), musicVol = G(1, master), duck = G(1, musicVol), tFilter = F('lowpass', 17000, duck, .4);
  // 共用殘響
  const ir = ctx.createBuffer(2, ctx.sampleRate * 1.7, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c); let lp = 0;
    for (let i = 0; i < d.length; i++) { const t = i / ctx.sampleRate; lp += (.55 - .25 * t) * (rnd() * 2 - 1 - lp); d[i] = lp * Math.exp(-t / .36) * Math.min(1, t / .012); }
  }
  const reverb = (to) => { const c = ctx.createConvolver(); c.buffer = ir; const h = F('highpass', 220, c); c.connect(to); return h; };
  const sfxVerb = reverb(sfxBus);

  // ── 發聲數管理 ──
  let voices = [];
  const LIMIT = { m: 44, s: 30 };
  const room = (kind, t, end, w) => {
    const now = offline ? t : ctx.currentTime;
    voices = voices.filter((v) => v[1] > now);
    let n = 0;
    for (const v of voices) if (v[0] === kind && v[1] > t && v[3] <= t + .001) n += v[2];
    if (n + w > LIMIT[kind]) return false;
    voices.push([kind, end, w, t]);
    return true;
  };
  const free = (src, ...ns) => { src.onended = () => { try { src.disconnect(); ns.forEach((n) => n.disconnect()); } catch { /* 已釋放 */ } }; };

  function playBuf(buf, t, to, { g = 1, rate = 1, dur, rel = .08, kind = 's', a = 0 } = {}) {
    const end = t + Math.min(dur ? dur + rel * 5 : 99, buf.duration / rate);
    if (!room(kind, t, end, 1)) return;
    const s = ctx.createBufferSource(), v = G(g, to);
    s.buffer = buf; s.playbackRate.value = rate; s.connect(v);
    if (a) { v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + a); }
    if (dur) { v.gain.setValueAtTime(g, t + dur); v.gain.setTargetAtTime(0, t + dur, rel); }
    free(s, v); s.start(t); s.stop(end + .02);
  }
  let clar;
  function playOsc(name, n, t, d, vel, ch, kind = 'm') {
    const I = OSC[name], end = t + d + I.r * 1.2;
    if (!room(kind, t, end, I.d.length)) return;
    const peak = vel * (I.g || 1), v = ctx.createGain(), extra = [v];
    let into = v;
    v.connect(ch.in);
    if (I.f) { into = F('lowpass', I.f[0], v, .7); into.frequency.setValueAtTime(I.f[0] * (.6 + vel * .4), t); into.frequency.setTargetAtTime(I.f[1], t, I.f[2]); extra.push(into); }
    const a = Math.min(I.a, d * .6);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(peak, t + a);
    v.gain.setTargetAtTime(peak * .8, t + a, .5);
    v.gain.setTargetAtTime(0, t + Math.max(a, d), I.r / 4);
    I.d.forEach((det, i) => {
      const o = ctx.createOscillator();
      if (I.w === 'clar') o.setPeriodicWave(clar ||= ctx.createPeriodicWave(new Float32Array(9), new Float32Array([0, 1, .04, .42, .03, .2, .02, .08, .02])));
      else o.type = I.w;
      o.frequency.value = hz(n); o.detune.value = det;
      if (ch.vib) ch.vib.connect(o.detune);
      o.connect(into); o.start(t); o.stop(end);
      if (i) free(o); else free(o, ...extra);
    });
  }

  // ── 一首歌的混音台 ──
  function deck(id) {
    const song = SONGS[id], out = G(0, tFilter), srcs = [], ch = {}, spb = 60 / song.bpm;
    const trim = G(song.gain * 1.0, out);
    const verb = reverb(trim);
    const dl = ctx.createDelay(2.5), fb = G(.42), dlp = F('lowpass', 1900, null);
    dl.delayTime.value = song.delay * spb; dl.connect(dlp); dlp.connect(fb); fb.connect(dl); dlp.connect(P(.25, trim));
    const lfo = (f, depth) => { const o = ctx.createOscillator(), g = G(depth); o.frequency.value = f; o.connect(g); o.start(); srcs.push(o); return g; };
    const tension = G(0, trim);
    const strip = (name, [g, pan, rv, de, lp], to) => {
      const post = P(pan, to), I = OSC[name], amp = G(g, post);
      let into = amp;
      if (I?.am) { const am = G(.7, amp); lfo(I.am, .3).connect(am.gain); into = am; }
      if (lp) into = F('lowpass', lp, into, .4);
      if (name === 'pad') into = F('highpass', 160, into, .4);
      if (rv) amp.connect(G(rv, to === trim ? verb : to));
      if (de) amp.connect(G(de, dl));
      return { in: into, vib: I?.v ? lfo(5.1, I.v) : null };
    };
    for (const k in song.ch) ch[k] = strip(k, song.ch[k], trim);
    ch.tpulse = strip('tpulse', [.5, 0, 0, 0], tension);
    ch.ttrem = strip('ttrem', [.055, 0, 0, 0, 2300], tension);
    if (song.bed) { const s = ctx.createBufferSource(); s.buffer = raw(song.bed[0], 0); s.loop = true; s.connect(G(song.bed[1], trim)); s.start(); srcs.push(s); }
    const note = ([, inst, n, d, v], t) => {
      const c = ch[inst], sec = d * spb;
      if (OSC[inst]) playOsc(inst, n, t, sec, v, c);
      else if (TONAL[inst]) playBuf(tonal(inst, n), t, c.in, { g: v, rate: hz(n) / hz(zone(n)), dur: Math.max(.06, sec), rel: inst === 'bass' ? .05 : .16, kind: 'm' });
      else playBuf(raw(inst), t, c.in, { g: v, rate: .98 + rnd() * .04, kind: 'm' });
    };
    return {
      id, song, out, spb, note, tension,
      stop() { srcs.forEach((s) => { try { s.stop(); } catch { /* 已停 */ } }); out.disconnect(); trim.disconnect(); fb.disconnect(); dl.disconnect(); },
    };
  }
  // 這首歌會用到的取樣清單（分批預先算，避免播放中卡頓）
  function needs(id) {
    const song = SONGS[id], jobs = new Map();
    song.flat.forEach((_, i) => { const c = compose(song, i, rnd); for (const [, inst, n] of [...c.events, ...c.tension]) if (TONAL[inst]) jobs.set(inst + zone(n), () => tonal(inst, n)); else if (RAW[inst]) for (let v = 0; v < (VARIANTS[inst] || 1); v++) jobs.set(`${inst}/${v}`, () => raw(inst, v)); });
    if (song.bed) jobs.set('bed', () => raw(song.bed[0], 0));
    return [...jobs].filter(([k]) => !bufs.has(k)).map(([, f]) => f);
  }

  // ── 音效 ──
  let tonic = 0;
  const PENT = [0, 2, 4, 7, 9];
  const deg = (i, base = 72) => at(base) + PENT[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5);
  const at = (base) => { const k = (tonic - base % 12 + 12) % 12; return base + (k > 6 ? k - 12 : k); };
  const S = (t, to, wet, p) => {
    const buf = (n, dt, g, rate = 1, o) => playBuf(raw(n), t + dt, to, { g, rate: rate * p * (.96 + rnd() * .08), ...o });
    const tone = (inst, i, dt, g, base, dur) => { const n = deg(i, base) + 12 * Math.log2(p); playBuf(tonal(inst, n), t + dt, wet, { g, rate: hz(n) / hz(zone(n)), dur, rel: .15 }); };
    const chips = (n, span, g, bias = 1) => { for (let i = 0; i < n; i++) buf('chip', span * (i / n) ** bias + rnd() * .02, g * (.45 + rnd() * .55), .92 + rnd() * .2); };
    return { buf, tone, chips };
  };
  const SFX = {
    shuffle: (s) => s.buf('riffle', 0, .5),
    deal: (s) => s.buf('paper', 0, .5, .95 + rnd() * .14),
    flip: (s) => s.buf('snap', 0, .6),
    chip: (s) => s.buf('chip', 0, .42),
    chips: (s) => s.chips(6, .2, .42),
    check: (s) => { s.buf('knock', 0, .55); s.buf('knock', .13, .42, 1.04); },
    call: (s) => { s.buf('slide', 0, .1, 1.7); s.chips(4, .13, .44); },
    raise: (s) => { s.buf('slide', 0, .16, 1.3); s.chips(9, .3, .46, .8); s.tone('mar', 0, .05, .16); s.tone('mar', 2, .14, .2); },
    allin: (s) => { s.buf('slide', 0, .36, .75); s.chips(24, .75, .46, .75); s.buf('boom', .1, .85); s.buf('whoosh', 0, .2, .7); },
    fold: (s) => { s.buf('slide', 0, .2, 1.8); s.buf('paper', .06, .3, .72); },
    turn: (s) => { s.tone('vib', 0, 0, .26, 72, .35); s.tone('vib', 3, .11, .3, 72, .5); },
    win: (s) => { s.chips(8, .35, .34); [0, 2, 3, 5].forEach((d, i) => s.tone('cel', d, .06 + i * .085, .3, 72)); },
    bigwin: (s) => { s.buf('boom', 0, .5); s.chips(16, 1.1, .3); [0, 2, 3, 5, 7, 8, 10].forEach((d, i) => s.tone('cel', d, i * .085, .27 + i * .01, 65)); [0, 2, 3, 5].forEach((d) => s.tone('ep', d, .62, .2, 60)); s.buf('shimmer', .6, .11); },
    lose: (s) => { s.tone('ep', 4, 0, .3, 60, .3); s.tone('ep', 2, .19, .28, 60, .35); s.tone('ep', 0, .42, .3, 60, .8); },
    good: (s) => { s.tone('mar', 3, 0, .34); s.tone('mar', 5, .075, .38); },
    combo: (s, o) => { const i = o.step; s.tone('mar', i, 0, .4); s.tone('cel', i, 0, .24); s.tone('cel', i + 2, .06, .17); },
    bad: (s) => { s.buf('knock', 0, .4, .8); s.tone('ep', 0, 0, .34, 50, .22); s.tone('ep', -1, .12, .32, 50, .35); },
    star: (s, o) => { const i = o.step * 2; s.tone('cel', i, 0, .42); s.tone('vib', i + 2, .07, .28); s.buf('shimmer', .05, .06, 1.1); },
    level: (s) => { [0, 2, 3].forEach((d, i) => s.tone('gtr', d, i * .1, .34, 60)); [0, 2, 3, 5].forEach((d) => { s.tone('gtr', d, .32, .22, 60); s.tone('cel', d, .32, .2, 72); }); s.buf('kick', .32, .5); s.buf('shimmer', .4, .1); },
    unlock: (s) => { s.buf('tick', 0, .36, .8); s.buf('wood', .07, .4, .9); [3, 5, 7].forEach((d, i) => s.tone('cel', d, .14 + i * .07, .28)); },
    tap: (s) => s.buf('wood', 0, .17, 1.12),
    open: (s) => { s.buf('whoosh', 0, .1, 1.7); s.buf('wood', .05, .14, 1.3); },
    close: (s) => { s.buf('whoosh', 0, .08, 1.9); s.buf('wood', .04, .14, .9); },
    tick: (s) => s.buf('tick', 0, .3),
    timeup: (s) => { [0, .16, .32].forEach((d) => s.buf('wood', d, .5, .8)); s.tone('ep', 0, .32, .34, 58, .5); },
    heartbeat: (s) => s.buf('heart', 0, .8),
    boss: (s) => { s.buf('boom', 0, .8); s.buf('tom', .02, .4); s.buf('boom', .55, .9, .92); s.buf('whoosh', .28, .24, .8); [0, 3, 5].forEach((d) => s.tone('ep', d, .56, .26, 45, 1.2)); },
    reveal: (s) => { s.buf('whoosh', 0, .28, .75); s.buf('snap', .33, .5); s.buf('boom', .36, .45, 1.3); s.tone('vib', 0, .38, .2); s.tone('vib', 3, .38, .18); },
  };
  const DUCK = { allin: [.45, .9], bigwin: [.45, 1.3], boss: [.35, 1.3], reveal: [.6, .6], level: [.55, .9], win: [.75, .5] };
  const TRIM = { deal: -1, flip: 2, chip: 1, check: 2, raise: -1.5, allin: -1, turn: -3, win: -3, bigwin: -2, lose: -4, good: -4, combo: -4.5, bad: -5, star: -3.5, level: -2.5, unlock: -4, timeup: -3, tap: 7, open: 4, close: 4, tick: 5, boss: -1, reveal: -1.5 }; // dB，量測後校準
  const last = {};

  function sfx(name, o = {}, t = ctx.currentTime + .004) {
    const f = SFX[name];
    if (!f || (last[name] != null && t >= last[name] && t - last[name] < .028)) return;
    last[name] = t;
    let p = Math.max(.4, Math.min(3, +o.pitch || 1)), step = o.step;
    // combo/star：pitch 比例會吸附到五聲音階的階數，永遠和配樂同調
    if (name === 'combo' || name === 'star') { if (step == null) step = Math.round(Math.log2(p) * 5); p = 1; step = Math.max(-3, Math.min(10, step)); }
    const out = G(Math.max(0, Math.min(2, o.gain ?? 1)) * 10 ** ((TRIM[name] || 0) / 20), P(o.pan || 0, sfxBus)), wet = G(1, out);
    const send = G(/allin|boss|win|star|level|reveal/.test(name) ? .3 : .1, sfxVerb); out.connect(send);
    f(S(t, out, wet, p), { step });
    const d = DUCK[name];
    if (d) { duck.gain.cancelScheduledValues(t); duck.gain.setTargetAtTime(d[0], t, .03); duck.gain.setTargetAtTime(1, t + d[1], .35); }
    if (!offline) setTimeout(() => { out.disconnect(); send.disconnect(); }, 3500);
  }

  return { ctx, sfx, deck, needs, sfxBus, musicVol, tFilter, sfxNames: Object.keys(SFX), rnd, setTonic: (v) => { tonic = v; }, voiceCount: () => voices.filter((v) => v[1] > ctx.currentTime && v[3] <= ctx.currentTime).reduce((a, v) => a + v[2], 0) };
}
