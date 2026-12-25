# 手機網頁遊戲踩過的雷（汪汪倖存者 → 河牌夜 → 共用）

每一條都是真的發生過或在測試中抓到的。參考實作都在本 repo 的 `game` 分支。

## 1. 切出去再回來沒聲音（`js/audio.js`，測試 `tools/audio-back.py`）
- iPhone 回前景常常 `state` 是 running、甚至看起來正常，但完全沒聲音。`suspend→resume` 救不回來，要關掉舊的 AudioContext、整個重建。
- 重建只能在 `touchend`／`click` 裡做。iOS 的 `pointerdown` 不算解鎖手勢，在那裡建的會是靜音的；第一次建立也一樣。
- 所以 iOS 回來後：標記 stale → 顯示「點一下畫面，恢復聲音」（pointer-events:none，不擋操作）→ 下一次 touchend/click 重建。靜音時不顯示。
- `suspend()` 是非同步的：切走又馬上切回來，它可能晚於 `resume()` 才生效。要等它完成再 resume。
- 新 context 的 `currentTime` 從 0 開始：任何用舊時間做的限頻、同時發聲數、排程都要跟著清掉，否則音樂在、音效不見。
- 合成好的 AudioBuffer 可以跨 context 沿用；配樂從原本的小節接著放。
- `interrupted` 狀態（來電、Siri）視同切出去過。
- 聲音永遠起不來的環境（App 內建瀏覽器）：連續重建 3 次失敗就越隔越久才再試，否則每點一下就卡一次。
- 非 iOS：回來自動恢復；0.7 秒後看時鐘有沒有在走，沒走才標記 stale。

## 2. 更新後開不起來、或一直停在舊版（`tools/stamp.mjs`、`tools/release.sh`、`js/ui/app.js` 的 lookNew）
- GitHub Pages 會快取檔案約 10 分鐘。剛開過舊版的人會拿到新舊混用的模組，直接打不開。
- 部署前給每個模組加內容碼（import map），CSS 連結也要。
- 加到主畫面或一直開著的分頁不會自己更新：回前景時抓 index.html（no-store）比對版本碼，不同就在回標題／地圖時重新整理，不打斷牌局；用 sessionStorage 防止無限重整。

## 3. Google 登入（`js/ui/account.js`、`js/cloud-backend.js`）
- LINE、FB、IG 內建瀏覽器會被 Google 擋。LINE 可用網址加 `?openExternalBrowser=1` 跳到外部瀏覽器，其他的請玩家自己開。
- 登入視窗要在點擊當下立刻開：套件要事先載好，不可以點了才載，否則會被當成彈出廣告擋掉。
- 加到主畫面的模式下視窗可能沒反應：按鈕不能因此鎖死，6 秒後可再按，並提示改用瀏覽器登入。
- 同一個 github.io 網域下的遊戲共用 localStorage／IndexedDB／navigator.locks／sessionStorage，每個遊戲的名稱都要不同。

## 4. 雲端同步（`js/cloud.js`、`test/cloud.test.js`）
- 進度用三方合併（上次同步的樣子當基準），不要整份覆蓋。兩邊「剛好加到同一個數字」時不能當成沒變。
- 計數用累加；最高紀錄、等級、難度、連勝用取最大值；看過／解鎖的標記用聯集。
- 寫到一半斷線會重送：每次寫入帶一個編號，下次先看雲端有沒有收過，才不會重複加。
- 手牌分批存，每台裝置只寫自己的批次。打到一半的牌局留在本機。
- 「刪除全部」要用世代編號通知其他裝置，不然舊裝置會把資料傳回來。換帳號要先清掉這台上一個人的資料。
- 同步要排程而且不可一直往後延（每次存檔都重設計時器，就永遠不會同步）。

## 5. 觸控與版面
- 快速點兩下會放大：遊戲畫面 `touch-action:none`，可捲動區 `pan-y`，其他 `manipulation`。輸入框字級 ≥16px。
- 長按跳出選單／放大鏡：`-webkit-touch-callout:none; user-select:none`；圖片 `-webkit-user-drag:none`。
- 用 `svh/dvh` 與 `env(safe-area-inset-*)`；Safari 有工具列時高度約 660，也要放得下。提示不可蓋住結果與按鈕，橫放也要看。

## 6. Safari 特有
- regex lookbehind（`(?<=`、`(?<!`）在 iOS 16.3 以前會讓整個模組解析失敗。
- canvas 的 `ctx.filter`、陰影加半透明容易變黑方塊；SVG 內的無限動畫會整張重繪，發燙又耗電。
- 低耗電模式是每秒 30 張，不要誤判成手機太慢而一路降畫質。
- iPhone 下載檔案不可靠，備份改用分享選單。超過 7 天沒開可能清掉網頁存檔。

## 7. 不會卡死
- 遊戲狀態與動畫分離；每個動畫等待都有逾時；裝飾性的程式（提示、台詞、頭像）包 try/catch，出錯不能擋住牌局。
- 最後一手存檔的同時就結算，不要等玩家按「看結算」。
- 重打、教學這類特殊模式也要用「一般速度」測。只測極速會漏掉。
- 同一個決定每次評分要一樣：模擬用牌面算出來的固定亂數。

## 8. 測試流程
- 測試與上線不可寫在同一串指令：測試沒跑成功也會照樣上線（真的發生過）。先看到測試結果，再上線。
