// 把每台裝置每天一份的統計整理成管理頁要看的數字
const DAY = 86400000, num = d => Date.parse(d + 'T00:00:00Z') / DAY, sum = (a, k) => a.reduce((t, x) => t + (x[k] || 0), 0);
export function summarize(stats, feedback, today) {
  const T = num(today), dev = new Map();
  for (const s of stats) { const d = dev.get(s.id) || dev.set(s.id, { first: num(s.first), days: [] }).get(s.id); d.first = Math.min(d.first, num(s.first)); d.days.push(num(s.day)); }
  const all = [...dev.values()], back = (from, to) => { const base = all.filter(d => T - d.first >= from); return { base: base.length, n: base.filter(d => d.days.some(x => x - d.first >= from && x - d.first <= to)).length }; };
  const days = [...new Set(stats.map(s => s.day))].sort().reverse().slice(0, 30).map(day => { const l = stats.filter(s => s.day === day); return { day, people: l.length, fresh: l.filter(s => s.first === day).length, hand: sum(l, 'hand'), min: sum(l, 'min') }; });
  const total = Object.fromEntries(['open', 'min', 'hand', 'match', 'boss', 'drill', 'tutorial', 'review', 'replay'].map(k => [k, sum(stats, k)]));
  const vote = k => Object.fromEntries(['yes', 'maybe', 'no'].map(v => [v, feedback.filter(f => f[k] === v).length]));
  return { people: all.length, played: new Set(stats.filter(s => s.hand > 0).map(s => s.id)).size, next: back(1, 1), week: back(7, Infinity), days, total, again: vote('again'), pay: vote('pay'), feedback: [...feedback].sort((a, b) => a.day < b.day ? 1 : -1) };
}
