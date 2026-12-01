'use strict';
const fs=require('node:fs'),path=require('node:path');
const file=path.join(__dirname,'game-server/rooms.cjs');
const before='p.ack=msg.seq;if(this.now()-p.lastInput<12)return;p.lastInput=this.now();apply(p.game,msg.action);';
const after='apply(p.game,msg.action);p.ack=msg.seq;p.lastInput=this.now();';
const s=fs.readFileSync(file,'utf8');
if(s.includes(after)){console.log('이미 적용되어 있습니다.');process.exit(0);}
if(s.split(before).length!==2)throw Error('현재 서버 소스 구조가 다릅니다. 자동 변경을 중단합니다.');
fs.writeFileSync(file,s.replace(before,after));console.log('블록 입력 누락 수정 완료');
