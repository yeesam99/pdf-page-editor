'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),C=require('../../frontend/roach-core.js');
const people=n=>Array.from({length:n},(_,i)=>({id:'p'+i,name:'P'+i}));
const seeded=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const game=(n=4)=>C.create(people(n),seeded(42));
const doAct=(g,m)=>C.act(g,g.turn,{...m,revision:g.revision});
const offer=(g,to='p1',truth=true)=>{const c=g.players.find(p=>p.id===g.turn).hand[0];doAct(g,{type:'offer',card:c.id,target:to,claim:truth?c.type:(c.type+1)%8});return c;};
test('2–6 seat deal, 64 unique cards, duel removes ten and uses five-of-kind',()=>{
 for(let n=2;n<=6;n++){const g=game(n),all=g.players.flatMap(p=>p.hand).concat(g.removed);assert.equal(all.length,64);assert.equal(new Set(all.map(c=>c.id)).size,64);assert.equal(g.limit,n===2?5:4);assert.equal(g.removed.length,n===2?10:0);const sizes=g.players.map(p=>p.hand.length);assert.ok(Math.max(...sizes)-Math.min(...sizes)<=1);}
 assert.throws(()=>game(7));assert.throws(()=>game(1));
});
test('four truth/answer combinations assign penalty to last sender or receiver',()=>{
 for(const truth of [true,false])for(const believe of [true,false]){const g=game(),c=offer(g,'p1',truth);doAct(g,{type:'answer',believe});const owner=truth===believe?'p0':'p1';assert.equal(g.turn,owner);assert.equal(g.players.find(p=>p.id===owner).pile[c.type],1);assert.equal(g.stage,'reveal');assert.throws(()=>offer(g));C.advance(g);assert.equal(g.stage,'offer');}
});
test('peek commits to passing; seen senders cannot be targeted; last receiver must judge',()=>{
 const g=game(3);offer(g);doAct(g,{type:'peek'});assert.equal(g.stage,'pass');assert.throws(()=>doAct(g,{type:'answer',believe:true}));assert.throws(()=>doAct(g,{type:'pass',target:'p0',claim:0}));doAct(g,{type:'pass',target:'p2',claim:2});assert.equal(g.turn,'p2');assert.throws(()=>doAct(g,{type:'peek'}));doAct(g,{type:'answer',believe:g.active.card.type===2});assert.equal(g.turn,'p1');
 const duel=game(2);offer(duel);assert.throws(()=>doAct(duel,{type:'peek'}));
});
test('private view hides opponent hands, removed cards and actual travelling card until peek/reveal',()=>{
 const g=game(),c=offer(g);for(const id of ['p1','p2','p3']){const v=C.view(g,id);assert.equal(v.active.knownType,null);assert.equal(v.active.card,undefined);assert.equal(v.removed,undefined);assert.ok(v.players.every(p=>p.hand===undefined));assert.equal(v.hand.length,g.players.find(p=>p.id===id).hand.length);}
 assert.equal(C.view(g,'p0').active.knownType,c.type);doAct(g,{type:'peek'});assert.equal(C.view(g,'p1').active.knownType,c.type);assert.equal(C.view(g,'p2').active.knownType,null);assert.equal(C.view(g,'p2').event.actual,undefined);doAct(g,{type:'pass',target:'p2',claim:0});assert.equal(C.view(g,'p2').active.knownType,null);doAct(g,{type:'answer',believe:true});assert.equal(C.view(g,'p3').lastReveal.actual,c.type);
});
test('four/five-of-kind loss, empty hand loses only when required to lead',()=>{
 for(const n of [2,4]){const g=game(n),c=g.players[0].hand[0];g.players[1].pile[c.type]=g.limit-1;offer(g);doAct(g,{type:'answer',believe:false});assert.equal(g.done,true);assert.equal(g.loser,'p1');}
 const g=game();g.players[0].hand=g.players[0].hand.slice(0,1);offer(g);assert.equal(g.done,false);doAct(g,{type:'answer',believe:false});assert.equal(g.done,false);C.advance(g);offer(g,'p0');doAct(g,{type:'answer',believe:false});assert.equal(g.loser,'p0');
});
test('out-of-turn, forged cards, stale revisions, invalid targets or claims never mutate state',()=>{
 const g=game(),before=JSON.stringify(g),valid={type:'offer',card:g.players[0].hand[0].id,target:'p1',claim:0,revision:0};
 for(const m of [{...valid,revision:-1},{...valid,card:999},{...valid,target:'p0'},{...valid,target:'missing'},{...valid,claim:8},{...valid,claim:'1'}]){assert.throws(()=>C.act(g,'p0',m));assert.equal(JSON.stringify(g),before);}
 assert.throws(()=>C.act(g,'p1',valid));assert.equal(JSON.stringify(g),before);C.act(g,'p0',valid);const after=JSON.stringify(g);assert.throws(()=>C.act(g,'p0',valid));assert.equal(JSON.stringify(g),after);
});
test('250 seeded games finish with conserved cards; AI decisions depend only on private view',()=>{
 for(let seed=1;seed<=250;seed++){const r=seeded(seed),g=C.create(people(2+seed%5),r);let turns=0;while(!g.done&&turns++<3000){C.auto(g,r);const count=g.players.reduce((n,p)=>n+p.hand.length+p.pile.reduce((a,b)=>a+b,0),0)+g.removed.length+(g.active?1:0);assert.equal(count,64);assert.ok(g.players.every(p=>p.pile.every(n=>n>=0)));}assert.ok(g.done);assert.ok(g.players.some(p=>p.id===g.loser));}
 const g=game();offer(g);const first=C.decision(C.view(g,g.turn),seeded(8));g.active.card.type=(g.active.card.type+1)%8;assert.deepEqual(C.decision(C.view(g,g.turn),seeded(8)),first);
});
