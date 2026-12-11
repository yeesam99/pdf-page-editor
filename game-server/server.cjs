'use strict';
const {attachPuyo}=require('./puyo-service.cjs'); /* MONGLE_PUYO_SERVICE */
'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {performance}=require('node:perf_hooks');
const {WebSocketServer,WebSocket}=require('ws');
const {Rooms}=require('./rooms.cjs');
const {MazeRooms}=require('./maze-rooms.cjs');
const {serveRoomDirectory}=require('./room-directory.cjs');
const base=Date.now()-performance.now();
function createServer({roomOptions={},allowedOrigins=process.env.ALLOWED_ORIGINS||''}={}){
 const manager=new Rooms({now:()=>base+performance.now(),...roomOptions});
 const mazeManager=new MazeRooms({now:()=>base+performance.now(),...roomOptions});
 const blockManager=manager;
 const assets=new Set(['splendor-game.html','splendor-game.css','splendor-game.js','splendor-core.js','splendor-art.png','arcade-results.js','arcade-results.css','arcade-result-art.png','mafia-role-art.png','mafia-game.html','mafia-game.css','mafia-game.js','roach-game.html','roach-game.css','roach-game.js','roach-core.js','yut-game.html','yut-game.css','yut-game.js','yut-core.js','gomoku-game.html','gomoku-game.css','gomoku-game.js','gomoku-core.js','penguin-core.js','penguin-game.js','penguin-game.html','penguin-game.css','water-motion.js','water-game.html','water-game.js','code-game.html','code-game.js','puyo-game.html','puyo-game.css','puyo-game.js','puyo-core.js','arcade.html','block-online.html','block-online.css','block-online.js','block-online-config.js','block-online-engine.js','block-battle-core.js','block-game-core.js','block-game.html','block-game.css','block-game.js']);
 const mime={'.png':'image/png','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8'};
 for(const file of ['maze-online.html','maze-online.css','maze-online.js','room-directory.js','room-directory.css'])assets.add(file);
 for(const file of ['dalmuti-game.html','dalmuti-game.css','dalmuti-game.js','dalmuti-core.js'])assets.add(file);
 const server=http.createServer((req,res)=>{let url;try{url=new URL(req.url,'http://localhost');}catch{res.writeHead(400).end();return;}
   res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');res.setHeader('Cache-Control','no-store');
   if(url.pathname==='/rooms'){serveRoomDirectory(req,res,url,roomGames,allowedOrigins);return;}
   if(url.pathname==='/health'){res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({ok:true,puyoProtocol:1,protocol:2,modes:['score','battle','team'],splendorVersion:1,games:['splendor','block','maze','puyo','code','water','penguin','dalmuti','gomoku','yut','roach','mafia'],mazeVersion:3,dalmutiVersion:1}));return;}
   const file=url.pathname==='/'?'block-online.html':url.pathname.slice(1);if(!assets.has(file)||!['GET','HEAD'].includes(req.method)){res.writeHead(404).end('Not found');return;}
   fs.readFile(path.join(__dirname,'../frontend',file),(err,data)=>{if(err){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':mime[path.extname(file)]});res.end(req.method==='HEAD'?undefined:data);});
 });
 // Each game service installs one independent WebSocket upgrade listener.
 server.setMaxListeners(20);
 const wss=new WebSocketServer({noServer:true,maxPayload:2048,perMessageDeflate:false});
 const puyoService=attachPuyo(server,{allowedOrigins});
 const penguinService=require('./penguin-service.cjs').attachPenguin(server,{allowedOrigins});
 const waterService=require('./water-service.cjs').attachWater(server,{allowedOrigins});
 const codeService=require('./code-service.cjs').attachCode(server,{allowedOrigins});
 const dalmutiService=require('./dalmuti-service.cjs').attachDalmuti(server,{allowedOrigins});
 const gomokuService=require('./gomoku-service.cjs').attachGomoku(server,{allowedOrigins});
 const yutService=require('./yut-service.cjs').attachYut(server,{allowedOrigins});
 const roachService=require('./roach-service.cjs').attachRoach(server,{allowedOrigins});
 const splendorService=require('./splendor-service.cjs').attachSplendor(server,{allowedOrigins});
 const mafiaService=require('./mafia-service.cjs').attachMafia(server,{allowedOrigins});
 const roomGames=new Map([
   ['splendor',{rooms:splendorService.rooms,phase:'lobby',maxPlayers:4}],
   ['mafia',{rooms:mafiaService.rooms,phase:'lobby',maxPlayers:10}],
   ['roach',{rooms:roachService.rooms,phase:'lobby',maxPlayers:6}],
   ['yut',{rooms:yutService.rooms,phase:'lobby',maxPlayers:4}],
   ['gomoku',{rooms:gomokuService.rooms,phase:'lobby',maxPlayers:2}],
   ['block',{rooms:manager.rooms,phase:'waiting',maxPlayers:4}],
   ['maze',{rooms:mazeManager.rooms,phase:'waiting',maxPlayers:4}],
   ['puyo',{rooms:puyoService.manager.rooms,phase:'waiting',maxPlayers:4}],
   ['code',{rooms:codeService.rooms,phase:'lobby',maxPlayers:6}],
   ['water',{rooms:waterService.rooms,phase:'lobby',maxPlayers:6}],
   ['penguin',{rooms:penguinService.rooms,phase:'lobby',maxPlayers:6}],
   ['dalmuti',{rooms:dalmutiService.rooms,phase:'lobby',maxPlayers:8}]
 ]);
 server.on('upgrade',(req,socket,head)=>{
   if(req.url==='/splendor-ws')return;
   if(req.url==='/mafia-ws')return;
   if(req.url==='/roach-ws')return;
   if(req.url==='/yut-ws')return;
   if(req.url==='/gomoku-ws')return;
   if(req.url==='/dalmuti-ws')return;
   if(req.url==='/penguin-ws')return;
   if(req.url==='/water-ws'||req.url==='/puyo-ws'||req.url==='/code-ws')return;
   const allowed=new Set(allowedOrigins.split(',').map(s=>s.trim()).filter(Boolean));allowed.add('http://'+req.headers.host);allowed.add('https://'+req.headers.host);
   if(!['/ws','/maze-ws'].includes(req.url)||!allowed.has(req.headers.origin)||wss.clients.size>=400){socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');socket.destroy();return;}
   wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req));
 });
 function send(ws,value){if(ws.readyState===WebSocket.OPEN){if(ws.bufferedAmount>1024*1024){ws.close(1013,'Slow connection');return;}ws.send(JSON.stringify(value));}}
 function broadcast(room,owner=manager){if(room)for(const p of room.players)if(p.client)p.client.send(owner.view(p.client));}
 wss.on('connection',(ws,req)=>{
   const isMaze=req.url==='/maze-ws',manager=isMaze?mazeManager:blockManager;
   // The handlers below select one room engine for the lifetime of a socket.
   const client={room:null,player:null,send:value=>send(ws,value)};let alive=true,windowAt=Date.now(),count=0;
   const helloTimer=setTimeout(()=>{if(!client.room)ws.close(1000,'Join timeout');},30000);
   ws.on('pong',()=>alive=true);ws.checkAlive=()=>{if(!alive){ws.terminate();return;}alive=false;ws.ping();};
   ws.on('message',(data,binary)=>{if(binary){ws.close(1003);return;}if(Date.now()-windowAt>=1000){windowAt=Date.now();count=0;}if(++count>100){ws.close(1008,'Too many messages');return;}
     let m;try{m=JSON.parse(data.toString());if(!m||typeof m!=='object'||Array.isArray(m))throw Error();}catch{send(ws,{type:'error',message:'잘못된 요청이에요.'});return;}
     try{
       manager.tick();
       if(m.type==='ping'){send(ws,{type:'pong',sent:m.sent,now:manager.now()});return;}
       if(m.type==='create'||m.type==='join'||m.type==='resume'){
         if(isMaze&&m.version!==1)throw Error('미로 페이지를 새로고침해주세요.');
         const battleRequest=m.type==='create'?['battle','team'].includes(m.mode):['battle','team'].includes(manager.rooms.get(String(m.code).toUpperCase())?.mode);
         if(battleRequest&&m.protocol!==2)throw Error('공격 대전은 페이지를 새로고침한 뒤 입장해주세요.');
         if(m.type==='create')manager.create(client,m.name,isMaze?m.settings:m.mode);else if(m.type==='join')manager.join(client,m.code,m.name);else manager.resume(client,m.code,m.token);
         clearTimeout(helloTimer);send(ws,{type:'joined',code:client.room.code,you:client.player.id,token:client.player.token});broadcast(client.room,manager);return;
       }
       if(!client.room)throw Error('먼저 방에 입장해주세요.');
       if(isMaze&&['settings','watch','giveup'].includes(m.type)){if(m.type==='settings')manager.settings(client,m.settings);if(m.type==='watch')manager.watch(client,m.id);if(m.type==='giveup')manager.giveup(client);broadcast(client.room,manager);return;}
       switch(m.type){case'ready':manager.ready(client,m.ready);break;case'team':manager.setTeam(client,m.team);break;case'start':manager.start(client);break;case'rematch':manager.rematch(client);break;
         case'input':manager.input(client,m);client.send(manager.view(client));return;
         case'leave':{const r=client.room;manager.disconnect(client,true);send(ws,{type:'left'});broadcast(r,manager);return;}
         default:throw Error('지원하지 않는 요청이에요.');}
       broadcast(client.room,manager);
     }catch(e){send(ws,{type:'error',message:e.message});}
   });
   ws.on('close',()=>{clearTimeout(helloTimer);const r=client.room;manager.disconnect(client);broadcast(r,manager);});ws.on('error',()=>{});
 });
 const simulation=setInterval(()=>{manager.tick();mazeManager.tick();},16);
 const stateTimer=setInterval(()=>{for(const r of manager.rooms.values())broadcast(r);for(const r of mazeManager.rooms.values())broadcast(r,mazeManager);},100);
 const heartbeat=setInterval(()=>{for(const ws of wss.clients)ws.checkAlive?.();},10000);
 function close(){splendorService.close();mafiaService.close();roachService.close();yutService.close();gomokuService.close();dalmutiService.close();penguinService.close();waterService.close();codeService.close();puyoService.close();clearInterval(simulation);clearInterval(stateTimer);clearInterval(heartbeat);for(const ws of wss.clients)ws.terminate();wss.close();return new Promise(resolve=>server.close(resolve));}
 return{server,wss,manager,mazeManager,puyoService,dalmutiService,gomokuService,yutService,roachService,mafiaService,splendorService,close};
}
if(require.main===module){const app=createServer();app.server.listen(Number(process.env.PORT)||3001,'0.0.0.0',()=>console.log('Mongle online server listening on '+app.server.address().port));for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>app.close().then(()=>process.exit(0)));}
module.exports={createServer};
