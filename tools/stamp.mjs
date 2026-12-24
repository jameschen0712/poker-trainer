// 部署前執行：node tools/stamp.mjs（加 --check 只檢查、--clear 還原成開發模式）
// 每個 js／css 依內容算出版本碼，寫進 index.html 的 import map 與樣式連結。原始碼的 import 不用改，
// 但瀏覽器實際抓的是「檔名?v=內容碼」，所以更新後不會有新舊模組混用，沒改的檔案仍吃快取。
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'; import { createHash } from 'node:crypto'; import { join, relative } from 'node:path';
const root = new URL('..', import.meta.url).pathname, file = join(root, 'index.html'), mode = process.argv[2];
const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : e.name.endsWith('.js') ? [join(d, e.name)] : []);
const code = f => createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 10);
const js = walk(join(root, 'js')).sort().map(f => './' + relative(root, f));
// 首屏需要的模組先抓，免得一層一層等
const first = new Set(), scan = p => { if (first.has(p)) return; first.add(p); for (const m of readFileSync(join(root, p), 'utf8').matchAll(/^\s*(?:import|export)\s[^;]*?from\s*'(\.[^']+)'/gm)) scan('./' + relative(root, join(root, p, '..', m[1]))); };
['./js/ui/app.js', './js/ui/title.js', './js/fx.js'].forEach(scan);
const old = readFileSync(file, 'utf8');
const block = mode === '--clear' ? '' : `\n<script type="importmap">${JSON.stringify({ imports: Object.fromEntries(js.map(p => [p, `${p}?v=${code(join(root, p))}`])) })}</script>\n${[...first].map(p => `<link rel="modulepreload" href="${p}?v=${code(join(root, p))}">`).join('')}\n`;
const next = old.replace(/<!--version:start-->[^]*?<!--version:end-->/, `<!--version:start-->${block}<!--version:end-->`)
  .replace(/href="(\w+\.css)(\?v=\w+)?"/g, (_, f) => `href="${f}${mode === '--clear' ? '' : '?v=' + code(join(root, f))}"`)
  .replace(/src="js\/ui\/app\.js(\?v=\w+)?"/, `src="js/ui/app.js${mode === '--clear' ? '' : '?v=' + code(join(root, 'js/ui/app.js'))}"`);
if (mode === '--check') { if (next !== old) { console.error('index.html 的版本碼不是最新的，請執行 node tools/stamp.mjs'); process.exit(1); } console.log('版本碼正確'); }
else { writeFileSync(file, next); console.log(mode === '--clear' ? '已清除版本碼' : `${js.length} 個模組已加上版本碼，首屏預載 ${first.size} 個`); }
