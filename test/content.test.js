import test from 'node:test'; import assert from 'node:assert/strict';
import { FIRST_HANDS } from '../js/content-learn.js'; import * as C from '../js/content.js';
import { evaluate, parse, cardStr, catOf, CAT } from '../js/cards.js';
import { newHand, act, legal, boardOf, potOf, rebuild } from '../js/engine.js';
import { STYLES } from '../js/range.js';
import { LEVELS } from '../js/bot.js';
import { reviewHand } from '../js/review.js';
const { VENUES, CHARS, LINES, EVENTS, STORY, TITLES, ACHIEVEMENTS, LINEUPS, TIPS, TUTORIAL, HAND_RANKS, GLOSSARY } = C;
const IDS = ['ade', 'xiaowen', 'laozhou', 'kiki', 'akai', 'lili', 'prof', 'bear', 'landlady', 'captain', 'jing', 'magician', 'queen'];
const EV = ['greet', 'raise', 'allin', 'fold', 'win', 'lose', 'bigpot', 'bluffCaught', 'heroFold', 'heroBluff', 'taunt', 'idle', 'bossIntro', 'bossWin', 'bossLose'];
const MOODS = ['idle', 'think', 'happy', 'angry', 'shock', 'allin'];
const V = ['alley', 'rooftop', 'harbor', 'theater', 'cloud'], len = s => [...s].length;
const uniq = (a, msg) => assert.deepEqual(a.filter((x, i) => a.indexOf(x) !== i), [], msg);
const strings = o => typeof o === 'string' ? [o] : o && typeof o === 'object' ? Object.values(o).flatMap(strings) : [];

test('角色與場景資料齊全、引用存在', () => {
  assert.deepEqual(Object.keys(CHARS).sort(), [...IDS].sort());
  for (const [id, c] of Object.entries(CHARS)) {
    assert.equal(c.id, id); assert.ok(STYLES[c.style] && LEVELS[c.level], id);
    for (const k of ['name', 'job', 'bio', 'tell']) assert.ok(c[k], id + k);
  }
  assert.deepEqual(VENUES.map(v => v.id), V);
  assert.deepEqual(VENUES.map(v => v.boss), ['akai', 'landlady', 'captain', 'magician', 'queen']);
  for (const v of VENUES) {
    for (const k of ['name', 'subtitle', 'desc', 'blindsText', 'music', 'skin']) assert.ok(v[k], v.id + k);
    assert.match(v.accent, /^#[0-9a-f]{6}$/); assert.equal(v.hands, 20); assert.ok(v.targetScore >= 50 && v.targetScore <= 90);
    assert.ok(parse(v.keepsake.card)[0] >= 0);
  }
  uniq(VENUES.map(v => v.keepsake.card), '線索牌重複');
  assert.deepEqual(Object.keys(LINEUPS).sort(), [...V, 'free'].sort());
  for (const [k, a] of Object.entries(LINEUPS)) { assert.equal(a.length, 5, k); uniq(a, k); a.forEach(id => assert.ok(CHARS[id], id)); }
});
test('台詞：角色×事件齊全、4 句以上、16 字內、全部不重複', () => {
  assert.deepEqual(EVENTS, EV); assert.deepEqual(Object.keys(LINES).sort(), [...IDS].sort());
  const all = [], long = [];
  for (const id of IDS) { assert.deepEqual(Object.keys(LINES[id]).sort(), [...EV].sort(), id);
    for (const e of EV) { assert.ok(LINES[id][e].length >= 4, `${id}.${e}`); for (const t of LINES[id][e]) { assert.ok(t.trim()); all.push(t); if (len(t) > 16) long.push(`${id}.${e} ${len(t)} ${t}`); } } }
  assert.deepEqual(long, []); uniq(all, '台詞重複');
});
test('劇情：段落句數、長度、說話者與表情正確', () => {
  assert.deepEqual(Object.keys(STORY).sort(), ['prologue', 'epilogue', ...V].sort());
  const seg = [['prologue', STORY.prologue], ['epilogue', STORY.epilogue]];
  for (const v of V) for (const k of ['before', 'boss', 'after']) { const a = STORY[v][k]; assert.ok(a.length >= 4 && a.length <= 8, `${v}.${k}`); seg.push([`${v}.${k}`, a]); }
  for (const [n, a] of seg) for (const l of a) {
    assert.ok(CHARS[l.who] || ['narrator', 'me'].includes(l.who), `${n} ${l.who}`); assert.ok(MOODS.includes(l.mood), `${n} ${l.mood}`);
    assert.ok(len(l.text) <= 40, `${n} ${len(l.text)} ${l.text}`);
  }
});
test('稱號、成就、技巧、術語', () => {
  assert.deepEqual(TITLES.map(t => t.level), Array.from({ length: 30 }, (_, i) => i + 1)); uniq(TITLES.map(t => t.name), '稱號'); TITLES.forEach(t => assert.ok(len(t.name) <= 8));
  assert.ok(ACHIEVEMENTS.length >= 28); uniq(ACHIEVEMENTS.map(a => a.id), '成就'); uniq(ACHIEVEMENTS.map(a => a.name), '成就名');
  for (const a of ACHIEVEMENTS) assert.ok(a.name && a.desc && /^[a-z][A-Za-z0-9]*$/.test(a.stat) && a.goal >= 1, a.id);
  assert.ok(TIPS.length >= 60); uniq(TIPS.map(t => t.text), '技巧'); uniq(TIPS.map(t => t.id), '技巧 id'); TIPS.forEach(t => assert.ok(len(t.text) <= 40, t.text));
  uniq(GLOSSARY.map(g => g.id), '術語 id'); uniq(GLOSSARY.map(g => g.term), '術語'); GLOSSARY.forEach(g => assert.ok(g.term && g.en && g.desc && g.cat && g.id));
});
test('全部文字沒有 emoji、破折號與簡體常見字', () => {
  for (const s of strings({ ...C })) { assert.doesNotMatch(s, /\p{Extended_Pictographic}|\uFE0F|——|—/u, s); assert.doesNotMatch(s, /[这们时说对发个来过还钱选动]/u, s); }
});
test('牌型表由大到小且名稱正確', () => {
  const v = HAND_RANKS.map(h => evaluate(h.cards));
  HAND_RANKS.forEach((h, i) => { assert.equal(CAT[catOf(v[i])], h.name); if (i) assert.ok(v[i - 1] > v[i], h.name); });
});
test('賠率與機率說法正確', () => {
  const need = f => f / (1 + 2 * f), hit = o => 1 - (47 - o) / 47 * (46 - o) / 46, near = (a, b, e = .008) => assert.ok(Math.abs(a - b) < e, a + ' vs ' + b);
  near(need(.5), .25); near(need(1), .333); near(need(1 / 3), .20); near(hit(9), .35); near(8 / 47, .17); near(4 / 47, .09); near(1 / 17, 78 / 1326);
  near(1 - (48 * 47 * 46) / (50 * 49 * 48), .1176); near(6 / 31.5, .19);
});
test('教學可以用引擎重播，說明中的數字與輸贏正確', () => {
  const U = TUTORIAL, cards = [...U.holes.flat(), ...U.board]; assert.equal(new Set(cards).size, 17); cards.forEach(c => assert.ok(c >= 0 && c < 52));
  assert.ok(U.steps.length <= 10); uniq(U.steps.map(x => x.id), '步驟'); U.players.forEach((p, i) => i === U.hero ? assert.equal(p, null) : assert.ok(CHARS[p]));
  const s = newHand({ stacks: U.stacks, button: U.button, holes: U.holes, board: U.board });
  const go = a => { assert.equal(s.toAct, a.i, JSON.stringify(a)); act(s, { t: a.t, to: a.to }); };
  const pots = {};
  for (const st of U.steps) {
    assert.ok(['hero', 'board', 'pot', 'action', 'raise', 'review', 'ranks', 'showdown'].includes(st.target)); assert.ok(st.title && len(st.text) <= 90, `${st.id} ${len(st.text)}`);
    (st.before || []).forEach(go); pots[st.id] = potOf(s); assert.equal(boardOf(s).length, st.show, st.id);
    if (st.do) { assert.equal(s.toAct, U.hero); const L = legal(s), ok = ['fold', L.canCheck ? 'check' : 'call', 'raise'].filter(t => t !== st.do.t && !(t === 'fold' && L.canCheck));
      assert.deepEqual(Object.keys(st.wrong).sort(), ok.sort(), st.id); go({ i: U.hero, ...st.do }); }
    (st.after || []).forEach(go);
  }
  assert.ok(s.done && s.showdown); assert.deepEqual([pots.cbet, pots.turn, pots.river, pots.showdown], [950, 2550, 3150, 9150]);
  assert.equal(s.won[U.result.winner], 9150); assert.equal(s.net[0], U.result.net);
  const val = i => evaluate([...U.holes[i], ...U.board]); assert.equal(CAT[catOf(val(0))], '一對'); assert.equal(CAT[catOf(val(4))], '一對'); assert.ok(val(0) > val(4)); assert.equal(cardStr(U.holes[0][0]), 'As');
  const h = { start: s.start, button: s.button, holes: s.holes, board: s.board, actions: s.actions, players: U.players.map(p => p ? CHARS[p] : { style: 'tag', level: 'mid' }) };
  assert.equal(rebuild(h).net[0], 4650);
  const g = reviewHand(h, 0, 1500).map(r => r.g); assert.equal(g.length, 4); g.forEach(x => assert.equal(x, 'good', g.join()));
});
test('第一場前四手：牌不重複、劇情成立', () => {
  assert.equal(FIRST_HANDS.length, 4);
  for (const h of FIRST_HANDS) { const a = [...h.holes.flat(), ...h.board]; assert.equal(h.holes.length, 6); assert.equal(new Set(a).size, 17); assert.ok(a.every(c => c >= 0 && c < 52)); assert.ok(len(h.say) <= 26, h.say); }
  const cat = (h, i) => CAT[catOf(evaluate([...h.holes[i], ...h.board]))], best = h => h.holes.map(x => evaluate([...x, ...h.board])), [p, d, v, f] = FIRST_HANDS;
  assert.equal(cat(p, 0), '一對'); assert.equal(Math.max(...best(p)), best(p)[0]); assert.equal(cat(d, 0), '同花'); assert.equal(Math.max(...best(d)), best(d)[0]);
  assert.equal(cat(v, 2), '一對'); assert.equal(Math.max(...best(v)), best(v)[0]); assert.ok(best(f)[0] < Math.max(...best(f)));
});
