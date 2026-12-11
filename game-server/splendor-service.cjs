'use strict';
const {randomUUID,randomInt}=require('node:crypto');
const {WebSocketServer}=require('ws');
const C=require('../frontend/splendor-core.js');
function attachSplendor(server,{allowedOrigins='',now=()=>Date.now(),botDelay=850}={}){
 const rooms=new Map(),wss=new WebSocketServer({noServer:true,maxPayload:8192,perMessageDeflate:false});
 const random=()=>randomInt(0x1000000)/0x1000000;
 const send=(ws,m)=>{if(ws?.readyState===1){if(ws.bufferedAmount>1e6)return ws.close(1013);ws.send(JSON.stringify(m));}};
 function host(r){if(!r.players.some(p=>p.id===r.host&&p.ws))r.host=r.players.find(p=>p.ws)?.id||null;}
 function view(r,p){return{type:'state',version:1,code:r.code,you:p.id,host:r.host,phase:r.phase,practice:r.practice,level:r.level,match:r.match,now:now(),deadline:r.deadline,game:C.view(r.game,p.id),chat:r.chat,players:r.players.map(q=>({id:q.id,name:q.name,bot:!!q.bot,automatic:!!(q.bot||q.substitute),ready:q.ready,connected:!!q.ws||!!q.bot}))};}
 function publish(r){r.updated=now();for(const p of r.players)send(p.ws,view(r,p));}
 function schedule(r){const key=r.game?r.match+':'+r.game.revision:'lobby';if(r.clockKey!==key){r.clockKey=key;r.deadline=r.phase==='play'&&!r.practice?now()+120000:null;r.botAt=now()+botDelay;}}
 function addBot(r){if(r.players.length>=4)throw Error('최대 4명까지 함께할 수 있어요.');const used=new Set(r.players.map(p=>p.name));let n=1;while(used.has('보석 AI '+n))n++;r.players.push({id:randomUUID(),name:'보석 AI '+n,bot:true,ready:true});r.players.filter(p=>!p.bot).forEach(p=>p.ready=false);}
 function start(r){if(r.phase!=='lobby'||r.players.length<2||r.players.some(p=>!p.ready||(!p.ws&&!p.bot)))throw Error('2~4명이 모두 준비하면 시작할 수 있어요.');const ordered=r.players.slice();for(let i=ordered.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[ordered[i],ordered[j]]=[ordered[j],ordered[i]];}r.game=C.create(ordered,random);r.match++;r.phase='play';schedule(r);}
 function act(r,p,m){if(r.phase!=='play')throw Error('진행 중인 경기가 없어요.');C.act(r.game,p.id,m);r.phase=r.game.done?'finished':'play';schedule(r);}
 function upgrade(req,socket,head){if(req.url!=='/splendor-ws')return;const origins=new Set(allowedOrigins.split(',').map(s=>s.trim()).filter(Boolean));origins.add('http://'+req.headers.host);origins.add('https://'+req.headers.host);if(!origins.has(req.headers.origin)||wss.clients.size>=250)return socket.destroy();wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws));}
 server.on('upgrade',upgrade);
 wss.on('connection',ws=>{
  let r,p,windowAt=now(),count=0;const hello=setTimeout(()=>ws.close(1008,'Join timeout'),20000);ws.alive=true;ws.on('pong',()=>ws.alive=true);
  ws.on('message',(raw,binary)=>{try{
   if(binary)return ws.close(1003);const m=JSON.parse(raw);if(!m||typeof m!=='object'||Array.isArray(m))throw Error('잘못된 요청이에요.');
   if(now()-windowAt>=1000){windowAt=now();count=0;}if(m.type!=='chat'&&++count>40)return ws.close(1008,'Rate limit');
   if(m.type==='ping'){send(ws,{type:'pong'});return;}
   if(!r){
    if(!['create','join','resume'].includes(m.type)||m.version!==1)throw Error('페이지를 새로고침한 뒤 입장해주세요.');let target,member;
    if(m.type==='create'){
     if(rooms.size>=100)throw Error('지금은 방이 가득 찼어요.');if(m.practice===true&&(!Number.isInteger(m.bots)||m.bots<1||m.bots>3))throw Error('AI는 1~3명을 선택해주세요.');if(m.level!==undefined&&!['easy','normal'].includes(m.level))throw Error('AI 난이도를 확인해주세요.');
     let code;do{code=String(randomInt(100000,1000000));}while(rooms.has(code));target={code,players:[],phase:'lobby',practice:m.practice===true,level:m.level||'normal',game:null,chat:[],chatId:0,match:0,updated:now()};
    }else target=rooms.get(String(m.code));if(!target)throw Error('방이 없어요. 새로고침 후 다시 확인해주세요.');
    if(m.type==='resume'){member=target.players.find(q=>!q.bot&&!q.abandoned&&q.token===m.token);if(!member)throw Error('재접속 정보가 만료됐어요.');member.ws?.close(1000,'Session resumed');}
    else{if(target.phase!=='lobby'||target.players.length>=4)throw Error('이미 시작했거나 4명이 모인 방이에요.');if(m.type==='join'&&target.practice)throw Error('AI 연습방에는 참가할 수 없어요.');const name=String(m.name||'').trim().replace(/[\x00-\x1f]/g,'').slice(0,14);if(!name)throw Error('닉네임을 입력해주세요.');member={id:randomUUID(),token:randomUUID(),name,ready:false};target.players.push(member);target.host||=member.id;}
    r=target;p=member;p.ws=ws;p.gone=null;p.substitute=false;r.emptyAt=null;rooms.set(r.code,r);clearTimeout(hello);host(r);
    if(m.type==='create'&&r.practice){for(let i=0;i<m.bots;i++)addBot(r);p.ready=true;start(r);}else schedule(r);
    send(ws,{type:'joined',code:r.code,token:p.token});publish(r);return;
   }
   if(p.ws!==ws)return ws.close(1008,'Session replaced');
   if(m.type==='leave'){
    const old=r;p.ws=null;p.gone=now();p.abandoned=true;p.substitute=true;p.token=randomUUID();if(r.phase==='lobby')r.players=r.players.filter(q=>q!==p);r=null;p=null;host(old);publish(old);send(ws,{type:'left'});ws.close();return;
   }
   switch(m.type){
    case'ready':if(r.phase!=='lobby')throw Error('대기실에서 준비해주세요.');p.ready=m.ready===true;break;
    case'bot_add':case'bot_remove':case'level':
     if(r.phase!=='lobby'||r.host!==p.id)throw Error('대기실에서 방장만 변경할 수 있어요.');
     if(m.type==='bot_add')addBot(r);
     else if(m.type==='bot_remove'){if(!r.players.some(q=>q.bot&&q.id===m.id))throw Error('AI만 제거할 수 있어요.');r.players=r.players.filter(q=>q.id!==m.id);}
     else{if(!['easy','normal'].includes(m.level))throw Error('난이도를 확인해주세요.');r.level=m.level;}
     r.players.filter(q=>!q.bot).forEach(q=>q.ready=false);break;
    case'start':if(r.host!==p.id)throw Error('방장만 시작할 수 있어요.');start(r);break;
    case'action':act(r,p,m.action||{});break;
    case'rematch':
     if(r.phase!=='finished'||r.host!==p.id)throw Error('게임 종료 후 방장이 새 경기를 준비할 수 있어요.');r.players=r.players.filter(q=>q.ws||q.bot);r.game=null;r.phase='lobby';for(const q of r.players){q.ready=!!q.bot;q.substitute=false;}schedule(r);break;
    case'chat':{
     const text=typeof m.text==='string'?m.text.trim():'';if(!text||Array.from(text).length>500)throw Error('채팅은 1~500자로 입력해주세요.');r.chat.push({id:++r.chatId,name:p.name,you:p.id,text});r.chat=r.chat.slice(-60);break;
    }
    default:throw Error('지원하지 않는 요청이에요.');
   }publish(r);
  }catch(e){send(ws,{type:'error',message:e.message});}});
  ws.on('close',()=>{clearTimeout(hello);if(p?.ws===ws){p.ws=null;p.gone=now();p.ready=false;host(r);publish(r);}});ws.on('error',()=>{});
 });
 function tick(){for(const [code,r]of rooms){let changed=false;
  for(const p of [...r.players])if(!p.bot&&!p.ws&&p.gone!=null&&now()-p.gone>=60000&&!p.substitute){if(r.phase==='lobby')r.players=r.players.filter(q=>q!==p);else p.substitute=true;changed=true;}
  if(!r.players.some(p=>p.ws)){r.emptyAt??=now();if(now()-r.emptyAt>120000)rooms.delete(code);continue;}r.emptyAt=null;host(r);
  if(r.phase==='play'){const p=r.players.find(p=>p.id===r.game.players[r.game.turn].id);if(((p.bot||p.substitute)&&now()>=r.botAt)||(r.deadline!==null&&now()>=r.deadline)){act(r,p,C.ai(r.game,p.id,r.level,random));changed=true;}}
  if(changed)publish(r);
 }}
 const timer=setInterval(tick,250),heartbeat=setInterval(()=>{for(const ws of wss.clients){if(!ws.alive){ws.terminate();continue;}ws.alive=false;ws.ping();}},15000);
 return{rooms,view,tick,close(){clearInterval(timer);clearInterval(heartbeat);server.removeListener('upgrade',upgrade);for(const ws of wss.clients)ws.terminate();wss.close();}};
}
module.exports={attachSplendor};
