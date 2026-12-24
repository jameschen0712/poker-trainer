# 整合規格（第二階段）

先讀 docs/GAME.md 與各組檔案的檔頭註解。畫面全部用已完成的素材：scene/titleArt/logo/tableSkin/thumb、portrait/fullArt、cardFace/cardBack/chipStack/icon/badge、fx、audio、content、coach、drills、game。不要自己重畫素材。

## 版面
- 手機直式優先：360x640、390x844、430x932 都要一屏放得下牌桌與按鈕，不用捲動、不重疊、不裁切；短螢幕（Safari 有工具列時約 390x660）也要能玩。寬螢幕（≥900px）牌桌置中、檢討在右側；手機橫放要能玩或優雅置中。
- 字體系統黑體，標題可更粗並加描邊；正文 ≥14px，座位小字 ≥11px。觸控目標 ≥44px。safe-area。夜色底，奶油色文字；按鈕是厚實的遊戲按鈕（底部有厚度、按下會沉）。全部按鈕都要可用鍵盤、有 aria-label、focus 明顯。
- 遊戲感：每個畫面有轉場、按鈕有音效、數字會跳。但打牌不能被動畫拖慢：玩家的操作永遠立即有反應，動畫中再點可加速（fx.skip）。
- 操作最少：不跳頁看檢討（牌桌下方滑出面板），一鍵下一手。

## 模組
外框組：`index.html`、`style.css`（變數、共用按鈕/面板/彈窗）、`js/ui/app.js`（進入點、路由、ctx）、`js/ui/{title,map,story,settle,collection,settings}.js`、`js/store.js`。
牌桌組：`js/ui/table.js`、`js/ui/tutorial.js`、`table.css`。
學習組：`js/ui/notes.js`（牌譜、檢討卡、弱點報告）、`js/ui/drill.js`、`learn.css`。
每組用自己的 CSS 前綴：外框 .a-、牌桌 .t-、學習 .n-；共用 class 在 style.css：.btn(.primary .danger .ghost .small)、.panel、.sheet、.chip-tag、.bar。舊的 js/ui.js 由外框組最後刪除。

## ctx（app.js 建立，傳給每個畫面）
```
ctx = {
  save,                       // game.js 的進度物件（已 normalize）
  settings,                   // {music,sfx,speed:'normal'|'fast'|'turbo',fastFold,reveal,hints,back,skin,freeSeats:[id×5]}
  hands,                      // 全部手牌，新到舊（陣列，同一個參考）
  persist(),                  // 存進度與設定（立即寫入，不拋錯）
  addHand(h),                 // 存一手（IndexedDB）並 unshift 到 hands；更新成就統計；回傳 [解鎖的成就]
  go(screen, params),         // 'title'|'map'|'play'|'drill'|'notes'|'collection'|'settings'|'tutorial'
  back(), toast(text, iconName), confirm(text, {ok,cancel})→Promise<bool>,
  story(lines)→Promise,       // 對話演出，可跳過
  settle(match, result)→Promise<'next'|'retry'|'map'|'boss'>, // 結算畫面
  levelUp(from,to)→Promise, music(id), sfx(name,opts)
}
```
每個畫面：`export function mount(root, ctx, params) → cleanup函式`。離開畫面時 cleanup 必須停掉計時器、迴圈與 fx。
play params：`{mode:'free'}`｜`{mode:'match'|'boss', venue}`｜`{mode:'resume'}`（save.match 續玩）｜`{mode:'replay', hand, k}`。結束 replay 後回到來源畫面 params.from。
學習組匯出 `reviewCards(hand, ctx, {onReplay(hand,k)}) → HTMLElement`（檢討卡，含「從這裡重打」「比較不同打法」），牌桌組在每手結束時直接放進面板。

## 手牌紀錄 hand
沿用舊格式（id,t,players[{name,style,level,cid?}],button,start,holes,board,actions,net,rev）新增 netAll、mode('free'|'match'|'boss'|'tutorial' 不存)、venue。**舊版使用者已有紀錄**（IndexedDB 'poker-trainer' v1 store 'hands'，沒有 netAll/cid），新版必須能照常讀取、檢討、重打。網域相同，所以資料庫名稱與 id 不可改；可升版新增 store。localStorage 舊設定鍵 'poker-settings' 要能容錯。
進行中的場次（save.match）每手結束存檔，並存下目前這手的狀態（actions 可重建），關掉再開可以繼續，不能靠重新整理逃掉輸掉的牌。

## 進度規則
直接使用 js/game.js（統籌寫的，可修 bug 但要保留測試）。targetScore 取自 VENUES，傳入 settle。成就 stat 依 content.js 註解計數。
