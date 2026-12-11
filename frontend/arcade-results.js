(function(root){
  'use strict';
  const labels={win:['승리!','VICTORY'],lose:['패배','NEXT TIME'],draw:['무승부','DRAW'],round:['라운드 완료','ROUND COMPLETE'],record:['새로운 최고 기록!','NEW RECORD'],clear:['플레이 완료','WELL PLAYED']};
  // Read authoritative game state, never infer a winner from displayed names.
  function describe(kind,s){
    if(!s)return null;
    const ps=s.players||[],me=ps.find(p=>p.id===s.you),g=s.game;
    const duel=(ids,note)=>({outcome:!ids.length?'draw':ids.includes(s.you)?'win':'lose',detail:note||(!ids.length?'멋진 승부였어요.':ps.filter(p=>ids.includes(p.id)).map(p=>p.name).join(', ')+' 승리')});
    let result=null;
    if(kind==='block-online'&&s.phase==='finished'){
      const winners=s.mode==='score'?ps.filter(p=>p.rank===1).map(p=>p.id):s.winnerIds||[];
      result=duel(winners);if(s.mode==='team'&&winners.length)result.title=winners.includes(s.you)?'우리 팀 승리!':'우리 팀 패배';result.detail+=(s.mode==='team'?' · '+(s.winnerTeam==='red'?'빨강 팀':s.winnerTeam==='blue'?'파랑 팀':'양 팀'):'')+'\n내 기록 · '+(s.mode==='score'?(me?.score||0).toLocaleString()+'점':(me?.sent||0)+'줄 공격');
    }else if(kind==='puyo'&&s.phase==='finished')result=duel(s.winner?[s.winner]:[]);
    else if(kind==='code'&&s.phase==='done')result=duel(ps.filter(p=>!p.out&&p.tiles.some(t=>!t.open)).map(p=>p.id));
    else if(kind==='water'&&s.phase==='done'){const alive=ps.filter(p=>!p.out);result=duel(alive.length===1?[alive[0].id]:[]);}
    else if(kind==='gomoku'&&s.phase==='finished'){result=duel(ps.filter(p=>g?.winner&&p.color===g.winner).map(p=>p.id));if(s.reason)result.detail+=' · '+s.reason;}
    else if(kind==='yut'&&s.phase==='finished'){result=duel((g?.players||[]).filter(p=>p.side===g.winner).map(p=>p.id));if(s.options?.mode==='team')result.title=result.outcome==='win'?'우리 팀 승리!':'우리 팀 패배';}
    else if(kind==='roach'&&g?.done)result=duel(ps.filter(p=>p.id!==g.loser).map(p=>p.id),(ps.find(p=>p.id===g.loser)?.name||'친구')+'님 패배 · 나머지 참가자 승리');
    else if(kind==='mafia'&&g?.winner)result={outcome:g.winner==='draw'?'draw':g.winner===(g.self.role==='mafia'?'mafia':'town')?'win':'lose',detail:g.winner==='draw'?'마을의 이야기가 끝났어요.':g.winner==='town'?'시민 팀 승리 · 마을을 지켜냈어요!':'마피아 팀 승리 · 밤의 비밀이 이겼어요!'};
    else if(kind==='maze'&&s.phase==='finished'){result=duel(ps.filter(p=>p.rank===1).map(p=>p.id));if(me?.status==='dnf'){result.outcome='clear';result.title='이번에는 미완주';}else if(me?.rank)result.detail+='\n내 순위 · '+me.rank+'위';}
    else if(['penguin','dalmuti'].includes(kind)&&['roundEnd','finished'].includes(s.phase)){
      if(s.phase==='roundEnd')result={outcome:'round',title:s.round+'라운드 완료',detail:kind==='penguin'?'이번 벌점 '+(me?.delta||0)+'점 · 누적 '+(me?.score||0)+'점':'이번 순위 '+(s.finished.indexOf(s.you)+1)+'위 · 누적 '+(me?.score||0)+'점'};
      else result=duel(kind==='penguin'?s.winners||[]:ps.filter(p=>p.score===Math.max(...ps.map(q=>q.score))).map(p=>p.id));
    }
    if(kind==='mafia'&&result&&result.outcome!=='draw')result.title=result.outcome==='win'?'우리 팀 승리!':'우리 팀 패배';
    if(result)result.key=kind+':'+(s.code||'local')+':'+(s.round||0)+':'+s.phase;
    return result;
  }
  if(typeof module==='object'&&module.exports)module.exports={describe};
  if(!root.document)return;
  let dialog,reopen,card,art,title,detail,kicker,latest=null,lastKey=null,previousFocus;
  function node(tag,cls){const e=document.createElement(tag);e.className=cls;return e;}
  function init(){
    if(dialog)return;
    dialog=node('dialog','mongle-result');dialog.id='mongle-result';dialog.setAttribute('aria-labelledby','mongle-result-title');dialog.setAttribute('aria-describedby','mongle-result-detail');
    card=node('div','mr-card');art=node('div','mr-art');art.setAttribute('aria-hidden','true');kicker=node('p','mr-kicker');title=node('h2','mr-title');title.id='mongle-result-title';detail=node('p','mr-detail');detail.id='mongle-result-detail';
    const close=node('button','mr-close');close.type='button';close.textContent='결과 확인 · 게임으로';close.onclick=()=>dialog.close();
    card.append(art,kicker,title,detail,close);dialog.append(card);document.body.append(dialog);
    reopen=node('button','mr-reopen');reopen.type='button';reopen.textContent='✦ 결과 다시 보기';reopen.hidden=true;reopen.onclick=open;document.body.append(reopen);
    dialog.addEventListener('close',()=>{if(previousFocus?.isConnected&&!previousFocus.disabled&&previousFocus.getClientRects().length)previousFocus.focus({preventScroll:true});});
    dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
    // Game keyboard handlers must not restart or move a board behind the result.
    for(const event of ['keydown','keyup'])document.addEventListener(event,e=>{if(!dialog.open)return;e.stopPropagation();if(event==='keydown'&&e.key==='Escape'){e.preventDefault();dialog.close();}},true);
    const room=document.getElementById('room');if(room)new MutationObserver(()=>{if(room.hidden)reset();}).observe(room,{attributes:true,attributeFilter:['hidden']});
  }
  function open(){if(!latest)return;previousFocus=document.activeElement;dialog.showModal();}
  function show(data){
    init();if(!data){reset();return;}const key=data.key||'solo-result';if(lastKey===key)return;
    lastKey=key;latest=data;const outcome=labels[data.outcome]?data.outcome:'clear';dialog.dataset.outcome=outcome;
    title.textContent=data.title||labels[outcome][0];kicker.textContent=labels[outcome][1];detail.textContent=data.detail||'함께해서 즐거웠어요. 다음 한 판에서 다시 만나요.';reopen.hidden=false;
    if(dialog.open)dialog.close();open();
  }
  function reset(){lastKey=null;latest=null;if(dialog?.open)dialog.close();if(reopen)reopen.hidden=true;}
  root.MongleResult={update:(kind,state)=>show(describe(kind,state)),show,reset};
})(typeof window==='object'?window:globalThis);
