'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{once}=require('node:events'),{WebSocket}=require('ws'),{createServer}=require('../server.cjs');
async function setup(t,n=5){
 const app=createServer();await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());const origin='http://127.0.0.1:'+app.server.address().port;
 async function client(){const ws=new WebSocket(origin.replace('http','ws')+'/mafia-ws',{origin}),queue=[],waiters=[];
 ws.on('message',raw=>{const m=JSON.parse(raw),i=waiters.findIndex(w=>w.fn(m));if(i>=0){const w=waiters.splice(i,1)[0];clearTimeout(w.timer);w.resolve(m);}else queue.push(m);});await once(ws,'open');return{ws,queue,send:m=>ws.send(JSON.stringify(m)),next(fn){const i=queue.findIndex(fn);if(i>=0)return Promise.resolve(queue.splice(i,1)[0]);return new Promise((resolve,reject)=>{const w={fn,resolve,timer:setTimeout(()=>reject(Error('Socket timeout')),4000)};waiters.push(w);});}};}
 const clients=[];let code;
 for(let i=0;i<n;i++){const c=await client();c.send(i?{type:'join',code,name:'P'+i}:{type:'create',name:'P0'});const j=await c.next(m=>m.type==='joined');code=j.code;c.token=j.token;c.id=(await c.next(m=>m.type==='state')).you;clients.push(c);}
 return{app,origin,client,clients,code,r:app.mafiaService.rooms.get(code)};
}
async function start(clients){for(const c of clients){c.send({type:'ready',ready:true});await c.next(m=>m.type==='state'&&m.players.find(p=>p.id===m.you)?.ready);}clients[0].send({type:'start'});for(const c of clients)await c.next(m=>m.type==='state'&&m.phase==='play');}
async function phase(r,clients,value){r.game.phase=value;r.game.phaseId++;r.game.deadline=Date.now()+30000;r.game.choices={};for(const c of clients)c.queue.length=0;}

test('10 seats, directory, host-only settings, ready reset, roles and assets',async t=>{
 const {clients,client,code,r,origin,app}=await setup(t,10);
 const list=(await(await fetch(origin+'/rooms?game=mafia')).json()).rooms[0];assert.equal(list.maxPlayers,10);assert.equal(list.joinable,false);assert.ok(!JSON.stringify(list).includes(clients[0].token));
 const extra=await client();extra.send({type:'join',code,name:'extra'});await extra.next(m=>m.type==='error');
 clients[1].send({type:'settings',soldier:true});await clients[1].next(m=>m.type==='error');assert.equal(r.options.soldier,false);
 clients[1].send({type:'ready',ready:true});await clients[1].next(m=>m.type==='state'&&m.players.find(p=>p.id===m.you).ready);
 clients[0].send({type:'settings',soldier:true});await clients[0].next(m=>m.type==='state'&&m.options.soldier);assert.ok(r.players.every(p=>!p.ready));
 clients[1].send({type:'start'});await clients[1].next(m=>m.type==='error');await start(clients);
 assert.equal(r.game.players.filter(p=>p.role==='soldier').length,1);assert.equal(r.game.players.filter(p=>p.role==='mafia').length,2);
 for(const c of clients){const v=app.mafiaService.view(r,r.players.find(p=>p.id===c.id));assert.ok(v.game.self.role);assert.ok(v.game.players.every(p=>p.role===undefined));assert.ok(!JSON.stringify(v).includes(c.token));}
 assert.deepEqual((await(await fetch(origin+'/rooms?game=mafia')).json()).rooms,[]);
 for(const file of ['mafia-game.html','mafia-game.css','mafia-game.js'])assert.equal((await fetch(origin+'/'+file)).status,200);
 assert.ok((await(await fetch(origin+'/health')).json()).games.includes('mafia'));
});
test('soldier forbidden below five; under-three start rejected; option resets on a lobby departure',async t=>{
 const {clients,client,code,r}=await setup(t,4);clients[0].send({type:'settings',soldier:true});await clients[0].next(m=>m.type==='error');
 const fifth=await client();fifth.send({type:'join',code,name:'fifth'});await fifth.next(m=>m.type==='joined');clients[0].send({type:'settings',soldier:true});await clients[0].next(m=>m.type==='state'&&m.options.soldier);
 fifth.send({type:'leave'});await fifth.next(m=>m.type==='left');assert.equal(r.options.soldier,false);
 const {clients:two}=await setup(t,2);for(const c of two){c.send({type:'ready',ready:true});await c.next(m=>m.type==='state'&&m.players.find(p=>p.id===m.you).ready);}two[0].send({type:'start'});await two[0].next(m=>m.type==='error');
});
test('private night actions, chat permissions, snapshots, reconnect and expired deadline',async t=>{
 const {clients,r,client,code,app}=await setup(t,7);await start(clients);
 const roles=['mafia','mafia','police','doctor','soldier','citizen','citizen'];r.game.players.forEach((p,i)=>{p.role=roles[i];p.shield=i===4;});await phase(r,clients,'night');
 const [a,b,police,doctor,soldier,civilian,other]=clients;
 a.send({type:'choose',phaseId:r.game.phaseId,target:civilian.id});const mafiaView=await b.next(m=>m.type==='state'&&m.game?.submitted===false&&m.game.teammates.some(p=>p.choice===civilian.id));assert.equal(mafiaView.game.players[2].role,undefined);
 police.send({type:'choose',phaseId:r.game.phaseId,target:a.id});const policeView=await police.next(m=>m.type==='state'&&m.game?.submitted);assert.deepEqual(policeView.game.self.reports,[]);
 assert.equal(civilian.queue.filter(m=>m.type==='state').length,0);
 a.send({type:'chat',channel:'all',text:'cannot speak'});await a.next(m=>m.type==='error');civilian.send({type:'chat',channel:'mafia',text:'spy'});await civilian.next(m=>m.type==='error');
 a.send({type:'chat',channel:'mafia',text:'secret',sender:police.id,name:'fake'});const chat=await b.next(m=>m.type==='chat');assert.equal(chat.message.name,'P0');assert.equal(chat.message.sender,a.id);assert.equal(chat.message.audience,undefined);await a.next(m=>m.type==='chat_sent');
 assert.equal(civilian.queue.filter(m=>m.type==='chat').length,0);
 const resume=await client();resume.send({type:'resume',code,token:police.token});await resume.next(m=>m.type==='joined');const state=await resume.next(m=>m.type==='state');assert.equal(state.you,police.id);assert.equal(state.game.selected,a.id);assert.ok(!JSON.stringify(state).includes(a.token));assert.equal((await resume.next(m=>m.type==='chat_history')).messages.length,0);
 const expired=r.game.phaseId;r.game.deadline=Date.now()-1;doctor.send({type:'choose',phaseId:expired,target:doctor.id});await doctor.next(m=>m.type==='error');assert.equal(r.game.phase,'dawn');assert.equal(app.mafiaService.view(r,r.players[2]).game.self.reports[0].mafia,true);
 resume.send({type:'leave'});await resume.next(m=>m.type==='left');assert.equal(r.game.players[2].alive,false);
 const denied=await client();denied.send({type:'resume',code,token:police.token});await denied.next(m=>m.type==='error');
});
test('ghost chat isolation, timeout elimination, host transfer, rematch clears secrets',async t=>{
 const {clients,r,app}=await setup(t,5);await start(clients);const [a,b,c,d,e]=clients;
 r.game.players.forEach((p,i)=>p.role=i===4?'mafia':'citizen');r.game.players[1].alive=false;r.game.players[2].alive=false;await phase(r,clients,'discussion');
 b.send({type:'chat',channel:'all',text:'spoiler'});await b.next(m=>m.type==='error');b.send({type:'chat',channel:'ghost',text:'ghost secret'});await c.next(m=>m.type==='chat'&&m.message.text==='ghost secret');await b.next(m=>m.type==='chat_sent');assert.ok(!a.queue.some(m=>m.type==='chat'));
 a.ws.close();await once(a.ws,'close');await d.next(m=>m.type==='state'&&m.host!==a.id);r.players[0].gone=Date.now()-61000;
 await d.next(m=>m.type==='state'&&m.phase==='finished');assert.equal(r.game.winner,'mafia');
 const host=clients.find(c=>c.id===r.host);host.send({type:'rematch'});const lobby=await host.next(m=>m.type==='state'&&m.phase==='lobby');assert.equal(lobby.game,null);assert.equal(r.chat.length,0);assert.equal(r.players.length,4);
});
test('malformed requests and unauthorized websocket origins do not crash the server',async t=>{
 const {client,origin}=await setup(t,3);const c=await client();for(const raw of ['null','[]','{bad']){c.ws.send(raw);await c.next(m=>m.type==='error');}
 const bad=new WebSocket(origin.replace('http','ws')+'/mafia-ws',{origin:'https://evil.example'});await once(bad,'error');assert.equal((await fetch(origin+'/health')).status,200);
});
