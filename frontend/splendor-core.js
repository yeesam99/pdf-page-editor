/* Original rules engine. Card numeric facts transcribed from the base game; see docs/splendor.md. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.SplendorCore=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const COLORS=[{name:'다이아',symbol:'◆',color:'#dce4ec',ink:'#405062'},{name:'사파이어',symbol:'●',color:'#88b6ef',ink:'#214a7c'},{name:'에메랄드',symbol:'⬟',color:'#8bcdb0',ink:'#245c47'},{name:'루비',symbol:'♥',color:'#ed9b9e',ink:'#813d48'},{name:'오닉스',symbol:'■',color:'#8c88a3',ink:'#fff'},{name:'황금',symbol:'★',color:'#edca78',ink:'#745021'}];
const DATA=[[1,4,0,1,1,1,1,0],[1,4,0,1,2,1,1,0],[1,4,0,2,2,0,1,0],[1,4,0,0,0,1,3,1],[1,4,0,0,0,2,1,0],[1,4,0,2,0,2,0,0],[1,4,0,0,0,3,0,0],[1,4,1,0,4,0,0,0],[1,1,0,1,0,1,1,1],[1,1,0,1,0,1,2,1],[1,1,0,1,0,2,2,0],[1,1,0,0,1,3,1,0],[1,1,0,1,0,0,0,2],[1,1,0,0,0,2,0,2],[1,1,0,0,0,0,0,3],[1,1,1,0,0,0,4,0],[1,0,0,0,1,1,1,1],[1,0,0,0,1,2,1,1],[1,0,0,0,2,2,0,1],[1,0,0,3,1,0,0,1],[1,0,0,0,0,0,2,1],[1,0,0,0,2,0,0,2],[1,0,0,0,3,0,0,0],[1,0,1,0,0,4,0,0],[1,2,0,1,1,0,1,1],[1,2,0,1,1,0,1,2],[1,2,0,0,1,0,2,2],[1,2,0,1,3,1,0,0],[1,2,0,2,1,0,0,0],[1,2,0,0,2,0,2,0],[1,2,0,0,0,0,3,0],[1,2,1,0,0,0,0,4],[1,3,0,1,1,1,0,1],[1,3,0,2,1,1,0,1],[1,3,0,2,0,1,0,2],[1,3,0,1,0,0,1,3],[1,3,0,0,2,1,0,0],[1,3,0,2,0,0,2,0],[1,3,0,3,0,0,0,0],[1,3,1,4,0,0,0,0],[2,4,1,3,2,2,0,0],[2,4,1,3,0,3,0,2],[2,4,2,0,1,4,2,0],[2,4,2,0,0,5,3,0],[2,4,2,5,0,0,0,0],[2,4,3,0,0,0,0,6],[2,1,1,0,2,2,3,0],[2,1,1,0,2,3,0,3],[2,1,2,5,3,0,0,0],[2,1,2,2,0,0,1,4],[2,1,2,0,5,0,0,0],[2,1,3,0,6,0,0,0],[2,0,1,0,0,3,2,2],[2,0,1,2,3,0,3,0],[2,0,2,0,0,1,4,2],[2,0,2,0,0,0,5,3],[2,0,2,0,0,0,5,0],[2,0,3,6,0,0,0,0],[2,2,1,3,0,2,3,0],[2,2,1,2,3,0,0,2],[2,2,2,4,2,0,0,1],[2,2,2,0,5,3,0,0],[2,2,2,0,0,5,0,0],[2,2,3,0,0,6,0,0],[2,3,1,2,0,0,2,3],[2,3,1,0,3,0,2,3],[2,3,2,1,4,2,0,0],[2,3,2,3,0,0,0,5],[2,3,2,0,0,0,0,5],[2,3,3,0,0,0,6,0],[3,4,3,3,3,5,3,0],[3,4,4,0,0,0,7,0],[3,4,4,0,0,3,6,3],[3,4,5,0,0,0,7,3],[3,1,3,3,0,3,3,5],[3,1,4,7,0,0,0,0],[3,1,4,6,3,0,0,3],[3,1,5,7,3,0,0,0],[3,0,3,0,3,3,5,3],[3,0,4,0,0,0,0,7],[3,0,4,3,0,0,3,6],[3,0,5,3,0,0,0,7],[3,2,3,5,3,0,3,3],[3,2,4,0,7,0,0,0],[3,2,4,3,6,3,0,0],[3,2,5,0,7,3,0,0],[3,3,3,3,5,3,0,3],[3,3,4,0,0,7,0,0],[3,3,4,0,3,6,3,0],[3,3,5,0,0,7,3,0]];
const CARDS=DATA.map((r,id)=>({id,tier:r[0],color:r[1],points:r[2],cost:r.slice(3)}));
const NOBLES=Array.from({length:10},(_,id)=>{const cost=Array(5).fill(0),k=id%5;cost[k]=id<5?4:3;cost[(k+1)%5]=id<5?4:3;if(id>=5)cost[(k+2)%5]=3;return{id,points:3,cost};});
const sum=a=>a.reduce((s,n)=>s+n,0),clone=o=>JSON.parse(JSON.stringify(o));
function shuffled(a,rng){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function bonuses(p){const b=Array(5).fill(0);for(const id of p.cards)b[CARDS[id].color]++;return b;}
function score(p){return p.cards.reduce((s,id)=>s+CARDS[id].points,0)+p.nobles.length*3;}
function create(players,rng=Math.random){
 if(!Array.isArray(players)||players.length<2||players.length>4||new Set(players.map(p=>p.id)).size!==players.length)throw Error('2~4명이 필요해요.');
 const decks=[1,2,3].map(t=>shuffled(CARDS.filter(c=>c.tier===t).map(c=>c.id),rng)),market=decks.map(d=>d.splice(0,4));
 return{players:players.map(p=>({id:p.id,name:p.name,tokens:Array(6).fill(0),cards:[],reserved:[],nobles:[]})),bank:[...Array(5).fill(players.length===2?4:players.length===3?5:7),5],decks,market,nobles:shuffled(NOBLES.map(n=>n.id),rng).slice(0,players.length+1),turn:0,round:1,revision:0,step:'action',finalRound:false,done:false,winners:[],log:['보석 시장이 열렸어요. 첫 번째 상인부터 시작합니다.'],passes:0};
}
function cost(p,id){const b=bonuses(p);return CARDS[id].cost.map((n,i)=>Math.max(0,n-b[i]));}
function payment(p,id){const need=cost(p,id),pay=need.map((n,i)=>Math.min(n,p.tokens[i]));pay.push(sum(need)-sum(pay));return pay[5]<=p.tokens[5]?pay:null;}
function eligible(g,p){const b=bonuses(p);return g.nobles.filter(id=>NOBLES[id].cost.every((n,i)=>b[i]>=n));}
function location(g,p,id,own=true){for(let t=0;t<3;t++){const slot=g.market[t].indexOf(id);if(slot>=0)return{tier:t,slot};}if(own){const slot=p.reserved.findIndex(c=>c.id===id);if(slot>=0)return{reserved:true,slot};}return null;}
function removeCard(g,p,loc){if(loc.reserved)return p.reserved.splice(loc.slot,1)[0].id;const id=g.market[loc.tier][loc.slot],next=g.decks[loc.tier].shift();if(next===undefined)g.market[loc.tier].splice(loc.slot,1);else g.market[loc.tier][loc.slot]=next;return id;}
function takes(g){const available=g.bank.slice(0,5).map((n,i)=>n>0?i:-1).filter(i=>i>=0),moves=[];const need=Math.min(3,available.length);function choose(start,a){if(a.length===need){if(need){const tokens=Array(6).fill(0);a.forEach(i=>tokens[i]++);moves.push({type:'take',tokens});}return;}for(let j=start;j<available.length;j++)choose(j+1,[...a,available[j]]);}choose(0,[]);g.bank.slice(0,5).forEach((n,i)=>{if(n>=4){const tokens=Array(6).fill(0);tokens[i]=2;moves.push({type:'take',tokens});}});return moves;}
function actions(g,p){if(g.done||g.step!=='action')return[];const ids=[...g.market.flat(),...p.reserved.map(c=>c.id)];const moves=ids.filter(id=>payment(p,id)).map(id=>({type:'buy',id}));moves.push(...takes(g));if(p.reserved.length<3){for(const id of g.market.flat())moves.push({type:'reserve',id});g.decks.forEach((d,t)=>{if(d.length)moves.push({type:'reserve',tier:t+1});});}return moves;}
function log(g,text){g.log.push(text);g.log=g.log.slice(-18);}
function finish(g){g.done=true;g.step='finished';const high=Math.max(...g.players.map(score)),best=g.players.filter(p=>score(p)===high),few=Math.min(...best.map(p=>p.cards.length));g.winners=best.filter(p=>p.cards.length===few).map(p=>p.id);log(g,'최종 우승: '+g.players.filter(p=>g.winners.includes(p.id)).map(p=>p.name).join(', '));}
function endTurn(g){const p=g.players[g.turn];if(score(p)>=15&&!g.finalRound){g.finalRound=true;log(g,'15점 달성! 모두 같은 횟수로 진행한 뒤 종료해요.');}g.turn=(g.turn+1)%g.players.length;g.step='action';if(g.turn===0){if(g.finalRound||g.passes>=g.players.length){finish(g);return;}g.round++;}}
function afterAction(g){const p=g.players[g.turn];if(sum(p.tokens)>10){g.step='discard';return;}const ids=eligible(g,p);if(ids.length>1){g.step='noble';return;}if(ids.length===1){p.nobles.push(ids[0]);g.nobles.splice(g.nobles.indexOf(ids[0]),1);log(g,p.name+'님에게 귀족이 방문했어요. +3점');}endTurn(g);}
function amounts(a){return Array.isArray(a)&&a.length===6&&a.every(n=>Number.isInteger(n)&&n>=0&&n<=40);}
function act(g,id,m){
 if(g.done)throw Error('이미 끝난 경기예요.');if(g.players[g.turn].id!==id)throw Error('내 차례를 기다려주세요.');if(m.revision!==g.revision)throw Error('화면이 갱신됐어요. 다시 선택해주세요.');
 const p=g.players[g.turn];
 if(g.step==='discard'){
  if(m.type!=='discard'||!amounts(m.tokens)||sum(m.tokens)!==sum(p.tokens)-10||m.tokens.some((n,i)=>n>p.tokens[i]))throw Error('10개가 남도록 돌려줄 보석을 선택해주세요.');
  m.tokens.forEach((n,i)=>{p.tokens[i]-=n;g.bank[i]+=n;});log(g,p.name+'님이 초과 보석을 반환했어요.');afterAction(g);
 }else if(g.step==='noble'){
  if(m.type!=='noble'||!eligible(g,p).includes(m.id))throw Error('방문 가능한 귀족 한 명을 선택해주세요.');p.nobles.push(m.id);g.nobles.splice(g.nobles.indexOf(m.id),1);log(g,p.name+'님에게 귀족이 방문했어요. +3점');endTurn(g);
 }else{
  if(m.type==='take'){
   if(!amounts(m.tokens)||!takes(g).some(a=>a.tokens.every((n,i)=>n===m.tokens[i])))throw Error('서로 다른 보석 3개 또는 4개 이상 쌓인 보석에서 같은 색 2개를 선택해주세요.');
   m.tokens.forEach((n,i)=>{p.tokens[i]+=n;g.bank[i]-=n;});log(g,p.name+'님이 '+m.tokens.map((n,i)=>n?COLORS[i].name+' '+n:'').filter(Boolean).join(' · ')+' 획득');
  }else if(m.type==='buy'){
   if(!Number.isInteger(m.id)||!CARDS[m.id])throw Error('카드를 다시 선택해주세요.');const loc=location(g,p,m.id);if(!loc)throw Error('구매할 수 없는 카드예요.');const pay=m.payment===undefined?payment(p,m.id):m.payment,need=cost(p,m.id);
   if(!amounts(pay)||pay.some((n,i)=>n>p.tokens[i])||pay.slice(0,5).some((n,i)=>n>need[i])||pay[5]!==sum(need)-sum(pay.slice(0,5)))throw Error('보석이 부족하거나 결제 수량이 맞지 않아요.');
   pay.forEach((n,i)=>{p.tokens[i]-=n;g.bank[i]+=n;});p.cards.push(removeCard(g,p,loc));log(g,p.name+'님이 '+COLORS[CARDS[m.id].color].name+' 할인 카드 구매'+(CARDS[m.id].points?' · +'+CARDS[m.id].points+'점':''));
  }else if(m.type==='reserve'){
   if(p.reserved.length>=3)throw Error('예약은 최대 3장이에요.');let cardId,secret=false;
   if(m.id!==undefined){if(!Number.isInteger(m.id))throw Error('카드를 다시 선택해주세요.');const loc=location(g,p,m.id,false);if(!loc)throw Error('시장의 카드만 예약할 수 있어요.');cardId=removeCard(g,p,loc);}
   else{if(!Number.isInteger(m.tier)||m.tier<1||m.tier>3||!g.decks[m.tier-1].length)throw Error('카드 더미가 비었어요.');cardId=g.decks[m.tier-1].shift();secret=true;}
   p.reserved.push({id:cardId,secret});if(g.bank[5]){p.tokens[5]++;g.bank[5]--;}log(g,p.name+'님이 '+CARDS[cardId].tier+'단계 카드를 '+(secret?'비공개로 ':'')+'예약했어요.');
  }else if(m.type==='pass'){if(actions(g,p).length)throw Error('가능한 행동이 있어요.');log(g,p.name+'님은 가능한 행동이 없어 차례를 넘겼어요.');}
  else throw Error('지원하지 않는 행동이에요.');
  g.passes=m.type==='pass'?g.passes+1:0;afterAction(g);
 }
 g.revision++;return g;
}
function view(g,you){if(!g)return null;return{bank:g.bank.slice(),market:clone(g.market),deckCounts:g.decks.map(d=>d.length),nobles:g.nobles.slice(),turn:g.players[g.turn].id,round:g.round,revision:g.revision,step:g.step,finalRound:g.finalRound,done:g.done,winners:g.winners.slice(),log:g.log.slice(),players:g.players.map(p=>({id:p.id,name:p.name,tokens:p.tokens.slice(),cards:p.cards.slice(),bonuses:bonuses(p),score:score(p),nobles:p.nobles.slice(),reserved:p.reserved.map(c=>p.id===you||!c.secret||g.done?{...c,tier:CARDS[c.id].tier}:{secret:true,tier:CARDS[c.id].tier})})),eligible:g.players[g.turn].id===you?eligible(g,g.players[g.turn]):[]};}
function ai(g,id,level='normal',rng=Math.random){
 const p=g.players.find(p=>p.id===id),b=bonuses(p);
 if(g.step==='noble')return{type:'noble',id:eligible(g,p)[0],revision:g.revision};
 const cards=[...g.market.flat(),...p.reserved.map(c=>c.id)].map(id=>CARDS[id]);
 function distance(c,tokens=p.tokens){return Math.max(0,sum(c.cost.map((n,i)=>Math.max(0,n-b[i]-tokens[i])))-tokens[5]);}
 function value(c){const next=b.slice();next[c.color]++;const noble=g.nobles.reduce((v,id)=>{const n=NOBLES[id];const before=sum(n.cost.map((n,i)=>Math.max(0,n-b[i]))),after=sum(n.cost.map((n,i)=>Math.max(0,n-next[i])));return v+(before-after)/(after+1);},0);return c.points*(score(p)>8?3.5:2.5)+2/(1+b[c.color]*.4)+noble*3;}
 const targets=cards.map(c=>({c,d:distance(c),v:value(c)})).sort((a,b)=>b.v/(b.d+1.5)-a.v/(a.d+1.5));
 if(g.step==='discard'){
  const give=Array(6).fill(0),keep=p.tokens.slice(),target=targets[0]?.c;
  while(sum(keep)>10){let index=-1,least=Infinity;for(let i=0;i<6;i++)if(keep[i]){const usefulness=i===5?100:target?Math.max(0,target.cost[i]-b[i])-keep[i]:-keep[i];if(usefulness<least){least=usefulness;index=i;}}keep[index]--;give[index]++;}return{type:'discard',tokens:give,revision:g.revision};
 }
 const moves=actions(g,p);if(!moves.length)return{type:'pass',revision:g.revision};
 const rated=moves.map(m=>{let v=0;
  if(m.type==='buy'){v=value(CARDS[m.id])+3;if(score(p)+CARDS[m.id].points>=15)v+=100;}
  if(m.type==='take'){const tokens=p.tokens.map((n,i)=>n+m.tokens[i]);v=Math.max(...targets.map(t=>(t.d-distance(t.c,tokens))*t.v/(t.d+1.5)),0)+.2*sum(m.tokens)-Math.max(0,sum(tokens)-10)*1.2;}
  if(m.type==='reserve'&&m.id!==undefined){const t=targets.find(t=>t.c.id===m.id);v=(g.bank[5]?1:0)+(t?.v||0)/((t?.d||0)+3)*.5-p.reserved.length;if(g.bank[5]&&t?.d===1&&p.tokens[5]===0)v+=2;}
  return{m,v:v+(level==='easy'?rng()*5:rng()*.12)};
 }).sort((a,b)=>b.v-a.v);
 return{...rated[0].m,revision:g.revision};
}
return{COLORS,CARDS,NOBLES,create,bonuses,score,cost,payment,eligible,takes,actions,act,view,ai,sum};
});
