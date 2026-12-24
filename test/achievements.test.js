import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { ACHIEVEMENTS } from '../js/content.js';
test('每個成就的計數都有程式在累加', () => {
  const dir = new URL('../js/ui/', import.meta.url), src = readdirSync(dir).filter(f => f.endsWith('.js')).map(f => readFileSync(new URL(f, dir), 'utf8')).join('\n') + readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const map = src.match(/STAT = \{[^}]*\}/)?.[0] || '';                 // 特訓場用對照表記數
  for (const s of new Set(ACHIEVEMENTS.map(a => a.stat))) assert.ok(new RegExp(`(\\b(bump|peak)\\((save, |p, |ctx\\.save, )?|\\bb\\()'${s}'`).test(src) || map.includes(`'${s}'`), `${s} 沒有人累加`);
});
