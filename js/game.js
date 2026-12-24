// 遊戲進度：純資料與規則，不碰畫面。存檔格式可直接合併，之後雲端同步從這裡接。
export const VERSION = 1, ORDER_V = ['alley', 'rooftop', 'harbor', 'theater', 'cloud'];
export const PTS = { good: 100, ok: 85, minor: 45, bad: 0 };
export const xpFor = lv => 120 + (lv - 1) * 60;                    // 升到下一級所需
export const fresh = () => ({ v: VERSION, xp: 0, seen: {}, venues: {}, back: null, skin: null, best: { combo: 0 }, stats: {}, ach: {}, drills: {}, fixed: {}, match: null, pending: null, updated: 0 });
export function normalize(p) {
  const f = fresh(); if (!p || typeof p !== 'object') return f;
  for (const k of Object.keys(f)) if (p[k] !== undefined && (f[k] === null || typeof p[k] === typeof f[k])) f[k] = p[k];
  f.xp = Math.max(0, +f.xp || 0); for (const k of ['seen', 'venues', 'best', 'stats', 'ach', 'drills', 'fixed']) if (!f[k] || Array.isArray(f[k])) f[k] = fresh()[k];
  return f;
}
export function level(xp) { let lv = 1, r = xp; while (lv < 99 && r >= xpFor(lv)) r -= xpFor(lv++); return { lv, into: r, need: xpFor(lv) }; }
export const venue = (p, id) => ({ stars: 0, best: 0, plays: 0, boss: false, bossTries: 0, ...p.venues[id] });
export const unlocked = (p, id) => { const i = ORDER_V.indexOf(id); return i === 0 || (i > 0 && venue(p, ORDER_V[i - 1]).boss); };
export const bossReady = (p, id) => unlocked(p, id) && venue(p, id).stars >= 2;
export const bump = (p, k, n = 1) => (p.stats[k] = (p.stats[k] || 0) + n);
export const peak = (p, k, v) => (p.stats[k] = Math.max(p.stats[k] || 0, v));

// 一手的決策 → 經驗值與手感；只看打得對不對
export function gradeHand(p, rev, combo) {
  let c = combo, gain = 0;
  for (const r of rev) {
    if (r.g === 'good' || r.g === 'ok') { c++; gain += (r.g === 'good' ? 6 : 4) + Math.min(6, Math.floor(c / 5)); }
    else { gain += r.g === 'minor' ? 2 : 1; c = r.g === 'bad' ? 0 : Math.floor(c / 2); }
    peak(p, 'combo', c); p.best.combo = Math.max(p.best.combo || 0, c);
  }
  return { combo: c, xp: gain, ...addXp(p, gain) };
}
export function addXp(p, n) { const a = level(p.xp).lv; p.xp += n; const b = level(p.xp).lv; return { from: a, to: b, up: b > a }; }

// 一場牌：kind 'match'（6 人）或 'boss'（單挑）。stacks 以籌碼計（100=1BB），0 號是玩家
export function startMatch(kind, venueId, players, hands, button = 0) {
  return { kind, venue: venueId, players, hands, played: 0, button, stacks: players.map(() => 10000), start: 10000, pts: 0, dec: 0, wt: 0, errs: [], ids: [], xp: 0, over: false };
}
export function afterHand(m, hand) {
  m.played++; m.stacks = m.stacks.map((s, i) => s + hand.netAll[i]); m.ids.push(hand.id);
  for (const r of hand.rev) { const w = r.w > 0 ? r.w : 1; m.pts += PTS[r.g] * w; m.wt = (m.wt || 0) + w; m.dec++; if (r.g === 'bad' || r.g === 'minor') m.errs.push({ id: hand.id, j: hand.rev.indexOf(r), g: r.g }); }
  if (m.kind === 'match') m.stacks = m.stacks.map((s, i) => i && s < 4000 ? 10000 : s);
  m.button = (m.button + 1) % m.players.length;
  m.over = m.stacks[0] <= 0 || m.played >= m.hands || (m.kind === 'boss' && m.stacks[1] <= 0);
  return m;
}
export const MIN_WEIGHT = 8;                                      // 關鍵決定夠多才算數，一路棄牌拿不到決策星
export const matchScore = m => m.dec ? Math.round(m.pts / (m.wt || m.dec)) : 100;
export function settle(p, m, target = 80) {
  const v = venue(p, m.venue), score = matchScore(m), net = m.stacks[0] - m.start, done = m.played >= m.hands, enough = (m.wt || m.dec) >= MIN_WEIGHT;
  let out;
  if (m.kind === 'boss') {
    const win = net > 0, first = win && !v.boss; v.bossTries++; if (win) v.boss = true;
    const x = (win ? 120 : 40) + (first ? 200 : 0); out = { win, first, score, net, bonus: x };
  } else {
    const parts = [done, enough && score >= target, net > 0], stars = parts.filter(Boolean).length;
    const before = v.stars; v.stars = Math.max(v.stars, stars); v.best = Math.max(v.best, score); v.plays++;
    out = { stars, parts, enough, score, net, target, bonus: 20 + stars * 25, bossNow: v.stars >= 2 && before < 2 };
  }
  p.venues[m.venue] = v; p.match = null; return { ...out, ...addXp(p, out.bonus) };
}

// 重打時把失誤改好，每個決定只給一次獎勵
const RANK = { bad: 0, minor: 1, ok: 2, good: 3 };
export function replayReward(p, handId, j, oldG, newG) {
  const key = `${handId}:${j}`, better = RANK[newG] > RANK[oldG] && RANK[newG] >= 2; p.fixed ||= {};
  if (!better || p.fixed[key]) return { better, xp: 0, ...addXp(p, 0) };
  p.fixed[key] = 1; const ks = Object.keys(p.fixed); if (ks.length > 3000) delete p.fixed[ks[0]];
  bump(p, 'fixed'); return { better, xp: 15, ...addXp(p, 15) };
}

// 最後一手存檔的同時就結算，結果放進 pending；結算與劇情看完才清掉，中途關掉也不會遺失
export function close(p, m, target) {
  if (p.pending?.match.ids.at(-1) === m.ids.at(-1) && p.pending.match.kind === m.kind && p.pending.match.venue === m.venue) return p.pending.result;
  const result = settle(p, m, target); p.pending = { match: m, result }; return result;
}
export const donePending = p => { p.pending = null; };
