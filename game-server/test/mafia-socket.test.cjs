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

test('chat delivers 60 consecutive messages without cooldown, preserves ordering and request IDs',async t=>{
 const {clients,r}=await setup(t,3);const [a,b]=clients;
 for(let i=0;i<60;i++)a.send({type:'chat',channel:'all',text:'burst '+i,requestId:String(i)});
 for(let i=0;i<60;i++){const m=await b.next(m=>m.type==='chat');assert.equal(m.message.text,'burst '+i);const ack=await a.next(m=>m.type==='chat_sent');assert.equal(ack.requestId,String(i));}
 assert.equal(a.ws.readyState,1);assert.equal(r.chat.length,60);assert.ok(!a.queue.some(m=>m.type==='error'));
 a.send({type:'chat',channel:'all',text:'😀'.repeat(2001),requestId:'too-long'});assert.equal((await a.next(m=>m.type==='error')).requestId,'too-long');
});
test('phase ending requires a living majority, allows cancellation, rejects dead/stale votes and resolves choices once',async t=>{
 const {clients,r,app}=await setup(t,5);await start(clients);const [a,b,c,d,e]=clients;
 r.game.players.forEach((p,i)=>p.role=i===4?'mafia':'citizen');await phase(r,clients,'discussion');
 async function vote(client,agree=true,id=r.game.phaseId){client.queue.length=0;client.send({type:'end_phase_vote',phaseId:id,agree});return client.next(m=>m.type==='state'&&m.endVote?.voted===agree||m.type==='state'&&m.game?.phaseId!==id);}
 await vote(b);assert.equal(r.game.phase,'discussion');await vote(b);assert.equal(app.mafiaService.view(r,r.players[0]).endVote.count,1);
 await vote(c);assert.equal(r.game.phase,'discussion');await vote(c,false);assert.equal(app.mafiaService.view(r,r.players[0]).endVote.count,1);
 await vote(c);const old=r.game.phaseId;await vote(d);assert.equal(r.game.phase,'vote');assert.equal(r.game.phaseId,old+1);assert.equal(app.mafiaService.view(r,r.players[0]).endVote.count,0);
 a.send({type:'end_phase_vote',phaseId:old,agree:true});await a.next(m=>m.type==='error');assert.equal(r.game.phase,'vote');
 // A submitted majority expels the mafia; early ending must resolve it and finish the game.
 for(const client of [a,b,c]){client.send({type:'choose',phaseId:r.game.phaseId,target:e.id});await client.next(m=>m.type==='state'&&m.game?.submitted);}
 for(const client of [a,b,c]){client.send({type:'end_phase_vote',phaseId:r.game.phaseId,agree:true});await client.next(m=>m.type==='state'&&(m.endVote?.voted||m.phase==='finished'));}
 assert.equal(r.game.winner,'town');assert.equal(r.phase,'finished');assert.equal(r.game.lastVote.length,5);
 a.send({type:'end_phase_vote',phaseId:r.game.phaseId,agree:true});await a.next(m=>m.type==='error');
 // Dead players cannot vote, and four living players require three votes, not two.
 const second=await setup(t,5);await start(second.clients);second.r.game.players.forEach((p,i)=>p.role=i===4?'mafia':'citizen');second.r.game.players[0].alive=false;await phase(second.r,second.clients,'night');
 second.clients[0].send({type:'end_phase_vote',phaseId:second.r.game.phaseId,agree:true});await second.clients[0].next(m=>m.type==='error');
 assert.equal(second.app.mafiaService.view(second.r,second.r.players[0]).endVote.required,3);
 for(const client of second.clients.slice(1,4)){client.send({type:'end_phase_vote',phaseId:second.r.game.phaseId,agree:true});await client.next(m=>m.type==='state'&&(m.endVote?.voted||m.game?.phase==='dawn'));}
 assert.equal(second.r.game.phase,'dawn');assert.equal(second.r.game.players.filter(p=>p.alive).length,4);
});
test('phase-end votes retain on reconnect and recalculate the majority after a departure',async t=>{
 const {clients,r,client,code,app}=await setup(t,6);await start(clients);r.game.players.forEach((p,i)=>p.role=i===5?'mafia':'citizen');await phase(r,clients,'discussion');
 for(const c of clients.slice(1,4)){c.send({type:'end_phase_vote',phaseId:r.game.phaseId,agree:true});await c.next(m=>m.type==='state'&&m.endVote?.voted);}
 assert.equal(app.mafiaService.view(r,r.players[0]).endVote.required,4);
 const resume=await client();resume.send({type:'resume',code,token:clients[1].token});await resume.next(m=>m.type==='joined');assert.equal((await resume.next(m=>m.type==='state')).endVote.voted,true);
 clients[0].send({type:'leave'});await clients[0].next(m=>m.type==='left');assert.equal(r.game.phase,'vote');
});

test('untimed day setting is host-only, resets readiness, preserves other options and advances only with a majority',async t=>{
 const {clients,r,client,code}=await setup(t,5);const [a,b,c]=clients;
 b.send({type:'settings',dayUntimed:true});await b.next(m=>m.type==='error');assert.equal(r.options.dayUntimed,false);
 b.send({type:'ready',ready:true});await b.next(m=>m.type==='state'&&m.players.find(p=>p.id===m.you).ready);
 a.send({type:'settings',dayUntimed:true});await a.next(m=>m.type==='state'&&m.options.dayUntimed);assert.ok(r.players.every(p=>!p.ready));assert.equal(r.options.soldier,false);
 a.send({type:'settings',soldier:true});await a.next(m=>m.type==='state'&&m.options.soldier);assert.equal(r.options.dayUntimed,true);
 a.send({type:'settings',soldier:false,dayUntimed:'yes'});await a.next(m=>m.type==='error');assert.equal(r.options.soldier,true);
 await start(clients);r.game.deadline=Date.now()-1;await a.next(m=>m.type==='state'&&m.game?.phase==='discussion');assert.equal(r.game.deadline,null);
 const id=r.game.phaseId;
 for(const p of [b,c]){p.queue.length=0;p.send({type:'end_phase_vote',phaseId:id,agree:true});await p.next(m=>m.type==='state'&&m.endVote?.voted);}
 assert.equal(r.game.phase,'discussion');assert.equal(r.game.deadline,null);
 const resumed=await client();resumed.send({type:'resume',code,token:c.token});await resumed.next(m=>m.type==='joined');const snapshot=await resumed.next(m=>m.type==='state');assert.equal(snapshot.options.dayUntimed,true);assert.equal(snapshot.game.deadline,null);assert.equal(snapshot.endVote.voted,true);
 a.send({type:'end_phase_vote',phaseId:id,agree:true});await a.next(m=>m.type==='state'&&m.game?.phase==='vote');assert.equal(r.game.deadline,null);
 a.send({type:'settings',dayUntimed:false});await a.next(m=>m.type==='error');assert.equal(r.options.dayUntimed,true);
 for(const p of [a,b,resumed]){p.queue.length=0;p.send({type:'end_phase_vote',phaseId:r.game.phaseId,agree:true});await p.next(m=>m.type==='state'&&(m.endVote?.voted||m.game?.phase==='verdict'));}
 assert.equal(r.game.phase,'verdict');assert.equal(typeof r.game.deadline,'number');
});
