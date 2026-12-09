'use strict';
const {randomInt,randomUUID}=require('node:crypto'),{WebSocketServer}=require('ws'),C=require('../frontend/gomoku-core.js');
function attachGomoku(server,{allowedOrigins='',now=()=>Date.now()}={}){
 const rooms=new Map(),wss=new WebSocketServer({noServer:true,maxPayload:2048,perMessageDeflate:false});
 function send(ws,m){if(ws?.readyState===1){if(ws.bufferedAmount>1e6)return ws.close(1013);ws.send(JSON.stringify(m));}}
 function view(r,p){return{type:'state',version:1,code:r.code,you:p.id,host:r.host,phase:r.phase,game:r.game,deadline:r.deadline,now:now(),reason:r.reason,players:r.players.map(q=>({id:q.id,name:q.name,ready:q.ready,connected:!!q.ws,color:q.color}))};}
 function publish(r){for(const p of r.players)send(p.ws,view(r,p));}
 function host(r){if(!r.players.some(p=>p.id===r.host&&p.ws))r.host=r.players.find(p=>p.ws)?.id;}
 function finish(r,winner,reason){r.phase='finished';r.game.done=true;r.game.winner=winner;r.game.revision++;r.reason=reason;r.deadline=0;}
 function upgrade(req,socket,head){if(req.url!=='/gomoku-ws')return;const allowed=new Set(allowedOrigins.split(',').map(x=>x.trim()).filter(Boolean));allowed.add('http://'+req.headers.host);allowed.add('https://'+req.headers.host);if(!allowed.has(req.headers.origin)||wss.clients.size>=200)return socket.destroy();wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws));}server.on('upgrade',upgrade);
 wss.on('connection',ws=>{let r,p,count=0,windowAt=now();ws.alive=true;ws.on('pong',()=>ws.alive=true);const hello=setTimeout(()=>ws.close(1008,'Join timeout'),15000);
 ws.on('message',raw=>{try{if(now()-windowAt>=1000){windowAt=now();count=0;}if(++count>30)return ws.close(1008,'Rate limit');const m=JSON.parse(raw);if(m.type==='ping'){send(ws,{type:'pong'});return;}
 if(!r){if(!['create','join','resume'].includes(m.type))throw Error('방에 먼저 입장해주세요.');let target;if(m.type==='create'){if(rooms.size>=100)throw Error('현재 방이 가득 찼습니다.');let code;do{code=String(randomInt(100000,1000000));}while(rooms.has(code));target={code,players:[],phase:'lobby',game:C.create(),deadline:0,reason:'',emptyAt:null};}else target=rooms.get(String(m.code));if(!target)throw Error('방이 없습니다. 새 방에 입장해주세요.');let member;
 if(m.type==='resume'){member=target.players.find(q=>q.token===m.token);if(!member||member.gone!=null&&now()-member.gone>=60000)throw Error('재접속 시간이 지났습니다.');if(member.ws)throw Error('이미 연결된 참가자입니다.');}else{if(target.phase!=='lobby')throw Error('이미 시작한 방입니다.');if(target.players.length>=2)throw Error('최대 2명까지 입장할 수 있습니다.');const name=String(m.name||'').trim().replace(/[\x00-\x1f]/g,'').slice(0,12);if(!name)throw Error('닉네임을 입력해주세요.');member={id:randomUUID(),token:randomUUID(),name,ready:false,color:0};target.players.push(member);target.host??=member.id;}
 r=target;p=member;p.ws=ws;p.gone=null;r.emptyAt=null;rooms.set(r.code,r);clearTimeout(hello);host(r);send(ws,{type:'joined',code:r.code,token:p.token});publish(r);return;}
 if(m.type==='leave'){if(r.phase==='play')finish(r,3-p.color,'상대 기권');r.players=r.players.filter(q=>q!==p);p.ws=null;p.token=null;host(r);publish(r);if(!r.players.length)rooms.delete(r.code);r=null;p=null;send(ws,{type:'left'});return;}
 switch(m.type){case'ready':if(r.phase!=='lobby')throw Error('대기실에서 준비해주세요.');p.ready=!!m.ready;break;
 case'start':if(r.phase!=='lobby'||r.host!==p.id)throw Error('방장만 시작할 수 있습니다.');if(r.players.length!==2||r.players.some(q=>!q.ws||!q.ready))throw Error('두 명 모두 준비해주세요.');r.game=C.create();const black=randomInt(2);r.players.forEach((q,i)=>q.color=i===black?1:2);r.phase='play';r.deadline=now()+60000;r.reason='';break;
 case'play':if(!Number.isInteger(m.revision))throw Error('착수 정보가 올바르지 않습니다.');if(r.phase!=='play')throw Error('진행 중인 경기가 없습니다.');if(now()>=r.deadline){finish(r,3-r.game.turn,'시간 초과');break;}C.play(r.game,m.x,m.y,p.color,m.revision);if(r.game.done){r.phase='finished';r.deadline=0;r.reason=r.game.winner?'다섯 돌 완성':'무승부';}else r.deadline=now()+60000;break;
 case'resign':if(r.phase!=='play')throw Error('진행 중인 경기가 없습니다.');finish(r,3-p.color,'상대 기권');break;
 case'rematch':if(r.phase!=='finished'||r.host!==p.id)throw Error('종료 후 방장이 새 대기를 열 수 있습니다.');r.phase='lobby';r.game=C.create();r.reason='';r.players.forEach(q=>{q.ready=false;q.color=0;});break;
 default:throw Error('지원하지 않는 요청입니다.');}publish(r);
 }catch(e){send(ws,{type:'error',message:e.message});if(r)send(ws,view(r,p));}});
 ws.on('close',()=>{clearTimeout(hello);if(r&&p?.ws===ws){p.ws=null;p.gone=now();p.ready=false;host(r);if(!r.players.some(q=>q.ws))r.emptyAt=now();publish(r);}});ws.on('error',()=>{});
 });
 const tick=setInterval(()=>{for(const [code,r]of rooms){let changed=false;for(const p of [...r.players])if(!p.ws&&p.gone!=null&&now()-p.gone>=60000){if(r.phase==='play')finish(r,3-p.color,'상대 연결 종료');r.players=r.players.filter(q=>q!==p);changed=true;}if(r.phase==='play'&&now()>=r.deadline){finish(r,3-r.game.turn,'시간 초과');changed=true;}if(!r.players.length||r.emptyAt!=null&&now()-r.emptyAt>=120000){rooms.delete(code);continue;}if(changed){host(r);publish(r);}}},500);
 const heartbeat=setInterval(()=>{for(const ws of wss.clients){if(!ws.alive){ws.terminate();continue;}ws.alive=false;ws.ping();}},15000);
 return{rooms,view,close(){clearInterval(tick);clearInterval(heartbeat);server.removeListener('upgrade',upgrade);for(const ws of wss.clients)ws.terminate();wss.close();}};
}
module.exports={attachGomoku};
