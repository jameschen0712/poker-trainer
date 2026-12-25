// 設定：聲音、打牌習慣、自由桌對手、紀錄備份、重看教學、術語表
import { GLOSSARY, TIPS } from '../content.js';
import { portrait } from '../art/characters.js';
import { STYLES } from '../range.js';
import { icon, CHARS, met } from './shell-kit.js';
import { openFeedback } from './feedback.js';

const LEVEL = { easy: '新手', mid: '中階', hard: '高手' };
export function mount(root, ctx, params) {
  const { save, settings, hands, esc, el, store } = ctx;
  ctx.music('title');
  const slider = (k, t, i) => `<label class="a-set a-slide">${icon(i)}<span>${t}</span><input type="range" min="0" max="100" step="5" value="${Math.round(settings[k] * 100)}" data-v="${k}" style="--p:${settings[k] * 100}%"><output>${Math.round(settings[k] * 100)}</output></label>`;
  const sw = (k, t, sub) => `<label class="a-set"><span>${t}<small>${sub}</small></span><input type="checkbox" role="switch" data-b="${k}" ${settings[k] ? 'checked' : ''}></label>`;
  const col = el('<div class="a-col a-sets"></div>'); root.append(ctx.topbar('設定'), col);
  const C = ctx.cloud, ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? '剛剛' : m < 60 ? `${m} 分鐘前` : m < 1440 ? `${Math.round(m / 60)} 小時前` : `${Math.round(m / 1440)} 天前`; };
  function account() {
    const s = C.st, u = s.user, n = col.querySelector('.a-account'); if (!n) return;
    n.innerHTML = '<h2>我的帳號</h2>' + (u ? `<p><b>${esc(u.name)}</b><br><span class="dim">${esc(u.email)}</span></p><p class="${s.phase === 'error' || s.phase === 'offline' ? 'a-warn' : 'dim'}" role="status">${s.phase === 'busy' ? '同步中…' : s.phase === 'ok' ? `已同步（${ago(s.at)}）。換手機登入同一個帳號，紀錄就會回來。` : s.msg || (s.phase === 'offline' ? '現在沒有網路。可以繼續玩，連上後會自動補上。' : '同步還沒成功，會自動再試。紀錄都還在這台裝置上。')}</p><div class="a-row"><button class="btn" data-act="sync" ${s.phase === 'busy' ? 'disabled' : ''}>立刻同步</button><button class="btn ghost" data-act="logout">登出</button></div>` : `<p class="dim">登入後，手牌、檢討、生涯進度和弱點都會跟著你。手機和電腦看到的是同一份，只有你自己讀得到。</p><button class="btn primary" data-act="login">${icon('user')}用 Google 登入</button>`);
  }
  C.prepare().catch(() => {}); const off = C.on(account);
  function draw() {
    const st = store.status();
    col.innerHTML = `<section class="panel a-account"></section><section class="panel"><h2>聲音</h2>${slider('music', '音樂', 'music')}${slider('sfx', '音效', 'sound')}</section>
    <section class="panel"><h2>打牌</h2><div class="a-set col"><span>速度</span><div class="a-tabs" role="group" aria-label="速度">${[['normal', '一般'], ['fast', '快'], ['turbo', '極速']].map(([k, t]) => `<button data-speed="${k}" aria-selected="${settings.speed === k}" aria-pressed="${settings.speed === k}">${t}</button>`).join('')}</div></div>
    ${sw('fastFold', '快速棄牌', '棄牌就發下一手，有失誤才停')}${sw('reveal', '結束後亮牌', '每手打完，看看大家拿什麼')}${sw('autoReview', '自動展開檢討', '每手結束直接打開，不用再點')}${sw('hints', '牌桌提示', '顯示對手風格和底池賠率')}</section>
    <section class="panel"><h2>自由桌的對手</h2><p class="dim">點一個位子換人，下一手開始生效。</p><div class="a-faces a-free">${settings.freeSeats.map((id, i) => `<button data-seat="${i}" aria-label="第 ${i + 1} 位：${CHARS[id].name}，點一下換人">${portrait(id)}<span>${CHARS[id].name}</span></button>`).join('')}</div></section>
    <section class="panel"><h2>學習</h2><div class="a-row"><button class="btn" data-act="tut">${save.stats.tutorial ? '重看教學' : '看教學'}</button><button class="btn" data-act="gloss">術語表</button></div></section>
    <section class="panel"><h2>我的紀錄</h2><p class="${st.ok ? 'dim' : 'a-warn'}">${st.ok ? `目前有 ${hands.length} 手牌，${C.st.user ? '雲端也有一份。' : '存在這個瀏覽器裡。清除瀏覽器資料會一起刪掉，登入帳號或匯出備份比較保險。'}` : st.full ? '瀏覽器的儲存空間滿了，新的紀錄存不進去。先匯出備份，再清出一些空間。' : '這個瀏覽器現在不能存檔（可能是無痕模式），關掉網頁後紀錄會消失。想留著的話，請先匯出備份。'}</p>${st.ok && hands.length - settings.backup >= 300 ? `<p class="a-warn">上次備份後又打了 ${hands.length - settings.backup} 手。</p>` : ''}
    <div class="a-row"><button class="btn primary" data-act="export">匯出備份</button><button class="btn" data-act="import">匯入備份</button></div><input type="file" accept=".json,application/json" hidden><button class="btn ghost a-del" data-act="clear">${icon('trash')}刪除全部紀錄</button></section>
    <section class="panel"><h2>幫忙改進</h2><div class="a-row"><button class="btn" data-act="feedback">說說你的想法</button></div><label class="a-set a-use"><span>匿名使用統計<small>只記每天玩幾次、幾分鐘，不記名字、帳號和手牌</small></span><input type="checkbox" role="switch" data-usage ${ctx.usage.isOn() ? 'checked' : ''}></label></section>
    <p class="a-fine">河牌夜只有虛擬籌碼，不能儲值、不能換錢。<br>檢討依勝率、底池賠率和簡化的起手牌範圍判斷，不是精確解。</p>`; account();
  }
  draw();
  col.addEventListener('input', e => { const k = e.target.dataset.v; if (!k) return; settings[k] = +e.target.value / 100; e.target.style.setProperty('--p', e.target.value + '%'); e.target.nextElementSibling.textContent = e.target.value; ctx.persist(); });
  col.addEventListener('change', async e => {
    const t = e.target;
    if (t.dataset.v === 'sfx') ctx.sfx('chips');
    if (t.dataset.usage !== undefined) { ctx.usage.set(t.checked); ctx.sfx('tap'); }
    if (t.dataset.b) { settings[t.dataset.b] = t.checked; ctx.persist(); ctx.sfx('tap'); }
    if (t.type === 'file' && t.files[0]) { const f = t.files[0]; t.value = ''; await restore(f); }
  });
  async function restore(f) {
    let j; try { if (f.size > 80e6) return ctx.toast('檔案太大，備份檔最大 80MB', 'info', 3000); j = store.unpack(await f.text()); } catch { return ctx.toast('這個檔案不是河牌夜的備份', 'info', 3000); }
    await ctx.refresh(); const have = new Set(hands.map(h => h.id)), add = j.hands.filter(h => !have.has(h.id) && have.add(h.id));
    if (!add.length && !j.save) return ctx.toast(j.skipped ? '檔案裡的手牌讀不出來' : '備份裡的手牌都已經在這裡了', 'info', 3000);
    const ok = await ctx.confirm(`這份備份有 ${add.length} 手新的牌${j.save ? '，還有生涯進度' : ''}。${j.skipped ? `\n${j.skipped} 手資料不完整，會略過。` : ''}\n合併進來嗎？現在的紀錄不會消失。`, { ok: '合併', cancel: '取消' }); if (!ok) return;
    try { await store.put(add); } catch (e) { console.error(e); return ctx.toast(store.isFull(e) ? '儲存空間滿了，備份沒有合併進來。清出空間再試一次' : '沒有存成功，請再試一次', 'info', 3600); }
    hands.push(...add); hands.sort((a, b) => b.t - a.t);
    if (j.save) { const m = save.match; Object.assign(save, store.best(save, j.save)); save.match = m; }
    if (j.settings && hands.length === add.length) Object.assign(settings, j.settings);
    ctx.persist(); draw(); ctx.sfx('unlock'); ctx.toast(`已合併 ${add.length} 手`, 'check');
  }
  async function exportFile() {
    await ctx.refresh();                                           // 其他分頁剛打的手牌也要一起匯出
    // iPhone（尤其是加到主畫面後）沒有可靠的檔案下載，改用分享選單「儲存到檔案」
    if (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform))) try {
      const f = new File([store.pack(hands, save, settings)], `river-night-${new Date().toLocaleDateString('sv')}.json`, { type: 'application/json' });
      if (navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f] }); settings.backup = hands.length; ctx.persist(); draw(); ctx.toast('備份檔已匯出', 'check', 3000); return; }
    } catch (e) { if (e?.name === 'AbortError') return; }
    const u = URL.createObjectURL(new Blob([store.pack(hands, save, settings)], { type: 'application/json' })), a = document.createElement('a');
    a.href = u; a.download = `river-night-${new Date().toLocaleDateString('sv')}.json`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 20000);
    settings.backup = hands.length; ctx.persist(); draw(); ctx.toast(window.self !== window.top ? '如果沒有下載，請改用正式網址匯出' : '備份檔已匯出', 'check', 3000);
  }
  function seat(i) {
    const n = el(`<div class="a-scrim" role="dialog" aria-modal="true" aria-label="選對手" tabindex="-1"><div class="sheet a-pick"><div class="a-rhead"><h3>換誰坐這裡</h3><button class="a-iconbtn" data-x aria-label="關閉" data-sfx="close">${icon('close')}</button></div><div class="a-plist">${Object.values(CHARS).map(c => { const at = settings.freeSeats.indexOf(c.id), k = met(save, c.id) || c.level === 'easy' || at >= 0 || ['prof', 'lili', 'akai', 'bear'].includes(c.id); return `<button data-id="${c.id}" ${k ? '' : 'disabled'} class="${at === i ? 'on' : ''}">${portrait(c.id)}<span><b>${k ? c.name : '？？？'}</b><small>${k ? `${STYLES[c.style].name}・${LEVEL[c.level]}` : '在生涯遇過就能選'}</small>${k ? `<em>${STYLES[c.style].desc}</em>` : ''}</span>${at >= 0 ? `<i>${at === i ? '現在' : `第 ${at + 1} 位`}</i>` : ''}</button>`; }).join('')}</div></div></div>`);
    const close = ctx.overlay(n); ctx.sfx('open');
    n.addEventListener('click', e => { if (e.target === n || e.target.closest('[data-x]')) return close(); const id = e.target.closest('[data-id]')?.dataset.id; if (!id) return; const at = settings.freeSeats.indexOf(id); if (at >= 0) settings.freeSeats[at] = settings.freeSeats[i]; settings.freeSeats[i] = id; ctx.persist(); close(); const y = root.scrollTop; draw(); root.scrollTop = y; });
  }
  function glossary() {
    const cats = [...new Set(GLOSSARY.map(g => g.cat))];
    const n = el(`<div class="a-scrim" role="dialog" aria-modal="true" aria-label="術語表" tabindex="-1"><div class="sheet a-gloss"><div class="a-rhead"><h3>術語表</h3><button class="a-iconbtn" data-x aria-label="關閉" data-sfx="close">${icon('close')}</button></div><input type="search" placeholder="找術語，例如：底池" aria-label="找術語"><div class="a-glist">${cats.map(c => `<section><h4>${esc(c)}</h4>${GLOSSARY.filter(g => g.cat === c).map(g => `<details data-g="${esc(g.id)}" data-q="${esc((g.term + g.en + g.desc).toLowerCase())}"><summary><b>${esc(g.term)}</b><small>${esc(g.en)}</small></summary><p>${esc(g.desc)}</p></details>`).join('')}</section>`).join('')}<p class="dim a-none" hidden>找不到，換個字試試。</p></div></div></div>`);
    const close = ctx.overlay(n); ctx.sfx('open'); n.addEventListener('click', e => { if (e.target === n || e.target.closest('[data-x]')) close(); });
    n.addEventListener('toggle', e => { const id = e.target.dataset?.g; if (id && e.target.open && !save.seen['g.' + id]) { save.seen['g.' + id] = 1; ctx.bump('glossary'); ctx.persist(); } }, true);
    n.querySelector('input').addEventListener('input', e => { const q = e.target.value.trim().toLowerCase(); let k = 0; n.querySelectorAll('details').forEach(d => { d.hidden = q && !d.dataset.q.includes(q); k += !d.hidden; }); n.querySelectorAll('section').forEach(s => { s.hidden = !s.querySelector('details:not([hidden])'); }); n.querySelector('.a-none').hidden = k > 0; });
  }
  root.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.speed) { settings.speed = d.speed; ctx.persist(); col.querySelectorAll('[data-speed]').forEach(x => { x.setAttribute('aria-selected', x === b); x.setAttribute('aria-pressed', x === b); }); }
    else if (d.seat) seat(+d.seat);
    else if (d.act === 'login') C.login(); else if (d.act === 'sync') C.sync(); else if (d.act === 'logout') { if (await ctx.confirm('要登出嗎？\n紀錄會留在這台裝置，之後的牌不會再同步。', { ok: '登出' })) await C.logout(); }
    else if (d.act === 'tut') ctx.go('tutorial'); else if (d.act === 'gloss') glossary(); else if (d.act === 'feedback') openFeedback(ctx);
    else if (d.act === 'export') exportFile(); else if (d.act === 'import') col.querySelector('[type=file]').click();
    else if (d.act === 'clear') {
      if (!await ctx.confirm(`要刪除全部 ${hands.length} 手牌、生涯進度和成就嗎？${C.linked() ? '\n雲端和其他裝置上的也會一起刪掉。' : ''}\n刪掉就救不回來，建議先匯出備份。`, { ok: '繼續刪除', danger: true })) return;
      if (!await ctx.confirm('最後確認：真的全部刪除？', { ok: '全部刪除', danger: true })) return;
      try { await store.clear(); } catch { return ctx.toast('沒有刪除成功，請再試一次', 'info'); }
      hands.length = 0; store.resetSave(save); C.erased(); ctx.usage.forget(); settings.backup = 0; settings.back = 'wave'; settings.skin = null; ctx.persist(); draw(); ctx.toast('已全部刪除', 'trash');
    }
  });
  if (params.open === 'glossary') glossary();
  return off;
}
