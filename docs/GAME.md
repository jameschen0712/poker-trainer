# 《河牌夜》製作規格（統籌定稿）

德州撲克單人遊戲。目標：手機直式打開就想一直玩，同時真的變強。所有介面文字為台灣繁體中文。**全遊戲不使用 emoji**（花色字元要加 \uFE0E 或用 SVG）。純虛擬籌碼，沒有付費、沒有真錢。
技術：純 ES modules，無建置步驟、無外部依賴、可直接放 GitHub Pages。美術全部是程式畫的 SVG／Canvas，聲音全部用 WebAudio 合成。全部原創，不得模仿任何既有角色、作品、歌曲或品牌。

## 美術方向
台灣夜晚的牌局：濕亮的柏油、霓虹招牌、鎢絲燈、鐵窗、塑膠椅。平面插畫＋兩階賽璐珞陰影，粗深色外框線（#1a1420，200 單位圖約 4 單位粗），暖燈從左上打光、冷色霓虹從右側描邊。
色票：夜 #12141f、深靛 #1f2440、桌布綠 #1c6b57、燈黃 #ffb84d、霓虹紅 #ff4f5e、青 #35c9b8、奶油 #fff3dc、線 #1a1420。每個場景有自己的主色，但保持同一家族。
每個東西都要像是「畫」出來的，不能像圓形幾何拼湊的頭像或範本網頁。

## 場景 venues（id）
1 alley 巷口快炒店（鎢絲燈黃＋紅塑膠椅）魔王 akai
2 rooftop 頂樓加蓋（夜空靛藍＋水塔、曬衣繩、串燈）魔王 landlady
3 harbor 港邊倉庫（青綠＋貨櫃、霧、船燈）魔王 captain
4 theater 老戲院（酒紅絨幕＋舞台燈）魔王 magician
5 cloud 雲頂廳（深紫金＋落地窗外城市夜景）魔王 queen

## 角色 characters（id）
| id | 名字 | 身分外型 | 風格 | 難度 | 場景 |
|---|---|---|---|---|---|
| ade | 阿德 | 快炒店老闆，40 多歲壯碩、頭巾、圍裙、鬍渣 | tag | easy | alley |
| xiaowen | 小雯 | 超商大夜班，20 多歲、圓眼鏡、短髮、黑眼圈 | station | easy | alley |
| laozhou | 老周 | 計程車司機，60 歲、花襯衫、平頭白髮、墨鏡推頭上 | lag | easy | alley |
| kiki | Kiki | 美甲師，25 歲、粉橘雙丸子頭、大耳環、長指甲 | nit | easy | alley |
| akai | 阿凱 | 外送員，30 歲、安全帽掛手、亂髮、自信歪嘴笑 | tag | mid | alley 魔王 |
| lili | 莉莉 | DJ，耳機、挑染藍紫長髮、濃眼線 | lag | mid | rooftop |
| prof | 教授 | 退休數學老師，70 歲、瘦、灰背心、細框眼鏡、八字鬍 | nit | mid | rooftop |
| bear | 大熊 | 健身教練，超壯、絡腮鬍、背心、笑瞇瞇 | station | mid | rooftop |
| landlady | 房東太太 | 55 歲、捲髮捲子、碎花罩衫、珍珠項鍊、銳利眼神 | tag | mid | rooftop 魔王 |
| captain | 船長 | 50 歲、曬黑、白鬍、舊船長帽、疤 | lag | hard | harbor 魔王 |
| jing | 靜姐 | 海產盤商，45 歲、俐落馬尾、雨衣、面無表情 | tag | hard | harbor |
| magician | 魔術師 | 30 多歲、半臉面具、高禮帽、手指修長 | lag | hard | theater 魔王 |
| queen | 夜后 | 40 歲、銀白長髮、黑金禮服、氣場最強 | tag | hard（會針對玩家調整） | cloud 魔王 |
其他場景的座位用低一級角色與已登場角色混搭補滿 5 人。

## 模式
- **生涯**：每個場景先打「場次」：6 人桌 20 手，籌碼跨手保留（低於 40BB 的電腦自動補滿；玩家輸光就結束）。結算最多 3 星：打完／決策分達標／有贏籌碼。拿到 2 星可挑戰魔王：單挑（2 人桌）12 手或一方輸光；贏籌碼者勝，勝利開下一場景。輸了可重來，沒有懲罰。
- **自由桌**：原本的快速連打，可自訂 5 個對手。
- **特訓場**：起手牌／情境／賠率快問，計時、連對加分，優先出弱點題。
- **牌譜**：所有手牌、檢討、重打、比較打法；**弱點報告**。
- 每個決定依檢討給分：good=100 ok=85 minor=45 bad=0。連續 good/ok 累積「手感」連擊；用決策給經驗值，不看輸贏。升級解鎖牌背、桌布、稱號。沒有每日登入這種綁人的機制。

## 檔案與介面（各組只能改自己的檔案）
- 邏輯組：`js/{cards,engine,range,bot,review,table}.js`, `js/coach.js`, `js/drills.js`, `test/`, `tools/`
  - 既有函式簽名保持相容。engine 要正確支援 2 人桌（莊家=小盲、翻牌前先行動、翻牌後後行動；posOf 回傳 'BTN'/'BB'）與不等籌碼。
  - `deal(players, button, random, stacks?)`。`decide(s, who, iters, model?)`，model 為玩家習慣模型。
  - coach.js：`heroModel(hands)`；`score(rev)`→0..100；`weakness(hands)`→ `{n, byPos:[{key,label,n,err,loss}], byStreet:[...], leaks:[{id,title,detail,count,rate,drill:{kind,filter}}], trend:[{from,to,errRate}], style:{vpip,pfr,threeBet,cbet,foldToBet,label,desc}}`
  - drills.js：`next(kind, {level, leaks, random})`，kind 'preflop'|'spot'|'odds' → `{id, kind, title, prompt, hero:[c,c], board:[c], pot, toCall, seats?, options:[{id,label}], answer:[可接受的id], best:id, explain, seconds}`，全部可序列化。
- 角色組：`js/art/characters.js`：`portrait(id, mood='idle', {flip})`→ SVG 字串（viewBox 0 0 200 200、半身像、透明背景、id 內部唯一化可同頁重複）；mood: idle think happy angry shock allin；`fullArt(id)`→ viewBox 0 0 400 560 魔王登場立繪。支援 class：眼睛群組 `.eyes` 可用 CSS 眨眼、`.body` 可呼吸。
- 場景組：`js/art/scenes.js`：`scene(venueId)`→ SVG 字串 viewBox 0 0 900 1600 preserveAspectRatio="xMidYMid slice"（重點在上 40%，下方留給牌桌；含可動 class `.lamp .neon .drift`）；`thumb(venueId)` 400x220；`titleArt()` 900x1600 標題畫面；`logo()`《河牌夜》手工 SVG 字標；`tableSkin(skinId)`→ 直式牌桌 SVG viewBox 0 0 600 820 preserveAspectRatio="none" 可拉伸。
- 牌與圖示組：`js/art/cards.js`：`cardFace(c, {big})`、`cardBack(backId)`（viewBox 0 0 100 140，小尺寸 34px 寬仍清楚；J Q K A 有原創插畫；四色花色 ♠黑 ♥紅 ♦藍 ♣綠）；`chipStack(amountBB)`、`chip(value)`；`icon(name)`：home career table drill book chart gear sound mute music back close star starEmpty lock play replay crown flame trophy dealer；`BACKS`、`SKINS`(id,name,unlockLevel,colors)；`badge(level)`。
- 聲音組：`js/audio.js`：`unlock()`（第一次觸控）、`sfx(name, {pan, gain, pitch})`、`music(sceneId|'title'|'boss'|'drill'|null)` 交叉淡入、`tension(0..1)`、`setVolumes({music,sfx})`、`suspend/resume`。sfx 名：shuffle deal flip chip chips check call raise allin fold turn(輪到你) win bigwin lose good combo bad star level unlock tap open close tick timeup heartbeat boss reveal
- 劇情組：`js/content.js`：`VENUES`、`CHARS`（id,name,job,style,level,bio,tell）、`LINES[id][event]`＝ 3 句以上的陣列，event: greet raise allin fold win lose bigpot bluffCaught heroFold heroBluff taunt idle bossIntro bossWin bossLose；`STORY`（序章、每關前後短對話 [{who,text,mood}]）、`TITLES`（等級稱號）、`ACHIEVEMENTS`、`LINEUPS[venue]`、`TIPS`、`TUTORIAL`（完全新手可懂）、`GLOSSARY`。
- 特效組：`js/fx.js`（＋ `fx.css`）：以 DOM 元素為輸入的動畫，全部回傳 Promise 並可 `fx.speed(x)`、`fx.skip()`，遵守 prefers-reduced-motion：`dealCard(fromEl,toEl,html)`, `flip(el, faceHtml)`, `chipsTo(fromEl,toEl,amount)`, `potTo(potEl, seatEl)`, `muck(el)`, `shake(level)`, `burst(el, kind)`, `confetti()`, `banner(text, kind)`（全下/大勝/魔王登場/過關）, `countUp(el,a,b)`, `combo(n)`, `speech(seatEl, text)`, `starReveal(els)`, `ambient(venueId, canvas)` 場景粒子（油煙/星光/霧/塵光/金粉）。
- 整合組（第二階段）：`index.html`, `style.css`, `js/ui/*`, `js/store.js`, `js/game.js`。

## 規則
- 每個圖文檔盡量精簡，全站載入（gzip 前）控制在 900KB 內。手機 60fps：動畫只用 transform/opacity，SVG 少用 filter。
- 不要 git commit、不要 push、不要改別組檔案、不要再開子 AI。測試用自己的 port 與 /tmp 自己的子資料夾。只關閉自己啟動的程式。
- Playwright（python）與 Chromium 可用。美術一定要自己截圖看、至少改三輪，直到真的好看。
