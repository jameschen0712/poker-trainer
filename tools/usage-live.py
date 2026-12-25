"""匿名統計與意見回饋測試：把正式網址攔到本機檔案、資料庫換成假的，不會寫進真的資料。用法：python3 tools/usage-live.py"""
import json, mimetypes, pathlib, sys
from playwright.sync_api import sync_playwright
R=pathlib.Path(__file__).resolve().parent.parent; H='https://jameschen0712.github.io/poker-trainer/'; fails=[]; sent=[]; mode={'code':200}
def ok(n,v,i=''): print(('PASS ' if v else 'FAIL ')+n,'' if v else i); v or fails.append(n)
def files(r):
    f=R/(r.request.url.split('?')[0][len(H):] or 'index.html')
    if f.is_file(): r.fulfill(body=f.read_bytes(),content_type={'.js':'text/javascript'}.get(f.suffix) or mimetypes.guess_type(f.name)[0] or 'text/plain')
    else: r.fulfill(status=404)
def store(r):
    if r.request.method=='OPTIONS': return r.fulfill(status=204,headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'})
    sent.append((r.request.url,json.loads(r.request.post_data))); r.fulfill(status=mode['code'],body='{}',headers={'access-control-allow-origin':'*'})
stats=lambda:[b['fields'] for u,b in sent if '/stats/' in u]; fb=lambda:[b['fields'] for u,b in sent if '/feedback/' in u]
HAND="(n)=>{for(let i=0;i<n;i++)ctx.hands.push({id:'x'+i,t:i,holes:[[0,1]],actions:[],rev:[],players:[{}],net:0})}"
with sync_playwright() as p:
    b=p.chromium.launch()
    def page(w=390,h=844,**k):
        c=b.new_context(viewport={'width':w,'height':h},has_touch=True,**k); c.route('**/*',lambda r:r.abort()); c.route(H+'**',files); c.route('https://firestore.googleapis.com/**',store); g=c.new_page(); g.er=[]; g.on('pageerror',lambda e:g.er.append(str(e))); return c,g
    c,g=page(); g.goto(H+'?debug'); g.wait_for_function('window.ctx'); g.wait_for_timeout(3300)
    ok('第一次會告知',g.locator('#toast').inner_text().find('匿名統計')>=0,g.locator('#toast').inner_text()); g.screenshot(path='/tmp/u-first.png')
    ok('開啟有記錄',len(stats())==1 and stats()[0]['open']['integerValue']=='1',sent)
    g.evaluate("ctx.settings.speed='turbo';ctx.go('play',{mode:'free'})"); g.wait_for_function('window.tbl')
    for _ in range(400):
        if g.evaluate('ctx.hands.length')>=2: break
        ph=g.evaluate('window.tbl?.phase')
        if ph=='hero': g.keyboard.press('f'); g.keyboard.press('c')
        elif ph=='end': g.keyboard.press('Enter')
        g.wait_for_timeout(120)
    n=g.evaluate('ctx.hands.length'); ok('真的打了牌',n>=2,n); u=json.loads(g.evaluate("localStorage.getItem('poker-usage')")); ok('手牌數相符',u['c'].get('hand')==n,u)
    ok('送出的內容沒有手牌與身分',all(set(f)=={'id','day','first','device','open','min','hand','match','boss','drill','tutorial','review','replay'} for f in stats()))
    g.evaluate(HAND,12); g.evaluate("ctx.go('title')"); g.wait_for_timeout(900); g.locator('.a-fblink').click(); g.wait_for_timeout(500)
    ok('沒選完不能送',g.locator('.a-send').is_disabled()); g.locator('[data-q=again][data-id=yes]').click(); g.locator('[data-q=pay][data-id=maybe]').click(); g.locator('.a-fb textarea').fill('檢討很好懂 <b>測試</b>'); g.screenshot(path='/tmp/u-fb.png')
    mode['code']=403; g.locator('.a-send').click(); g.wait_for_timeout(600); ok('送不出去時保留內容',g.locator('.a-fb textarea').input_value().startswith('檢討') and g.locator('.a-send').inner_text()=='再送一次')
    mode['code']=200; g.locator('.a-send').click(); g.wait_for_timeout(700); ok('送出後關閉',g.locator('.a-fb').count()==0); f=fb()[-1]; ok('意見內容正確',f['again']['stringValue']=='yes' and f['pay']['stringValue']=='maybe' and 'id' not in f,f)
    g.evaluate("ctx.go('settings')"); g.wait_for_timeout(700); s=g.locator('[data-usage]'); s.scroll_into_view_if_needed(); g.screenshot(path='/tmp/u-set.png'); ok('設定預設開啟',s.is_checked()); s.click(); k=len(stats()); g.evaluate("ctx.usage.add('open')"); g.wait_for_timeout(300)
    ok('關掉後不再送也不留代號',len(stats())==k and g.evaluate("localStorage.getItem('poker-usage')")=='{"off":true}'); g.reload(); g.wait_for_function('window.ctx'); g.wait_for_timeout(3000); ok('重新整理仍是關閉',len(stats())==k and not g.evaluate('ctx.usage.isOn()')); ok('沒有錯誤',not g.er,g.er); c.close()
    for w,h in ((390,660),(844,390),(320,568)):
        c,g=page(w,h); g.goto(H+'?debug'); g.wait_for_function('window.ctx'); g.evaluate(HAND,12); g.evaluate("ctx.save.xp=50;ctx.save.seen.prologue=1;ctx.go('title')"); g.wait_for_timeout(1500); g.screenshot(path=f'/tmp/u-t{w}.png'); L=g.locator('.a-fblink'); L.click(); g.wait_for_timeout(500); B=g.locator('.a-send'); B.scroll_into_view_if_needed(); x=B.bounding_box(); ok(f'{w}x{h} 送出鈕看得到',x['y']>=0 and x['y']+x['height']<=h,x); ok(f'{w}x{h} 沒有左右捲動',g.evaluate('document.documentElement.scrollWidth<=innerWidth')); g.screenshot(path=f'/tmp/u-f{w}.png'); c.close()
    c,g=page(); g.goto(H+'stats.html'); g.wait_for_selector('#out button',timeout=8000); ok('管理頁要先登入','登入' in g.locator('#out').inner_text())
    g.evaluate("""async()=>{const {render}=await import('./js/ui/stats.js?x'),{summarize}=await import('./js/report.js');const s=(id,f,d,h)=>({id,first:f,day:d,hand:h,min:12,open:2,match:1,boss:0,drill:1,tutorial:0,review:3,replay:1});const o=document.getElementById('out').cloneNode();document.getElementById('out').replaceWith(o);o.innerHTML=render(summarize([s('a','2026-12-10','2026-12-10',30),s('a','2026-12-10','2026-12-18',42),s('b','2026-12-10','2026-12-10',8),s('c','2026-12-20','2026-12-20',15)],[{day:'2026-12-18',again:'yes',pay:'maybe',hands:72,device:'ios',text:'<img src=x onerror=alert(1)>檢討好懂'}],'2026-12-25'))}"""); ok('留言不會變成程式',g.locator('#out img').count()==0); g.screenshot(path='/tmp/u-stats.png',full_page=True); c.close(); b.close()
print('失敗',fails); sys.exit(bool(fails))
