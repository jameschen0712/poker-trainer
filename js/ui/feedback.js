// 意見回饋視窗：兩題點選加一格文字
import { icon } from './shell-kit.js';
const Q = [['again', '之後還會想玩嗎？', [['yes', '會'], ['maybe', '不一定'], ['no', '不會']]], ['pay', '完整檢討一次付 150 元，你願意嗎？', [['yes', '願意'], ['maybe', '看情況'], ['no', '不願意']]]];
let draft = { text: '' };
export function openFeedback(ctx) {
  const v = draft, n = ctx.el(`<div class="a-scrim" role="dialog" aria-modal="true" aria-label="意見回饋" tabindex="-1"><div class="sheet a-fb"><div class="a-rhead"><h3>說說你的想法</h3><button class="a-iconbtn" data-x aria-label="關閉" data-sfx="close">${icon('close')}</button></div>
    ${Q.map(([k, t, o]) => `<p>${t}${k === 'pay' ? '<small>只是問問，現在不會收費。</small>' : ''}</p><div class="a-tabs" role="group" aria-label="${t}">${o.map(([id, s]) => `<button data-q="${k}" data-id="${id}" aria-selected="${v[k] === id}" aria-pressed="${v[k] === id}">${s}</button>`).join('')}</div>`).join('')}
    <p>哪裡好玩，哪裡卡住？<small>可以不填。</small></p><textarea maxlength="500" rows="4" aria-label="你的想法" placeholder="例如：檢討看不懂、字太小"></textarea>
    <button class="btn primary a-send">送出</button><p class="a-fine">會附上手牌數和裝置種類，不會附上名字或帳號。請不要填個人資料。</p></div></div>`);
  const close = ctx.overlay(n), box = n.querySelector('textarea'), go = n.querySelector('.a-send'); box.value = v.text; ctx.sfx('open');
  const ready = () => { go.disabled = !(v.again && v.pay); }; ready(); box.addEventListener('input', () => { v.text = box.value; });
  n.addEventListener('click', async e => {
    if (e.target === n || e.target.closest('[data-x]')) return close(); const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.q) { v[b.dataset.q] = b.dataset.id; b.parentNode.querySelectorAll('button').forEach(x => { x.setAttribute('aria-selected', x === b); x.setAttribute('aria-pressed', x === b); }); return ready(); }
    if (b !== go) return; go.disabled = true; go.textContent = '送出中';
    try { await ctx.usage.feedback({ ...v, hands: ctx.hands.length }); draft = { text: '' }; close(); ctx.toast('收到了，謝謝你', 'check', 3000); }
    catch (err) { console.warn('[feedback]', err?.message); go.textContent = '再送一次'; ready(); ctx.toast('沒有送出去，請稍後再試。你寫的內容還在', 'info', 3600); }
  });
}
