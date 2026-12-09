'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const C = require('../../frontend/dalmuti-core.js');
const cards = (...ranks) => ranks.map((rank, i) => ({id: `c${i}`, rank}));
function room(n = 4) { return {phase: 'lobby', revision: 0, totalRounds: 3, players: Array.from({length:n}, (_,i) => ({id: String(i), name: 'P' + i, score: 0, ready: true}))}; }
function playRoom(hands) { const r = room(hands.length); Object.assign(r, {phase:'play', round:1, turn:'0', table:null, passes:[], finished:[], discard:[], log:[]}); r.players.forEach((p,i) => p.hand = hands[i].map((rank,j) => ({rank,id:`${i}-${j}`}))); return r; }
function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }

test('80 unique cards; ranked counts and initial distribution for 4–8 players', () => {
  const deck = C.deck(); assert.equal(deck.length, 80); assert.equal(new Set(deck.map(c=>c.id)).size,80);
  for(let rank=1;rank<=13;rank++) assert.equal(deck.filter(c=>c.rank===rank).length,rank===13?2:rank);
  for(let n=4;n<=8;n++) { const r=room(n); C.start(r,rng(n)); const counts=r.players.map(p=>p.hand.length); assert(Math.max(...counts)-Math.min(...counts)<=1); assert.equal(counts.reduce((a,b)=>a+b),80); assert.equal(r.round,1); assert(['play','revolution'].includes(r.phase)); }
  assert.throws(()=>C.start(room(3)),/4~8/); assert.throws(()=>C.start(room(9)),/4~8/);
});
test('same count, lower rank, wildcards, standalone jokers and forged selections',()=>{
  const hand=cards(8,8,6,6,13,13,1), ids=(...i)=>i.map(n=>hand[n].id), table={rank:8,count:3};
  assert.equal(C.combination(hand,ids(2,3,4),table).rank,6);
  assert.equal(C.combination(hand,ids(4,5),null).rank,13);
  assert.equal(C.combination(hand,ids(6,4,5),table).rank,1);
  assert.throws(()=>C.combination(hand,ids(2,3),table),/3장/);
  assert.throws(()=>C.combination(hand,ids(0,1,4),table),/작은 숫자/);
  assert.throws(()=>C.combination(hand,ids(0,2,4),null),/같은 숫자/);
  assert.throws(()=>C.combination(hand,['fake'],null),/내 손/);
  assert.throws(()=>C.combination(hand,ids(2,2),null),/중복/);
  for(const move of C.options(hand,table)) assert.doesNotThrow(()=>C.combination(hand,move.ids,table));
});
test('a passer can re-enter after a new play; all passes clear the table',()=>{
  const r=playRoom([[8,12],[6,11],[7,10],[9,12]]);
  C.play(r,'0',['0-0'],r.revision); C.pass(r,'1',r.revision); C.play(r,'2',['2-0'],r.revision); C.pass(r,'3',r.revision); C.pass(r,'0',r.revision);
  assert.equal(r.turn,'1'); C.play(r,'1',['1-0'],r.revision);
  for(const id of ['2','3','0']) C.pass(r,id,r.revision);
  assert.equal(r.table,null);assert.equal(r.turn,'1');assert.deepEqual(r.passes,[]);
  assert.throws(()=>C.pass(r,'1',r.revision),/새로/);
});
test('finishing does not erase the table; next remaining player leads after all pass',()=>{
  const r=playRoom([[1],[6,7],[8,9],[10,11]]);
  C.play(r,'0',['0-0'],r.revision); assert.deepEqual(r.finished,['0']);assert.equal(r.table.rank,1);
  for(const id of ['1','2','3']) C.pass(r,id,r.revision);
  assert.equal(r.turn,'1');assert.equal(r.table,null);
  assert.throws(()=>C.play(r,'0',[],r.revision),/차례/);
});
test('stale revision and out-of-turn actions do not mutate hands or turn',()=>{
  const r=playRoom([[9,12],[6,7],[8,9],[10,11]]),before=JSON.stringify(r);
  assert.throws(()=>C.play(r,'1',['1-0'],0),/차례/);assert.equal(JSON.stringify(r),before);
  assert.throws(()=>C.play(r,'0',['0-0'],-1),/바뀌/);assert.equal(JSON.stringify(r),before);
});
test('tax transfers original best cards simultaneously, with jokers ranked worst',()=>{
  const r=playRoom([[11,12,13],[10,12],[2,8],[1,3,13]]);Object.assign(r,{phase:'tax',taxChoices:{},round:2});
  const before=r.players.map(p=>p.hand.map(c=>c.id));
  C.tax(r,'0',['0-1','0-2'],r.revision);assert.deepEqual(r.players.map(p=>p.hand.map(c=>c.id)),before);
  assert.throws(()=>C.tax(r,'0',['0-0','0-1'],r.revision),/이미/);
  assert.throws(()=>C.tax(r,'2',['2-0'],r.revision),/자동/);
  C.tax(r,'1',['1-1'],r.revision);assert.equal(r.phase,'play');assert.equal(r.turn,'0');
  assert.deepEqual(r.players[0].hand.map(c=>c.rank),[1,3,11]);
  assert.deepEqual(r.players[3].hand.map(c=>c.rank),[12,13,13]);
  assert.deepEqual(r.players[1].hand.map(c=>c.rank),[2,10]);
  assert.deepEqual(r.players[2].hand.map(c=>c.rank),[8,12]);
  assert.deepEqual(r.players[0].taxReceipt.given.map(c=>c.rank),[12,13]);
});
test('revolution cancels tax; greater revolution reverses every seat, first hand included',()=>{
  for(const index of [0,1,3]) {const r=room();r.players.forEach(p=>p.hand=[]);Object.assign(r,{phase:'revolution',round:2,revolutionId:String(index)});C.revolution(r,String(index),true,0);assert.equal(r.phase,'play');assert.deepEqual(r.players.map(p=>p.id),index===3?['3','2','1','0']:['0','1','2','3']);assert.equal(r.turn,index===3?'3':'0');}
  const r=room();Object.assign(r,{phase:'revolution',round:1,revolutionId:'3'});C.revolution(r,'3',true,0);assert.equal(r.players[0].id,'3');
  const decline=room();Object.assign(decline,{phase:'revolution',round:2,revolutionId:'2'});assert.throws(()=>C.revolution(decline,'1',true,0),/광대/);C.revolution(decline,'2',false,0);assert.equal(decline.phase,'tax');
});
test('complete seeded matches preserve 80 cards, give ranks/scores and carry ranks into next deal',()=>{
  for(let n=4;n<=8;n++) for(let seed=1;seed<=6;seed++) {
    const r=room(n),random=rng(seed);C.start(r,random);let actions=0;
    while(r.phase!=='finished'&&actions++<2500) {
      const all=[...r.players.flatMap(p=>p.hand),...(r.discard||[]),...(r.table?.cards||[])];assert.equal(all.length,80);assert.equal(new Set(all.map(c=>c.id)).size,80);
      if(r.phase==='revolution') C.revolution(r,r.revolutionId,seed%2===0,r.revision);
      else if(r.phase==='tax') {const p=r.players.slice(0,2).find(p=>!r.taxChoices[p.id]);C.automatic(r,p.id);}
      else if(r.phase==='play') C.automatic(r,r.turn);
      else if(r.phase==='roundEnd') {const order=r.finished.slice();C.next(r,random);assert.deepEqual(r.players.map(p=>p.id),order);}
    }
    assert.equal(r.phase,'finished');assert.equal(r.finished.length,n);assert.equal(r.players.reduce((s,p)=>s+p.score,0),3*n*(n-1)/2);assert(actions<2500);
  }
});
