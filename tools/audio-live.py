"""實際播放測試（真 AudioContext）：解鎖、切歌、音量、背景、忙碌、無 WebAudio。"""
import importlib, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); A = importlib.import_module('audio-check')
from playwright.sync_api import sync_playwright
srv = A.serve(); url = f'http://127.0.0.1:{srv.server_port}/tools/audio-render.html'; fails = []; errs = []
def ok(n, v, info=''): print(('PASS ' if v else 'FAIL ') + n, info); v or fails.append(n)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--autoplay-policy=user-gesture-required'])
    pg = b.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto(url); pg.wait_for_function('window.ready')
    D = lambda: pg.evaluate('A._debug()'); w = pg.wait_for_timeout
    pg.evaluate("A.sfx('tap'); A.music('title'); A.tension(.5); A.tension(0)"); ok('解鎖前安靜且記住曲目', D()['want'] == 'title' and not D()['playing'])
    pg.click('#b'); pg.wait_for_function("A._debug().playing==='title' && A._debug().bar>0"); d = D(); ok('解鎖後開始播放', d['state'] == 'running', d)
    pg.evaluate("A.SFX_NAMES.forEach(n=>A.sfx(n,{pan:.5,gain:.8,pitch:1.1}))"); w(300); ok('全部音效同時觸發', D()['voices'] <= 74, D())
    for s in ['alley', 'rooftop', 'harbor', 'theater', 'cloud', 'boss', 'drill']:
        pg.evaluate(f"window._t=performance.now(); A.music('{s}')"); pg.wait_for_function(f"A._debug().playing==='{s}'"); ms = pg.evaluate('performance.now()-_t'); w(1500); d = D(); ok('切到 ' + s, d['voices'] > 0, f"準備 {ms:.0f}ms voices {d['voices']}")
    pg.evaluate("['alley','boss','title','cloud'].forEach(A.music)"); w(3000); ok('連續快切停在最後一首', D()['playing'] == 'cloud')
    pg.evaluate("A.tension(1)"); w(2500); ok('緊張層', D()['voices'] > 0, D()); pg.evaluate("A.tension(0)")
    pg.evaluate("A.setVolumes({music:0})"); w(200); ok('音樂音量 0 停止排程', D()['playing'] is None); pg.evaluate("A.setVolumes({music:.6})"); w(1000); ok('音量恢復', D()['playing'] == 'cloud')
    pg.evaluate("Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))"); w(400); q = D()['bar']; w(2500); ok('背景暫停', D()['state'] == 'suspended' and D()['bar'] == q)
    pg.evaluate("Object.defineProperty(document,'hidden',{value:false,configurable:true});document.dispatchEvent(new Event('visibilitychange'))"); w(3000); ok('回前景續播', D()['state'] == 'running' and D()['bar'] > q, D())
    pg.evaluate("A.suspend()"); w(300); s1 = D()['state']; pg.click('#b'); w(300); s2 = D()['state']; pg.evaluate("A.resume()"); w(400); ok('suspend/resume', (s1, s2, D()['state']) == ('suspended', 'suspended', 'running'))
    pg.evaluate("{const t=performance.now();while(performance.now()-t<3000);}"); w(1200); ok('主執行緒卡 3 秒後恢復', D()['voices'] > 0, D())
    pg.evaluate("A.music(null)"); w(500); ok('停止', D()['playing'] is None)
    # 合成本身的 CPU：短段離線渲染耗時 / 音訊長度
    for s in A.SCALES: r = pg.evaluate("(s)=>render({song:s,sec:6,from:12,tension:1}).then(r=>r.ms/6000)", s); print(f'  CPU {s}: {100 * r:.1f}% (含緊張層)')
    q = b.new_page(); q.on('pageerror', lambda e: errs.append('noaudio ' + str(e))); q.add_init_script("delete window.AudioContext; delete window.webkitAudioContext"); q.goto(url); q.wait_for_function('window.ready')
    q.evaluate("A.unlock();A.music('boss');A.SFX_NAMES.forEach(n=>A.sfx(n));A.tension(1);A.setVolumes({music:.2});A.suspend();A.resume();A.sfx('nope');A.music('nope')"); ok('沒有 AudioContext 不丟錯', True)
    b.close()
srv.shutdown(); ok('沒有 JS 錯誤', not errs, errs); sys.exit(bool(fails))
