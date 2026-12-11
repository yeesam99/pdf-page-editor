'use strict';
const C=RoachCore,$=id=>document.getElementById(id),KEY='mongle-roach-v1',AVATARS=['🐻','🐰','🐱','🐼','🦊','🐶'];
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
let state=null,localGame=null,mode='',ws=null,connected=false,busy=false,selectedCard=null,selectedClaim=null,selectedTarget=null,lastRevision=-1,lastEvent=null,offset=0,retryTimer,retryUntil=0,aiTimer,chatPending=null,chatTimeout,chatSeq=0,localSeq=0,chatOpen=false,unread=0,messages=[],flight=null,flightTimer;
const bubbles=new Map(),bubbleTimers=new Map();
const name=id=>state?.players.find(p=>p.id===id)?.name||'친구';
function status(text,error=false){$('status').textContent=text;$('status').classList.toggle('error',error);}
function stored(){try{return JSON.parse(sessionStorage.getItem(KEY));}catch{return null;}}
function clearStored(){try{sessionStorage.removeItem(KEY);}catch{}}
function entryBusy(on){for(const id of ['create','join','practice'])$(id).disabled=on;}
function mine(){return !!state&&state.phase==='play'&&state.game?.turn===state.you&&state.game.stage!=='reveal'&&!busy&&(mode==='practice'||connected);}
function send(m){if(!connected||ws?.readyState!==1){status('연결 복구 후 다시 시도해주세요.',true);return false;}ws.send(JSON.stringify(m));return true;}
function clearSelection(){selectedCard=null;selectedClaim=null;selectedTarget=null;}
function resetUI(){clearSelection();lastRevision=-1;lastEvent=null;messages=[];bubbles.clear();for(const t of bubbleTimers.values())clearTimeout(t);bubbleTimers.clear();clearTimeout(chatTimeout);chatPending=null;clearTimeout(flightTimer);flight?.cancel();flight=null;$('card-flight').hidden=true;unread=0;$('unread').textContent='0';$('chat-input').value='';$('chat-error').textContent='';}
function connect(request){
 clearTimeout(retryTimer);const old=ws;ws=null;old?.close();mode='online';connected=false;busy=false;entryBusy(true);status('테이블에 연결하고 있어요…');
 const base=(window.BLOCK_ONLINE_SERVER||location.origin).replace(/^http/,'ws').replace(/\/$/,'');const socket=new WebSocket(base+'/roach-ws');ws=socket;
 const timeout=setTimeout(()=>socket.close(),12000);
 socket.onopen=()=>socket.send(JSON.stringify(request));
 socket.onmessage=e=>{
  if(ws!==socket)return;let m;try{m=JSON.parse(e.data);}catch{return;}
  if(m.type==='error'){
   if(m.scope==='chat'){chatPending=null;clearTimeout(chatTimeout);$('chat-error').textContent=m.message;updateChatInput();return;}
   busy=false;status(m.message,true);
   if(!connected){clearTimeout(timeout);clearStored();ws=null;socket.close();$('entry').hidden=false;$('room').hidden=true;entryBusy(false);}else render();return;
  }
  if(m.type==='joined'){clearTimeout(timeout);connected=true;retryUntil=Date.now()+60000;try{sessionStorage.setItem(KEY,JSON.stringify({code:m.code,token:m.token}));}catch{}status('연결됨 · 서로의 한마디에 귀를 기울여보세요.');return;}
  if(m.type==='state'){
   if(m.version!==1){status('사이트와 게임 서버를 함께 업데이트해주세요.',true);return;}
   state=m;offset=m.now-Date.now();busy=false;acceptState();return;
  }
  if(m.type==='left'){exit();return;}
  if(m.type==='chat_history'){messages=m.messages.slice(-100);renderChat(true);return;}
  if(m.type==='chat'){receiveChat(m.message);return;}
  if(m.type==='chat_sent'&&chatPending?.id===m.requestId){if($('chat-input').value===chatPending.text)$('chat-input').value='';chatPending=null;clearTimeout(chatTimeout);$('chat-error').textContent='';updateChatInput();}
 };
 socket.onclose=e=>{
  clearTimeout(timeout);if(ws!==socket)return;connected=false;busy=false;chatPending=null;clearTimeout(chatTimeout);render();
  if(e.reason==='Session resumed'){ws=null;clearStored();$('entry').hidden=false;$('room').hidden=true;entryBusy(false);status('다른 창에서 접속했습니다. 한 창에서 플레이해주세요.',true);return;}
  const s=stored();if(s&&Date.now()<retryUntil){status('연결 복구 중 · 게임 시간은 계속 흐릅니다.',true);retryTimer=setTimeout(()=>connect({type:'resume',...s}),1800);}
  else{clearStored();$('entry').hidden=false;$('room').hidden=true;$('chat-toggle').hidden=true;entryBusy(false);status('연결을 확인하고 다시 입장해주세요.',true);}
 };
 socket.onerror=()=>status('게임 서버 연결을 확인해주세요.',true);
}
function acceptState(){
 if(lastRevision!==state.game?.revision){clearSelection();lastRevision=state.game?.revision;}
 $('entry').hidden=true;$('room').hidden=false;$('chat-toggle').hidden=false;
 handleEvent();render();
}
function practice(){
 clearTimeout(aiTimer);clearTimeout(retryTimer);resetUI();const old=ws;ws=null;old?.close();clearStored();mode='practice';connected=false;busy=false;
 const n=Number($('practice-count').value),players=Array.from({length:n},(_,i)=>({id:i?'ai'+i:'human',name:i?['모모','두리','보리','루루','코코'][i-1]:'나',connected:true,ready:true,auto:i>0}));
 localGame=C.create(players);state={you:'human',host:'human',code:'',players,phase:'play',game:C.view(localGame,'human'),deadline:0};acceptState();status('AI 연습 · 내 차례에는 시간 제한이 없어요.');localNotice('친구들과 둘러앉았어요. 내 손패에서 한 장을 골라주세요.');
}
function syncLocal(){state.game=C.view(localGame,state.you);state.phase=localGame.done?'finished':'play';acceptState();scheduleAI();}
function scheduleAI(){
 clearTimeout(aiTimer);if(mode!=='practice'||!localGame||localGame.done)return;
 if(localGame.stage==='reveal')aiTimer=setTimeout(()=>{C.advance(localGame);syncLocal();},2400);
 else if(localGame.turn!==state.you)aiTimer=setTimeout(()=>{C.auto(localGame);syncLocal();},1500);
}
function act(type,data={}){
 if(!mine())return;const m={type,...data,revision:state.game.revision};
 if(mode==='practice'){try{C.act(localGame,state.you,m);syncLocal();}catch(e){status(e.message,true);}}
 else if(send(m)){busy=true;render();}
}
function exit(){clearTimeout(aiTimer);clearTimeout(retryTimer);const old=ws;ws=null;old?.close();clearStored();resetUI();state=null;localGame=null;mode='';connected=false;busy=false;chatOpen=false;$('chat-panel').classList.remove('open');$('entry').hidden=false;$('room').hidden=true;$('chat-toggle').hidden=true;entryBusy(false);status('다음 테이블에서 또 만나요.');}
function order(){if(!state)return[];const i=state.players.findIndex(p=>p.id===state.you);return [...state.players.slice(i),...state.players.slice(0,i)];}
function positions(){const list=order(),layouts={1:[[50,87]],2:[[50,87],[50,14]],3:[[50,87],[17,27],[83,27]],4:[[50,87],[14,49],[50,14],[86,49]],5:[[50,87],[14,63],[23,20],[77,20],[86,63]],6:[[50,87],[13,65],[17,26],[50,13],[83,26],[87,65]]};return new Map(list.map((p,i)=>[p.id,layouts[list.length][i]]));}
function setBubble(id,text,kind='chat',duration=5500){if(!id)return;clearTimeout(bubbleTimers.get(id));bubbles.set(id,{text,kind});bubbleTimers.set(id,setTimeout(()=>{bubbles.delete(id);if(state)renderSeats();},duration));}
function handleEvent(){
 const e=state.game?.event;if(!e){lastEvent=state.game?0:null;return;}if(e.id===lastEvent)return;const first=lastEvent===null;lastEvent=e.id;
 if(e.kind==='offer'||e.kind==='pass'){setBubble(e.from,'이건 '+C.TYPES[e.claim].name+'야!','claim',9000);if(!first)animateCard(e.from,e.to);}
 if(e.kind==='peek')setBubble(e.from,'잠깐, 나만 보고 넘길게 👀','claim');
 if(e.kind==='answer'){setBubble(e.to,e.believe?'맞아, 진짜야!':'아니, 거짓말이야!','claim');setBubble(e.owner,e.correct?'들켰다… 내가 가져갈게 😅':'앗, 잘못 짚었네! 😵','chat');}
}
function animateCard(from,to){
 const coords=positions(),a=coords.get(from),b=coords.get(to),card=$('card-flight');clearTimeout(flightTimer);flight?.cancel();if(!a||!b||!card.animate||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){card.hidden=true;return;}
 card.hidden=false;flight=card.animate([{left:a[0]+'%',top:a[1]+'%',opacity:1},{left:'50%',top:'47%',opacity:1,offset:.45},{left:b[0]+'%',top:b[1]+'%',opacity:0}],{duration:650,easing:'ease-in-out'});
 flight.onfinish=()=>{card.hidden=true;flight=null;};flightTimer=setTimeout(()=>{card.hidden=true;},750);
}
function composeStep(){if(!canCompose())return 0;if(state.game.stage==='offer'&&selectedCard===null)return 1;if(selectedTarget===null)return 2;if(selectedClaim===null)return 3;return 4;}
function canCompose(){return mine()&&['offer','pass'].includes(state.game.stage);}
function renderSeats(){
 if(!state)return;const wrap=$('seats'),g=state.game,coords=positions();wrap.replaceChildren();
 for(const [i,p]of state.players.entries()){
  const q=g?.players.find(q=>q.id===p.id),[x,y]=coords.get(p.id),available=composeStep()===2&&g.targets.includes(p.id),s=el('div','seat'+(p.id===state.you?' self':'')+(g?.turn===p.id&&state.phase==='play'?' active':'')+(!p.connected?' offline':'')+(y<22?' top-seat':'')+(x<25?' left-seat':x>75?' right-seat':'')+(available?' pickable':'')+(selectedTarget===p.id?' picked':''));
  s.style.setProperty('--x',x+'%');s.style.setProperty('--y',y+'%');s.style.setProperty('--seat-color',C.COLORS[i]);s.dataset.player=p.id;
  if(available){const b=el('button','seat-target');b.type='button';b.setAttribute('aria-label',p.name+'에게 카드 건네기 선택');b.onclick=()=>{selectedTarget=p.id;selectedClaim=null;render();};s.append(b);}
  const body=el('div','seat-body'),avatar=el('div','avatar',AVATARS[i]),info=el('div','seat-info');avatar.setAttribute('aria-hidden','true');info.append(el('strong','seat-name',p.name+(p.id===state.you&&p.name!=='나'?' · 나':'')),el('span','seat-meta',state.phase==='lobby'?(p.ready?'✓ 준비 완료':'준비 중'):!p.connected?'재접속 대기':q?'손패 '+q.handCount+'장'+(p.auto?' · AI':''):''));body.append(avatar,info);s.append(body);
  if(q){const fan=el('div','held-cards');fan.setAttribute('aria-hidden','true');for(let j=0;j<Math.min(q.handCount,7);j++)fan.append(el('i'));s.append(fan);const pile=el('div','collection');for(const [t,n]of q.pile.entries())if(n){const c=el('span','pile-chip'+(n>=g.limit-1?' danger':''));c.style.setProperty('--animal',C.TYPES[t].color);c.append(el('span','',C.TYPES[t].icon),el('b','',n));c.title=C.TYPES[t].name+' '+n+'장'+(n>=g.limit-1?' · 위험!':'');c.setAttribute('aria-label',c.title);pile.append(c);}s.append(pile);}
  const bubble=bubbles.get(p.id);if(bubble)s.append(el('div','bubble'+(bubble.kind==='claim'?' claim-bubble':''),bubble.text));wrap.append(s);
 }
}
function renderCenter(){
 const g=state.game,card=$('table-card');card.replaceChildren();card.className='table-card back';$('center-caption').textContent='';$('center-detail').textContent='';$('chain').textContent='';
 if(!g){card.append(el('span','','✦'));$('center-message').textContent='모두 준비하면 시작해요';$('center-detail').textContent='친구 2~6명과 함께';return;}
 if(g.stage==='reveal'){
  const r=g.lastReveal,t=C.TYPES[r.actual];card.className='table-card revealing';card.append(el('span','',t.icon),el('small','',t.name));$('center-caption').textContent='카드 공개';$('center-message').textContent=r.correct?'추리 성공!':'앗, 추리 실패!';$('center-detail').textContent=name(r.owner)+'님이 '+t.name+' 카드를 받았어요.';return;
 }
 card.append(el('span','','?'));
 if(g.active){const a=g.active;$('center-caption').textContent=name(a.from)+' → '+name(a.to);$('center-message').textContent='“이건 '+C.TYPES[a.claim].name+'야!”';$('center-detail').textContent=g.stage==='pass'?name(g.turn)+'님이 몰래 확인하고 있어요':name(g.turn)+'님, 믿을까요?';$('chain').textContent='확인한 사람 '+a.seen.length+'명 · 남은 전달 상대 '+g.targets.length+'명';}
 else{$('center-message').textContent=g.turn===state.you?'내 차례예요':name(g.turn)+'님이 카드를 고르고 있어요';$('center-detail').textContent=g.turn===state.you?'아래 안내를 따라 카드를 보내보세요 ↓':'친구가 누구에게 보낼지 지켜보세요.';}
}
function renderHand(){
 const g=state.game,hand=$('hand'),can=composeStep()===1;hand.replaceChildren();
 // One choice per creature keeps duplicate cards from becoming a horizontal wall.
 for(const [type,t]of C.TYPES.entries()){
  const cards=g?.hand.filter(c=>c.type===type)||[];if(!cards.length)continue;
  const c=cards[0],b=el('button','critter-card'+(cards.some(c=>c.id===selectedCard)?' selected':''));b.type='button';b.style.setProperty('--animal',t.color);b.append(el('span','animal-icon',t.icon),el('strong','',t.name),el('small','',cards.length+'장'));b.disabled=!can;b.setAttribute('aria-label',t.name+' '+cards.length+'장 중 한 장 선택');b.setAttribute('aria-pressed',String(cards.some(c=>c.id===selectedCard)));b.onclick=()=>{if(!can)return;selectedCard=c.id;selectedTarget=null;selectedClaim=null;render();};hand.append(b);
 }
 const show=!!g&&(can||(!mine()&&state.phase==='play'&&g.stage!=='reveal'));
 $('hand-panel').hidden=!show;$('hand-title').textContent=can?'보낼 카드 한 장을 누르세요':'내 카드 · 나에게만 보여요';$('hand-count').textContent=g?'남은 손패 '+g.hand.length+'장':'';
 $('selected-label').textContent=can?'같은 동물은 한 칸에 모았어요':'';
 if(g&&!g.hand.length)hand.append(el('p','','내 카드가 없어요. 새 카드를 내야 할 때가 오면 패배해요.'));
}
function renderActions(){
 const g=state.game,active=mine(),step=composeStep(),compose=step>0,passing=g?.stage==='pass';
 $('compose').hidden=!compose;$('steps').hidden=!compose;$('step-card').hidden=passing;
 for(const [id,n]of [['step-card',1],['step-target',2],['step-claim',3]]){
  const b=$(id);b.classList.toggle('current',step===n||(n===3&&step===4));b.classList.toggle('complete',step>n);b.disabled=!compose||n===2&&!passing&&selectedCard===null||n===3&&selectedTarget===null;b.setAttribute('aria-current',step===n?'step':'false');
 }
 $('step-target').textContent=passing?'1. 넘길 상대':'2. 상대 고르기';$('step-claim').textContent=passing?'2. 말할 동물':'3. 말할 동물 고르기';
 const titles={1:'① 아래에서 보낼 카드 한 장을 누르세요',2:passing?'① 카드를 넘길 친구를 고르세요':'② 카드를 받을 친구를 고르세요',3:passing?'② 어떤 동물이라고 말할까요?':'③ 어떤 동물이라고 말할까요?',4:'선택 완료! 아래 내용을 확인하고 보내세요'};
 $('action-title').textContent=busy?'카드를 보내고 있어요…':state.phase==='lobby'?'준비 버튼을 누르면 시작할 수 있어요':state.phase==='finished'?'한 판 끝! 다시 모일까요?':g.stage==='reveal'?'누가 카드를 받을까요?':!active?'지금은 '+name(g.turn)+'님의 차례예요':compose?titles[step]:'상대가 말한 동물이 맞는지 골라주세요';
 $('action-hint').textContent=state.phase==='lobby'?'모두 준비한 뒤 방장이 시작해요.':state.phase==='finished'?'같은 동물을 모으면 불리해요. 다음에는 잘 넘겨보세요.':busy?'같은 버튼을 다시 누르지 않아도 돼요.':g.stage==='reveal'?name(g.lastReveal.owner)+'님이 카드를 받았어요. 받은 사람이 다음 카드를 내요.':!active?'지금은 누르지 않아도 돼요. 공개 카드와 친구의 말을 살펴보세요.':step===1?'이 카드를 상대에게 보내게 돼요. 아직 상대에게 그림은 보이지 않아요.':step===2?'선택한 친구가 내 말을 믿을지 판단하게 돼요.':step===3?'진짜 그림대로 말해도 되고, 다른 동물이라고 속여도 돼요.':step===4?'위의 단계 버튼을 누르면 선택을 바꿀 수 있어요.':'상대는 진짜를 말했을 수도, 거짓말을 했을 수도 있어요.';
 const respond=active&&g.stage==='respond';$('response-actions').hidden=!respond;
 const claim=g?.active?C.TYPES[g.active.claim]:null;
 $('response-question').textContent=respond?name(g.active.from)+'님이 “'+claim.name+'”라고 했어요.':'';
 $('believe-label').textContent=claim?claim.icon+' '+claim.name+' 맞아요':'그 동물이 맞아요';$('doubt-label').textContent=claim?'다른 동물이에요':'그 동물이 아니에요';
 for(const id of ['believe','doubt'])$(id).disabled=!respond;
 const passAllowed=respond&&g.targets.length>0&&state.players.length>2;$('peek').disabled=!passAllowed;
 $('peek-reason').textContent=respond&&!passAllowed?(state.players.length===2?'2인전에서는 넘길 수 없어요. 위의 두 가지 중 골라주세요.':'다른 친구들은 이미 이 카드를 봤어요. 위의 두 가지 중 골라주세요.'):'';
 $('private-peek').hidden=!(active&&passing);$('private-peek').replaceChildren();
 if(active&&passing){const t=C.TYPES[g.active.knownType];$('private-peek').append(el('span','',t.icon),document.createTextNode('실제 그림: '+t.name+' · 나만 확인했어요. 이제 다른 친구에게 넘겨주세요.'));}
 $('target-step').hidden=step!==2;$('claim-step').hidden=step!==3;$('send-review').hidden=step!==4;
 $('claims').replaceChildren();$('targets').replaceChildren();
 const actual=passing?g?.active?.knownType:g?.hand.find(c=>c.id===selectedCard)?.type;
 if(step===2)for(const id of g.targets){const i=state.players.findIndex(p=>p.id===id),b=el('button','',AVATARS[i]+' '+name(id));b.type='button';b.style.setProperty('--seat-color',C.COLORS[i]);b.onclick=()=>{selectedTarget=id;selectedClaim=null;render();};$('targets').append(b);}
 if(step===3){$('claim-help').textContent='실제 그림은 '+C.TYPES[actual].name+'예요. '+name(selectedTarget)+'님에게 할 말을 골라주세요.';
  for(const [i,t]of C.TYPES.entries()){const b=el('button','');b.type='button';b.append(el('span','',t.icon),el('strong','',t.name),el('small','',i===actual?'진짜로 말하기':'다른 동물로 속이기'));b.onclick=()=>{selectedClaim=i;render();};$('claims').append(b);}
 }
 $('review-actual').textContent=step===4?'나만 아는 실제 카드: '+C.TYPES[actual].icon+' '+C.TYPES[actual].name:'';
 $('review-speech').textContent=step===4?name(selectedTarget)+'님, “이건 '+C.TYPES[selectedClaim].name+'야!”':'';
 $('review-explanation').textContent=step===4?(actual===selectedClaim?'진짜대로 말하는 거예요. 상대가 “다른 동물”이라고 하면 상대가 받아요.':'거짓말하는 거예요. 상대가 내 말을 믿으면 상대가 받아요.'):'';
 $('submit').disabled=!compose||step!==4;$('submit').textContent=step===4?name(selectedTarget)+'님에게 카드 보내기 →':'카드 보내기 →';
 $('goal-text').textContent='같은 동물을 '+(g?.limit|| (state.players.length===2?5:4))+'장 받으면 패배해요.';
}
function render(){
 globalThis.MongleResult?.update('roach',state);
 if(!state)return;const practice=mode==='practice',host=state.host===state.you,g=state.game,me=state.players.find(p=>p.id===state.you);
 $('room-title').textContent=practice?'친구들과 연습 테이블':'테이블 '+state.code;$('room-count').textContent=state.players.length+'/6명';
 $('copy').hidden=practice;$('ready').hidden=practice||state.phase!=='lobby';$('ready').textContent=me?.ready?'준비 취소':'준비하기';$('ready').disabled=!connected;
 $('start').hidden=practice||!host||state.phase!=='lobby';$('start').disabled=!connected||state.players.length<2||state.players.some(p=>!p.ready||!p.connected);
 $('rematch').hidden=practice||!host||state.phase!=='finished';$('rematch').disabled=!connected;$('restart').hidden=!practice;
 $('turn').textContent=state.phase==='lobby'?'빈자리에 친구를 초대해요':state.phase==='finished'?'수상한 테이블, 한 판 끝!':g.stage==='reveal'?'진실을 확인할 시간':g.turn===state.you?'내 차례, 표정 관리!':name(g.turn)+'님의 차례';
 $('game-result').hidden=state.phase!=='finished';$('game-result').textContent=g?.done?(g.loser===state.you?'앗, 내가 당했어요!':'이번에는 살아남았어요!')+' · '+name(g.loser)+'님 패배, 나머지 친구들 승리.':'';
 renderSeats();renderCenter();renderActions();renderHand();updateChatInput();updateTimer();
}
function updateTimer(){const sec=state?.phase==='play'&&state.deadline&&mode==='online'?Math.max(0,Math.ceil((state.deadline-Date.now()-offset)/1000)):null;$('timer').textContent=sec===null?'':sec+'초';$('timer').classList.toggle('urgent',sec!==null&&sec<=10);}
function localNotice(text){receiveChat({id:++localSeq,sender:null,name:'테이블 알림',text,system:true});}
function receiveChat(m){if(messages.some(x=>x.id===m.id))return;const log=$('chat-log'),atBottom=log.scrollHeight-log.scrollTop-log.clientHeight<70;messages.push(m);messages=messages.slice(-100);renderChat(atBottom);if(!m.system){setBubble(m.sender,Array.from(m.text).slice(0,42).join('')+(Array.from(m.text).length>42?'…':''));if(state)renderSeats();if(m.sender!==state?.you&&window.innerWidth<=820&&!chatOpen){unread++;$('unread').textContent=unread;}}}
function renderChat(scroll){const log=$('chat-log'),top=log.scrollTop;log.replaceChildren();for(const m of messages){const n=el('div','chat-row'+(m.system?' system':'')+(m.sender===state?.you?' mine':''));if(m.system)n.textContent=m.text;else n.append(el('b','',m.name),el('div','',m.text));log.append(n);}log.scrollTop=scroll?log.scrollHeight:top;}
function updateChatInput(){const count=Array.from($('chat-input').value).length;$('chat-count').textContent=count.toLocaleString('en-US')+' / 2,000';$('chat-count').classList.toggle('over',count>2000);const enabled=!!state&&(mode==='practice'||connected);$('chat-input').disabled=!enabled;$('chat-send').disabled=!enabled||!!chatPending||!$('chat-input').value.trim()||count>2000;for(const b of $('quick-chat').children)b.disabled=!enabled||!!chatPending;}
function sendChat(text){if(!state||chatPending)return;if(Array.from(text).length>2000){$('chat-error').textContent='메시지는 최대 2,000자까지 보낼 수 있습니다.';return;}if(!text.trim())return;
 if(mode==='practice'){receiveChat({id:++localSeq,sender:state.you,name:name(state.you),text});if($('chat-input').value===text)$('chat-input').value='';$('chat-error').textContent='';updateChatInput();return;}
 const id=String(++chatSeq);if(send({type:'chat',channel:'all',text,requestId:id})){chatPending={id,text};$('chat-error').textContent='';updateChatInput();chatTimeout=setTimeout(()=>{if(chatPending?.id===id){chatPending=null;$('chat-error').textContent='전송 확인이 늦어요. 대화 내용을 확인한 뒤 다시 보내주세요.';updateChatInput();}},8000);}
}
$('create').onclick=()=>{resetUI();clearStored();connect({type:'create',name:$('name').value});};$('join').onclick=()=>{resetUI();clearStored();connect({type:'join',name:$('name').value,code:$('code').value.trim()});};$('practice').onclick=practice;
$('restart').onclick=()=>{if(state.phase==='play'&&!confirm('현재 연습을 끝내고 새로 시작할까요?'))return;practice();};$('ready').onclick=()=>send({type:'ready',ready:!state.players.find(p=>p.id===state.you)?.ready});$('start').onclick=()=>send({type:'start'});$('rematch').onclick=()=>{clearSelection();lastEvent=null;send({type:'rematch'});};
$('step-card').onclick=()=>{if(!canCompose()||state.game.stage==='pass')return;clearSelection();render();};$('step-target').onclick=()=>{if(!canCompose()||(state.game.stage==='offer'&&selectedCard===null))return;selectedTarget=null;selectedClaim=null;render();};$('step-claim').onclick=()=>{if(!canCompose()||selectedTarget===null)return;selectedClaim=null;render();};
$('submit').onclick=()=>{if(composeStep()!==4)return;act(state.game.stage==='pass'?'pass':'offer',{card:selectedCard,claim:selectedClaim,target:selectedTarget});};$('believe').onclick=()=>act('answer',{believe:true});$('doubt').onclick=()=>act('answer',{believe:false});$('peek').onclick=()=>act('peek');
$('leave').onclick=()=>{if(state.phase==='play'&&!confirm(mode==='practice'?'연습을 끝낼까요?':'나가면 AI가 대신 진행합니다. 나갈까요?'))return;if(mode==='practice'||!connected)exit();else send({type:'leave'});};$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(state.code);status('초대 코드를 복사했습니다.');}catch{status('초대 코드: '+state.code);}};
$('chat-input').oninput=updateChatInput;$('chat-input').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){e.preventDefault();sendChat($('chat-input').value);}};$('chat-form').onsubmit=e=>{e.preventDefault();sendChat($('chat-input').value);};for(const b of $('quick-chat').children)b.onclick=()=>sendChat(b.textContent);
$('chat-toggle').onclick=()=>{chatOpen=true;$('chat-panel').classList.add('open');unread=0;$('unread').textContent='0';renderChat(true);};$('chat-close').onclick=()=>{chatOpen=false;$('chat-panel').classList.remove('open');};
setInterval(updateTimer,250);const saved=stored();if(saved){retryUntil=Date.now()+60000;connect({type:'resume',...saved});}
