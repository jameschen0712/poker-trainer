// 牌：0..51，點數 = c>>2（0=2 … 12=A），花色 = c&3（0♠ 1♥ 2♦ 3♣）
export const RANKS = '23456789TJQKA', SUITS = 'shdc';
export let rnd = Math.random;
export const setRng = f => { rnd = f || Math.random; };
export const cardStr = c => RANKS[c >> 2] + SUITS[c & 3];
export const parse = t => t.trim().split(/\s+/).filter(Boolean).map(x => RANKS.indexOf(x[0]) * 4 + SUITS.indexOf(x[1]));
export function shuffled(random = rnd) {
  const d = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}
const POP = new Uint8Array(8192), STR = new Int8Array(8192), TOP5 = new Int32Array(8192);
for (let m = 0; m < 8192; m++) {
  let c = 0; for (let x = m; x; x &= x - 1) c++;
  POP[m] = c; STR[m] = -1;
  for (let h = 12; h >= 4; h--) if (((m >> (h - 4)) & 31) === 31) { STR[m] = h; break; }
  if (STR[m] < 0 && (m & 0x100f) === 0x100f) STR[m] = 3;
  let v = 0, k = 0; for (let r = 12; r >= 0 && k < 5; r--) if (m >> r & 1) { v = v * 16 + r; k++; }
  while (k++ < 5) v *= 16;
  TOP5[m] = v;
}
export { STR, POP };
const hi = m => 31 - Math.clz32(m), C = 1 << 20;
const S = new Int32Array(4);
// 類別：0高牌 1一對 2兩對 3三條 4順子 5同花 6葫蘆 7四條 8同花順
export function evaluate(cs, n = cs.length) {
  S[0] = S[1] = S[2] = S[3] = 0;
  for (let i = 0; i < n; i++) S[cs[i] & 3] |= 1 << (cs[i] >> 2);
  const a = S[0], b = S[1], c = S[2], d = S[3], all = a | b | c | d;
  for (let i = 0; i < 4; i++) if (POP[S[i]] >= 5) {
    // 七張牌有同花時不可能同時有葫蘆或四條
    return STR[S[i]] >= 0 ? 8 * C + STR[S[i]] : 5 * C + TOP5[S[i]];
  }
  const four = a & b & c & d;
  const two = (a & b) | (a & c) | (a & d) | (b & c) | (b & d) | (c & d);
  if (four) { const q = hi(four); return 7 * C + q * 16 + hi(all & ~(1 << q)); }
  const three = (a & b & c) | (a & b & d) | (a & c & d) | (b & c & d);
  if (three) {
    const t = hi(three), rest = two & ~(1 << t);
    if (rest) return 6 * C + t * 16 + hi(rest);
  }
  if (STR[all] >= 0) return 4 * C + STR[all];
  if (three) { const t = hi(three); return 3 * C + t * 65536 + (TOP5[all & ~(1 << t)] >> 12) * 16; }
  if (two) {
    const p = hi(two), r2 = two & ~(1 << p);
    if (r2) { const q = hi(r2); return 2 * C + p * 256 + q * 16 + hi(all & ~(1 << p) & ~(1 << q)); }
    return C + p * 65536 + (TOP5[all & ~(1 << p)] >> 8);
  }
  return TOP5[all];
}
export const CAT = ['高牌', '一對', '兩對', '三條', '順子', '同花', '葫蘆', '四條', '同花順'];
export const catOf = v => Math.floor(v / C);
