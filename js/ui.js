import { act, legal, potOf, boardOf, alive, posOf, rebuild } from './engine.js';
import { evaluate, catOf, CAT, RANKS } from './cards.js';
import { decide, LEVELS } from './bot.js';
import { STYLES } from './range.js';
import { reviewHand, compare, actText, ST } from './review.js';
import { deal, record, finishByBots, secure } from './table.js';
import * as store from './store.js';

const $ = q => document.querySelector(q), esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const SU = ['♠', '♥', '♦', '♣'].map(x => x + '\uFE0E'), SC = ['p', 'h', 'd', 'u'];
const num = x => { const v = Math.round(x / 10) / 10; return Number.isInteger(v) ? '' + v : v.toFixed(1); };
const signed = x => (x > 0 ? '+' : x < 0 ? '−' : '') + num(Math.abs(x)) + 'BB';
const card = (c, k = '') => c == null ? `<span class="c back ${k}"></span>` : `<span class="c ${SC[c & 3]} ${k}">${RANKS[c >> 2].replace('T', '10')}<i>${SU[c & 3]}</i></span>`;
const NAMES = ['阿德', '小雯', '老周', 'Kiki', '阿凱'], GRADE = { good: '好', ok: '可以', minor: '小失誤', bad: '失誤' };
const DEF = { fast: true, speed: 'fast', tags: true, seats: [['tag', 'mid'], ['station', 'easy'], ['lag', 'mid'], ['nit', 'mid'], ['tag', 'hard']], backup: 0 };
let set = store.loadSettings(DEF), log = [], S = null, players = [], button = Math.floor(Math.random() * 6), run = 0, replay = null, cur = null, raiseV = 0, persisted = true;
const isErr = r => r.g === 'bad' || r.g === 'minor';
const wait = ms => new Promise(r => setTimeout(r, ms));
let tt; const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 1600); };

const XY = [[50, 85], [13, 65], [13, 27], [50, 10], [87, 27], [87, 65]], BXY = [[50, 63], [30, 60], [31, 31], [50, 25.5], [69, 31], [70, 60]];
function draw() {
  if (!S) return;
  const s = S, bd = s.done && !s.showdown ? s.board.slice(0, [0, 3, 4, 5][s.street]) : boardOf(s), tot = s.P.reduce((t, p) => t + p.total, 0);
  let h = `<div class="felt"></div><div class="mid"><div class="pot">底池 ${num(tot)}</div><div class="board">${[0, 1, 2, 3, 4].map(i => i < bd.length ? card(bd[i]) : '<span class="c slot"></span>').join('')}</div></div>`;
  s.P.forEach((p, i) => {
    const me = i === 0, pl = players[i], lastA = [...s.actions].reverse().find(a => a.i === i);
    const show = me || (s.showdown && !p.folded), said = !lastA || (lastA.street !== s.street && !p.folded && !p.allin) || s.done ? '' : lastA.t === 'fold' ? '棄牌' : p.allin ? '全下' : { check: '過牌', call: '跟注', raise: '加注' }[lastA.t];
    const label = s.done && s.showdown && !p.folded ? CAT[catOf(evaluate([...s.holes[i], ...s.board]))] : said;
    const cards = p.folded && !me ? '' : s.holes[i].map(c => card(show ? c : null, me ? 'l' : 's')).join('');
    h += `<div class="seat ${me ? 'me' : ''} ${s.toAct === i ? 'on' : ''} ${p.folded ? 'out' : ''} ${s.done && s.won[i] > 0 ? 'win' : ''}" style="left:${XY[i][0]}%;top:${XY[i][1]}%"><div class="cards">${cards}</div><div class="who">${i === s.button ? '<span class="btn" title="莊家">D</span>' : ''}${esc(me ? '你' : pl.name)} ${posOf(s, i)}<b>${num(p.stack)}</b>${!me && set.tags ? `${STYLES[pl.style].name}・${LEVELS[pl.level].name}` : ''}</div>${me ? '' : `${label ? `<div class="said">${label}</div>` : ''}`}</div>`;
    if (p.bet) h += `<div class="bet" style="left:${BXY[i][0]}%;top:${BXY[i][1]}%">${num(p.bet)}</div>`;
  });
  $('#table').innerHTML = h;
}
function banner() {
  $('#banner').hidden = !replay;
  if (replay) $('#banner').innerHTML = `<span>重打中：從${ST[replay.h.actions[replay.k].street]}那一步開始</span><button data-do="back">回到檢討</button>`;
}
function panel() {
  const s = S, el = $('#panel');
  if (s.toAct !== 0) { el.innerHTML = '<div class="wait">對手思考中…</div>'; return; }
  const L = legal(s), pot = potOf(s), P = s.P[0], raises = s.actions.filter(a => !a.street && a.t === 'raise').length;
  const lim = s.actions.filter(a => !a.street && a.t === 'call').length;
  const to = f => P.bet + L.toCall + (pot + L.toCall) * f;
  let opt = s.street ? [['1/3', to(1 / 3)], ['1/2', to(.5)], ['3/4', to(.75)], ['滿池', to(1)]] : raises ? [['2.3 倍', s.curBet * 2.3], ['3 倍', s.curBet * 3], ['4 倍', s.curBet * 4]] : [['2.5BB', 250], ['3BB', 300], ['4BB', 400]].map(([a, v]) => lim ? [num(v + lim * 100) + 'BB', v + lim * 100] : [a, v]);
  opt = opt.map(([a, v]) => [a, Math.round(v / 10) * 10]).filter(([, v]) => v >= L.minTo && v < L.maxTo); opt.push(['全下', L.maxTo]);
  raiseV = (opt.find(x => x[0] === '1/2') || opt[Math.min(1, opt.length - 1)])[1]; if (s.street && opt.length > 1 && raiseV === L.maxTo) raiseV = opt[0][1]; if (!s.street && !raises) raiseV = opt[0][1];
  el.innerHTML = (L.canRaise ? `<div class="row sizes">${opt.map(([a, v]) => `<button data-size="${v}">${a}</button>`).join('')}</div><input type="range" aria-label="加注大小" min="${L.minTo}" max="${L.maxTo}" step="10" value="${raiseV}">` : '')
    + `<div class="info"><span>${L.toCall ? `跟注 <b>${num(L.toCall)}</b>，底池 <b>${num(pot)}</b>` : `底池 <b>${num(pot)}</b>`}</span><span>你在 <b>${posOf(s, 0)}</b></span></div>`
    + `<div class="row"><button class="big fold" data-act="fold" ${L.canCheck ? 'disabled' : ''}>棄牌</button>${L.canCheck ? '<button class="big" data-act="check">過牌</button>' : `<button class="big" data-act="call">跟注 ${num(L.toCall)}</button>`}${L.canRaise ? '<button class="big raise" data-act="raise"></button>' : ''}</div>`;
  sizeUI();
}
function sizeUI() {
  const b = $('[data-act=raise]'); if (!b) return; const L = legal(S);
  raiseV = Math.max(L.minTo, Math.min(L.maxTo, raiseV)); $('#panel input').value = raiseV;
  b.textContent = raiseV === L.maxTo ? `全下 ${num(raiseV)}` : `${S.curBet ? '加注到' : '下注'} ${num(raiseV)}`;
  document.querySelectorAll('[data-size]').forEach(x => x.setAttribute('aria-pressed', +x.dataset.size === raiseV));
}
async function loop() {
  const id = ++run;
  while (!S.done) {
    draw(); panel(); if (S.toAct === 0) return;
    await wait(set.speed === 'fast' ? 170 : 650); if (id !== run) return;
    act(S, decide(S, i => players[i]));
  }
  ended();
}
function next() {
  replay = null; cur = null; banner(); $('#review').innerHTML = '';
  button = (button + 1) % 6;
  players = [{ name: '你', style: 'tag', level: 'hard' }, ...set.seats.map(([style, level], i) => ({ name: NAMES[i], style, level }))];
  S = deal(players, button, secure); loop();
}
function heroAct(t) {
  if (!S || S.done || S.toAct !== 0) return;
  act(S, t === 'raise' ? { t, to: raiseV } : { t });
  if (t === 'fold' && set.fast && !S.done) { run++; finishByBots(S, players); ended(); } else loop();
}
async function ended() {
  run++; draw(); banner();
  if (replay) return replayEnd();
  const h = record(S, players, { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), t: Date.now() });
  h.rev = reviewHand(h).map(({ k, street, a, g, why, best, eq, odds }) => ({ k, street, a, g, why, best, eq: eq && +eq.toFixed(3), odds: odds && +odds.toFixed(3) }));
  cur = h; log.unshift(h);
  Promise.resolve(store.put([h])).catch(() => { persisted = false; toast('這手沒有存成功，請先匯出備份'); });
  const err = h.rev.filter(isErr), folded = S.P[0].folded;
  if (set.fast && folded && !err.length) {
    const id = run; $('#panel').innerHTML = '<div class="wait">這手沒有失誤，發下一手…</div>'; await wait(420); if (id === run && !$('#play').hidden) next(); else if (id === run) endPanel(h); return;
  }
  endPanel(h); renderReview(h);
}
function endPanel(h) {
  const e = h.rev.filter(isErr).length;
  $('#panel').innerHTML = `<div class="res"><strong class="${h.net > 0 ? 'up' : h.net < 0 ? 'down' : ''}">${signed(h.net)}</strong><span>${e ? `<b class="down">有 ${e} 個地方可以改進</b>` : h.rev.length ? '這手沒有失誤' : '大家都棄牌'}</span></div><div class="row"><button class="big raise" data-do="next">下一手</button></div>`;
}
const bestText = r => actText({ ...r.a, allin: false, ...r.best });
function notes(h, from) {
  return h.rev.map((r, j) => `<details class="note ${r.g}" ${isErr(r) ? 'open' : ''}><summary><span class="st">${ST[r.street]}</span><b>${esc(actText(r.a))}</b><span class="g ${r.g}">${GRADE[r.g]}</span></summary><p>${esc(r.why)}</p>${r.eq != null && r.odds > 0 ? `<div class="meter" role="img" aria-label="估計勝率 ${Math.round(r.eq * 100)}%，需要 ${Math.round(r.odds * 100)}%"><i style="width:${r.eq * 100}%"></i><u style="left:${r.odds * 100}%"></u><span style="left:${Math.max(14, r.odds * 100)}%">需要 ${Math.round(r.odds * 100)}%</span></div>` : ''}${isErr(r) ? `<p class="fix">建議：${esc(bestText(r))}</p>` : ''}<div class="acts"><button class="mini" data-do="replay" data-h="${esc(h.id)}" data-j="${j}">從這裡重打</button><button class="mini" data-do="cmp" data-h="${esc(h.id)}" data-j="${j}">比較不同打法</button></div><div class="cmp"></div></details>`).join('');
}
function renderReview(h) { $('#review').innerHTML = h.rev.length ? `<h2>這手的檢討</h2>${notes(h)}` : ''; }
function startReplay(h, k) {
  show('play'); replay = { h, k }; cur = h; players = h.players; S = rebuild(h, k); $('#review').innerHTML = ''; banner(); window.scrollTo(0, 0); loop();
}
function replayEnd() {
  const { h } = replay, d = S.net[0];
  $('#panel').innerHTML = `<div class="res"><span>原本 <b>${signed(h.net)}</b></span><strong class="${d > h.net ? 'up' : d < h.net ? 'down' : ''}">這次 ${signed(d)}</strong></div><div class="row"><button class="big fold" data-do="again">再重打</button><button class="big" data-do="back">回到檢討</button><button class="big raise" data-do="next">下一手</button></div>`;
  $('#review').innerHTML = '<p class="hint">牌和原本完全相同，所以這只是其中一種結果。想知道長期哪個打法好，回到檢討按「比較不同打法」。</p>';
}
function back() { const { h } = replay; run++; replay = null; cur = h; players = h.players; S = rebuild(h); draw(); banner(); endPanel(h); renderReview(h); }
async function doCompare(btn, h, r) {
  const box = btn.closest('.note').querySelector('.cmp'), L = legal(rebuild(h, r.k)), o = [{ t: r.a.t, to: r.a.to, tag: '你的打法' }];
  const add = (x, tag) => { if (!o.some(y => y.t === x.t && (x.t !== 'raise' || Math.abs(y.to - x.to) < 60))) o.push({ ...x, tag }); };
  if (r.best.t !== 'raise' || L.canRaise) add(r.best.t === 'raise' ? { t: 'raise', to: Math.max(L.minTo, Math.min(L.maxTo, Math.round(r.best.to / 10) * 10)) } : r.best, isErr(r) ? '建議' : '');
  if (L.toCall) { add({ t: 'fold' }, ''); add({ t: 'call' }, ''); } else add({ t: 'check' }, '');
  if (o.length < 3 && L.canRaise) add({ t: 'raise', to: Math.max(L.minTo, Math.min(L.maxTo, Math.round((L.toCall ? L.minTo * 1.4 : potOf(rebuild(h, r.k)) * .5) / 10) * 10)) }, '');
  btn.disabled = true; const N = 300;
  const res = await compare(h, r.k, o, { trials: N, onProgress: p => { box.textContent = `模擬中 ${Math.round(p * 100)}%`; } });
  btn.disabled = false; const top = [...res].sort((a, b) => b.ev - a.ev), close = top[1] && top[0].ev - top[1].ev < Math.hypot(top[0].err, top[1].err) * .8;
  const step = rebuild(h, r.k), text = x => actText({ toCall: L.toCall, curBet: step.curBet, allin: x.t === 'raise' && x.to === L.maxTo, ...x });
  box.innerHTML = `<table>${top.map(x => `<tr><td>${esc(text(x.o))}${x.o.tag ? `（${x.o.tag}）` : ''}</td><td><b class="${x.ev > 0 ? 'up' : x.ev < 0 ? 'down' : ''}">${signed(x.ev)}</b></td><td>±${num(x.err)}</td></tr>`).join('')}</table><p class="hint">各打 ${N} 次的平均，對手底牌依他的動作重新猜。從這一步算起，棄牌是 0。這是對上這桌對手的結果，對手很弱時，偏鬆的打法也可能賺錢；上面的建議則以實力相當的對手為準。${close ? '前兩名的差距在誤差內，算差不多。' : ''}</p>`;
}
// 紀錄
let filter = 'all', shown = 50;
function renderLog() {
  const n = log.length, net = log.reduce((t, h) => t + h.net, 0), er = log.reduce((t, h) => t + h.rev.filter(isErr).length, 0);
  const vp = log.filter(h => h.actions.some(a => a.i === 0 && !a.street && (a.t === 'call' || a.t === 'raise'))).length;
  const list = filter === 'err' ? log.filter(h => h.rev.some(isErr)) : log;
  $('#log').innerHTML = `<div class="stats"><div><b>${n}</b>手數</div><div><b>${n ? num(net / n * 100) : '–'}</b>每百手 BB</div><div><b>${n ? (er / n * 100).toFixed(0) : '–'}</b>每百手失誤</div><div><b>${n ? Math.round(vp / n * 100) + '%' : '–'}</b>入池率</div></div>
  <div class="row sizes"><button data-filter="all" aria-pressed="${filter === 'all'}">全部</button><button data-filter="err" aria-pressed="${filter === 'err'}">只看有失誤的</button></div>`
    + (list.slice(0, shown).map(h => { const e = h.rev.filter(isErr).length, s = { n: 6, button: h.button }; return `<details class="note hand" data-hand="${esc(h.id)}"><summary><span class="cards">${h.holes[0].map(c => card(c, 's')).join('')}</span><span class="st">${posOf(s, 0)}</span>${e ? `<span class="tag">${e} 個失誤</span>` : ''}<span class="net ${h.net > 0 ? 'up' : h.net < 0 ? 'down' : ''}">${signed(h.net)}</span></summary><div class="body"></div></details>`; }).join('') || `<p class="hint">${n ? '沒有失誤的手牌。' : '還沒有紀錄。到牌桌打一手，就會自動存在這裡。'}</p>`)
    + (list.length > shown ? '<button class="mini" data-do="more">顯示更多</button>' : '');
}
document.addEventListener('toggle', e => {
  const id = e.target.dataset?.hand; if (!id || !e.target.open) return;
  const h = log.find(x => x.id === id), b = e.target.querySelector('.body'), s = rebuild(h);
  const bd = s.board.slice(0, [0, 3, 4, 5][s.street]);
  b.innerHTML = `${bd.length ? `<div class="board">${bd.map(c => card(c, 's')).join('')}</div>` : ''}${notes(h) || '<p class="hint">輪到你之前就結束了。</p>'}`;
}, true);
// 設定
function renderSet() {
  const op = (o, v) => Object.entries(o).map(([k, x]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${x.name}</option>`).join('');
  $('#set').innerHTML = `<div class="sec"><h2>對手</h2>${set.seats.map(([a, b], i) => `<label>${NAMES[i]}<span><select data-seat="${i}" data-w="0" aria-label="${NAMES[i]}的風格">${op(STYLES, a)}</select> <select data-seat="${i}" data-w="1" aria-label="${NAMES[i]}的難度">${op(LEVELS, b)}</select></span></label>`).join('')}<p class="hint">${Object.values(STYLES).map(x => `${x.name}：${x.desc}`).join('。')}。從下一手開始生效。</p></div>
  <div class="sec"><h2>打牌</h2><label>棄牌後快速發下一手<input type="checkbox" data-opt="fast" ${set.fast ? 'checked' : ''}></label><label>顯示對手風格<input type="checkbox" data-opt="tags" ${set.tags ? 'checked' : ''}></label><label>對手速度<select data-opt="speed"><option value="fast" ${set.speed === 'fast' ? 'selected' : ''}>快</option><option value="slow" ${set.speed === 'slow' ? 'selected' : ''}>慢</option></select></label><p class="hint">每手開始時，大家都補滿 100BB。</p></div>
  <div class="sec"><h2>我的紀錄</h2><p class="hint">${persisted ? `目前有 ${log.length} 手，存在這個瀏覽器裡。清除瀏覽器資料會一起刪掉，記得偶爾備份。` : '這個瀏覽器不允許存檔（可能是無痕模式），關掉網頁後紀錄會消失。'}</p><div class="acts"><button class="mini" data-do="export">匯出備份</button><button class="mini" data-do="import">匯入備份</button><button class="mini danger" data-do="clear">刪除全部紀錄</button></div><input type="file" id="file" accept=".json,application/json" hidden></div>`;
}
$('#set').addEventListener('change', async e => {
  const d = e.target.dataset;
  if (d.seat) set.seats[d.seat][d.w] = e.target.value;
  else if (d.opt) set[d.opt] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
  else if (e.target.id === 'file' && e.target.files[0]) {
    try {
      const j = JSON.parse(await e.target.files[0].text()), have = new Set(log.map(h => h.id)); if (!Array.isArray(j.hands)) throw 0;
      const good = j.hands.filter(h => { try { return typeof h.id === 'string' && !have.has(h.id) && h.players.length === 6 && h.players.every(p => STYLES[p.style] && LEVELS[p.level]) && h.rev.every(r => GRADE[r.g] && h.actions[r.k]) && rebuild(h).net[0] === h.net; } catch { return false; } });
      await store.put(good); log = await store.all(); renderSet(); toast(`匯入 ${good.length} 手`);
    } catch { toast('這個檔案不是撲克練習室的備份'); }
    return;
  }
  store.saveSettings(set); draw();
});
function exportFile() {
  if (window.self !== window.top) return toast('試玩版不能下載，正式網址才能匯出');
  const a = document.createElement('a'), u = URL.createObjectURL(new Blob([JSON.stringify({ app: 'poker-trainer', v: 1, hands: log })], { type: 'application/json' }));
  a.href = u; a.download = `poker-backup-${new Date().toLocaleDateString('sv')}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000);
  set.backup = log.length; store.saveSettings(set);
}
function show(v) {
  for (const x of ['play', 'log', 'set']) $('#' + x).hidden = x !== v;
  document.querySelectorAll('nav button').forEach(b => b.dataset.view === v ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  if (v === 'log') renderLog(); if (v === 'set') renderSet();
}
let armed = 0;
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.view) { show(d.view); if (d.view === 'log' && log.length - set.backup >= 300) toast('已經累積 300 手沒備份，可到設定匯出'); }
  else if (d.act) heroAct(d.act);
  else if (d.size) { raiseV = +d.size; sizeUI(); }
  else if (d.filter) { filter = d.filter; shown = 50; renderLog(); }
  else if (d.do === 'next') { next(); window.scrollTo(0, 0); }
  else if (d.do === 'back') back();
  else if (d.do === 'again') startReplay(replay.h, replay.k);
  else if (d.do === 'replay' || d.do === 'cmp') {
    const h = log.find(x => x.id === d.h), r = h.rev[d.j];
    if (d.do === 'cmp') doCompare(b, h, r);
    else if (S && !S.done && !replay && S.actions.some(a => a.i === 0)) toast('先把牌桌上這手打完，再來重打');
    else startReplay(h, r.k);
  }
  else if (d.do === 'more') { shown += 100; renderLog(); }
  else if (d.do === 'export') exportFile();
  else if (d.do === 'import') $('#file').click();
  else if (d.do === 'clear') { if (Date.now() - armed < 4000) { await store.clear(); log = []; set.backup = 0; store.saveSettings(set); armed = 0; renderSet(); toast('已刪除'); } else { armed = Date.now(); b.textContent = `再按一次，刪除 ${log.length} 手`; } }
});
document.addEventListener('input', e => { if (e.target.closest('#panel')) { raiseV = +e.target.value; sizeUI(); } });
(async () => { persisted = await store.open(); try { log = await store.all(); } catch { persisted = false; } next(); })();
if (new URLSearchParams(location.search).has('debug')) window.dbg = { get S() { return S; }, get log() { return log; } };
