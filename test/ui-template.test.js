// 找出「單／雙引號字串裡寫了 ${…}」：畫面上會直接印出程式碼
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
export function badStrings(src) {
  const bad = [], stack = []; let i = 0, line = 1, prev = '';
  while (i < src.length) {
    const c = src[i], top = stack.at(-1);
    if (c === '\n') line++;
    if (top === '`') {
      if (c === '\\') { i += 2; continue; } if (c === '`') { stack.pop(); prev = '`'; i++; continue; }
      if (c === '$' && src[i + 1] === '{') { stack.push('{'); prev = '{'; i += 2; continue; } i++; continue;
    }
    if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i); line += src.slice(i, e).split('\n').length - 1; i = e + 2; continue; }
    if (c === '/' && (/[(,=:[!&|?{};>\n]/.test(prev) || !prev || /\breturn\s*$/.test(src.slice(Math.max(0, i - 8), i)))) { let k = 0; i++; while (src[i] !== '/' || k) { if (src[i] === '\\') i++; else if (src[i] === '[') k = 1; else if (src[i] === ']') k = 0; i++; } prev = '/'; i++; continue; }
    if (c === "'" || c === '"') { const s = i++; while (src[i] !== c && src[i] !== '\n') i += src[i] === '\\' ? 2 : 1; const t = src.slice(s, i + 1); if (t.includes('${')) bad.push(line + ': ' + t); prev = c; i++; continue; }
    if (c === '`') stack.push('`'); else if (c === '{') stack.push('{'); else if (c === '}') stack.pop();
    if (!/\s/.test(c)) prev = c; i++;
  }
  return bad;
}
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []);
test('掃描器抓得到樣板字串寫錯', () => { assert.equal(badStrings("const a = `x${b ? '<i>${c}</i>' : ''}`;").length, 1); assert.equal(badStrings("const a = `x${b ? `<i>${c}</i>` : ''}`, r = /['\"]/g;").length, 0); });
test('畫面文字沒有漏出 ${…}', () => { for (const f of walk(new URL('../js', import.meta.url).pathname)) assert.deepEqual(badStrings(fs.readFileSync(f, 'utf8')), [], f); });
