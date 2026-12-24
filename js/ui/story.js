// 劇情對話：打字機效果，點一下補完、再點下一句，右上可跳過。播完或跳過都會 resolve
import { backdrop } from '../art/scenes.js';
import { portrait } from '../art/characters.js';
import { CHARS } from '../content.js';
import { icon } from '../art/cards.js';

export function play(lines, ctx, { venue = 'alley' } = {}) {
  if (!lines?.length) return Promise.resolve();
  return new Promise(done => {
    const n = ctx.el(`<div class="a-story" role="dialog" aria-modal="true" aria-label="劇情" tabindex="-1"><div class="a-bg">${backdrop('scene', venue)}</div><div class="a-sshade"></div><div class="a-cast"><div class="a-actor l"></div><div class="a-actor r"></div></div>
      <button class="btn ghost small a-skip" data-sfx="close">跳過${icon('next')}</button><button class="a-box" data-sfx=""><span class="a-who"></span><span class="a-text" aria-hidden="true"></span><span class="a-sr" aria-live="polite"></span><i class="a-more">${icon('play')}</i></button></div>`);
    const box = n.querySelector('.a-box'), who = n.querySelector('.a-who'), text = n.querySelector('.a-text'), sr = n.querySelector('.a-sr'), side = { l: n.querySelector('.l'), r: n.querySelector('.r') };
    let k = -1, timer = 0, typing = false, next = 'l', chars = [], shown = 0; const on = { l: null, r: null };
    const fast = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const close = ctx.overlay(n, () => { clearInterval(timer); done(); });
    function finish() { clearInterval(timer); typing = false; text.textContent = lines[k].text; box.classList.add('ready'); }
    function step() {
      if (typing) return finish();
      if (++k >= lines.length) return close();
      const L = lines[k], c = CHARS[L.who];
      box.className = 'a-box ' + (c ? 'talk' : L.who === 'me' ? 'me' : 'nar'); who.textContent = c ? c.name : L.who === 'me' ? '你' : ''; who.hidden = !c && L.who !== 'me';
      if (c) {
        let s = on.l === L.who ? 'l' : on.r === L.who ? 'r' : null;
        const enter = !s; if (!s) { s = next; on[s] = L.who; } next = s === 'l' ? 'r' : 'l';
        side[s].innerHTML = portrait(L.who, L.mood, { flip: s === 'r' }); side[s].classList.remove('enter', 'hop'); void side[s].offsetWidth; side[s].classList.add(enter ? 'enter' : 'hop');
        side[s].classList.remove('off'); side[next].classList.add('off'); box.dataset.side = s;
      } else { side.l.classList.add('off'); side.r.classList.add('off'); }
      sr.textContent = (who.hidden ? '' : who.textContent + '：') + L.text; chars = [...L.text]; shown = 0; text.textContent = '';
      if (fast) return finish(); typing = true; clearInterval(timer);
      // 先放好整句（看不見）再逐字顯示，換行位置才不會跳動
      text.innerHTML = chars.map(c => `<i>${ctx.esc(c)}</i>`).join(''); const cs = text.children;
      timer = setInterval(() => { cs[shown]?.classList.add('on'); if (shown % 3 === 0) ctx.sfx('tick', { gain: .18, pitch: c ? 1.25 : .9 }); if (++shown >= chars.length) finish(); }, 34);
    }
    n.addEventListener('click', e => { if (e.target.closest('.a-skip')) return close(); step(); });
    box.focus({ preventScroll: true }); step();
  });
}
