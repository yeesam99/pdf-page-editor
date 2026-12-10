'use strict';
const fs=require('node:fs');process.chdir(__dirname);
for(const file of ['frontend/yut-game.html','frontend/yut-game.css','frontend/yut-game.js','frontend/yut-core.js','game-server/yut-service.cjs','game-server/yut-chat.cjs','frontend/room-directory.js','frontend/room-directory.css'])if(!fs.existsSync(file))throw Error('필요 파일이 없습니다: '+file+' (오목 및 방 목록 업데이트 후 적용해주세요.)');
const changes=[];
function patch(file,mutations){let text=fs.readFileSync(file,'utf8');for(const [marker,before,after]of mutations){if(text.includes(marker))continue;if(!text.includes(before))throw Error(file+'에서 연결 위치를 찾지 못했습니다: '+marker);text=text.replace(before,after);}if(text!==fs.readFileSync(file,'utf8'))changes.push([file,text]);}
patch('game-server/server.cjs',[
 ["'yut-game.html'","const assets=new Set([","const assets=new Set(['yut-game.html','yut-game.css','yut-game.js','yut-core.js',"],
 ["const yutService="," const roomGames=new Map(["," const yutService=require('./yut-service.cjs').attachYut(server,{allowedOrigins});\n const roomGames=new Map(["],
 ["['yut',{rooms:","const roomGames=new Map([","const roomGames=new Map([\n   ['yut',{rooms:yutService.rooms,phase:'lobby',maxPlayers:4}],"],
 ["if(req.url==='/yut-ws')return;","server.on('upgrade',(req,socket,head)=>{","server.on('upgrade',(req,socket,head)=>{\n   if(req.url==='/yut-ws')return;"],
 ["yutService.close();","function close(){","function close(){yutService.close();"],
 ["gomokuService,yutService,close","gomokuService,close","gomokuService,yutService,close"],
 ["'gomoku','yut']","'dalmuti','gomoku']","'dalmuti','gomoku','yut']"]
]);
patch('frontend/arcade.html',[["href=\"yut-game.html\"",'<div class="lobby-grid">','<div class="lobby-grid"><a href="yut-game.html" class="game-card"><div class="game-art" style="background:#eee9d8;color:#75825a">✣ 도 개 걸</div><span class="tag">NEW · ONLINE 2–4 · TEAM & CHAT</span><h2>몽글 윷놀이</h2><p>말을 업고, 행운을 나누는 한 바퀴.<br>친구와 채팅하며 개인전과 팀전을 즐겨요.</p><div class="launch">우리 윷판에 모이기 →</div></a>']]);
for(const [file,text]of changes){if(!fs.existsSync(file+'.before-yut'))fs.copyFileSync(file,file+'.before-yut');fs.writeFileSync(file+'.yut-tmp',text);fs.renameSync(file+'.yut-tmp',file);console.log('연결 완료: '+file);}console.log(changes.length?'윷놀이 설치 완료':'이미 윷놀이가 연결되어 있습니다.');
