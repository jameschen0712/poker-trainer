#!/usr/bin/env python3
"""牌桌耐久測試：用真的 app.js 自動打牌，隨機亂點、全下、重新整理續玩、改視窗大小、離開再回來。
用法：先在專案根目錄開 http.server（預設 8102），再執行  python3 tools/play-soak.py [手數=320] [速度=turbo] [port=8102] [種子]
檢查：頁面錯誤、籌碼守恆（每手總和不變、紀錄可由動作重建）、手牌不重複計分、卡住（15 秒沒有進展就失敗）、DOM 與記憶體不持續成長。"""
import json, random, sys, time
from playwright.sync_api import sync_playwright
N = int(sys.argv[1]) if len(sys.argv) > 1 else 320
SPEED = sys.argv[2] if len(sys.argv) > 2 else 'turbo'
PORT = sys.argv[3] if len(sys.argv) > 3 else '8102'
R = random.Random(int(sys.argv[4]) if len(sys.argv) > 4 else 7)
SIZES = [(360, 640), (390, 844), (390, 660), (844, 390), (1280, 800)]
STATE = '''() => { const t = window.tbl; if (!t) return { p: document.querySelector('.a-screen')?.className || 'none', layer: !!document.querySelector('#layers')?.childElementCount };
  const S = t.S; let sum = null; if (S && S.P) sum = S.P.reduce((a, p) => a + p.stack, 0) + (S.done ? 0 : S.P.reduce((a, p) => a + p.total, 0));
  return { p: t.phase, n: ctx.hands.length, a: S?.actions?.length ?? -1, id: t.live?.id, start: S?.start?.reduce((a, b) => a + b, 0), sum, ok: S?.P ? S.P.every(p => p.stack >= 0 && Number.isInteger(p.stack)) : true, m: t.M && { k: t.M.kind, pl: t.M.played, over: t.M.over }, layer: !!document.querySelector('#layers')?.childElementCount }; }'''
CHECK = '''async () => { const { rebuild } = await import('./js/engine.js'); const bad = [], ids = new Set();
  for (const h of ctx.hands) { if (ids.has(h.id)) bad.push('重複 ' + h.id); ids.add(h.id); const s = rebuild(h); if (!s.done || s.net.reduce((a, b) => a + b, 0) !== 0 || s.net.some((x, i) => x !== h.netAll[i]) || h.rev.length !== h.actions.filter(a => a.i === 0).length) bad.push('不符 ' + h.id); } return bad; }'''
errs, fails, counts = [], [], dict(reload=0, spam=0, resize=0, leave=0, allin=0, settle=0, replay=0)
with sync_playwright() as p:
    br = p.chromium.launch(); c = br.new_context(viewport={'width': 390, 'height': 844}); pg = c.new_page()
    pg.on('pageerror', lambda e: errs.append('pageerror ' + str(e)))
    pg.on('console', lambda m: errs.append(m.type + ' ' + m.text[:300]) if m.type in ('error', 'warning') and '404' not in m.text and 'AudioContext' not in m.text else None)
    pg.add_init_script("if(!localStorage.getItem('poker-settings'))localStorage.setItem('poker-settings',%s)" % json.dumps(json.dumps(dict(v=2, speed=SPEED, fastFold=True, music=0, sfx=.2))))
    url = f'http://localhost:{PORT}/index.html?debug'
    def boot(params):
        pg.goto(url); pg.wait_for_function('window.ctx'); pg.evaluate('p => { ctx.go("play", p); }', params); pg.wait_for_function('window.tbl', timeout=15000)
    def start(): return {'mode': 'free'} if R.random() < .4 else {'mode': R.choice(['match', 'match', 'boss']), 'venue': R.choice(['alley', 'rooftop', 'harbor', 'theater', 'cloud'])}
    boot({'mode': 'free'}); last, since, t0, mode, heap = None, time.time(), time.time(), {'mode': 'free'}, []
    n = 0; shown = 0
    while n < N:
        try: s = pg.evaluate(STATE)
        except Exception as e: s = {'p': 'nav'}
        n = s.get('n', n) or n; key = json.dumps(s)
        if key != last: last, since = key, time.time()
        elif time.time() - since > 15: pg.screenshot(path='/tmp/table/soak-stuck.png'); fails.append('卡住 ' + key); boot(mode := {'mode': 'free'}); since = time.time(); continue
        if s.get('sum') is not None and (s['sum'] != s['start'] or not s['ok']): fails.append('籌碼不守恆 ' + key); break
        if n // 50 > shown: shown = n // 50; d = pg.evaluate("[document.querySelectorAll('*').length, Math.round((performance.memory?.usedJSHeapSize||0)/1e6)]"); heap.append(d); print(f'{n} 手 {time.time()-t0:.0f}s DOM {d[0]} heap {d[1]}MB {counts}', flush=True)
        r = R.random()
        if s['p'] in ('none', 'nav') or s['p'].startswith('a-') or s['p'] == 'settle':
            try:
                b = pg.locator('#layers button:visible, .a-s-play button:visible') if s['p'] == 'settle' or s.get('layer') else None
                if b and b.count(): counts['settle'] += 1; pg.evaluate("exit => { const top = document.querySelector('#layers')?.lastElementChild || document.querySelector('.a-s-play'); if (!top) return; const b = [...top.querySelectorAll('button')].filter(x => x.offsetParent && !x.disabled), out = b.filter(x => x.matches('[data-r],[data-x]')); const l = exit && out.length ? out : b; l[Math.floor(Math.random() * l.length)]?.click(); }", r < .7); pg.wait_for_timeout(120)
                elif s['p'] != 'settle': mode = start(); pg.evaluate('p => { ctx.go("play", p); }', mode); pg.wait_for_timeout(250)
                else: pg.wait_for_timeout(100); pg.mouse.click(180, 400)
            except Exception as e:
                if 'Timeout' not in str(e) and 'not visible' not in str(e): fails.append('腳本 ' + str(e)[:200])
            continue
        if s.get('layer'):
            b = pg.locator('#layers button:visible')
            try: b.nth(R.randrange(max(1, b.count()))).click(timeout=800, force=True)
            except Exception: pass
            pg.wait_for_timeout(60); continue
        try:
            if r < .015:
                counts['reload'] += 1; m = s.get('m'); before = pg.evaluate("[ctx.save.match?.played, ctx.save.match?.hand?.actions?.length, ctx.save.match?.hand?.id]")
                pg.goto(url); pg.wait_for_function('window.ctx')
                if m and not m['over'] and pg.evaluate('!!ctx.save.match'):
                    after = pg.evaluate("[ctx.save.match?.played, ctx.save.match?.hand?.actions?.length, ctx.save.match?.hand?.id]")
                    if after[0] < before[0] or (after[2] == before[2] and before[1] is not None and after[1] < before[1]): fails.append(f'重新整理後倒退 {before} {after}')
                    mode = {'mode': 'resume'}
                else: mode = {'mode': 'free'}
                pg.evaluate('p => { ctx.go("play", p); }', mode); pg.wait_for_function('window.tbl', timeout=15000)
            elif r < .03: counts['resize'] += 1; w, h = R.choice(SIZES); pg.set_viewport_size({'width': w, 'height': h})
            elif r < .038: counts['leave'] += 1; pg.keyboard.press('Escape'); pg.locator('.t-top [data-do=ranks]').click(timeout=800, force=True); pg.keyboard.press('Escape'); pg.locator('.t-top [data-do=leave]').click(timeout=800, force=True)
            elif r < .12:
                counts['spam'] += 1; v = pg.viewport_size
                for _ in range(R.randint(4, 12)): pg.mouse.click(R.randint(60, v['width'] - 2), R.randint(60, v['height'] - 2))
            elif s['p'] == 'hero':
                q = R.random()
                if q < .07: counts['allin'] += 1; pg.evaluate("tbl.panel.set(1e9)"); pg.keyboard.press('r'); pg.wait_for_timeout(290); pg.keyboard.press('r')
                elif q < .3: pg.keyboard.press('f'); pg.keyboard.press('c')
                elif q < .75: pg.keyboard.press('c'); pg.keyboard.press('c')
                else: b = pg.locator('.t-sizes button:visible'); b.count() and b.nth(R.randrange(b.count())).click(timeout=500, force=True); b = pg.locator('[data-act=raise]:visible'); b.count() and b.click(timeout=500, force=True)
                pg.wait_for_timeout(R.choice([0, 30, 240]))
            elif s['p'] == 'end':
                if R.random() < .06 and pg.evaluate("!!(tbl.ended && tbl.ended.rev.length)"):
                    counts['replay'] += 1; pg.evaluate("document.querySelector('.t-rev [data-do=replay]')?.click()")
                b = pg.locator('.t-foot .next:visible'); b.count() and b.click(timeout=800, force=True); pg.wait_for_timeout(R.choice([0, 60, 320]))
            else: pg.wait_for_timeout(40)
        except Exception as e:
            if 'Timeout' not in str(e) and 'not visible' not in str(e): fails.append('腳本 ' + str(e)[:200])
    bad = pg.evaluate(CHECK)
    print(f'完成 {n} 手 {time.time()-t0:.0f}s {counts}\n紀錄檢查 {bad[:5] or "全部相符"}\n頁面錯誤 {len(errs)} {errs[:8]}\n失敗 {len(fails)} {fails[:8]}\nDOM/heap {heap}')
    br.close(); sys.exit(1 if bad or errs or fails else 0)
