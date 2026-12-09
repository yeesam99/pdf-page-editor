'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict'), {once} = require('node:events');
const {WebSocket} = require('ws'), {createServer} = require('../server.cjs');
const C = require('../../frontend/dalmuti-core.js');
async function setup(t) {
  const app = createServer(); await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
  const origin=`http://127.0.0.1:${app.server.address().port}`;t.after(()=>app.close());
  async function client() {
    const ws=new WebSocket(origin.replace('http:','ws:')+'/dalmuti-ws',{origin});const queue=[],waiters=[];
    ws.on('message',raw=>{const m=JSON.parse(raw),i=waiters.findIndex(w=>w.fn(m));if(i>=0){const w=waiters.splice(i,1)[0];clearTimeout(w.timer);w.resolve(m);}else{queue.push(m);if(queue.length>80)queue.shift();}});
    await once(ws,'open');
    return {ws,send:m=>ws.send(JSON.stringify({version:1,...m})),next:fn=>{
      const i=queue.findIndex(fn);if(i>=0)return Promise.resolve(queue.splice(i,1)[0]);
      return new Promise((resolve,reject)=>{const w={fn,resolve,timer:setTimeout(()=>reject(Error('Socket timeout')),3000)};waiters.push(w);});
    }};
  }
  return {app,origin,client};
}
test('public room discovery, eight seats, authority, private hands, stale messages and reconnect',async t=>{
  const {app,origin,client}=await setup(t),host=await client();host.send({type:'create',name:'방장'});
  const health=await(await fetch(origin+'/health')).json();assert.equal(health.dalmutiVersion,1);assert(health.games.includes('dalmuti'));
  const joined=await host.next(m=>m.type==='joined');const players=[host];
  assert.equal((await (await fetch(origin+'/rooms?game=dalmuti')).json()).rooms[0].code,joined.code);
  host.send({type:'ready',ready:true});await host.next(m=>m.type==='state'&&m.players[0].ready);
  host.send({type:'start'});assert.match((await host.next(m=>m.type==='error')).message,/4~8/);
  for(let i=1;i<8;i++){const p=await client();p.send({type:'join',code:joined.code,name:'P'+i});await p.next(m=>m.type==='joined');p.send({type:'ready',ready:true});await p.next(m=>m.type==='state'&&m.players.find(q=>q.id===m.you).ready);players.push(p);}
  const extra=await client();extra.send({type:'join',code:joined.code,name:'초과'});assert.match((await extra.next(m=>m.type==='error')).message,/정원/);
  const listing=(await (await fetch(origin+'/rooms?game=dalmuti')).json()).rooms[0];assert.equal(listing.players,8);assert.equal(listing.joinable,false);
  players[1].send({type:'start'});assert.match((await players[1].next(m=>m.type==='error')).message,/방장/);
  host.send({type:'start'});
  const r=app.dalmutiService.rooms.get(joined.code),states=[];
  for(const p of players){const s=await p.next(m=>m.type==='state'&&m.phase!=='lobby');states.push(s);p.id=s.you;assert.equal(s.hand.length,10);assert(s.players.every(q=>!('hand'in q)&&!('token'in q)));assert(!JSON.stringify(s).includes(joined.token));}
  assert.deepEqual((await (await fetch(origin+'/rooms?game=dalmuti')).json()).rooms,[]);
  if(r.phase==='revolution'){const i=states.findIndex(s=>s.canRevolution);players[i].send({type:'revolution',declare:false,revision:r.revision});await players[i].next(m=>m.type==='state'&&m.phase==='play');}
  const current=players.find(p=>p.id===r.turn),rev=r.revision,move=C.options(r.players.find(p=>p.id===r.turn).hand,r.table)[0];
  current.send({type:'play',cards:move.ids,revision:rev-1});assert.match((await current.next(m=>m.type==='error')).message,/바뀌/);assert.equal(r.revision,rev);
  current.send({type:'play',cards:['not-owned'],revision:rev});assert.match((await current.next(m=>m.type==='error')).message,/내 손/);
  current.send({type:'play',cards:move.ids,revision:rev});await current.next(m=>m.type==='state'&&m.revision>rev);assert.equal(r.table.rank,move.rank);
  host.ws.close();await once(host.ws,'close');
  await players[1].next(m=>m.type==='state'&&m.players.find(p=>p.id===players[0].id)?.connected===false);
  const resumed=await client();resumed.send({type:'resume',code:joined.code,token:joined.token});await resumed.next(m=>m.type==='joined');const restored=await resumed.next(m=>m.type==='state');assert.equal(restored.you,players[0].id);assert.deepEqual(restored.hand,r.players.find(p=>p.id===restored.you).hand);
  const replacedClosed=once(resumed.ws,'close');
  const replacement=await client();replacement.send({type:'resume',code:joined.code,token:joined.token});
  await replacement.next(m=>m.type==='joined');const replacementState=await replacement.next(m=>m.type==='state');
  assert.equal(replacementState.you,restored.you);const closeInfo=await replacedClosed;assert.equal(closeInfo[1].toString(),'Session resumed');
  replacement.send({type:'leave'});await replacement.next(m=>m.type==='left');assert.equal(r.players.find(p=>p.id===restored.you).substitute,true);
  const denied=await client();denied.send({type:'resume',code:joined.code,token:joined.token});assert.match((await denied.next(m=>m.type==='error')).message,/재접속/);
});
test('practice has three bots, stays off room lists, and bots play automatically',async t=>{
  const {app,origin,client}=await setup(t),p=await client();p.send({type:'create',name:'연습생',practice:true});const j=await p.next(m=>m.type==='joined');const lobby=await p.next(m=>m.type==='state');
  assert.equal(lobby.players.length,4);assert.equal(lobby.players.filter(p=>p.bot).length,3);assert(lobby.players.every(p=>p.ready));
  assert.deepEqual((await (await fetch(origin+'/rooms?game=dalmuti')).json()).rooms,[]);
  const other=await client();other.send({type:'join',code:j.code,name:'침입'});assert.match((await other.next(m=>m.type==='error')).message,/연습방/);
  p.send({type:'start'});await p.next(m=>m.type==='state'&&m.phase!=='lobby');const r=app.dalmutiService.rooms.get(j.code);
  // Move the next active decision to a bot, without changing its legal hand.
  if(r.phase==='revolution')C.revolution(r,r.revolutionId,false,r.revision);
  r.turn=r.players.find(q=>q.bot).id;r.botAt=0;r.deadline=Date.now()+90000;const revision=r.revision;
  const state=await p.next(m=>m.type==='state'&&m.revision>revision);assert(state.table);assert.equal(state.table.by,r.players.find(q=>q.id===state.table.by).id);assert(r.players.find(q=>q.id===state.table.by).bot);
  for(const file of ['dalmuti-game.html','dalmuti-game.js','dalmuti-core.js','dalmuti-game.css'])assert.equal((await fetch(origin+'/'+file)).status,200);
});
