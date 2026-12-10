'use strict';const {test}=require('node:test'),assert=require('node:assert/strict'),{once}=require('node:events'),{WebSocket}=require('ws'),{createServer}=require('../server.cjs');
async function setup(t){const app=createServer();await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());const origin='http://127.0.0.1:'+app.server.address().port;
 async function client(){const ws=new WebSocket(origin.replace('http','ws')+'/roach-ws',{origin}),queue=[],waiters=[];ws.on('message',raw=>{const m=JSON.parse(raw),i=waiters.findIndex(w=>w.fn(m));if(i>=0){const w=waiters.splice(i,1)[0];clearTimeout(w.timer);w.resolve(m);}else queue.push(m);});await once(ws,'open');return{ws,queue,send:m=>ws.send(JSON.stringify(m)),next(fn){const i=queue.findIndex(fn);if(i>=0)return Promise.resolve(queue.splice(i,1)[0]);return new Promise((resolve,reject)=>{const w={fn,resolve,timer:setTimeout(()=>reject(Error('Socket timeout')),4000)};waiters.push(w);});}};}
 return{app,origin,client};}
async function party(t,n=3){const s=await setup(t),clients=[];let code;for(let i=0;i<n;i++){const c=await s.client();c.send(i?{type:'join',code,name:'P'+i}:{type:'create',name:'P0',options:{}});const j=await c.next(m=>m.type==='joined');code=j.code;c.token=j.token;const state=await c.next(m=>m.type==='state');c.id=state.you;clients.push(c);}return{...s,clients,code,r:s.app.roachService.rooms.get(code)};}
async function start(clients){for(const c of clients){c.send({type:'ready',ready:true});await c.next(m=>m.type==='state'&&m.players.find(p=>p.id===m.you)?.ready);}clients[0].send({type:'start'});for(const c of clients)await c.next(m=>m.type==='state'&&m.phase==='play');}

test('six seats, room directory, host-only start, private hands and static assets',async t=>{
 const {clients,client,code,r,origin}=await party(t,6);
 const list=(await(await fetch(origin+'/rooms?game=roach')).json()).rooms[0];assert.equal(list.players,6);assert.equal(list.joinable,false);assert.equal(list.maxPlayers,6);
 const extra=await client();extra.send({type:'join',name:'extra',code});await extra.next(m=>m.type==='error');
 clients[1].send({type:'start'});await clients[1].next(m=>m.type==='error');await start(clients);
 for(const c of clients){const v=r.game.players.find(p=>p.id===c.id);assert.ok(v.hand.length>=10);const own=clients[0];assert.ok(!JSON.stringify(list).includes(own.token));}
 assert.deepEqual((await(await fetch(origin+'/rooms?game=roach')).json()).rooms,[]);
 for(const file of ['roach-game.html','roach-game.css','roach-game.js','roach-core.js'])assert.equal((await fetch(origin+'/'+file)).status,200);
 const health=await(await fetch(origin+'/health')).json();assert.ok(health.games.includes('roach'));
});
test('real sockets hide travelling card, commit peek/pass, reject replay, reveal to all',async t=>{
 const {clients,r}=await party(t,3);await start(clients);const [a,b,c]=[clients.find(c=>c.id===r.game.turn),...clients.filter(c=>c.id!==r.game.turn)];
 const card=r.game.players.find(p=>p.id===a.id).hand[0];a.send({type:'offer',card:card.id,claim:card.type,target:b.id,revision:0});
 const bView=await b.next(m=>m.type==='state'&&m.game?.revision===1);assert.equal(bView.game.active.knownType,null);assert.equal(bView.game.active.card,undefined);assert.ok(bView.game.players.every(p=>!p.hand));assert.equal(bView.game.hand.length,r.game.players.find(p=>p.id===b.id).hand.length);
 const cView=await c.next(m=>m.type==='state'&&m.game?.revision===1);assert.equal(cView.game.active.knownType,null);assert.ok(!JSON.stringify(cView).includes(a.token));
 a.send({type:'answer',believe:true,revision:1});await a.next(m=>m.type==='error');assert.equal(r.game.revision,1);
 b.send({type:'peek',revision:1});const peek=await b.next(m=>m.type==='state'&&m.game?.revision===2);assert.equal(peek.game.active.knownType,card.type);assert.equal((await c.next(m=>m.type==='state'&&m.game?.revision===2)).game.active.knownType,null);
 b.send({type:'answer',believe:true,revision:2});await b.next(m=>m.type==='error');assert.equal(r.game.revision,2);
 b.send({type:'pass',target:c.id,claim:card.type,revision:2});await c.next(m=>m.type==='state'&&m.game?.revision===3);
 c.send({type:'peek',revision:3});await c.next(m=>m.type==='error');c.send({type:'answer',believe:true,revision:3});for(const peer of clients){const revealed=await peer.next(m=>m.type==='state'&&m.game?.revision===4);assert.equal(revealed.game.lastReveal.actual,card.type);assert.equal(revealed.game.lastReveal.owner,b.id);}
 c.send({type:'answer',believe:false,revision:3});await c.next(m=>m.type==='error');assert.equal(r.game.revision,4);
 r.revealUntil=Date.now()-1;await a.next(m=>m.type==='state'&&m.game?.stage==='offer'&&m.game.revision===5);
});
test('chat 2000 emoji, identity, oversized rejection, no team channel, reconnect and auto leave',async t=>{
 const {clients:[a,b,c],client,r,code}=await party(t,3);await start([a,b,c]);
 const deadline=r.deadline,text='😀'.repeat(2000);a.send({type:'chat',channel:'all',text,name:'위조',sender:b.id,requestId:'ok'});
 for(const peer of [a,b,c]){const m=await peer.next(m=>m.type==='chat'&&m.message.text===text);assert.equal(m.message.sender,a.id);assert.equal(m.message.name,'P0');}await a.next(m=>m.type==='chat_sent');assert.equal(r.deadline,deadline);
 b.send({type:'chat',channel:'all',text:'가'.repeat(2001)});assert.match((await b.next(m=>m.type==='error')).message,/2,000/);b.send({type:'chat',channel:'team',text:'안녕'});await b.next(m=>m.type==='error');
 a.ws.close();await once(a.ws,'close');const resumed=await client();resumed.send({type:'resume',code,token:a.token});await resumed.next(m=>m.type==='joined');const v=await resumed.next(m=>m.type==='state');assert.equal(v.you,a.id);assert.ok(v.game.hand.length);assert.ok(!JSON.stringify(v).includes(a.token));assert.ok((await resumed.next(m=>m.type==='chat_history')).messages.some(m=>m.text===text));
 resumed.send({type:'leave'});await resumed.next(m=>m.type==='left');assert.equal(r.players.find(p=>p.id===a.id).auto,true);const denied=await client();denied.send({type:'resume',code,token:a.token});await denied.next(m=>m.type==='error');
 r.deadline=Date.now()-1;await b.next(m=>m.type==='state'&&m.game?.revision>0);assert.equal(r.game.stage,'respond');
});
test('fresh rematch clears private state and allows lobby joining',async t=>{
 const {clients,r,client,code}=await party(t,2);await start(clients);r.game.done=true;r.game.loser=r.game.turn;r.phase='finished';clients[0].send({type:'rematch'});const s=await clients[0].next(m=>m.type==='state'&&m.phase==='lobby'&&!m.players[0].ready);assert.equal(s.game,null);
 const third=await client();third.send({type:'join',name:'third',code});await third.next(m=>m.type==='joined');assert.equal(r.players.length,3);
});
