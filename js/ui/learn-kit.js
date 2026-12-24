// 學習組共用小工具：跳脫、牌面、名詞解釋、評價標示。notes.js 與 drill.js 使用。
import { cardFace, icon } from '../art/cards.js';
import { GLOSSARY } from '../content.js';
import { cardStr } from '../cards.js';

export const esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const el = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
export const num = x => { const v = Math.round((+x || 0) / 10) / 10; return Number.isInteger(v) ? '' + v : v.toFixed(1); };
export const signed = x => num(x) === '0' || num(x) === '-0' ? '0BB' : (x > 0 ? '+' : x < 0 ? '−' : '') + num(Math.abs(x)) + 'BB';
export const tone = x => x > 0 ? 'up' : x < 0 ? 'down' : '';
export const pct = x => Math.round(x * 100) + '%';
export const isErr = r => r.g === 'bad' || r.g === 'minor';
export const STREETS = ['翻牌前', '翻牌', '轉牌', '河牌'];

// 評價：顏色＋形狀＋文字三重標示
const G = {
  good: ['好', '<circle cx="12" cy="12" r="10"/><path d="M7 12.500l3.500 3.500L17 8.500"/>'],
  ok: ['可以', '<circle cx="12" cy="12" r="10"/><path d="M7.500 12h9"/>'],
  minor: ['小失誤', '<path d="M12 2.500L22.500 21H1.500Z"/><path d="M12 9v5.500M12 17.600v.1"/>'],
  bad: ['失誤', '<path d="M7.500 2h9L22 7.500v9L16.500 22h-9L2 16.500v-9Z"/><path d="M8.500 8.500l7 7M15.500 8.500l-7 7"/>'],
};
export const gradeName = g => (G[g] || G.ok)[0];
export const gradeIcon = g => `<svg class="n-gi ${G[g] ? g : 'ok'}" viewBox="0 0 24 24" aria-hidden="true">${(G[g] || G.ok)[1]}</svg>`;

const valid = c => Number.isInteger(c) && c >= 0 && c < 52;
export const card = c => valid(c) ? `<span class="n-c">${cardFace(c)}</span>` : '<span class="n-c slot"></span>';
export const cards = (list, cls = '') => `<span class="n-cards ${cls}" role="img" aria-label="${esc((list || []).filter(valid).map(speak).join('、') || '沒有牌')}">${(list || []).map(card).join('')}</span>`;
const speak = c => { const t = cardStr(c); return { s: '黑桃', h: '紅心', d: '方塊', c: '梅花' }[t[1]] + t[0].replace('T', '10'); };

export const btn = (label, attrs = '', cls = '', ic = '') => `<button type="button" class="btn ${cls}" ${attrs}>${ic ? icon(ic) : ''}<span>${label}</span></button>`;

/* ---------- 名詞解釋：每個畫面第一次出現時可點 ---------- */
const TERM = new Map(GLOSSARY.map(x => [x.term ?? x.name ?? x[0], x]));
const ALIAS = { 收價值: '價值下注', 賠率: '底池賠率', 莊家: '莊家位', UTG: '槍口位', HJ: '劫位', CO: '關煞位', BTN: '莊家位', 期望: '期望值', outs: '補牌' };
// 太基本、每句都會出現的詞不標，避免滿頁底線
const SKIP = new Set(['底牌', '公牌', '下注', '跟注', '加注', '棄牌', '過牌', '全下', '翻牌', '轉牌', '河牌', '翻牌前', '底池', '單挑']);
for (const [k, v] of Object.entries(ALIAS)) if (!TERM.has(v)) delete ALIAS[k];
const WORDS = [...new Set([...TERM.keys(), ...Object.keys(ALIAS)])].filter(w => w && !SKIP.has(w)).sort((a, b) => b.length - a.length);
// 不用 lookbehind：iOS 16.3 以前遇到會整個模組載入失敗。英文詞前面是不是字母，改在 terms 裡檢查
const RE = WORDS.length ? new RegExp(WORDS.map(w => /^[A-Za-z]+$/.test(w) ? `${w}(?![A-Za-z])` : w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g') : null;
/** 回傳 rich(text)：跳脫後把第一次出現的術語包成可點的詞（用 span 才不會破壞中文標點避頭尾） */
export function terms(seen = new Set()) {
  return text => {
    text = String(text ?? ''); if (!RE) return esc(text);
    let out = '', at = 0;
    for (const m of text.matchAll(RE)) {
      const key = ALIAS[m[0]] || m[0];
      if (seen.has(key) || /^[A-Za-z]/.test(m[0]) && /[A-Za-z]/.test(text[m.index - 1] || '')) continue;
      seen.add(key);
      out += esc(text.slice(at, m.index)) + `<span role="button" tabindex="0" class="n-term" data-term="${esc(key)}" aria-label="${esc(m[0])}，看解釋">${esc(m[0])}</span>`;
      at = m.index + m[0].length;
    }
    return out + esc(text.slice(at));
  };
}
let pop = null;
export function closeTerm() { if (!pop) return; const p = pop; pop = null; p.off(); p.node.remove(); if (p.from.isConnected && p.node.dataset.kb) p.from.focus(); }
function openTerm(from) {
  const same = pop?.from === from; closeTerm(); if (same) return;
  const t = TERM.get(from.dataset.term); if (!t) return;
  const node = el(`<div class="n-pop" role="dialog" aria-label="名詞解釋"><b>${esc(from.dataset.term)}</b><i>${esc(t.en ?? '')}</i><p>${esc(t.desc ?? t.text ?? '')}</p></div>`);
  document.body.append(node);
  const r = from.getBoundingClientRect(), w = node.offsetWidth, h = node.offsetHeight;
  node.style.left = Math.max(10, Math.min(innerWidth - w - 10, r.left + r.width / 2 - w / 2)) + 'px';
  node.style.top = (r.top - h - 10 > 10 ? r.top - h - 10 : Math.min(innerHeight - h - 10, r.bottom + 10)) + 'px';
  const down = e => { if (!node.contains(e.target) && e.target !== from) closeTerm(); };
  const key = e => { if (e.key === 'Escape') { node.dataset.kb = 1; e.stopPropagation(); closeTerm(); } };
  const scroll = () => closeTerm();
  document.addEventListener('pointerdown', down, true); document.addEventListener('keydown', key, true); addEventListener('scroll', scroll, true); addEventListener('resize', scroll);
  pop = { node, from, off() { document.removeEventListener('pointerdown', down, true); document.removeEventListener('keydown', key, true); removeEventListener('scroll', scroll, true); removeEventListener('resize', scroll); } };
}
// 全站共用一個監聽：檢討卡放在哪個畫面都能點
document.addEventListener('click', e => { const t = e.target.closest?.('.n-term'); if (t) { e.preventDefault(); openTerm(t); } });
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.n-term')) { e.preventDefault(); e.stopPropagation(); openTerm(e.target); if (pop) pop.node.dataset.kb = 1; } });
export const termOpen = () => !!pop;
/** 可左右滑的選項列：把選中的移到看得見的地方 */
export const reveal = n => n?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
