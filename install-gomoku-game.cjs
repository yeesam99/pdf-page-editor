'use strict';
const fs=require('node:fs'),path=require('node:path');
process.chdir(__dirname);
const files=['frontend/gomoku-game.html','frontend/gomoku-game.css','frontend/gomoku-game.js','frontend/gomoku-core.js','game-server/gomoku-service.cjs','frontend/room-directory.js','frontend/room-directory.css'];
for(const f of files)if(!fs.existsSync(f))throw Error('필요 파일이 없습니다: '+f+' (방 목록 및 달무티 업데이트 후 적용해주세요.)');
const changes=[];
function patch(file,mutations){let text=fs.readFileSync(file,'utf8');for(const [marker,before,after]of mutations){if(text.includes(marker))continue;if(!text.includes(before))throw Error(file+'의 연결 위치를 찾지 못했습니다: '+marker);text=text.replace(before,after);}if(text!==fs.readFileSync(file,'utf8'))changes.push([file,text]);}
patch('game-server/server.cjs',[
 ["'gomoku-game.html'","const assets=new Set([","const assets=new Set(['gomoku-game.html','gomoku-game.css','gomoku-game.js','gomoku-core.js',"],
 ["const gomokuService="," const roomGames=new Map(["," const gomokuService=require('./gomoku-service.cjs').attachGomoku(server,{allowedOrigins});\n const roomGames=new Map(["],
 ["['gomoku',{rooms:","const roomGames=new Map([","const roomGames=new Map([\n   ['gomoku',{rooms:gomokuService.rooms,phase:'lobby',maxPlayers:2}],"],
 ["if(req.url==='/gomoku-ws')return;","server.on('upgrade',(req,socket,head)=>{","server.on('upgrade',(req,socket,head)=>{\n   if(req.url==='/gomoku-ws')return;"],
 ["gomokuService.close();","function close(){","function close(){gomokuService.close();"],
 ["dalmutiService,gomokuService,close","puyoService,dalmutiService,close","puyoService,dalmutiService,gomokuService,close"],
 ["'dalmuti','gomoku']","'penguin','dalmuti']","'penguin','dalmuti','gomoku']"]
]);
patch('frontend/arcade.html',[["href=\"gomoku-game.html\"",'<div class="lobby-grid">','<div class="lobby-grid"><a href="gomoku-game.html" class="game-card"><div class="game-art" style="background:#e9eddc;color:#374b3b">● ○ ●</div><span class="tag">NEW · ONLINE 2 · AI 연습</span><h2>몽글 오목</h2><p>한 수씩, 다섯을 향해.<br>친구와 대결하거나 AI와 차분하게 연습하세요.</p><div class="launch">작은 승부 시작 →</div></a>']]);
for(const [file,text]of changes){const backup=file+'.before-gomoku';if(!fs.existsSync(backup))fs.copyFileSync(file,backup);const tmp=file+'.gomoku-tmp';fs.writeFileSync(tmp,text);fs.renameSync(tmp,file);console.log('연결 완료: '+file);}console.log(changes.length?'오목 설치 완료':'이미 오목이 연결되어 있습니다.');
