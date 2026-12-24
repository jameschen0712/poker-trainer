# 撲克練習室

單人德州撲克練習：6 人桌、100BB、對手由電腦扮演，全部在瀏覽器裡執行，不需要伺服器。

- `js/engine.js` 牌局規則（不依賴瀏覽器）
- `js/range.js` 起手牌強度、對手範圍估計、勝率
- `js/bot.js` 電腦對手
- `js/review.js` 檢討與打法比較
- `js/store.js` 手牌紀錄（IndexedDB）
- `js/ui.js` 介面

執行測試：`npm test`　大量模擬：`node tools/sim.mjs 5000`　本機開啟：`npm start`

檢討依勝率、底池賠率和簡化的起手牌範圍判斷，不是 GTO solver 的精確解。
