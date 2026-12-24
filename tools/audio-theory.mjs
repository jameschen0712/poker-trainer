// 樂理檢查：小節拍數、旋律音是否在和弦/延伸音內、音域、小節數、同一時間音符數
import { SONGS, compose } from '../js/audio-songs.js';
const N = ['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
let bad = 0;
for (const [id, s] of Object.entries(SONGS)) {
  for (const [k, x] of Object.entries(s.sec)) {
    if (!x.mel) continue;
    if (x.mel.length !== x.chords.length) { bad++; console.log(id, k, 'bars', x.mel.length, x.chords.length); }
    x.mel.forEach((bar, i) => {
      const sum = bar.reduce((a, e) => a + e.l, 0);
      if (Math.abs(sum - s.beats) > 1e-6) { bad++; console.log(id, k, i + 1, 'beats', sum); }
      for (const e of bar) {
        if (!e.n) continue;
        const cs = x.chords[i], c = cs[Math.min(cs.length - 1, Math.floor(e.t / (s.beats / cs.length)))];
        if (!c.pcs.includes(e.n % 12)) {
          const clash = c.pcs.some((p) => (e.n - p + 120) % 12 === 1);
          if (e.l >= 1) { console.log(id, k, `bar${i + 1}`, c.name, N[e.n % 12], e.l, clash ? 'CLASH b9' : 'tension'); if (clash && e.l > 1) bad++; }
        }
      }
    });
  }
  let max = 0, n = 0;
  s.flat.forEach((_, i) => { const e = compose(s, i).events; n += e.length; max = Math.max(max, e.length); e.forEach((v) => { if (v.some((q) => typeof q === 'number' && !isFinite(q)) || !s.ch[v[1]]) { bad++; console.log('BAD', id, i, v); } }); });
  console.log(`${id}: ${s.key} ${s.bpm}bpm ${s.beats}/4 bars=${s.flat.length} loop=${(s.flat.length * s.beats * 60 / s.bpm).toFixed(0)}s ev/bar avg=${(n / s.flat.length).toFixed(0)} max=${max}`);
}
console.log(bad ? `FAIL ${bad}` : 'OK'); process.exit(bad ? 1 : 0);
