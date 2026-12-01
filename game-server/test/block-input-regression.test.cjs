'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {Rooms}=require('../rooms.cjs'),E=require('../../frontend/block-online-engine.js');
for(const mode of ['score','battle','team'])test(mode+': burst inputs execute before acknowledgement and do not roll back',()=>{
 let now=100000;const rooms=new Rooms({now:()=>now}),a={send(){}},b={send(){}};const r=rooms.create(a,'A',mode);rooms.join(b,r.code,'B');rooms.ready(a,true);rooms.ready(b,true);rooms.start(a);now+=3000;rooms.tick();
 const predicted=E.restore(E.snapshot(a.player.game));const actions=['left','down','rotate','down','right','ccw','down'];let seq=0;
 for(const action of actions){E.apply(predicted,action);rooms.input(a,{round:r.round,seq:++seq,action});assert.equal(a.player.ack,seq);assert.deepEqual(E.snapshot(a.player.game),E.snapshot(predicted));}
 assert.equal(a.player.game.piece.y,4);
 const before=E.snapshot(a.player.game);rooms.input(a,{round:r.round,seq,action:'down'});rooms.input(a,{round:r.round-1,seq:seq+1,action:'down'});assert.deepEqual(E.snapshot(a.player.game),before);
});
test('delayed snapshot plus remaining input reconstructs latest predicted position',()=>{
 let now=100000;const rooms=new Rooms({now:()=>now}),a={send(){}},b={send(){}};const r=rooms.create(a,'A');rooms.join(b,r.code,'B');rooms.ready(a,true);rooms.ready(b,true);rooms.start(a);now+=3000;rooms.tick();
 const predicted=E.restore(E.snapshot(a.player.game));const inputs=['down','left','down','rotate'].map((action,i)=>({round:r.round,seq:i+1,action}));for(const m of inputs)E.apply(predicted,m.action);
 for(const m of inputs.slice(0,2))rooms.input(a,m);const snapshot=rooms.view(a);const restored=E.restore(snapshot.own);for(const m of inputs.filter(m=>m.seq>snapshot.ack))E.apply(restored,m.action);assert.deepEqual(E.snapshot(restored),E.snapshot(predicted));
});
