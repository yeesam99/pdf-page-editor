'use strict';
const {randomInt,randomUUID}=require('node:crypto'),{WebSocketServer}=require('ws'),C=require('../frontend/yut-core.js'),Chat=require('./yut-chat.cjs');
function attachYut(server,{allowedOrigins='',now=()=>Date.now()}={}){
 const rooms=new Map(),wss=new WebSocketServer({noServer:true,maxPayload:16384,perMessageDeflate:false}),random=()=>randomInt(0x1000000)/0x1000000;
 function send(ws,m){if(ws?.readyState===1){if(ws.bufferedAmount>2e6)return ws.close(1013);ws.send(JSON.stringify(m));}}
 function view(r,p){return{type:'state',version:1,code:r.code,you:p.id,host:r.host,phase:r.phase,options:r.options,game:r.game,deadline:r.deadline,now:now(),players:r.players.map(q=>({id:q.id,name:q.name,team:q.team,ready:q.ready,connected:!!q.ws,auto:!!q.auto}))};}
 function publish(r){for(const p of r.players)send(p.ws,view(r,p));}
 function chat(r,m){for(const p of r.players)if(Chat.visible(m,p))send(p.ws,{type:'chat',message:Chat.publicMessage(m)});}
 function notice(r,text){chat(r,Chat.append(r,{at:now(),channel:'all',sender:null,name:'게임 알림',text,system:true}));}
 function host(r){if(!r.players.some(p=>p.id===r.host&&p.ws))r.host=r.players.find(p=>p.ws)?.id;}
 function acted(r,name){r.deadline=r.game.done?0:now()+45000;r.phase=r.game.done?'finished':'play';notice(r,name+' · '+r.game.event);if(r.game.done){const winner=r.options.mode==='team'?(r.game.winner===0?'빨강 팀':'파랑 팀'):r.game.players.find(p=>p.side===r.game.winner).name;notice(r,winner+' 우승!');}r.autoAt=now()+1000;publish(r);}
 function upgrade(req,socket,head){if(req.url!=='/yut-ws')return;const allowed=new Set(allowedOrigins.split(',').map(x=>x.trim()).filter(Boolean));allowed.add('http://'+req.headers.host);allowed.add('https://'+req.headers.host);if(!allowed.has(req.headers.origin)||wss.clients.size>=200)return socket.destroy();wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws));}server.on('upgrade',upgrade);
 wss.on('connection',ws=>{let r,p,count=0,windowAt=now();ws.alive=true;ws.on('pong',()=>ws.alive=true);const hello=setTimeout(()=>ws.close(1008,'Join timeout'),15000);
 ws.on('message',raw=>{let m;try{if(now()-windowAt>=1000){windowAt=now();count=0;}if(++count>30)return ws.close(1008,'Rate limit');m=JSON.parse(raw);if(m.type==='ping'){send(ws,{type:'pong'});return;}
 if(!r){if(!['create','join','resume'].includes(m.type))throw Error('방에 먼저 입장해주세요.');let target;
 if(m.type==='create'){if(rooms.size>=50)throw Error('현재 방이 가득 찼습니다.');let code;do{code=String(randomInt(100000,1000000));}while(rooms.has(code));target={code,players:[],phase:'lobby',options:C.options(m.options),game:null,deadline:0,emptyAt:null,chat:[],chatSeq:0};}else target=rooms.get(String(m.code));if(!target)throw Error('방이 없습니다.');let member;
 if(m.type==='resume'){member=target.players.find(q=>q.token===m.token&&typeof m.token==='string');if(!member)throw Error('다시 입장할 수 없는 방입니다.');if(member.ws){const previous=member.ws;member.ws=null;previous.close(1000,'Session resumed');}}else{if(target.phase!=='lobby')throw Error('이미 시작한 방입니다.');if(target.players.length>=4)throw Error('최대 4명까지 입장할 수 있습니다.');const name=String(m.name||'').trim().replace(/[\x00-\x1f]/g,'').slice(0,12);if(!name)throw Error('닉네임을 입력해주세요.');const n0=target.players.filter(q=>q.team===0).length,n1=target.players.filter(q=>q.team===1).length;member={id:randomUUID(),token:randomUUID(),name,ready:false,team:n0<=n1?0:1,auto:false};target.players.push(member);target.host??=member.id;}
 r=target;p=member;p.ws=ws;p.gone=null;p.auto=false;r.emptyAt=null;rooms.set(r.code,r);clearTimeout(hello);host(r);send(ws,{type:'joined',code:r.code,token:p.token});publish(r);send(ws,{type:'chat_history',messages:Chat.history(r,p)});if(m.type!=='resume')notice(r,p.name+'님이 입장했습니다.');return;}
 if(p.ws!==ws)throw Error('다른 창에서 재접속했습니다.');
 if(m.type==='chat'){const msg=Chat.accept(r,p,m,now());chat(r,msg);send(ws,{type:'chat_sent',requestId:typeof m.requestId==='string'?m.requestId.slice(0,40):'',id:msg.id});return;}
 if(m.type==='leave'){const old=r;notice(r,p.name+'님이 나갔습니다.'+(r.phase==='play'?' 자동 진행으로 전환합니다.':''));if(r.phase==='play'){p.auto=true;p.token=null;p.ws=null;p.gone=now();}else r.players=r.players.filter(q=>q!==p);host(r);if(!r.players.some(q=>q.ws))r.emptyAt=now();publish(r);r=null;p=null;send(ws,{type:'left'});return;}
 switch(m.type){case'options':if(r.phase!=='lobby'||r.host!==p.id)throw Error('방장만 대기실에서 설정할 수 있습니다.');r.options=C.options(m.options);r.players.forEach(q=>q.ready=false);notice(r,'방 설정이 변경되었습니다. 다시 준비해주세요.');break;
 case'team':if(r.phase!=='lobby'||r.options.mode!=='team'||![0,1].includes(m.team))throw Error('대기실에서 팀을 선택해주세요.');p.team=m.team;r.players.forEach(q=>q.ready=false);break;
 case'ready':if(r.phase!=='lobby')throw Error('대기실에서 준비해주세요.');p.ready=!!m.ready;break;
 case'start':if(r.phase!=='lobby'||r.host!==p.id)throw Error('방장만 시작할 수 있습니다.');if(r.players.length<2||r.players.some(q=>!q.ws||!q.ready))throw Error('두 명 이상 모두 준비해주세요.');r.game=C.create(r.players,r.options,randomInt(r.players.length));r.phase='play';r.deadline=now()+45000;r.autoAt=now()+1000;notice(r,'경기 시작! '+r.game.players[r.game.turn].name+'님이 먼저 던집니다.');break;
 case'roll':case'move':if(r.phase!=='play'||r.game.players[r.game.turn].id!==p.id)throw Error('내 차례가 아닙니다.');if(!Number.isInteger(m.revision)||m.revision!==r.game.revision)throw Error('말판이 바뀌었습니다. 다시 선택해주세요.');if(p.actionAt!=null&&now()-p.actionAt<350)throw Error('이전 동작을 마친 뒤 시도해주세요.');if(m.type==='roll')C.roll(r.game,random);else C.move(r.game,p.id,m);p.actionAt=now();acted(r,p.name);return;
 case'rematch':if(r.phase!=='finished'||r.host!==p.id)throw Error('종료 후 방장이 다시 대기를 열 수 있습니다.');r.players=r.players.filter(q=>q.ws);r.players.forEach(q=>{q.ready=false;q.auto=false;});r.phase='lobby';r.game=null;notice(r,'새 경기를 준비합니다.');break;
 default:throw Error('지원하지 않는 요청입니다.');}publish(r);
 }catch(e){send(ws,{type:'error',scope:m?.type==='chat'?'chat':'game',requestId:typeof m?.requestId==='string'?m.requestId.slice(0,40):'',message:e.message});if(r&&p&&m?.type!=='chat')send(ws,view(r,p));}});
 ws.on('close',()=>{clearTimeout(hello);if(r&&p?.ws===ws){p.ws=null;p.gone=now();p.ready=false;host(r);if(!r.players.some(q=>q.ws))r.emptyAt=now();publish(r);}});ws.on('error',()=>{});
 });
 const tick=setInterval(()=>{for(const [code,r]of rooms){let changed=false;for(const p of [...r.players])if(!p.ws&&p.gone!=null&&now()-p.gone>=60000&&!p.auto){if(r.phase==='play'){p.auto=true;notice(r,p.name+'님을 자동 진행으로 전환합니다.');}else r.players=r.players.filter(q=>q!==p);changed=true;}
 if(!r.players.some(p=>p.ws)){if(r.emptyAt==null)r.emptyAt=now();if(!r.players.length||now()-r.emptyAt>=120000)rooms.delete(code);continue;}
 if(r.phase==='play'){const current=r.players.find(p=>p.id===r.game.players[r.game.turn].id);if(now()>=r.deadline||current.auto&&now()>=r.autoAt){C.auto(r.game,random);acted(r,current.name+' (자동)');changed=false;}}if(changed){host(r);publish(r);}}},500);
 const heartbeat=setInterval(()=>{for(const ws of wss.clients){if(!ws.alive){ws.terminate();continue;}ws.alive=false;ws.ping();}},15000);
 return{rooms,view,close(){clearInterval(tick);clearInterval(heartbeat);server.removeListener('upgrade',upgrade);for(const ws of wss.clients)ws.terminate();wss.close();}};
}
module.exports={attachYut};
