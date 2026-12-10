'use strict';
const fs=require('node:fs');process.chdir(__dirname);
for(const file of ['frontend/roach-game.html','frontend/roach-game.css','frontend/roach-game.js','frontend/roach-core.js','game-server/roach-service.cjs','game-server/roach-chat.cjs','frontend/room-directory.js','frontend/room-directory.css'])if(!fs.existsSync(file))throw Error('필요 파일이 없습니다: '+file+' (기존 게임 프로젝트에 ZIP 전체를 덮어써주세요.)');
const changes=[];
function patch(file,mutations){let text=fs.readFileSync(file,'utf8');for(const [marker,before,after]of mutations){if(text.includes(marker))continue;if(!text.includes(before))throw Error(file+'에서 연결 위치를 찾지 못했습니다: '+marker+' (아직 파일을 변경하지 않았습니다.)');text=text.replace(before,after);}if(text!==fs.readFileSync(file,'utf8'))changes.push([file,text]);}
patch('game-server/server.cjs',[
 ["'roach-game.html'","const assets=new Set([","const assets=new Set(['roach-game.html','roach-game.css','roach-game.js','roach-core.js',"],
 ["const roachService="," const roomGames=new Map(["," const roachService=require('./roach-service.cjs').attachRoach(server,{allowedOrigins});\n const roomGames=new Map(["],
 ["['roach',{rooms:","const roomGames=new Map([","const roomGames=new Map([\n   ['roach',{rooms:roachService.rooms,phase:'lobby',maxPlayers:6}],"],
 ["if(req.url==='/roach-ws')return;","server.on('upgrade',(req,socket,head)=>{","server.on('upgrade',(req,socket,head)=>{\n   if(req.url==='/roach-ws')return;"],
 ["roachService.close();","function close(){","function close(){roachService.close();"],
 ["yutService,roachService,close","yutService,close","yutService,roachService,close"],
 ["'yut','roach']","'gomoku','yut']","'gomoku','yut','roach']"]
]);
patch('frontend/arcade.html',[["href=\"roach-game.html\"",'<div class="lobby-grid">','<div class="lobby-grid"><a href="roach-game.html" class="game-card"><div class="game-art" style="background:#204f43;color:#f0d7a4">🪳 쉿, 진짜일까?</div><span class="tag">NEW · ONLINE 2–6 · BLUFF & CHAT</span><h2>몽글 블러프</h2><p>테이블을 둘러앉아 수상한 카드 한 장.<br>바퀴벌레 포커 · 속이고, 의심하고, 넘겨요.</p><div class="launch">테이블에 앉기 →</div></a>']]);
for(const [file,text]of changes){if(!fs.existsSync(file+'.before-roach'))fs.copyFileSync(file,file+'.before-roach');fs.writeFileSync(file+'.roach-tmp',text);fs.renameSync(file+'.roach-tmp',file);console.log('연결 완료: '+file);}console.log(changes.length?'몽글 블러프 설치 완료':'이미 몽글 블러프가 연결되어 있습니다.');
