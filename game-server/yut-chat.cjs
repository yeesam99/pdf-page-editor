'use strict';
const MAX_CHARS=2000,HISTORY_LIMIT=100;
function visible(m,p){return m.channel==='all'||m.audience?.includes(p.id);}
function publicMessage(m){return{id:m.id,at:m.at,channel:m.channel,sender:m.sender,name:m.name,text:m.text,system:!!m.system};}
function history(room,p){return(room.chat||[]).filter(m=>visible(m,p)).map(publicMessage);}
function append(room,message){room.chat??=[];room.chatSeq=(room.chatSeq||0)+1;const m={...message,id:room.chatSeq};room.chat.push(m);if(room.chat.length>HISTORY_LIMIT)room.chat.splice(0,room.chat.length-HISTORY_LIMIT);return m;}
function accept(room,p,input,now){if(typeof input.text!=='string')throw Error('메시지를 입력해주세요.');if(Array.from(input.text).length>MAX_CHARS)throw Error('메시지는 최대 2,000자까지 보낼 수 있습니다.');const text=input.text.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g,'').trim();if(!text)throw Error('메시지를 입력해주세요.');if(!['all','team'].includes(input.channel))throw Error('올바른 채팅 채널을 선택해주세요.');if(input.channel==='team'&&(room.options.mode!=='team'||![0,1].includes(p.team)))throw Error('팀 채팅은 팀전에서 사용할 수 있습니다.');p.chatTimes=(p.chatTimes||[]).filter(t=>now-t<10000);if(p.chatTimes.length>=5||p.chatTimes.length&&now-p.chatTimes.at(-1)<800)throw Error('잠시 후 보내주세요. 채팅은 10초에 5개까지 가능합니다.');p.chatTimes.push(now);return append(room,{at:now,channel:input.channel,sender:p.id,name:p.name,text,audience:input.channel==='team'?room.players.filter(q=>q.team===p.team).map(q=>q.id):null});}
module.exports={MAX_CHARS,HISTORY_LIMIT,visible,publicMessage,history,append,accept};
