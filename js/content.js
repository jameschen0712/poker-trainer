// 《河牌夜》場景、角色、劇情、稱號、成就。台詞在 content-lines.js，教學與術語在 content-learn.js，都由這裡統一匯出。
export { LINES, EVENTS } from './content-lines.js';
export { TIPS, TUTORIAL, HAND_RANKS, GLOSSARY } from './content-learn.js';

// keepsake：打贏魔王拿到的那張牌（劇情線索），card 格式同 cards.js 的 parse
export const VENUES = [
  { id: 'alley', name: '巷口快炒店', subtitle: '第一夜', desc: '鐵鍋聲比說話聲大。最裡面那桌，永遠多擺一張紅椅子。', boss: 'akai', targetScore: 65, hands: 20, bossHands: 12, blindsText: '盲注 50／100', music: 'alley', skin: 'alley', accent: '#ffb84d', keepsake: { card: '9h', text: '背面用油性筆寫著：欠一碗湯。' } },
  { id: 'rooftop', name: '頂樓加蓋', subtitle: '第二夜', desc: '水塔、曬衣繩、一串忽明忽暗的燈。輸贏小聲點，樓下在睡。', boss: 'landlady', targetScore: 70, hands: 20, bossHands: 12, blindsText: '盲注 50／100', music: 'rooftop', skin: 'rooftop', accent: '#7f8cff', keepsake: { card: 'Jc', text: '夾在租約裡，一點摺痕都沒有。' } },
  { id: 'harbor', name: '港邊倉庫', subtitle: '第三夜', desc: '霧從貨櫃縫裡鑽進來。這裡的人話少，下注很準。', boss: 'captain', targetScore: 74, hands: 20, bossHands: 12, blindsText: '盲注 50／100', music: 'harbor', skin: 'harbor', accent: '#35c9b8', keepsake: { card: '4d', text: '邊角被海風吹得有點捲。' } },
  { id: 'theater', name: '老戲院', subtitle: '第四夜', desc: '最後一排沒有人，掌聲卻一直有。先別問，坐下看牌。', boss: 'magician', targetScore: 78, hands: 20, bossHands: 12, blindsText: '盲注 50／100', music: 'theater', skin: 'theater', accent: '#ff4f5e', keepsake: { card: 'Qs', text: '不知道什麼時候，已經在你口袋裡。' } },
  { id: 'cloud', name: '雲頂廳', subtitle: '第五夜', desc: '整座城市在腳下發亮。靠窗的位子，剛好看得見那條巷子。', boss: 'queen', targetScore: 82, hands: 20, bossHands: 12, blindsText: '盲注 50／100', music: 'cloud', skin: 'cloud', accent: '#d9a441', keepsake: { card: '2h', text: '蓋著交給你的。她說，回去再翻。' } },
];

// style：tag 緊兇／lag 鬆兇／station 跟注站／nit 超緊；tell：給玩家的對手觀察筆記
export const CHARS = Object.fromEntries([
  ['ade', '阿德', '快炒店老闆', 'tag', 'easy', '白天備料，晚上備牌。他說看火候和看人是同一件事。', '挑好牌才進場，一加注多半有料。沒牌就別硬跟。'],
  ['xiaowen', '小雯', '超商大夜班', 'station', 'easy', '下班睡不著，乾脆來看別人的牌。對什麼都好奇，包括你的底牌。', '什麼都想跟到底。別對她詐唬，有好牌就下注讓她付錢。'],
  ['laozhou', '老周', '計程車司機', 'lag', 'easy', '開車四十年，每條路都有一段當年。真假比例大約一半一半。', '進池多、火氣大。拿到中上的牌可以多跟一點，別被喇叭嚇跑。'],
  ['kiki', 'Kiki', '美甲師', 'nit', 'easy', '膽子小、眼睛尖，出手前會先看三次。她的水鑽永遠不會掉。', '平常一直棄牌，突然加注就是真的。可以常常偷她的盲注。'],
  ['akai', '阿凱', '外送員', 'tag', 'mid', '這區的捷徑他全都知道。嘴上很急，牌倒是等得起。', '起手牌挑得嚴，之後會一直施壓。用位置和好牌對付他。'],
  ['lili', '莉莉', 'DJ', 'lag', 'mid', '用耳朵打牌，說每個人下注都有節拍。頂樓那串燈是她掛的。', '喜歡搶先開火，不一定有牌。偶爾多跟一街，會抓到她。'],
  ['prof', '教授', '退休數學老師', 'nit', 'mid', '教了三十年書，現在只教一件事：先算，再決定。', '沒把握就不進場。他肯付大注時，把你的一對收起來。'],
  ['bear', '大熊', '健身教練', 'station', 'mid', '全桌最壯，也最捨不得棄牌。會提醒每個人喝水。', '跟注多、加注少。對他少詐唬；他忽然加注，要小心。'],
  ['landlady', '房東太太', '頂樓的主人', 'tag', 'mid', '整棟樓的鑰匙在她腰上，整桌的底細在她眼裡。', '牌選得嚴，也很會趁你弱的時候漲價。別拿邊緣牌硬撐。'],
  ['captain', '船長', '退役船長', 'lag', 'hard', '跑過很遠的船，回來只說天氣。疤的由來每次都不一樣。', '浪很大，範圍很寬。別每次都躲，中等強度的牌要敢跟。'],
  ['jing', '靜姐', '海產盤商', 'tag', 'hard', '凌晨三點開工，一眼看出魚好不好、人虛不虛。', '下注很少說廢話。她連開三街時，你需要很好的理由才跟。'],
  ['magician', '魔術師', '老戲院常駐演員', 'lag', 'hard', '沒有人看過他整張臉。他說看過的人，只是忘了。', '大注裡混著空氣。看他整手的故事通不通，別只看最後一注。'],
  ['queen', '夜后', '雲頂廳主人', 'tag', 'hard', '話很少，記性很好。每晚都坐在看得見巷口的那扇窗邊。', '她會記住你的習慣再調整。別老是用同一種打法。'],
].map(([id, name, job, style, level, bio, tell]) => [id, { id, name, job, style, level, bio, tell }]));

// 每場景 5 位同桌（不含玩家）。巷口的魔王平常就坐在桌上，其他魔王單挑才現身。free＝自由桌預設
export const LINEUPS = {
  alley: ['ade', 'xiaowen', 'laozhou', 'kiki', 'akai'],
  rooftop: ['lili', 'prof', 'bear', 'xiaowen', 'akai'],
  harbor: ['jing', 'lili', 'bear', 'landlady', 'laozhou'],
  theater: ['jing', 'captain', 'prof', 'kiki', 'landlady'],
  cloud: ['magician', 'captain', 'jing', 'prof', 'landlady'],
  free: ['ade', 'xiaowen', 'prof', 'lili', 'akai'],
};

// who：角色 id、'narrator' 旁白、'me' 主角（無立繪）。mood 對應立繪表情
const T = (...rows) => rows.map(([who, text, mood = 'idle']) => ({ who, text, mood }));
export const STORY = {
  prologue: T(
    ['narrator', '加班到十一點，雨下得剛好讓你沒辦法回家。'],
    ['narrator', '巷口只剩一間快炒店亮著。最裡面那桌，有人在洗牌。'],
    ['ade', '躲雨？坐啊。那張紅椅子空很久了。', 'happy'],
    ['me', '我不會打牌。'],
    ['laozhou', '當年我也這樣說，結果一坐就是二十年。', 'happy'],
    ['ade', '放心，籌碼是瓶蓋換的，不玩錢。這裡只練一件事：怎麼做決定。'],
    ['narrator', '牆上貼著一張舊紙條，字快褪光了：河牌夜，未完。'],
    ['me', '……那我坐一下就好。'],
  ),
  alley: {
    before: T(
      ['ade', '規矩簡單：看牌、想一下、再出手。想多久都行。'],
      ['xiaowen', '輸了也沒關係，我每天都在輸，還不是活得好好的。', 'happy'],
      ['kiki', '不想玩的牌就丟掉，不丟臉喔。'],
      ['akai', '新來的？先說，這桌目前我最強。', 'happy'],
      ['laozhou', '目前，他有說目前。', 'happy'],
    ),
    boss: T(
      ['akai', '你打得不錯嘛，我外送都忘了送。', 'shock'],
      ['me', '牆上那張「河牌夜」是什麼？'],
      ['akai', '想知道？單挑贏我，我給你看一樣東西。', 'happy'],
      ['ade', '別把我的盤子撞破就好。'],
    ),
    after: T(
      ['akai', '好啦，願賭服輸……啊不是，願玩服輸。', 'shock'],
      ['narrator', '他從安全帽內襯摸出一張紅心九，邊角磨得發白。'],
      ['akai', '七年前，這桌有一手牌沒打完。公牌一人收一張，說好隔天繼續。'],
      ['me', '隔天呢？'],
      ['akai', '隔天大家都有事。後天也是。你懂的。', 'think'],
      ['ade', '下一張在頂樓，房東太太那裡。她收東西，比收租還仔細。', 'happy'],
      ['narrator', '雨停了。你把紅心九放進口袋，居然有點期待明天。'],
    ),
  },
  rooftop: {
    before: T(
      ['narrator', '第二夜。爬上六樓，推開鐵門，風裡有洗衣粉的味道。'],
      ['lili', '小心頭，那是房東太太的床單。'],
      ['prof', '同學，這桌對手較強。先看位置，再看牌。', 'think'],
      ['bear', '爬樓梯有熱身到嗎？來，坐我旁邊！', 'happy'],
      ['me', '請問房東太太在嗎？'],
      ['lili', '她一直都在。她在看你配不配得上那張椅子。', 'think'],
    ),
    boss: T(
      ['landlady', '你就是巷口來的？鞋底有油。'],
      ['me', '我想問，七年前那一手牌。'],
      ['landlady', '想問事情，跟看房子一樣，先證明你付得起耐心。', 'think'],
      ['bear', '加油，記得呼吸！', 'happy'],
      ['landlady', '你，去把床單收一收。這桌我來。'],
    ),
    after: T(
      ['landlady', '嗯。會等，也會收手。可以。', 'happy'],
      ['narrator', '她翻開一本舊租約，裡頭平平整整夾著梅花J。'],
      ['landlady', '那晚打到第四張公牌，全巷停電。黑漆漆的，誰也看不到誰。'],
      ['landlady', '有位小姐剛推了全部籌碼。燈一亮，她人已經走了。', 'think'],
      ['me', '她是誰？'],
      ['landlady', '不說。她房租沒欠過我，我替她留點面子。'],
      ['landlady', '去港邊找船長。天冷，外套拿一件去穿，要還。', 'happy'],
    ),
  },
  harbor: {
    before: T(
      ['narrator', '第三夜。霧濃得像沒擰乾的毛巾，貨櫃間透出一盞燈。'],
      ['jing', '找誰。'],
      ['me', '找船長。'],
      ['jing', '他只跟撐過二十手的人說話。坐。'],
      ['laozhou', '我載你來的，順便打兩把。當年這裡我熟！', 'happy'],
      ['jing', '你上次也這樣說，然後開進魚市場。'],
      ['laozhou', '……那是抄近路。', 'shock'],
    ),
    boss: T(
      ['narrator', '霧裡響了一聲氣笛。桌邊的人自動讓開一條路。'],
      ['captain', '聽說你在撿牌。撿到第三張，浪就大了。'],
      ['me', '你也在那一桌？'],
      ['captain', '我坐她左邊。她推籌碼的時候，手很穩。', 'think'],
      ['captain', '來，讓我看看你的手穩不穩。', 'happy'],
    ),
    after: T(
      ['captain', '哈！風往你那邊吹了。', 'happy'],
      ['narrator', '他摘下帽子，帽沿裡塞著一張方塊四，有海的味道。'],
      ['captain', '停電以後，我出海了。以為回來那桌還在。'],
      ['me', '桌子還在，只是人沒到齊。'],
      ['captain', '這話像樣。', 'think'],
      ['jing', '第四張在老戲院。他會讓你猜，別猜。看就好。'],
      ['captain', '哪天真要打完那一手，叫我。多遠我都掉頭。', 'happy'],
    ),
  },
  theater: {
    before: T(
      ['narrator', '第四夜。售票口沒人，卻放著一張寫好你座位的票。'],
      ['magician', '歡迎。你遲到了三分鐘，和我寫的一樣。', 'happy'],
      ['kiki', '他也叫我來耶，我好緊張，指甲都沒塗。', 'shock'],
      ['prof', '票根是空白的，他等你坐下才寫。基本手法。', 'think'],
      ['magician', '教授，您每次都坐第一排，每次都拆我的台。'],
      ['landlady', '快開始。我鍋子還在爐上。', 'angry'],
    ),
    boss: T(
      ['narrator', '燈全暗，只剩舞台中央一張小桌、兩張椅子。'],
      ['magician', '你想要那張黑桃Q。可是，它一直都在你身上。'],
      ['me', '（你摸摸口袋，只有三張牌。）'],
      ['magician', '還沒到時候。先回答我：你是看牌，還是看我？', 'think'],
      ['me', '看整手牌說的故事。'],
      ['magician', '啊。那今晚會很好看。', 'happy'],
    ),
    after: T(
      ['magician', '精彩。我準備了三個結局，你走了第四個。', 'shock'],
      ['narrator', '你再摸口袋。第四張牌，黑桃Q，已經在那裡了。'],
      ['me', '最後一張呢？河牌在誰手上？'],
      ['magician', '那晚燈暗了七秒。我什麼都看得到，除了她把牌堆頂那張帶走。', 'think'],
      ['magician', '她也沒翻開。七年，一次都沒有。'],
      ['kiki', '好想知道喔！換作我，當天晚上就偷看了。', 'shock'],
      ['magician', '抬頭吧。城裡最高的那扇窗，每晚都亮著。', 'happy'],
    ),
  },
  cloud: {
    before: T(
      ['narrator', '第五夜。電梯往上走了很久，久到你把四張牌又數了一遍。'],
      ['captain', '別看腳下，看前面。跟出海一樣。'],
      ['magician', '今天我沒有寫劇本。真的。', 'think'],
      ['prof', '你的對手都很強。你也是，數據這麼說。', 'happy'],
      ['jing', '別緊張。緊張也行，手不要抖。'],
      ['narrator', '窗邊有個人背對著你們。她面前的茶，還在冒煙。'],
    ),
    boss: T(
      ['queen', '你坐過那張紅椅子。'],
      ['me', '妳怎麼知道？'],
      ['queen', '坐過的人，會把椅子往左挪一點。它有一腳是短的。'],
      ['narrator', '她從這裡看得見整座城，桌子卻正對著那條小巷。'],
      ['queen', '四張牌，我看過了。第五張，憑本事來拿。', 'think'],
    ),
    after: T(
      ['queen', '……好久沒有人，讓我想這麼久。', 'shock'],
      ['narrator', '她把一張蓋著的牌推過來。背面的花色，和巷口那副一樣。'],
      ['me', '妳不想知道是什麼嗎？'],
      ['queen', '想。所以不敢翻。', 'think'],
      ['me', '那就別一個人翻。店還開著，椅子我來多搬一張。'],
      ['narrator', '她看了一眼窗外那盞很小的燈，拿起外套。'],
      ['queen', '走吧。茶，他們那裡的比較好喝。', 'happy'],
    ),
  },
  epilogue: T(
    ['narrator', '第六夜，又下雨。快炒店最裡面那桌，椅子不夠坐。'],
    ['ade', '菜先別上！讓他們把七年前那手打完！', 'happy'],
    ['narrator', '紅心九、梅花J、方塊四、黑桃Q。你把最後一張放上去，讓她翻。'],
    ['narrator', '紅心二。整副牌裡最不起眼的一張。'],
    ['laozhou', '所以誰贏？當年我聽順子，差一張！', 'shock'],
    ['landlady', '你當年坐隔壁桌吃炒麵。', 'angry'],
    ['captain', '老實說，我忘了自己拿什麼牌。', 'happy'],
    ['akai', '我也忘了……', 'shock'],
    ['queen', '我記得。我那手，什麼都沒有。是詐唬。'],
    ['queen', '停電救了我。我就一直不敢回來，問你們跟不跟。', 'think'],
    ['magician', '七年的詐唬。我得把帽子送給妳。', 'shock'],
    ['narrator', '全桌笑到隔壁探頭。阿德撕下牆上的紙條，「未完」兩個字劃掉了。'],
    ['narrator', '門口有人收傘，探頭進來，一臉想躲雨又不好意思的樣子。'],
    ['me', '坐啊，這張椅子空著。先看牌，不用急。', 'happy'],
  ),
};

export const TITLES = ['躲雨的人', '紅椅子新客', '會看牌的人', '懂得丟牌', '巷口熟面孔', '茶水自理', '看位置的人', '算得出底池', '頂樓常客', '收得了手',
  '賠率小老師', '不怕起霧', '讀得懂沉默', '港邊夜班', '薄利多銷', '說得通故事', '第一排觀眾', '拆台專家', '不看結果的人', '冷靜的手',
  '街街有理', '看穿煙霧', '搭電梯的人', '窗邊的對手', '長期主義者', '改得掉習慣', '難以捉摸', '整桌的節拍', '留燈的人', '河牌夜主人'].map((name, i) => ({ level: i + 1, name }));

/* 成就計數（整合組請用 bump 累加、peak 取最大值，寫進 p.stats）
   hands 打完手數｜goodDecisions 評為 good 的決定｜goodFolds 評為 good 的棄牌｜oddsCalls 翻牌後評為 good 的跟注｜valueBets 河牌評為 good 的下注或加注
   lateOpens 在 CO／BTN 評為 good 的翻牌前加注｜goodLosses 該手輸籌碼且全部決定都是 good/ok｜fold72 翻牌前棄掉 72 不同花｜acesLost 拿 AA 輸掉且全部決定都是 good/ok
   matches 打完場次｜cleanMatches 一場 20 手內沒有 bad｜highScoreMatches 場次決策分 90 以上｜comebacks 場次中籌碼曾低於 50BB、最後仍打完 20 手
   bossRetryWins 輸過同一魔王後贏回來｜drillPreflop／drillSpot／drillOdds 各類特訓答對題數｜leakDrills 從弱點報告進入的特訓答對題數
   reviews 打開過檢討的手數（同一手只算一次）｜replays 重打次數｜compares 比較打法次數｜glossary 看過的不同術語數｜tutorial 完成教學｜epilogue 看過結局
   peak：combo 手感連擊（game.js 已有）｜drillCombo 特訓連對｜starsTotal 五場景星數合計｜bosses 擊敗的不同魔王數｜level 等級 */
const A = (id, name, desc, stat, goal = 1, hidden = false) => ({ id, name, desc, stat, goal, ...(hidden && { hidden }) });
export const ACHIEVEMENTS = [
  A('tutorial', '先看牌，不用急', '完成新手教學。', 'tutorial'),
  A('hands1', '坐一下就好', '打完第一手牌。', 'hands'),
  A('hands100', '椅子坐熱了', '打完 100 手。', 'hands', 100),
  A('good50', '想清楚再出手', '做出 50 個好決定。', 'goodDecisions', 50),
  A('good1000', '千思百慮', '做出 1000 個好決定。', 'goodDecisions', 1000),
  A('combo10', '手感來了', '連續 10 個決定沒有失誤。', 'combo', 10),
  A('combo25', '順風順水', '連續 25 個決定沒有失誤。', 'combo', 25),
  A('combo50', '今晚很清醒', '連續 50 個決定沒有失誤。', 'combo', 50),
  A('folds50', '放下筷子', '正確棄牌 50 次。', 'goodFolds', 50),
  A('odds30', '這筆帳划算', '翻牌後正確跟注 30 次。', 'oddsCalls', 30),
  A('value30', '好牌要收錢', '在河牌正確下注 30 次。', 'valueBets', 30),
  A('late30', '坐對位子', '在 CO 或莊家位正確加注進池 30 次。', 'lateOpens', 30),
  A('goodloss10', '輸得漂亮', '有 10 手牌輸了籌碼，但每一步都打對。', 'goodLosses', 10),
  A('match1', '第一場雨', '打完一場 20 手。', 'matches'),
  A('clean1', '乾淨俐落', '整場沒有出現嚴重失誤。', 'cleanMatches'),
  A('score90', '教授點頭', '一場的決策分達到 90。', 'highScoreMatches'),
  A('comeback', '留得青山在', '籌碼掉到一半以下，仍穩穩打完整場。', 'comebacks'),
  A('stars5', '五顆小燈', '累積 5 顆星。', 'starsTotal', 5),
  A('stars15', '整條巷子都亮了', '五個場景全部三星。', 'starsTotal', 15),
  A('boss1', '第一張牌', '單挑贏過一位魔王。', 'bosses'),
  A('boss5', '五張到齊', '單挑贏過全部五位魔王。', 'bosses', 5),
  A('retry', '再來一局', '輸給魔王之後，回來贏他一次。', 'bossRetryWins'),
  A('review10', '回頭看看', '看過 10 手牌的檢討。', 'reviews', 10),
  A('review100', '訂正簿', '看過 100 手牌的檢討。', 'reviews', 100),
  A('replay10', '如果再來一次', '重打 10 手牌。', 'replays', 10),
  A('compare10', '貨比三家', '比較打法 10 次。', 'compares', 10),
  A('preflop50', '挑菜功夫', '起手牌特訓答對 50 題。', 'drillPreflop', 50),
  A('spot50', '見招拆招', '情境特訓答對 50 題。', 'drillSpot', 50),
  A('oddsdrill50', '心算不求人', '賠率特訓答對 50 題。', 'drillOdds', 50),
  A('drillcombo15', '一題接一題', '特訓連續答對 15 題。', 'drillCombo', 15),
  A('leak20', '補破網', '針對自己的弱點答對 20 題。', 'leakDrills', 20),
  A('glossary20', '查字典不丟臉', '看過 20 個術語。', 'glossary', 20),
  A('level30', '河牌夜主人', '升到 30 級。', 'level', 30),
  A('fold72', '七二快跑', '翻牌前丟掉最有名的爛牌：7 和 2 不同花。', 'fold72', 1, true),
  A('aceslost', '這就是變異數', '拿一對 A 每步都打對，還是輸了。沒事的。', 'acesLost', 1, true),
  A('epilogue', '七年的詐唬', '看完那手沒打完的牌。', 'epilogue', 1, true),
];
