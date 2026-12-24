// 弱點報告：把 coach.weakness 畫成看得懂的樣子（牌譜畫面的第二個分頁）
import * as coach from '../coach.js';
import { portrait } from '../art/characters.js';
import { icon } from '../art/cards.js';
import { esc, el, num, signed, tone, pct, isErr, cards, btn, terms, closeTerm } from './learn-kit.js';

const NEED = 30, frac = v => v == null || !Number.isFinite(+v) ? null : +v;
const RECENT = 1200, MINN = 8;
let cache = { key: '', data: null };
// 只細看最近 1200 手：反映現在的打法，也不會讓手機卡住；趨勢線另外用全部手牌快速統計
export function report(hands) {
  const key = hands.length + ':' + (hands[0]?.id || '') + ':' + (hands[0]?.t || ''); if (cache.key === key) return cache.data;
  const use = hands.slice(0, RECENT), w = coach.weakness(use);
  const seg = Math.max(20, Math.ceil(hands.length / 8)), n = hands.length, trend = [];
  if (n > RECENT) { for (let a = 0; a < n; a += seg) { let b = Math.min(n, a + seg); if (n - b < seg / 2) b = n; let d = 0, e = 0; for (let i = a; i < b; i++) for (const r of hands[n - 1 - i]?.rev || []) { d++; if (isErr(r)) e++; } if (d) trend.push({ from: a + 1, to: b, errRate: e / d }); if (b === n) break; } w.trend = trend; }
  w.used = use.length; w.ex = new Map();
  cache = { key, data: w }; return w;
}

// 參考範圍：六人桌、100BB、偏穩健的常見打法
const BANDS = [
  ['vpip', '主動進場', .20, .30, .6, '拿到牌後，主動玩的比例', '進場太多，弱牌會拖累你。', '進場太少，好機會放掉了。'],
  ['pfr', '翻牌前加注', .15, .25, .5, '進場時帶頭加注的比例', '加注太多，容易被看穿。', '多半只跟注，少了主動權。'],
  ['threeBet', '再加注', .04, .11, .25, '別人加注後，你再加上去', '再加注太多，底池會失控。', '很少再加注，好牌賺得不夠。'],
  ['cbet', '持續下注', .5, .78, 1, '翻牌前加注後，翻牌繼續下注', '翻牌幾乎都下注，對手會不信。', '翻牌常常收手，讓對手免費看牌。'],
  ['foldToBet', '遇到下注就棄', .35, .56, 1, '翻牌後面對下注時棄牌', '太容易棄，別人會一直偷你。', '不太肯棄，會付太多錢看牌。'],
];
function styleHtml(st, rich) {
  return BANDS.map(([k, name, a, b, max, desc, hi, lo]) => {
    const v = frac(st?.[k]); if (v == null) return '';
    const x = Math.min(100, v / max * 100), off = v > b ? hi : v < a ? lo : '在常見範圍裡。';
    return `<div class="n-band"><span><b>${rich(name)}</b><em>${desc}</em></span><strong>${pct(v)}</strong><svg viewBox="0 0 300 22" preserveAspectRatio="none" role="img" aria-label="${name} ${pct(v)}，常見範圍 ${pct(a)} 到 ${pct(b)}"><rect x="0" y="8" width="300" height="6" rx="3" class="tr"/><rect x="${a / max * 300}" y="5" width="${(b - a) / max * 300}" height="12" rx="4" class="bd"/></svg><i class="${v > b || v < a ? 'off' : ''}" style="left:${x}%"></i><p>${off}</p></div>`;
  }).join('');
}

const HU = { HU_BTN: '單挑莊', HU_BB: '單挑盲' };
// 直條圖：最差的一格用琥珀色強調，其餘同色；點一下看細節
function columns(rows, title) {
  rows = (rows || []).filter(r => r.n > 0); if (!rows.length) return '';
  const rate = r => r.err / r.n, max = Math.max(.1, ...rows.map(rate)), few = rows.filter(r => r.n < MINN), enough = rows.filter(r => r.n >= MINN), worst = [...enough].sort((a, b) => rate(b) - rate(a))[0];
  const W = 320, H = 118, step = W / rows.length, bw = Math.min(38, step * .56);
  return `<figure class="n-chart ${rows.length > 6 ? 'many' : ''}" data-rows="${esc(JSON.stringify(rows.map(r => [r.label || r.key, r.n, r.err, r.loss || 0])))}"><figcaption>${title}</figcaption>
    <svg viewBox="0 0 ${W} ${H + 40}" role="group" aria-label="${title}"><line x1="0" x2="${W}" y1="${H}" y2="${H}" class="ax"/>${rows.map((r, i) => { const h = Math.max(3, rate(r) / max * (H - 26)), x = step * i + step / 2; return `<g class="col ${r === worst && rate(r) > 0 ? 'worst' : ''} ${r.n < MINN ? 'few' : ''}" data-i="${i}" tabindex="0" role="button" aria-label="${esc(r.label || r.key)}：${r.n} 個決定，${r.err} 個失誤"><rect x="${step * i}" y="0" width="${step}" height="${H + 40}" fill="transparent"/><path class="b" d="M${x - bw / 2} ${H}V${H - h + 4}q0-4 4-4h${bw - 8}q4 0 4 4V${H}Z"/><text x="${x}" y="${H - h - 7}" class="v">${Math.round(rate(r) * 100)}%</text><text x="${x}" y="${H + 17}" class="k">${esc(HU[r.key] || (/^[A-Z]{2,3}$/.test(r.key) ? r.key : r.label || r.key))}</text><text x="${x}" y="${H + 33}" class="s">${r.n}${rows.length > 6 ? '' : ' 次'}</text></g>`; }).join('')}</svg>
    <p class="n-tip">${worst && rate(worst) > 0 ? `${esc(worst.label || worst.key).replace(/([A-Za-z])$/, '$1 ')}最需要注意，每 10 次決定約有 ${(rate(worst) * 10).toFixed(1).replace('.0', '')} 次失誤。` : enough.length ? '點一下長條看細節。' : `次數都還太少，滿 ${MINN} 次才會排名。`}</p>${few.length && enough.length ? `<p class="n-hint n-few">${esc(few.map(r => r.label || r.key).join('、'))}還不到 ${MINN} 次，顏色較淡，不列入排名。</p>` : ''}</figure>`;
}
function trendHtml(tr) {
  tr = (tr || []).filter(t => frac(t.errRate) != null); if (tr.length < 2) return '';
  const W = 320, H = 130, L = 34, R = 40, T = 14, B = 26, max = Math.max(.1, ...tr.map(t => t.errRate)) * 1.15;
  const X = i => L + i / (tr.length - 1) * (W - L - R), Y = v => T + (1 - v / max) * (H - T - B), pts = tr.map((t, i) => [X(i), Y(t.errRate)]);
  const a = tr[0].errRate, z = tr[tr.length - 1].errRate, d = Math.round((a - z) * 100);
  return `<figure class="n-chart" data-trend="${esc(JSON.stringify(tr.map(t => [t.from, t.to, t.errRate])))}"><figcaption>失誤率變化</figcaption><svg viewBox="0 0 ${W} ${H}" role="group" aria-label="失誤率從 ${pct(a)} 到 ${pct(z)}">
    ${[0, max / 2, max].map(v => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="gr"/><text x="${L - 6}" y="${Y(v) + 4}" class="t">${Math.round(v * 100)}%</text>`).join('')}
    <path d="M${pts.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L')}L${X(tr.length - 1)} ${Y(0)}L${L} ${Y(0)}Z" class="ar"/><path d="M${pts.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L')}" class="ln"/>
    ${pts.map((p, i) => `<g class="pt" data-i="${i}" tabindex="0" role="button" aria-label="第 ${tr[i].from} 到 ${tr[i].to} 手，失誤率 ${pct(tr[i].errRate)}"><rect x="${p[0] - (W - L - R) / (tr.length - 1) / 2}" y="0" width="${(W - L - R) / (tr.length - 1)}" height="${H}" fill="transparent"/><circle cx="${p[0]}" cy="${p[1]}" r="${i === tr.length - 1 ? 5.5 : 4}"/></g>`).join('')}
    <text x="${W - R + 9}" y="${Y(z) + 5}" class="v" style="text-anchor:start">${pct(z)}</text><text x="${L}" y="${H - 6}" class="s" style="text-anchor:start">最早</text><text x="${W - R}" y="${H - 6}" class="s" style="text-anchor:end">最近</text></svg>
    <p class="n-tip">${d >= 2 ? `比一開始少了 ${d} 個百分點，有在進步。` : d <= -2 ? `最近比一開始多了 ${-d} 個百分點，先放慢一點。` : '大致持平。挑一個漏洞練，比較容易看到變化。'}</p></figure>`;
}

export function weakView(main, ctx, { openHand }) {
  const hands = ctx.hands || []; let off = false, w = null;
  main.innerHTML = `<div class="n-empty"><span class="n-bigface">${portrait('prof', 'think')}</span><p>教授在翻你的牌譜…</p></div>`;
  const timer = setTimeout(() => { if (!off) draw(); }, 60);
  function draw() {
    try { w = report(hands); } catch { w = null; }
    const n = hands.length, rich = terms(), st = w?.style;
    if (!w || !hands.length) {
      main.innerHTML = `<div class="n-empty"><span class="n-bigface">${portrait('prof', 'idle')}</span><h2>${hands.length ? '這次沒看懂' : '還沒有牌可以看'}</h2><p>${hands.length ? '牌譜裡有我讀不懂的紀錄，多打幾手再回來試試。' : `打滿 ${NEED} 手，我就能看出你的習慣。想先練，也可以直接做題。`}</p><div class="n-acts">${btn('去打牌', 'data-go="play"', 'primary', 'table')}${btn('先做特訓', 'data-go="drill"', '', 'drill')}</div></div>`;
      return;
    }
    const few = n < NEED, leaks = (w.leaks || []).slice(0, 3);
    main.innerHTML = `<section class="n-verdict"><span class="n-bigface">${portrait('prof', few ? 'think' : leaks.length ? 'idle' : 'happy')}</span><div class="n-bubble"><b>${few ? '樣本還不夠' : `你是「${esc(st?.label || '還看不出來')}」`}</b><p>${few ? `目前 ${n} 手，再打 ${NEED - n} 手就能看得比較準。下面先當參考。` : rich(st?.desc || '')}</p></div></section>
      ${few ? `<div class="n-need"><i class="n-prog"><u style="transform:scaleX(${n / NEED})"></u></i><div class="n-acts">${btn(`再打 ${NEED - n} 手`, 'data-go="play"', 'primary small', 'table')}${btn('先做特訓', 'data-go="drill"', 'small', 'drill')}</div></div>` : ''}
      ${hands.length > RECENT ? `<p class="n-hint">以下看的是最近 ${RECENT} 手，最能代表你現在的打法。進步曲線看全部 ${hands.length.toLocaleString('en-US')} 手。</p>` : ''}
      <h2 class="n-h">${leaks.length ? (leaks.length > 1 ? `先補這 ${leaks.length} 個洞` : '先補這個洞') : '漏洞'}</h2>
      ${leaks.map((l, i) => leakHtml(l, i, rich)).join('') || `<p class="n-okline">${icon('check')}${few ? '還沒看到重複出現的漏洞。' : '找不到明顯的漏洞，很穩。可以去打更強的對手。'}</p>`}
      ${few ? '' : `<h2 class="n-h">你的打法</h2><section class="n-box n-bands">${styleHtml(st, rich) || '<p class="n-hint">資料還不夠。</p>'}<p class="n-hint">淺色區塊是六人桌的常見範圍，不是標準答案。</p></section>`}
      <h2 class="n-h">失誤都出在哪</h2><div class="n-grid"><section class="n-box">${columns(w.byStreet, '各輪的失誤率') || '<p class="n-hint">還沒有決定可以統計。</p>'}</section><section class="n-box">${columns(w.byPos, '各位置的失誤率') || '<p class="n-hint">還沒有決定可以統計。</p>'}</section></div>
      <h2 class="n-h">有沒有進步</h2><section class="n-box">${trendHtml(w.trend) || '<p class="n-hint">再多打一些，這裡會出現你的進步曲線。</p>'}</section>`;
    main.querySelectorAll('[data-leak]').forEach(b => { b._leak = leaks[+b.dataset.leak]; });
  }
  function leakHtml(l, i, rich) {
    const ex = (coach.examples ? safeEx(l) : (l.examples || l.ids || l.hands || [])).slice(0, 3).map(x => hands.find(h => h === x || h.id === (x?.id ?? x))).filter(Boolean);
    return `<section class="n-leak"><span class="n-rank r${i}">${i + 1}</span><div><h3>${rich(l.title)}</h3><p>${rich(l.detail)}</p><p class="n-cnt">出現 <b>${l.count}</b> 次${frac(l.rate) != null ? `，這種情況裡約 <b>${pct(l.rate)}</b> 會犯` : ''}</p>${ex.length ? `<div class="n-ex">${ex.map(h => `<button type="button" data-hand="${esc(h.id)}" aria-label="看這手牌，${signed(h.net)}">${cards(h.holes?.[0], 'mini')}<b class="${tone(h.net)}">${signed(h.net) || '0BB'}</b></button>`).join('')}</div>` : ''}${btn('練這個', `data-leak="${i}"`, 'primary small', 'drill')}</div></section>`;
  }
  const safeEx = l => { try { return w.ex.get(l.id) || (w.ex.set(l.id, coach.examples(hands.slice(0, RECENT), l) || []), w.ex.get(l.id)); } catch { return []; } };
  const tip = g => {
    const f = g.closest('figure'), p = f.querySelector('.n-tip'), i = +g.dataset.i; f.querySelectorAll('[data-i]').forEach(x => x.classList.toggle('sel', x === g));
    if (f.dataset.rows) { const [name, n, err, loss] = JSON.parse(f.dataset.rows)[i]; p.textContent = `${name}：${n} 個決定，${err} 個失誤${loss > 0 ? `，估計少賺 ${num(loss)}BB` : ''}。${n < MINN ? `還不到 ${MINN} 次，不列入排名。` : ''}`; }
    else { const [a, b, r] = JSON.parse(f.dataset.trend)[i]; p.textContent = `第 ${a}–${b} 手：失誤率 ${pct(r)}。`; }
  };
  const click = e => {
    const g = e.target.closest('g[data-i]'); if (g) return tip(g);
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.hand) openHand(t.dataset.hand);
    else if (t.dataset.go) ctx.go(t.dataset.go, t.dataset.go === 'play' ? { mode: 'free' } : {});
    else if (t._leak) ctx.go('drill', { kind: t._leak.drill?.kind || 'mix', filter: t._leak.drill?.filter, leak: t._leak, from: 'notes' });
  };
  const over = e => { const g = e.target.closest?.('g[data-i]'); if (g && e.pointerType === 'mouse') tip(g); };
  const key = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('g[data-i]')) { e.preventDefault(); tip(e.target); } };
  main.addEventListener('click', click); main.addEventListener('pointerover', over); main.addEventListener('keydown', key);
  return () => { off = true; clearTimeout(timer); closeTerm(); main.removeEventListener('click', click); main.removeEventListener('pointerover', over); main.removeEventListener('keydown', key); };
}
