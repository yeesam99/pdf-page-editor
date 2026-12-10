/* Mongle Critter Bluff — deterministic rules, no DOM or networking. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.RoachCore=factory();})(typeof globalThis!=='undefined'?globalThis:this,()=>{
 'use strict';
 const TYPES=[{name:'바퀴벌레',icon:'🪳',color:'#c17c50'},{name:'쥐',icon:'🐀',color:'#a88bb9'},{name:'박쥐',icon:'🦇',color:'#7887c5'},{name:'파리',icon:'🪰',color:'#5baeb6'},{name:'전갈',icon:'🦂',color:'#ce8d39'},{name:'노린재',icon:'🪲',color:'#86a04d'},{name:'거미',icon:'🕷️',color:'#8e819b'},{name:'두꺼비',icon:'🐸',color:'#4c9d80'}];
 const COLORS=['#ef9c86','#85c9c0','#d5b6ec','#edcc83','#9bbae7','#b8d38d'];
 const pick=(n,r)=>Math.min(n-1,Math.floor(r()*n));
 function create(players,random=Math.random,starter=0){
  if(!Array.isArray(players)||players.length<2||players.length>6||new Set(players.map(p=>p.id)).size!==players.length)throw Error('2~6명이 필요합니다.');
  if(!Number.isInteger(starter)||starter<0||starter>=players.length)throw Error('선공이 올바르지 않습니다.');
  const deck=Array.from({length:64},(_,id)=>({id,type:Math.floor(id/8)}));
  for(let i=deck.length-1;i>0;i--){const j=pick(i+1,random);[deck[i],deck[j]]=[deck[j],deck[i]];}
  const removed=players.length===2?deck.splice(0,10):[];
  const members=players.map(p=>({id:p.id,name:p.name,hand:[],pile:Array(8).fill(0)}));deck.forEach((c,i)=>members[i%members.length].hand.push(c));
  return{players:members,removed,stage:'offer',turn:members[starter].id,active:null,revision:0,sequence:0,event:null,lastReveal:null,done:false,loser:null,limit:players.length===2?5:4};
 }
 function member(g,id){return g.players.find(p=>p.id===id);}
 function targets(g){return !g.active?[]:g.players.filter(p=>!g.active.seen.includes(p.id)&&p.id!==g.active.to).map(p=>p.id);}
 function event(g,kind,data){g.event={id:++g.sequence,kind,...data};}
 function validate(g,id,m){if(g.done)throw Error('경기가 끝났습니다.');if(id!==g.turn)throw Error('내 차례가 아닙니다.');if(m.revision!==g.revision)throw Error('카드 상태가 바뀌었습니다. 다시 선택해주세요.');}
 function declaration(g,id,m){if(!Number.isInteger(m.claim)||m.claim<0||m.claim>=8)throw Error('주장할 동물을 골라주세요.');if(!member(g,m.target)||m.target===id)throw Error('카드를 받을 상대를 골라주세요.');}
 function act(g,id,m){
  validate(g,id,m);
  if(m.type==='offer'){
   if(g.stage!=='offer')throw Error('지금은 새 카드를 낼 수 없습니다.');declaration(g,id,m);
   const p=member(g,id),i=p.hand.findIndex(c=>c.id===m.card);if(i<0)throw Error('내 손패에서 카드를 골라주세요.');
   const card=p.hand.splice(i,1)[0];g.active={card,from:id,to:m.target,claim:m.claim,seen:[id]};g.turn=m.target;g.stage='respond';event(g,'offer',{from:id,to:m.target,claim:m.claim});
  }else if(m.type==='peek'){
   if(g.stage!=='respond'||g.players.length===2||!targets(g).length)throw Error('더 넘길 상대가 없어 진위를 판단해야 합니다.');
   g.active.seen.push(id);g.stage='pass';event(g,'peek',{from:id});
  }else if(m.type==='pass'){
   if(g.stage!=='pass')throw Error('몰래 보고 넘기기를 먼저 선택해주세요.');declaration(g,id,m);
   if(!targets(g).includes(m.target))throw Error('이미 확인한 사람에게는 넘길 수 없습니다.');
   g.active.from=id;g.active.to=m.target;g.active.claim=m.claim;g.turn=m.target;g.stage='respond';event(g,'pass',{from:id,to:m.target,claim:m.claim});
  }else if(m.type==='answer'){
   if(g.stage!=='respond'||typeof m.believe!=='boolean')throw Error('지금은 진위를 판단할 수 없습니다.');
   const a=g.active,truth=a.card.type===a.claim,correct=m.believe===truth,owner=correct?a.from:id,p=member(g,owner);p.pile[a.card.type]++;
   g.lastReveal={from:a.from,to:id,owner,actual:a.card.type,claim:a.claim,believe:m.believe,correct};g.active=null;g.turn=owner;g.stage='reveal';event(g,'answer',g.lastReveal);
   if(p.pile.some(n=>n>=g.limit)||p.hand.length===0){g.done=true;g.loser=owner;}
  }else throw Error('지원하지 않는 동작입니다.');
  g.revision++;return g;
 }
 function advance(g){if(g.stage!=='reveal'||g.done)return false;g.stage='offer';g.revision++;return true;}
 function view(g,id){
  if(!g)return null;const p=member(g,id);if(!p)throw Error('참가자가 아닙니다.');const a=g.active;
  return{players:g.players.map(q=>({id:q.id,name:q.name,handCount:q.hand.length,pile:q.pile.slice()})),hand:p.hand.map(c=>({...c})),stage:g.stage,turn:g.turn,revision:g.revision,event:g.event?{...g.event}:null,lastReveal:g.lastReveal?{...g.lastReveal}:null,done:g.done,loser:g.loser,limit:g.limit,
   active:a?{from:a.from,to:a.to,claim:a.claim,seen:a.seen.slice(),knownType:a.seen.includes(id)?a.card.type:null}:null,
   targets:g.stage==='offer'?g.players.filter(q=>q.id!==id).map(q=>q.id):targets(g)};
 }
 // Decisions use the same private view as a human; hidden cards never inform the AI.
 function decision(v,random=Math.random){
  if(v.done||v.stage==='reveal')return null;const r=()=>random(),sample=a=>a[pick(a.length,r)];
  if(v.stage==='offer'||v.stage==='pass'){
   const card=v.stage==='offer'?sample(v.hand):null;const actual=card?card.type:v.active.knownType;
   const target=sample(v.targets),claim=r()<.5?actual:pick(8,r);
   return{type:v.stage==='offer'?'offer':'pass',card:card?.id,target,claim,revision:v.revision};
  }
  if(v.targets.length&&r()<.28)return{type:'peek',revision:v.revision};
  return{type:'answer',believe:r()<.5,revision:v.revision};
 }
 function auto(g,random=Math.random){if(g.stage==='reveal')return advance(g);return act(g,g.turn,decision(view(g,g.turn),random));}
 return{TYPES,COLORS,create,act,advance,view,decision,auto};
});
