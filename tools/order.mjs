// 產生 169 種起手牌強弱順序（對隨機牌與對前 20% 牌的勝率，加上可玩性）
import { evaluate, RANKS } from '../js/cards.js';
import { writeFileSync } from 'fs';
const H=[];for(let a=12;a>=0;a--)for(let b=a;b>=0;b--){if(a===b)H.push({k:RANKS[a]+RANKS[a],a,b,w:6});else{H.push({k:RANKS[a]+RANKS[b]+'s',a,b,s:1,w:4});H.push({k:RANKS[a]+RANKS[b]+'o',a,b,w:12});}}
const mk=h=>h.a===h.b?[h.a*4,h.b*4+1]:h.s?[h.a*4,h.b*4]:[h.a*4,h.b*4+1];
function combos(h){const o=[];for(let x=0;x<4;x++)for(let y=0;y<4;y++){if(h.a===h.b&&x>=y)continue;if(h.a!==h.b&&(!!h.s)!==(x===y))continue;o.push([h.a*4+x,h.b*4+y]);}return o;}
function eq(h,pool,N){const me=mk(h);let w=0,n=0;const seven=new Array(7),o7=new Array(7);
 while(n<N){let v;if(pool){v=pool[Math.random()*pool.length|0];if(me.includes(v[0])||me.includes(v[1]))continue;}else{const x=Math.random()*52|0,y=Math.random()*52|0;if(x===y||me.includes(x)||me.includes(y))continue;v=[x,y];}
 const u=new Set([...me,...v]);const b=[];while(b.length<5){const c=Math.random()*52|0;if(!u.has(c)){u.add(c);b.push(c);}}
 const p=evaluate([...me,...b]),q=evaluate([...v,...b]);w+=p>q?1:p===q?.5:0;n++;}return w/N;}
for(const h of H)h.r=eq(h,null,30000);
H.sort((x,y)=>y.r-x.r);let c=0;const pool=[];for(const h of H){if(c>265)break;c+=h.w;pool.push(...combos(h));}
for(const h of H){h.t=eq(h,pool,30000);const gap=h.a-h.b;let play=0;if(h.a===h.b)play=.035;else{if(h.s)play+=.03;if(gap<=1)play+=.02;else if(gap===2)play+=.012;else if(gap===3)play+=.005;if(h.a===12&&h.s)play+=.012;if(!h.s&&h.b<6)play-=.03;}
 h.v=.4*h.r+.6*h.t+play;}
H.sort((x,y)=>y.v-x.v);
writeFileSync(new URL('../js/order.js',import.meta.url),'// 由 tools/order.mjs 產生：起手牌由強到弱\nexport const ORDER = `'+H.map(h=>h.k).join(' ')+'`.split(\' \');\n');
c=0;let line='';for(const h of H){c+=h.w;line+=h.k+'('+(c/13.26).toFixed(0)+') ';}console.log(line);
