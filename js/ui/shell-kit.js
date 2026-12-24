// 外框共用小工具：下一步該做什麼、等級稱號、徽章與星星
import * as G from '../game.js';
import { VENUES, CHARS, TITLES } from '../content.js';
import { icon, badge } from '../art/cards.js';
import { thumb } from '../art/scenes.js';
export { icon, badge, VENUES, CHARS };
export const venueOf = id => VENUES.find(v => v.id === id) || VENUES[0];
export const titleOf = lv => TITLES[Math.min(TITLES.length, lv) - 1]?.name || TITLES[0].name;
export const num = x => { const v = Math.round(x / 10) / 10; return Number.isInteger(v) ? v.toLocaleString('en-US') : v.toFixed(1); };
export const signed = x => (x > 0 ? '+' : x < 0 ? '−' : '') + num(Math.abs(x)) + 'BB';
export const met = (save, id) => !!save.seen['c.' + id];
export const stars = (n, cls = '') => `<span class="a-stars ${cls}" role="img" aria-label="${n} 顆星，最多 3 顆">${[0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}">${icon(i < n ? 'star' : 'starEmpty')}</i>`).join('')}</span>`;

// 縮圖轉成單張圖片：捲動與疊上去的燈光動畫都不會引發整張 SVG 重繪
const pics = {};
export const picUrl = id => pics[id] ||= URL.createObjectURL(new Blob([thumb(id)], { type: 'image/svg+xml' }));
export const pic = id => `<img src="${picUrl(id)}" alt="" draggable="false">`;

/** 生涯的下一步。kind：pending 有結算沒看｜resume 續玩｜match 打場次｜boss 挑戰魔王｜done 全破 */
export function nextStep(save) {
  const m = save.match, p = save.pending?.match || (m?.over ? m : null);
  if (p) { const v = venueOf(p.venue); return { kind: 'pending', v, label: '看結算', text: `${v.name}・${p.kind === 'boss' ? `單挑${CHARS[v.boss].name}` : '場次'}打完了，結果還沒看` }; }
  if (m) { const v = venueOf(m.venue); return { kind: 'resume', v, label: '繼續這一場', text: `${v.name}・${m.kind === 'boss' ? `單挑${CHARS[v.boss].name}` : '場次'}，第 ${Math.min(m.played + 1, m.hands)} 手，共 ${m.hands} 手` }; }
  const id = G.ORDER_V.find(x => !G.venue(save, x).boss);
  if (!id) { const less = G.ORDER_V.find(x => G.venue(save, x).stars < 3); return { kind: 'done', v: venueOf(less || 'cloud'), label: '再打一晚', text: less ? `${venueOf(less).name}還差幾顆星就滿了` : '五個場景全部三星，隨你坐哪一桌' }; }
  const v = venueOf(id), s = G.venue(save, id), b = CHARS[v.boss].name;
  if (s.stars >= 2) return { kind: 'boss', v, label: `挑戰${b}`, text: s.bossTries ? `${b}在等你再來一局。贏了就能往下一夜走` : `${v.name}的魔王等著跟你單挑` };
  return { kind: 'match', v, label: s.plays ? '再打一場' : '開打', text: s.plays ? `${v.name}：目前 ${s.stars} 星，拿到 2 星就能挑戰${b}` : `在${v.name}打完 20 手，拿 2 顆星` };
}
/** 進牌局：先處理沒打完的場次、第一次的劇情，再上桌 */
export async function enter(ctx, kind, v) {
  const m = ctx.save.match;
  if (kind === 'pending' || ctx.save.pending) return ctx.go('result');
  if (kind === 'resume') return ctx.go('play', { mode: 'resume' });
  if (m && !m.over) {
    if (!await ctx.confirm(`${venueOf(m.venue).name}還有一場打到第 ${Math.min(m.played + 1, m.hands)} 手。\n開新的一場，那一場就不算了。`, { ok: '開新的', cancel: '先不要' })) return;
    ctx.save.match = null; ctx.persist();
  }
  const part = kind === 'boss' ? 'boss' : 'before', key = `s.${v.id}.${part}`;
  if (!ctx.save.seen[key]) {
    const { STORY } = await import('../content.js'); ctx.music(kind === 'boss' ? 'boss' : v.music);
    await ctx.story(STORY[v.id][part], { venue: v.id }); ctx.save.seen[key] = 1; ctx.persist();
  }
  return ctx.go('play', { mode: kind === 'boss' ? 'boss' : 'match', venue: v.id });
}
