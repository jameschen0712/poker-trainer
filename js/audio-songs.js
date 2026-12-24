// 《河牌夜》配樂：8 首原創曲。這裡只有「樂譜」（純資料＋編排），不碰 WebAudio，可在 node 檢查。
// 旋律記法：音名八度:拍數，「.」是休止，「|」分小節。
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const QUAL = {
  '': [0, 4, 7], m: [0, 3, 7], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9], 69: [0, 4, 7, 9, 14], 7: [0, 4, 7, 10],
  maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], maj9: [0, 4, 7, 11, 14], m9: [0, 3, 7, 10, 14], 9: [0, 4, 7, 10, 14],
  13: [0, 4, 10, 14, 21], '7b9': [0, 4, 7, 10, 13], '7sus': [0, 5, 7, 10], m7b5: [0, 3, 6, 10], dim7: [0, 3, 6, 9], add9: [0, 4, 7, 14],
};
const pcOf = (s) => (PC[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? 11 : 0)) % 12;
export const midi = (s) => {
  const acc = s[1] === '#' ? 1 : s[1] === 'b' ? -1 : 0;
  return PC[s[0]] + acc + 12 * (+s.slice(acc ? 2 : 1) + 1);
};
export function chord(name) {
  const [c, slash] = name.split('/');
  const m = /^([A-G][#b]?)(.*)$/.exec(c);
  const root = pcOf(m[1]);
  return { name, root, bass: slash ? pcOf(slash) : root, iv: QUAL[m[2]], pcs: QUAL[m[2]].map((i) => (root + i) % 12) };
}
const bars = (s) => s.split('|').map((x) => x.trim());
const melody = (s) => bars(s).map((bar) => {
  let t = 0;
  return bar.split(/\s+/).map((tok) => {
    const [n, l] = tok.split(':');
    const ev = { t, n: n === '.' ? null : midi(n), l: +l };
    t += +l;
    return ev;
  });
});
// 把音級放進固定的八度視窗，和弦之間自然就近連接
const at = (pc, lo) => lo + ((pc - lo) % 12 + 12) % 12;
export const voicing = (c, lo, n = 4) => {
  const pcs = c.pcs.length > n ? c.pcs.slice(1) : c.pcs;
  return pcs.slice(0, n).map((p) => at(p, lo)).sort((a, b) => a - b);
};

// ───────── 樂譜 ─────────
// ch: 各聲部 [音量, 左右, 殘響, 延遲, 低通Hz]；tonic: 音效對調用的大調主音
export const SONGS = {
  title: {
    key: 'D 小調', bpm: 84, beats: 4, swing: 0.5, tonic: 5, delay: 0.75, gain: 1.05,
    ch: { pad: [0.1, 0, .5, 0, 1100], ep: [0.221, -.2, .35, .1], gtr: [0.523, .3, .35, .25], vib: [0.278, .15, .5, .25], bass: [0.521, 0, .04, 0], kick: [0.384, 0, 0, 0], rim: [0.56, .15, .35, .1], shk: [0.173, -.3, .1, 0] },
    sec: {
      I: { c: 'Dm9 | Bbmaj9 | Dm9 | Bbmaj9' },
      A: { c: 'Dm9 | Bbmaj9 | Fmaj9 | C69 | Dm9 | Bbmaj9 | Gm9 | A7sus A7',
        m: 'A4:1.5 D5:.5 E5:1 F5:1 | D5:2.5 .:.5 C5:.5 D5:.5 | A4:1.5 C5:.5 G5:1 F5:1 | E5:3 .:1 | A4:1.5 D5:.5 E5:1 F5:1 | A5:1.5 G5:.5 F5:2 | D5:1 F5:1 A4:1 Bb4:1 | D5:2 C#5:1.5 .:.5' },
      a: { c: 'Dm9 | Bbmaj9 | Fmaj9 | C69 | Gm9 | Am7 | Bbmaj9 C6 | Dm9',
        m: 'A4:1.5 D5:.5 E5:1 F5:1 | D5:2.5 .:.5 C5:.5 D5:.5 | A4:1.5 C5:.5 G5:1 F5:1 | E5:2 .:.5 C5:.5 D5:.5 E5:.5 | F5:1.5 D5:.5 Bb4:1 D5:1 | E5:1.5 C5:.5 A4:1 C5:1 | D5:1 F5:1 E5:1 G5:1 | D5:3 .:1' },
      B: { c: 'Bbmaj9 | C69 | Am7 | Dm9 | Gm9 | C9 | Fmaj9 | A7b9',
        m: 'F5:1 G5:.5 A5:1.5 F5:1 | G5:1 E5:1 D5:1 C5:1 | E5:1 G5:.5 A5:1.5 C5:1 | F5:2 E5:1 .:1 | Bb5:1 A5:.5 G5:1.5 D5:1 | E5:1 G5:1 Bb5:1 A5:1 | A5:1.5 G5:.5 F5:1 C5:1 | E5:1.5 G5:.5 C#5:1 .:1' },
      O: { c: 'Gm9 | Bbmaj9 | Gm9 | A7sus A7' },
    },
    form: [['I'], ['A', 'gtr'], ['a', 'gtr', 1], ['B', 'vib', 1], ['A', 'vib', 1], ['a', 'gtr', 1], ['O']],
    play(b) {
      b.pad('pad', .7, 55);
      b.lead(.85);
      const arp = [0, 2, 1, 3, 2, 1, 3, 2];
      b.each((c, t, len) => {
        const v = voicing(c, 57);
        for (let i = 0; i < len * 2; i++) if (i % 2 === 0 || b.chance(.72)) b.add('ep', t + i / 2, v[arp[i % 8] % v.length], 1.2, i ? .42 : .6);
        b.add('bass', t, at(c.bass, 33), len * .7, .85);
        if (len > 2 && b.lv) b.add('bass', t + 2.5, at(c.pcs[2], 33), 1.2, .6);
      });
      if (b.lv) {
        b.hit('kick', [0, 2.5], .8); b.hit('rim', [2], .8); if (b.chance(.3)) b.hit('kick', [3.5], .4);
        for (let i = 0; i < 8; i++) b.hit('shk', [i / 2], i % 2 ? .9 : .5);
      } else if (b.name !== 'I') b.hit('kick', [0], .6);
    },
  },

  alley: {
    key: 'F 大調', bpm: 78, beats: 4, swing: 0.61, tonic: 5, delay: 0.75, gain: 1.03, bed: ['vinyl', .05],
    ch: { ep: [0.17, -.2, .22, .06, 2200], gtr: [0.539, .22, .25, .16, 3200], vib: [0.298, .25, .35, .2, 3500], bass: [0.505, 0, .03, 0, 1200], kick: [0.384, 0, 0, 0, 2500], brush: [0.339, .05, .15, 0, 5500], hat: [0.299, .3, .05, 0, 7000], rim: [0.46, -.2, .3, .1, 4000] },
    sec: {
      I: { c: 'Fmaj9 | Dm9 | Gm9 | C13' },
      A: { c: 'Gm9 | C13 | Fmaj9 | Dm9 | Bbmaj9 | Am7 D7b9 | Gm9 C13 | Fmaj9',
        m: '.:.5 D5:.5 F5:.5 A5:1 G5:.5 F5:1 | E5:1.5 D5:.5 C5:1 .:1 | .:.5 A4:.5 C5:.5 E5:1 D5:.5 C5:1 | A4:2.5 .:1.5 | .:.5 D5:.5 F5:.5 A5:1 C6:.5 A5:1 | G5:1 E5:1 F#5:.5 Eb5:.5 C5:1 | Bb4:1 D5:.5 F5:.5 E5:1 D5:.5 C5:.5 | A4:1 C5:2 .:1' },
      B: { c: 'Bbmaj9 | Bbm6 | Am7 | Abdim7 | Gm9 | C7b9 | Fmaj9 | C13',
        m: 'D5:1.5 F5:.5 A5:2 | G5:1 F5:.5 Db5:1.5 .:1 | E5:1.5 G5:.5 C5:2 | D5:1 B4:.5 F5:1.5 .:1 | D5:1 Bb4:.5 A4:1.5 D5:1 | E5:1 Db5:.5 Bb4:1.5 .:1 | A4:1 C5:.5 E5:1.5 G5:1 | A5:1 E5:1 D5:1 .:1' },
      C: { c: 'Gm9 | C13 | Fmaj9 | Fmaj9 | Gm9 | C13 | Am7 | D7b9',
        m: 'F5:3 .:1 | .:2 E5:.5 D5:1.5 | C5:3 .:1 | .:4 | Bb4:.5 D5:.5 F5:2 .:1 | .:1 A5:1 G5:.5 E5:1.5 | G5:2 E5:1 C5:1 | Eb5:1.5 F#4:.5 A4:1 .:1' },
    },
    form: [['I'], ['A', 'gtr', 1], ['A', 'vib', 1], ['B', 'gtr', 1], ['A', 'gtr', 1], ['C', 'vib'], ['B', 'vib', 1]],
    play(b) {
      b.lead(.8);
      b.each((c, t, len) => {
        const v = voicing(c, 53);
        const pat = len > 2 ? b.pick([[0, 2.5], [0, 1.5], [.5, 2.5], [0, 1.5, 3.5]]) : [0];
        pat.forEach((p, i) => v.forEach((n, k) => b.add('ep', t + p + k * .015, n, i ? 1 : 1.6, i ? .5 : .62)));
        b.add('bass', t, at(c.bass, 31), len * .55, .9);
        if (len > 2) { b.add('bass', t + 2, at(c.pcs[2 % c.pcs.length], 31), .9, .65); if (b.chance(.6)) b.add('bass', t + 3.5, b.next.bass === c.bass ? at(c.bass, 31) : at(b.next.bass, 31) + (b.chance(.5) ? 1 : -1), .45, .6); }
      });
      b.hit('kick', b.pick([[0, 2.5], [0, 1.5, 2.5], [0, 2.5]]), .8);
      b.hit('brush', [1, 3], .85);
      for (let i = 0; i < 8; i++) if (i % 2 === 0 || b.chance(.75)) b.hit('hat', [i / 2], i % 2 ? .5 : .8);
      if (b.last) b.hit('brush', [3.5, 3.75], .4);
      if (b.lv && b.chance(.3)) b.hit('rim', [2.5], .6);
    },
  },

  rooftop: {
    key: '升 F 小調', bpm: 100, beats: 4, swing: 0.5, tonic: 9, delay: 0.75, gain: 0.99, bed: ['wind', .03],
    ch: { pad: [0.108, 0, .45, 0, 1300], pluck: [0.235, .28, .3, .3, 3600], lead: [0.334, -.08, .4, .3], sbass: [0.259, 0, 0, 0], kick: [0.394, 0, 0, 0], snare: [0.48, 0, .4, 0, 5500], hat: [0.169, .2, .05, 0] },
    sec: {
      I: { c: 'F#m9 | Dmaj9 | F#m9 | Dmaj9' },
      A: { c: 'F#m9 | Dmaj9 | Aadd9 | Eadd9 | F#m9 | Dmaj9 | Bm9 | C#7sus C#7',
        m: 'C#5:2.5 E5:.5 F#5:1 | E5:1.5 C#5:.5 A4:2 | B4:2.5 C#5:.5 E5:1 | B4:3 .:1 | C#5:2.5 E5:.5 F#5:1 | A5:1.5 F#5:.5 E5:2 | D5:1.5 C#5:.5 D5:1 F#5:1 | F#5:2 F5:1.5 .:.5' },
      B: { c: 'Dmaj9 | E6 | C#m7 | F#m9 | Dmaj9 | E6 | Aadd9 | Aadd9/G#',
        m: 'F#5:1 A5:1 C#6:1.5 B5:.5 | B5:2 G#5:1 E5:1 | G#5:1.5 E5:.5 C#5:1 E5:1 | A5:2 F#5:2 | F#5:1 A5:1 C#6:1.5 D6:.5 | B5:1.5 C#6:.5 B5:1 G#5:1 | A5:3 E5:1 | C#5:3 .:1' },
      C: { c: 'Bm9 | Bm9 | Dmaj9 | Dmaj9 | F#m9 | F#m9 | E6 | C#7',
        m: '.:4 | .:2 F#5:1 D5:1 | C#5:3 .:1 | .:4 | .:2 G#5:1 E5:1 | C#5:3 .:1 | B4:2 E5:2 | F5:3 .:1' },
    },
    form: [['I'], ['A', 'lead', 1], ['A', 'lead', 2], ['B', 'lead', 2], ['C', 'pluck'], ['A', 'lead', 2], ['B', 'lead', 2]],
    play(b) {
      b.pad('pad', .7, 54);
      b.lead(.8);
      b.each((c, t, len) => {
        const v = voicing(c, 66), seq = b.s % 2 ? [0, 1, 2, 3, 2, 1, 2, 1] : [3, 1, 2, 0, 2, 1, 3, 1];
        for (let i = 0; i < len * 4; i++) if (b.lv || i % 2 === 0) b.add('pluck', t + i / 4, v[seq[i % 8] % v.length], .3, i % 4 ? .34 : .55);
        const r = at(c.bass, 30);
        if (b.lv) for (let i = 0; i < len * 2; i++) b.add('sbass', t + i / 2, r + (i % 8 === 7 && b.chance(.5) ? 12 : 0), .38, i % 2 ? .6 : .8);
        else b.add('sbass', t, r, len * .9, .6);
      });
      if (b.lv) { b.hit('kick', b.lv > 1 ? [0, 2, 2.75] : [0, 2], .85); b.hit('snare', [1, 3], .8); for (let i = 0; i < 8; i++) b.hit('hat', [i / 2], i % 2 ? .9 : .4); if (b.last) b.hit('snare', [3.5, 3.75], .4); }
    },
  },

  harbor: {
    key: 'C 小調', bpm: 70, beats: 4, swing: 0.55, tonic: 3, delay: 0.75, gain: 0.92, bed: ['water', .07],
    ch: { sub: [0.291, 0, 0, 0], bass: [0.423, 0, 0, 0, 900], org: [0.202, -.25, .25, .5, 1500], mel: [0.223, .15, .35, .5, 2200], horn: [0.35, -.4, .8, 0, 420], pad: [0.0899, 0, .5, 0, 600], kick: [0.527, 0, 0, 0, 1500], rim: [0.723, .2, .3, .55, 3500], hat: [0.0729, .3, .1, .1, 6000] },
    sec: {
      I: { c: 'Cm7 | Cm7 | Fm7 | Cm7' },
      A: { c: 'Cm7 | Cm7 | Fm7 | Cm7 | Cm7 | Abmaj7 | Fm7 | G7',
        m: 'G4:1 Bb4:.5 C5:1.5 .:1 | .:2 Eb5:.5 D5:.5 C5:1 | C5:.5 Eb5:1.5 .:2 | .:4 | G4:1 Bb4:.5 C5:1.5 .:1 | .:2 G5:.5 F5:.5 Eb5:1 | Ab4:.5 C5:1.5 .:2 | B4:.5 D5:1.5 .:2' },
      B: { c: 'Abmaj7 | Bb | Cm7 | Cm7 | Abmaj7 | Bb | Gm7 | G7',
        m: 'Eb5:1.5 C5:.5 G5:2 | F5:1 D5:1 Bb4:2 | C5:3 .:1 | .:4 | Eb5:1.5 G5:.5 C5:2 | D5:1 F5:1 Bb5:2 | G5:2 F5:1 D5:1 | B4:3 .:1' },
      D: { c: 'Cm7 | Cm7 | Fm7 | Fm7 | Cm7 | Cm7 | Abmaj7 | G7' },
    },
    form: [['I'], ['A', 'mel', 1], ['B', 'mel', 1], ['D', null, 2], ['A', 'mel', 1], ['B', 'mel', 1]],
    play(b) {
      const riffs = [[[0, 0, .9], [1.5, 0, .4], [2, 7, .8], [3, 10, .7]], [[0, 0, 1.4], [2.5, 7, .4], [3, 0, .7]], [[.5, 0, .4], [1, 0, .8], [2, 3, .4], [2.5, 7, 1.2]]];
      b.pad('pad', .6, 51);
      b.lead(.85);
      b.each((c, t) => {
        const r = at(c.bass, 29), third = c.pcs.includes((c.root + 3) % 12) ? 3 : 4, sev = c.pcs.includes((c.root + 10) % 12) ? 10 : 7;
        for (const [p, iv, d] of riffs[b.name === 'D' ? 2 : b.s % 2]) {
          const n = r + (iv === 3 ? third : iv === 10 ? sev : iv);
          b.add('sub', t + p, n, d, .85); b.add('bass', t + p, n, d, .6);
        }
        const v = voicing(c, 58, 3);
        const hits = b.name === 'D' ? (b.s % 2 ? [] : [1]) : b.s % 4 === 3 ? [1, 3, 3.5] : [1, 3];
        hits.forEach((p) => v.forEach((n) => b.add('org', t + p, n, .16, .75)));
        if (b.s % 8 === 3) b.add('horn', t + 1, at(c.root, 43), 2.6, .7);
      });
      b.hit('kick', [2], .95); if (b.chance(.35)) b.hit('kick', [3.5], .4);
      b.hit('rim', b.name === 'D' ? (b.s % 2 ? [2, 3.5] : [2]) : [2], .8);
      for (let i = 0; i < 8; i++) if (b.lv && (i % 2 || b.chance(.6))) b.hit('hat', [i / 2], i % 2 ? .85 : .45);
    },
  },

  theater: {
    key: 'G 和聲小調', bpm: 138, beats: 3, swing: 0.5, tonic: 10, delay: 1, gain: 1.2,
    ch: { cel: [0.257, .2, .5, .15], clar: [0.149, -.15, .4, .08, 2600], acc: [0.243, -.3, .3, 0, 2000], pizz: [0.432, .05, .3, 0], trem: [0.113, .3, .6, 0, 2400], brush: [0.173, .1, .3, 0, 5000], tri: [0.0561, .4, .6, 0], kick: [0.286, 0, .2, 0, 900] },
    sec: {
      I: { c: 'Gm | F#dim7 | Gm | D7' },
      A: { c: 'Gm | Gm/Bb | Cm | Cm | D7 | D7 | Gm | Gm | Cm | F7 | Bb | Eb | Am7b5 | D7b9 | Gm | D7',
        m: 'D5:2 Eb5:1 | D5:1 Bb4:1 G4:1 | C5:2 D5:1 | Eb5:3 | F#5:2 G5:1 | F#5:1 Eb5:1 C5:1 | D5:2 Bb4:1 | D5:2 .:1 | G5:2 Eb5:1 | A5:1 F5:1 C5:1 | D5:2 F5:1 | G5:1 Eb5:1 Bb4:1 | C5:1 Eb5:1 A5:1 | F#5:2 Eb5:1 | G5:3 | .:3' },
      B: { c: 'Gm | F#dim7 | Fm6 | Edim7 | Ebmaj7 | D7 | Gm | G7b9 | Cm | Cm | Gm | Gm | A7 | A7 | D7b9 | D7',
        m: 'Bb4:1 D5:1 G5:1 | A4:1 C5:1 Gb5:1 | Ab4:1 C5:1 F5:1 | G4:1 C#5:1 E5:1 | G5:2 Bb4:1 | F#5:2 D5:1 | Bb4:2 A4:1 | G4:1 Ab4:1 B4:1 | C5:1 Eb5:1 G5:1 | F5:1 Eb5:1 C5:1 | D5:2 Bb4:1 | G4:3 | C#5:1 E5:1 G5:1 | A5:2 E5:1 | F#5:1.5 Eb5:.5 C5:1 | A4:2 .:1' },
      C: { c: 'Eb | Eb | Bb | Bb | Abmaj7 | Abmaj7 | D7 | D7 | Eb | Eb | Cm | Cm | Am7b5 | Am7b5 | D7b9 | D7b9',
        m: 'G5:3 | Bb5:2 G5:1 | F5:3 | D5:2 F5:1 | Eb5:3 | C5:2 G5:1 | F#5:3 | .:3 | G5:3 | Bb5:2 G5:1 | Eb5:3 | C5:2 D5:1 | Eb5:3 | C5:2 A4:1 | F#4:2 A4:1 | C5:2 .:1' },
    },
    form: [['I'], ['A', 'cel', 1], ['B', 'clar', 1], ['A', 'clar', 2], ['C', 'cel']],
    play(b) {
      b.lead(.8);
      if (b.lv > 1 && b.mel) b.mel.forEach((e) => e.n && b.chance(.6) && b.add('cel', e.t + .02, e.n + 12, e.l, .3));
      b.each((c, t) => {
        const v = voicing(c, 55, 3), lag = .03 + b.rnd() * .03;
        b.add('pizz', t, at(b.s % 2 && c.bass === c.root ? c.pcs[2] : c.bass, 36), .8, .85);
        if (b.lv) v.forEach((n) => { b.add('acc', t + 1 - lag, n, .45, .6); b.add('acc', t + 2, n, .4, .5); });
        else { v.forEach((n) => b.add('trem', t, n + 12, 2.95, .8)); b.add('pizz', t + 2, v[b.s % 3], .4, .4); }
      });
      if (b.lv) { b.hit('kick', [0], .6); b.hit('brush', b.chance(.8) ? [1, 2] : [1, 2, 2.5], .7); }
      if (b.s % 8 === 7) b.hit('tri', [0], .8);
    },
  },

  cloud: {
    key: '降 E 大調', bpm: 116, beats: 4, swing: 0.64, tonic: 3, delay: 0.5, gain: 1.01,
    ch: { pno: [0.301, -.12, .3, .04, 4500], vib: [0.255, .28, .4, .08], bass: [0.375, 0, .05, 0, 1600], ride: [0.248, .3, .15, 0, 8000], brush: [0.217, -.1, .2, 0, 5500], kick: [0.295, 0, 0, 0, 800], pad: [0.0682, 0, .5, 0, 1000] },
    sec: {
      I: { c: 'Ebmaj9 | Cm9 | Fm9 | Bb13' },
      A: { c: 'Ebmaj9 | C7b9 | Fm9 | Bb13 | Gm7 C7b9 | Fm9 Bb13 | Eb69 | Fm9 Bb13',
        m: 'G5:1.5 Bb5:.5 D5:1 F5:1 | E5:1.5 Db5:.5 Bb4:1 .:1 | Ab4:.5 C5:.5 Eb5:1 G5:1.5 F5:.5 | D5:2 C5:1 .:1 | F5:1 D5:.5 Bb4:.5 E5:1 Db5:1 | C5:1 Eb5:.5 G5:.5 G5:1 D5:1 | Eb5:1.5 C5:.5 Bb4:2 | .:4' },
      B: { c: 'Abmaj9 | Db9 | Ebmaj9 | Cm9 | F9 | F9 | Fm9 | Bb13',
        m: 'C5:1 Eb5:1 G5:1.5 Eb5:.5 | F5:1.5 Eb5:.5 B4:2 | D5:1 F5:1 Bb5:1.5 G5:.5 | Eb5:3 .:1 | A5:1.5 G5:.5 Eb5:1 C5:1 | A4:1 C5:1 G5:2 | Ab5:1.5 G5:.5 Eb5:1 C5:1 | D5:2 .:2' },
      C: { c: 'Ebmaj9 | C7b9 | Fm9 | Bb13 | Gm7 C7b9 | Fm9 Bb13 | Eb69 | Fm9 Bb13',
        m: '.:1 D5:1 G5:2 | .:1 E5:1 Db5:1 Bb4:1 | C5:2 .:1 Eb5:1 | D5:3 .:1 | D5:.5 F5:.5 D5:1 Db5:.5 E5:.5 G5:1 | Ab5:1 G5:.5 Eb5:.5 D5:1 C5:1 | G5:3 .:1 | .:4' },
    },
    form: [['I'], ['A', 'pno', 1], ['A', 'vib', 1], ['B', 'pno', 1], ['A', 'pno', 1], ['C', 'vib', 1], ['B', 'vib', 1], ['A', 'pno', 1]],
    play(b) {
      b.lead(.85);
      b.pad('pad', .6, 56);
      b.each((c, t, len, nx) => {
        const v = voicing(c, 54);
        const pat = len > 2 ? b.pick([[0, 1.5], [.5, 2.5], [1.5, 3], [0, 2.5], [1, 3.5]]) : b.pick([[0], [.5], [1]]);
        pat.forEach((p) => v.forEach((n, k) => b.add('pno', t + p + k * .01, n, b.chance(.5) ? .4 : 1, .3)));
        const r = at(c.bass, 32), tgt = at(nx.bass, 32), mid = at(c.pcs[1], r), fif = r + (c.pcs.includes((c.root + 6) % 12) ? 6 : 7);
        const app = tgt + (r > tgt ? 1 : -1);
        const w = len > 2 ? (b.lv ? [r, b.chance(.5) ? mid : fif, b.chance(.5) ? fif : r + 12, app] : [r, null, fif, null]) : [r, b.chance(.5) ? app : fif];
        w.forEach((n, i) => n && b.add('bass', t + i, n > 52 ? n - 12 : n, b.lv ? .85 : 1.7, i % 2 ? .72 : .82));
      });
      b.hit('ride', [0, 1, 2, 3], .7); b.hit('ride', [1.5, 3.5], .4);
      b.hit('brush', [1, 3], .8); if (b.lv) b.hit('kick', [0, 2], .4);
    },
  },

  boss: {
    key: 'B 小調', bpm: 132, beats: 4, swing: 0.5, tonic: 2, delay: 0.75, gain: 1,
    ch: { spic: [0.235, -.2, .25, 0, 2600], sbass: [0.305, 0, 0, 0], brass: [0.33, .12, .35, .08, 1900], pad: [0.1, 0, .4, 0, 900], tom: [0.314, -.1, .2, 0], kick: [0.373, 0, 0, 0], snare: [0.425, .05, .3, 0, 5000], hat: [0.162, .25, .05, 0], trem: [0.136, .3, .5, 0, 2600] },
    sec: {
      I: { c: 'Bm | Bm | C/B | F#7' },
      A: { c: 'Bm | Bm | G | F#7 | Bm | Em | Cmaj7 | F#7',
        m: 'B4:1.5 C#5:.5 D5:2 | F#5:1.5 E5:.5 D5:1 C#5:1 | B4:1.5 D5:.5 G5:2 | F#5:1 E5:1 C#5:1 A#4:1 | B4:1.5 C#5:.5 D5:2 | G5:1.5 F#5:.5 E5:2 | E5:1 G5:1 C5:2 | C#5:1 E5:1 A#4:2' },
      B: { c: 'Em | Em | Bm | Bm | C | C | F#7 | F#7',
        m: 'E5:1 G5:.5 B5:1.5 G5:1 | F#5:1 G5:.5 E5:2.5 | F#5:1 D5:.5 B4:2.5 | .:1 D5:1 C#5:1 B4:1 | C5:1 E5:.5 G5:1.5 E5:1 | C5:3 .:1 | F#5:1.5 E5:.5 C#5:2 | A#4:3 .:1' },
      D: { c: 'Bm | Bm/A | G | Em | Bm | Bm/A | C | F#7' },
    },
    form: [['I'], ['A', 'brass', 1], ['A', 'brass', 2], ['B', 'brass', 2], ['D'], ['A', 'brass', 2], ['B', 'brass', 2]],
    play(b) {
      b.lead(.85);
      b.pad(b.name === 'D' ? 'trem' : 'pad', .7, b.name === 'D' ? 66 : 54);
      const acc = [0, 3, 6, 8, 11, 14];
      b.each((c, t) => {
        const r = at(c.bass, 33), v = voicing(c, 59, 3);
        for (let i = 0; i < 16; i++) {
          const a = acc.includes(i);
          if (i % 2 === 0 || (a && b.lv)) b.add('sbass', t + i / 4, r, .2, a ? .85 : .5);
          if (b.lv && (a || (b.lv > 1 && i % 2 === 0))) b.add('spic', t + i / 4, v[(i >> 1) % 3] + (a ? 0 : -12), .16, a ? .8 : .45);
        }
      });
      if (b.lv) { b.hit('kick', [0, 1.5, 2, 3], .8); b.hit('snare', [1, 3], .75); for (let i = 0; i < 16; i++) b.hit('hat', [i / 4], i % 4 === 2 ? .9 : .4); }
      b.hit('tom', b.last ? [2, 2.5, 3, 3.25, 3.5, 3.75] : b.lv ? [0] : [0, .75, 1.5], .7);
    },
  },

  drill: {
    key: 'D 大調', bpm: 96, beats: 4, swing: 0.5, tonic: 2, delay: 0.75, gain: 1.1,
    ch: { mar: [0.481, .15, .2, .2], pluck: [0.225, -.3, .25, .15, 2800], ep: [0.177, -.1, .3, 0, 2000], pad: [0.0845, 0, .4, 0, 1000], bass: [0.475, 0, .02, 0, 1100], kick: [0.346, 0, 0, 0, 1800], shk: [0.167, .3, .1, 0], rim: [0.389, -.15, .2, .1] },
    sec: {
      I: { c: 'Dmaj9 | Gmaj9 | Dmaj9 | Gmaj9' },
      A: { c: 'Dmaj9 | Gmaj9 | Bm7 | A7sus | Dmaj9 | Gmaj9 | Em9 | A7sus',
        m: 'F#5:.5 .:.5 A5:.5 .:.5 E5:1 .:1 | D5:.5 .:1 B4:.5 F#5:1 .:1 | .:1 D5:.5 F#5:.5 A5:1 .:1 | G5:.5 E5:.5 .:1 D5:1 .:1 | F#5:.5 .:.5 A5:.5 .:.5 E5:1 .:1 | A5:.5 .:1 F#5:.5 D5:1 .:1 | G5:.5 .:.5 F#5:.5 .:.5 D5:1 B4:1 | E5:2 .:2' },
      B: { c: 'Bm9 | F#m7 | Gmaj9 | D/F# | Em9 | Bm7 | Gmaj9 | A7sus',
        m: 'D5:1 C#5:.5 F#5:1.5 .:1 | E5:1 C#5:.5 A4:1.5 .:1 | B4:1 D5:.5 F#5:1.5 .:1 | A5:1 F#5:1 D5:1 .:1 | G5:1 F#5:.5 D5:1.5 .:1 | F#5:1 D5:1 B4:1 .:1 | A4:.5 B4:.5 D5:1 F#5:2 | E5:3 .:1' },
      C: { c: 'Dmaj9 | Dmaj9 | Gmaj9 | Gmaj9 | Em9 | Em9 | Gmaj9 | A7sus' },
    },
    form: [['I'], ['A', 'mar', 1], ['A', 'mar', 1], ['B', 'mar', 1], ['C'], ['A', 'mar', 1], ['B', 'mar', 1]],
    play(b) {
      b.lead(.8);
      b.pad('pad', .6, 55);
      b.each((c, t) => {
        const v = voicing(c, 62), sh = b.s % 4;
        for (let i = 0; i < 16; i++) if ((i * 5 + sh) % 8 < 4) b.add('pluck', t + i / 4, v[(i * 3 + sh) % v.length], .3, i % 4 ? .45 : .65);
        voicing(c, 54).forEach((n) => b.add('ep', t, n, 2.5, .42));
        const r = at(c.bass, 33);
        [[0, .9, .8], [1.5, .4, .55], [2.5, .9, .65]].forEach(([p, d, x]) => b.add('bass', t + p, r, d, x));
      });
      b.hit('kick', b.lv ? [0, 1.5, 2.5] : [0], .7);
      if (b.lv) { b.hit('rim', [1, 3], .7); for (let i = 0; i < 16; i++) b.hit('shk', [i / 4], [.8, .3, .55, .35][i % 4]); }
    },
  },
};

for (const s of Object.values(SONGS)) {
  s.flat = [];
  for (const k in s.sec) {
    const x = s.sec[k];
    x.chords = bars(x.c).map((v) => v.split(/\s+/).map(chord));
    x.mel = x.m && melody(x.m);
  }
  for (const [name, lead, lv = 0] of s.form) s.sec[name].chords.forEach((c, i, all) => s.flat.push({ name, lead, lv, s: i, last: i === all.length - 1 }));
}

// 產生第 i 小節的事件：[拍, 聲部, midi(鼓=0), 拍長, 力度]，另附緊張層
export function compose(song, i, rnd = Math.random) {
  const f = song.flat[i % song.flat.length], g = song.flat[(i + 1) % song.flat.length];
  const cs = song.sec[f.name].chords[f.s], nextBar = song.sec[g.name].chords[g.s], out = [];
  const sw = song.swing;
  const warp = (t) => { const w = Math.floor(t + 1e-6), r = Math.max(0, t - w); return w + (r < .5 ? r * sw * 2 : sw + (r - .5) * (1 - sw) * 2); };
  const add = (inst, t, n, d, v) => out.push([Math.max(0, warp(t) + (rnd() - .4) * .018), inst, n, d, Math.min(1, v * (.9 + rnd() * .2))]);
  const len = song.beats / cs.length;
  const b = {
    ...f, rnd, add, next: nextBar[0], mel: song.sec[f.name].mel?.[f.s],
    chance: (p) => rnd() < p, pick: (a) => a[Math.floor(rnd() * a.length)],
    each: (fn) => cs.forEach((c, k) => fn(c, k * len, len, cs[k + 1] || nextBar[0])),
    hit: (inst, ts, v) => ts.forEach((t) => add(inst, t, 0, .2, v)),
    pad: (inst, v, lo) => cs.forEach((c, k) => voicing(c, lo).forEach((n) => add(inst, k * len, n, len, v))),
    lead: (v) => f.lead && b.mel?.forEach((e) => e.n && add(f.lead, e.t, e.n, e.l * .95, v * (e.t % 2 ? .88 : 1))),
  };
  song.play(b);
  const ten = [];
  b.each((c, t, l) => {
    const r = at(c.bass, 33);
    for (let k = 0; k < l * 2; k++) ten.push([t + k / 2, 'tpulse', r, .3, k % 2 ? .55 : .9]);
    for (const n of [at(c.root, 74), at(c.pcs[2], 74)]) ten.push([t, 'ttrem', n, l, .8]);
  });
  return { events: out.sort((a, z) => a[0] - z[0]), tension: ten };
}
