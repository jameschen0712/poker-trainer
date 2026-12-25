"""切出去再回來的聲音測試（真 AudioContext、整個遊戲）。用法：python3 tools/audio-back.py 8500"""
import sys
from playwright.sync_api import sync_playwright
U=f'http://127.0.0.1:{sys.argv[1]}/?debug'; fails=[]
def ok(n,v,i=''): print(('PASS ' if v else 'FAIL ')+n,i); v or fails.append(n)
VIS="v=>{Object.defineProperty(document,'hidden',{value:v,configurable:true});Object.defineProperty(document,'visibilityState',{value:v?'hidden':'visible',configurable:true});document.dispatchEvent(new Event('visibilitychange'))}"
IP='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
AN='Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--autoplay-policy=user-gesture-required'])
    for name,ua in (('iPhone',IP),('Android',AN)):
        c=b.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,user_agent=ua); pg=c.new_page(); er=[]; pg.on('pageerror',lambda e:er.append(str(e)))
        pg.add_init_script("const A=window.AudioContext;window.__n=0;window.AudioContext=class extends A{constructor(...a){super(...a);window.__n++}}")
        pg.goto(U); pg.wait_for_function('window.ctx'); pg.wait_for_timeout(2500); w=pg.wait_for_timeout
        pg.evaluate("async()=>{const m=JSON.parse(document.querySelector('script[type=importmap]')?.textContent||'{}').imports||{};window.A=await import(new URL(m['./js/audio.js']||'./js/audio.js',document.baseURI).href)}")
        D=lambda:pg.evaluate("(({ctx,...d})=>({...d,t:ctx?.currentTime,n:__n}))(A._debug())"); tip=lambda:pg.locator('.a-sndtip').count(); tap=lambda:pg.touchscreen.tap(195,300)
        def alive():
            a=D(); w(1300); z=D(); return z['state']=='running' and z['t']>a['t'] and z['playing'] and z['voices']>0
        tap(); w(3000); ok(name+' 第一次點擊有音樂',alive(),D())
        pg.evaluate("ctx.music('boss')"); w(6000); bar=D()['bar']; n=D()['n']
        pg.evaluate(VIS,True); w(1500); ok(name+' 切出去會停',D()['state']=='suspended'); pg.evaluate(VIS,False); w(500)
        if name=='iPhone':
            ok('iPhone 顯示提示',tip()==1); pg.screenshot(path='/tmp/sndtip.png')
            pg.evaluate("document.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))"); w(200); ok('iPhone 按下瞬間不重建',D()['n']==n)
            tap(); w(1500); ok('iPhone 放開後重建一次',D()['n']==n+1,D()['n']); ok('iPhone 提示消失',tip()==0)
        else: w(900); ok('Android 不用點也會恢復',tip()==0 and D()['n']==n)
        ok(name+' 回來後有音樂',alive(),D()); d=D(); ok(name+' 同一首、接著放',d['playing']=='boss' and d['bar']>=bar-1,(bar,d['bar']))
        v=D()['voices']; pg.evaluate("for(let i=0;i<4;i++)A.sfx('chips')"); w(60); ok(name+' 音效也正常',D()['voices']>v,(v,D()['voices']))
        for i in range(5): pg.evaluate(VIS,True); pg.evaluate(VIS,False)
        w(800); tap(); w(1500); ok(name+' 快速切換五次',alive(),D())
        pg.evaluate("dispatchEvent(new Event('pagehide'));dispatchEvent(new Event('pageshow'))"); w(500); tap(); w(1500); ok(name+' pagehide/pageshow',alive())
        # 假的 running：狀態正常但時鐘不走
        pg.evaluate("()=>{const c=A._debug().ctx,t=c.currentTime;Object.defineProperty(c,'currentTime',{get:()=>t,configurable:true});Object.defineProperty(c,'state',{get:()=>'running',configurable:true})}"); pg.evaluate(VIS,True); pg.evaluate(VIS,False); w(1200); ok(name+' 抓到假的播放中',D()['stale']); tap(); w(1500); ok(name+' 點一下恢復',alive())
        pg.evaluate("A._debug().ctx.close()"); w(200); tap(); w(1500); ok(name+' 被系統關掉也能恢復',alive())
        pg.evaluate("ctx.settings.music=0;ctx.settings.sfx=0;ctx.persist()"); pg.evaluate(VIS,True); w(300); pg.evaluate(VIS,False); w(500); ok(name+' 靜音時不提示',tip()==0); ok(name+' 沒有錯誤',not er,er)
        c.close()
    b.close()
print('失敗',fails); sys.exit(bool(fails))
