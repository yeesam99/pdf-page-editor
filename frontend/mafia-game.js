/* The server owns roles, deadlines and results. This file receives only this player's view. */
'use strict';
(() => {
  const $ = id => document.getElementById(id), KEY = 'mongle-mafia-v1';
  const AVATARS = ['🐻','🐰','🦊','🐼','🐱','🐶','🐨','🐯','🐸','🐹'];
  const PHASES = {reveal:'비밀 직업 확인',discussion:'낮 · 이야기 시간',vote:'낮 · 투표 시간',verdict:'투표 결과',night:'밤 · 비밀의 시간',dawn:'새 아침',finished:'마을의 이야기 끝'};
  let state = null, ws = null, connected = false, offset = 0, retryUntil = 0, retryTimer, joinTimer, pendingTimer;
  let chosen = undefined, phaseKey = '', messages = [], roleOpen = false, submitting = false, unread = 0;
  const pendingChats = new Map(); let chatSequence = 0, failedChats = [], endVotePending = false, endVoteTimer;
  let revealShown = '', cardRevealed = false;
  const CARD_ROLES = {mafia:['MAFIA','0% 0%','#ed797f','미소 뒤에 숨긴, 오늘 밤의 비밀.'], police:['POLICE','50% 0%','#83b9ff','작은 단서도 놓치지 않을게요.'], doctor:['DOCTOR','100% 0%','#74dcc2','오늘 밤, 당신을 지켜줄게요.'], soldier:['SOLDIER','0% 100%','#f1c373','한 번의 위기, 끝까지 버텨요.'], citizen:['CITIZEN','50% 100%','#bba2ef','평범한 나의 한 표가 마을을 구해요.']};
  const bubbles = new Map(), bubbleTimers = new Map();
  const node = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const name = id => state?.players.find(p => p.id === id)?.name || '참가자';
  function status(text, error = false) { $('status').textContent = text; $('status').classList.toggle('error', error); }
  function saved() { try { return JSON.parse(sessionStorage.getItem(KEY)); } catch { return null; } }
  function clearSaved() { try { sessionStorage.removeItem(KEY); } catch {} }
  function entryBusy(busy) { $('create').disabled = busy; $('join').disabled = busy; }
  function send(m) { if (!connected || ws?.readyState !== 1) { status('연결 복구 후 다시 시도해주세요.', true); return false; } ws.send(JSON.stringify(m)); return true; }
  function clearBubbles() { bubbles.clear(); for (const t of bubbleTimers.values()) clearTimeout(t); bubbleTimers.clear(); }
  function reset() {
    closeRoleCard(); clearTimeout(endVoteTimer); pendingChats.clear(); failedChats = []; renderFailedChats(); revealShown = ''; state = null; chosen = undefined; phaseKey = ''; messages = []; roleOpen = false; submitting = false; endVotePending = false;
    clearTimeout(pendingTimer); clearBubbles(); unread = 0; $('unread').textContent = ''; document.body.classList.remove('in-room', 'chat-open'); $('mobile-dock').hidden = true; $('chat-input').value = ''; $('chat-error').textContent = ''; renderChat();
  }
  function exit() {
    clearTimeout(retryTimer); clearTimeout(joinTimer); const old = ws; ws = null; old?.close(); connected = false; clearSaved(); reset();
    $('entry').hidden = false; $('room').hidden = true; entryBusy(false); status('다음 마을에서 또 만나요.');
  }
  function connect(request, retry = false) {
    clearTimeout(retryTimer); clearTimeout(joinTimer); const old = ws; ws = null; old?.close(); connected = false; entryBusy(true);
    if (!retry) retryUntil = Date.now() + 60000;
    status(retry ? '연결 복구 중 · 게임 시간은 계속 흐릅니다.' : '마을에 연결하고 있어요…');
    const base = (window.BLOCK_ONLINE_SERVER || location.origin).replace(/^http/, 'ws').replace(/\/$/, '');
    const socket = new WebSocket(base + '/mafia-ws'); ws = socket;
    joinTimer = setTimeout(() => socket.close(), 12000);
    socket.onopen = () => socket.send(JSON.stringify(request));
    socket.onmessage = e => {
      if (ws !== socket) return; let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.type === 'joined') {
        clearTimeout(joinTimer); connected = true; retryUntil = Date.now() + 60000;
        try { sessionStorage.setItem(KEY, JSON.stringify({code:m.code, token:m.token})); } catch {}
        status('연결됐어요. 친구들과 이야기를 시작해보세요.'); return;
      }
      if (m.type === 'state') {
        if (m.version !== 1) { status('페이지를 새로고침해주세요.', true); return; }
        const key = m.game ? m.code + ':' + m.game.phaseId : 'lobby';
        if (key !== phaseKey) { endVotePending = false; clearTimeout(endVoteTimer); closeRoleCard(); if (key === 'lobby') revealShown = ''; chosen = undefined; clearBubbles(); if (key === 'lobby' || m.game?.phase === 'reveal') roleOpen = false; phaseKey = key; }
        if (chosen !== undefined && chosen !== null && !m.game?.targets.includes(chosen)) chosen = undefined;
        if (m.endVote?.voted !== state?.endVote?.voted) { endVotePending = false; clearTimeout(endVoteTimer); }
        state = m; offset = m.now - Date.now(); submitting = false; clearTimeout(pendingTimer);
        $('entry').hidden = true; $('room').hidden = false; document.body.classList.add('in-room'); $('mobile-dock').hidden = false; render(); return;
      }
      if (m.type === 'chat_history') { messages = m.messages; renderChat(true); return; }
      if (m.type === 'chat') {
        if (m.message.sender !== state?.you && !document.body.classList.contains('chat-open')) { unread++; $('unread').textContent = unread; }
        if (!messages.some(x => x.id === m.message.id)) { messages.push(m.message); messages = messages.slice(-100); }
        renderChat(true); clearTimeout(bubbleTimers.get(m.message.sender)); bubbles.set(m.message.sender, m.message);
        bubbleTimers.set(m.message.sender, setTimeout(() => { bubbles.delete(m.message.sender); if (state) renderSeats(); }, 6500));
        if (state) renderSeats(); return;
      }
      if (m.type === 'chat_sent') { pendingChats.delete(m.requestId || pendingChats.keys().next().value); return; }
      if (m.type === 'left') { exit(); return; }
      if (m.type === 'error') {
        submitting = false; clearTimeout(pendingTimer);
        if (m.scope === 'chat') { const id = m.requestId || pendingChats.keys().next().value; const text = pendingChats.get(id); pendingChats.delete(id); if (text) failedChats.push(text); renderFailedChats(); $('chat-error').textContent = m.message; updateChat(); }
        else { endVotePending = false; clearTimeout(endVoteTimer); status(m.message, true); if (state) render(); }
        if (!connected) { clearTimeout(joinTimer); ws = null; socket.close(); clearSaved(); reset(); $('entry').hidden = false; $('room').hidden = true; entryBusy(false); }
      }
    };
    socket.onclose = e => {
      if (ws !== socket) return; if (connected) retryUntil = Date.now() + 60000; clearTimeout(joinTimer); connected = false; submitting = false; endVotePending = false; failedChats.push(...pendingChats.values()); pendingChats.clear(); renderFailedChats(); if (state) render();
      if (e.reason === 'Session resumed') { exit(); status('다른 창에서 접속했어요. 한 창에서 플레이해주세요.', true); return; }
      const s = saved(); if (s && Date.now() < retryUntil) { status('연결 복구 중 · 60초 이내 재접속하면 이어 할 수 있어요.', true); retryTimer = setTimeout(() => connect({type:'resume', ...s}, true), 1800); }
      else { ws = null; clearSaved(); reset(); $('entry').hidden = false; $('room').hidden = true; entryBusy(false); status('서버에 연결하지 못했어요. 잠시 후 다시 입장해주세요.', true); }
    };
    socket.onerror = () => status('게임 서버 연결을 확인하고 있어요…', true);
  }
  function ordered() { const i = state.players.findIndex(p => p.id === state.you); return [...state.players.slice(i), ...state.players.slice(0, i)]; }
  function renderSeats() {
    $('seats').replaceChildren(); const list = ordered(), g = state.game;
    list.forEach((p, i) => {
      const angle = Math.PI / 2 + i * Math.PI * 2 / list.length;
      const x = 50 + 36 * Math.cos(angle), y = 50 + 38 * Math.sin(angle);
      const q = g?.players.find(q => q.id === p.id), selectable = connected && !submitting && g?.canAct && g.targets.includes(p.id);
      const seat = node('div', 'seat' + (p.id === state.you ? ' self' : '') + (p.ready && !g ? ' ready' : '') + (q && !q.alive ? ' dead' : '') + (!p.connected ? ' offline' : '') + (chosen === p.id ? ' picked' : ''));
      seat.style.setProperty('--x', x + '%'); seat.style.setProperty('--y', y + '%'); seat.dataset.player = p.id;
      seat.append(node('div', 'avatar', q && !q.alive ? '👻' : AVATARS[state.players.indexOf(p)]), node('strong', 'seat-name', p.name + (p.id === state.you ? ' · 나' : '')));
      let meta = !p.connected ? '재접속 대기' : !g ? (p.ready ? '✓ 준비 완료' : '준비 중') : q?.alive ? '생존' : '탈락';
      if (g?.winner) meta = state.roles[q.role].name + (q.alive ? ' · 생존' : ' · 탈락');
      else if (g?.self?.role === 'mafia' && g.teammates.some(t => t.id === p.id) && p.id !== state.you) meta += ' · 동료';
      seat.append(node('span', 'seat-meta', (state.host === p.id && !g ? '방장 · ' : '') + meta));
      if (selectable) { const b = node('button', 'seat-target'); b.type = 'button'; b.setAttribute('aria-label', p.name + ' 선택'); b.setAttribute('aria-pressed', String(chosen === p.id)); b.onclick = () => { chosen = p.id; renderSeats(); renderAction(); }; seat.append(b); }
      const msg = bubbles.get(p.id); if (msg) seat.append(node('div', 'bubble' + (msg.channel !== 'all' ? ' secret' : ''), Array.from(msg.text).slice(0, 38).join('') + (Array.from(msg.text).length > 38 ? '…' : '')));
      $('seats').append(seat);
    });
  }
  function render() {
 globalThis.MongleResult?.update('mafia',state);
    if (!state) return; const g = state.game, isHost = state.host === state.you, lobby = state.phase === 'lobby';
    $('room-title').textContent = '마을 ' + state.code; $('room-count').textContent = state.players.length + ' / 10명';
    $('ready').hidden = !lobby; $('start').hidden = !lobby || !isHost; $('rematch').hidden = state.phase !== 'finished' || !isHost;
    $('ready').disabled = !connected; $('ready').textContent = state.players.find(p => p.id === state.you)?.ready ? '✓ 준비 완료 · 취소' : '준비하기';
    $('start').disabled = !connected || state.players.length < 3 || state.players.some(p => !p.ready || !p.connected); $('rematch').disabled = !connected;
    $('lobby-settings').hidden = !lobby; $('soldier').checked = state.options.soldier; $('soldier').disabled = !connected || !isHost || state.players.length < 5;
    $('day-untimed').checked = !!state.options.dayUntimed; $('day-untimed').disabled = !connected || !isHost;
    $('room-mode').textContent = state.options.dayUntimed ? '낮 무제한 · 과반수 진행' : '시간제 진행';
    $('day-untimed-help').textContent = '낮 대화·투표는 시간 제한 없이, 생존자 과반수의 턴 종료 동의로 진행해요. 밤은 30초예요.' + (isHost ? ' 변경하면 모두 다시 준비해주세요.' : ' 방장만 변경할 수 있어요.');
    $('soldier-help').textContent = state.players.length < 5 ? '5명 이상 모이면 선택할 수 있어요.' : isHost ? '시민 1명을 군인으로 바꿔요. 설정 변경 시 모두 다시 준비해주세요.' : '방장만 변경할 수 있어요. 군인은 시민 1명을 대신해요.';
    $('composition').replaceChildren();
    if (state.composition) for (const [role, count] of Object.entries(state.composition)) if (count) $('composition').append(node('span', 'role-chip', state.roles[role].icon + ' ' + state.roles[role].name + ' ' + count));
    if (!state.composition) $('composition').append(node('span', 'role-chip', '3명부터 직업이 배정돼요'));
    $('ready-help').textContent = '준비 완료 ' + state.players.filter(p => p.ready).length + ' / ' + state.players.length + '명 · 모두 준비하면 방장이 시작해요.';
    $('village').classList.toggle('night', g?.phase === 'night'); $('day-label').textContent = g ? 'DAY ' + g.day + ' · MOONLIGHT VILLAGE' : 'OUR LITTLE VILLAGE';
    $('phase-title').textContent = g ? PHASES[g.phase] : '친구들을 기다려요';
    const centers = {reveal:['✦','나의 역할은?','아래에서 비밀 직업을 확인하세요.'], discussion:['☀','한마디도 단서가 돼요','채팅으로 서로의 생각을 나눠요.'], vote:['✉','누가 수상한가요?','아래에서 대상 또는 기권을 골라요.'], verdict:['⚖','마을의 선택','아래 마을 소식에서 결과를 확인해요.'], night:['☾','모두가 잠든 사이','아래에서 내 역할을 수행하세요.'], dawn:['☀','아침이 밝았어요','밤사이의 소식을 확인하세요.'], finished:['✧','비밀이 밝혀졌어요','모든 참가자의 직업을 공개해요.']};
    const center = g ? centers[g.phase] : ['☾','비밀이 시작될 자리','3명 이상 모여 준비해주세요.'];
    $('phase-icon').textContent = center[0]; $('center-title').textContent = center[1]; $('center-hint').textContent = center[2];
    $('alive-count').textContent = g ? '생존 ' + g.players.filter(p => p.alive).length + ' / ' + g.players.length : '3–10인 온라인';
    for (const s of $('phase-track').querySelectorAll('[data-phase]')) s.classList.toggle('active', s.dataset.phase === g?.phase);
    $('result').hidden = !g?.winner; $('result').replaceChildren();
    if (g?.winner) {
      const won = g.winner === (g.self.role === 'mafia' ? 'mafia' : 'town');
      $('result').append(node('h2', '', g.winner === 'draw' ? '이번 마을은 무승부' : (g.winner === 'town' ? '🕯️ 시민 팀 승리!' : '🎭 마피아 팀 승리!')), node('p', '', g.winner === 'draw' ? '20일 동안 마을의 비밀이 풀리지 않았어요.' : won ? '우리 팀이 승리했어요. 함께한 친구들에게 인사를 건네보세요.' : '아쉬운 한 판! 다음 마을에서 다시 만나요.'));
      const roles = node('div', 'result-roles'); for (const q of g.players) roles.append(node('span', 'role-chip', q.name + ' · ' + state.roles[q.role].icon + ' ' + state.roles[q.role].name)); $('result').append(roles);
    }
    renderSeats(); renderRole(); renderAction(); renderEndVote(); renderEvents(); updateChat(); updateTimer();
  }
  function closeRoleCard() {
    roleOpen = false; cardRevealed = false;
    if ($('role-dialog').open) $('role-dialog').close();
    document.body.classList.remove('role-modal-open');
    $('reveal-role').setAttribute('aria-expanded', 'false');
    $('role-card').classList.remove('is-revealed');
    $('role-card-front').setAttribute('aria-hidden', 'true');
    $('role-card-front').inert = true;
    $('role-card-name').textContent = ''; $('role-card-help').textContent = ''; $('role-card-extra').textContent = '';
  }
  function openRoleCard() {
    if (!state?.game) return;
    cardRevealed = false; roleOpen = true;
    $('role-card').classList.remove('is-revealed');
    $('role-dialog').style.setProperty('--role-color', '#efd6a3');
    $('role-card-front').setAttribute('aria-hidden', 'true'); $('role-card-front').inert = true;
    $('role-flip').inert = false; $('role-flip').removeAttribute('aria-hidden');
    $('role-dialog-title').textContent = '당신에게 도착한 비밀';
    $('role-dialog-hint').textContent = '카드를 눌러 당신의 직업을 확인하세요.';
    $('role-confirm').hidden = true;
    $('reveal-role').setAttribute('aria-expanded', 'true');
    document.body.classList.add('role-modal-open');
    if (!$('role-dialog').open) $('role-dialog').showModal();
    $('role-flip').focus(); updateTimer();
  }
  function paintRoleCard() {
    const g = state?.game; if (!g || !cardRevealed) return;
    const role = g.self.role, r = state.roles[role], art = CARD_ROLES[role];
    $('role-dialog').style.setProperty('--role-color', art[2]);
    $('role-card-front').style.setProperty('--art-position', art[1]);
    $('role-card-en').textContent = art[0]; $('role-card-team').textContent = role === 'mafia' ? '마피아 팀' : '시민 팀';
    $('role-card-name').textContent = r.name; $('role-card-quote').textContent = art[3]; $('role-card-help').textContent = r.help;
    $('role-card-extra').textContent = role === 'soldier' ? (g.self.shield ? '야간 방어 · 1회 남음' : '야간 방어 · 사용 완료') : role === 'mafia' ? '동료: ' + (g.teammates.filter(p => p.id !== state.you).map(p => name(p.id)).join(', ') || '이번 마을은 나 혼자예요.') : '';
  }
  function renderRole() {
    const g = state.game; $('role-panel').hidden = !g;
    $('role-detail').hidden = true; $('role-detail').replaceChildren();
    $('reveal-role').textContent = '직업 카드 보기';
    if (!g) return;
    if (g.phase === 'reveal' && revealShown !== phaseKey) { revealShown = phaseKey; openRoleCard(); }
    if (roleOpen) paintRoleCard();
  }
  function renderAction() {
    const g = state.game; $('action-panel').hidden = !g || !!g.winner; if (!g || g.winner) return;
    const can = g.canAct; $('action-state').textContent = !connected ? '연결 복구 중' : !g.self.alive ? '탈락 · 관전 중' : g.submitted ? '선택 저장됨' : can ? '내 선택이 필요해요' : '진행 대기';
    let title = '', hint = '';
    if (!g.self.alive) { title = '마을의 이야기를 지켜봐요'; hint = '살아 있는 친구들의 대화를 읽고, 유령 채팅에서 탈락한 친구들과 이야기할 수 있어요.'; }
    else if (g.phase === 'reveal') { title = '내 직업을 먼저 확인하세요'; hint = '‘직업 카드 보기’를 누르면 내 카드를 다시 볼 수 있어요. 첫날은 낮 대화부터 시작해요.'; }
    else if (g.phase === 'discussion') { title = '친구들과 이야기해보세요'; hint = g.deadline === null ? '시간 제한 없이 대화해요. 생존자 과반수가 ‘턴 종료에 동의’를 누르면 추방 투표를 시작해요.' : '누가 마피아일까요? 오른쪽 또는 아래 채팅에서 이야기해요. 시간이 끝나면 투표를 시작해요.'; }
    else if (g.phase === 'vote') { title = '누구를 추방할까요?'; hint = '대상을 고른 뒤 선택을 확정하세요. 동률·기권 최다이면 추방하지 않아요.' + (g.deadline === null ? ' 시간 제한은 없고, 생존자 과반수가 턴 종료에 동의하면 결과를 처리해요.' : ' 마감 전 변경할 수 있어요.'); }
    else if (g.phase === 'night') {
      const r = g.self.role;
      title = r === 'mafia' ? '오늘 밤 누구를 공격할까요?' : r === 'police' ? '누구의 정체를 조사할까요?' : r === 'doctor' ? '오늘 밤 누구를 지킬까요?' : '조용히 밤을 기다려요';
      hint = can ? state.roles[r].help + ' 마감 전까지 선택을 변경할 수 있어요.' : r === 'soldier' ? (g.self.shield ? '공격을 받으면 자동으로 한 번 방어해요.' : '방어를 이미 사용했어요. 새 아침을 기다려주세요.') : '밤에는 능력 사용과 전체 채팅이 쉬어가요.';
    } else { title = g.phase === 'dawn' ? '지난밤의 결과를 확인하세요' : '투표가 끝났어요'; hint = '잠시 후 다음 단계가 자동으로 시작돼요.'; }
    $('action-title').textContent = title; $('action-hint').textContent = hint; $('targets').replaceChildren(); $('selection-review').hidden = !can;
    if (can) {
      const selected = chosen !== undefined ? chosen : g.submitted ? g.selected : undefined;
      for (const id of [...g.targets, null]) {
        const text = id === null ? (g.phase === 'vote' ? '기권하기' : '능력 건너뛰기') : name(id) + (id === state.you ? ' · 나' : '');
        const b = node('button', selected === id ? 'selected' : '', text); b.type = 'button'; b.disabled = !connected || submitting; b.setAttribute('aria-pressed', String(selected === id));
        b.onclick = () => { chosen = id; renderAction(); renderSeats(); }; $('targets').append(b);
      }
      $('selection-text').textContent = selected === undefined ? '먼저 대상을 골라주세요.' : (g.submitted && selected === g.selected ? '저장된 선택: ' : '이번 선택: ') + (selected === null ? (g.phase === 'vote' ? '기권' : '건너뛰기') : name(selected));
      $('submit').disabled = !connected || submitting || selected === undefined; $('submit').textContent = submitting ? '저장 중…' : g.submitted ? '선택 변경 확정' : '선택 확정';
    }
    $('team-hint').textContent = '';
    if (g.self.alive && g.phase === 'night' && g.self.role === 'mafia') $('team-hint').textContent = g.teammates.filter(p => p.alive).map(p => name(p.id) + ': ' + (p.choice === undefined ? '선택 중' : p.choice === null ? '건너뛰기' : name(p.choice))).join(' / ') + ' · 생존 마피아의 선택이 같아야 공격해요.';
    $('reports').replaceChildren();
    if (g.self.reports.length) { $('reports').append(node('strong', '', '🔎 나만 보는 조사 기록')); for (const r of g.self.reports) $('reports').append(node('p', '', r.day + '일 차 밤 · ' + r.name + ': ' + (r.mafia ? '마피아입니다.' : '마피아가 아닙니다.'))); }
    $('vote-result').replaceChildren();
    if (g.lastVote) { $('vote-result').append(node('summary', '', '지난 낮의 투표 펼치기')); for (const v of g.lastVote) $('vote-result').append(node('p', '', name(v.voter) + ' → ' + (v.target ? name(v.target) : '기권'))); }
  }
  function renderEndVote() {
    const v = state?.endVote, g = state?.game; $('turn-controls').hidden = !v;
    if (!v) return;
    $('end-vote-rule').textContent = g.deadline === null ? '낮 시간 무제한 · 생존자 과반수가 동의해야 다음 단계로 넘어가요.' : '생존자 과반수가 동의하면 바로 다음 단계로 넘어가요.';
    $('end-vote-count').textContent = v.count + '명 동의 / ' + v.required + '명 필요';
    $('end-vote-hint').textContent = g.phase === 'vote' ? '지금 끝내면 확정한 투표만 반영해요. 미확정은 기권이에요.' : g.phase === 'night' ? '지금 끝내면 확정한 밤 행동만 실행해요. 미확정은 건너뛰어요.' : '이야기와 확인이 끝났다면 다음 단계로 함께 넘어가요.';
    $('end-phase-vote').textContent = !v.eligible ? '생존자만 참여 가능' : endVotePending ? '반영 중…' : v.voted ? '✓ 동의함 · 취소' : '턴 종료에 동의';
    $('end-phase-vote').disabled = !connected || !v.eligible || endVotePending;
    $('end-phase-vote').setAttribute('aria-pressed', String(v.voted));
    $('end-phase-vote').classList.toggle('voted', v.voted);
  }
  function renderFailedChats() {
    $('chat-failures').hidden = !failedChats.length; $('chat-failed-list').replaceChildren();
    failedChats.forEach((text, i) => { const row = node('div', 'failed-chat'); row.append(node('p', '', text)); const b = node('button', '', '입력창에 복원'); b.type = 'button'; b.onclick = () => { $('chat-input').value += ($('chat-input').value ? '\n' : '') + text; failedChats.splice(i, 1); renderFailedChats(); updateChat(); $('chat-input').focus(); }; row.append(b); $('chat-failed-list').append(row); });
  }
  function renderEvents() { $('events').replaceChildren(); const events = state.game?.events; if (!events) $('events').append(node('li', '', '친구들이 모이면 이야기가 시작돼요.')); else for (const e of events.slice(-8).reverse()) $('events').append(node('li', '', e.text)); }
  function updateTimer() {
    const g = state?.game;
    const phase = g ? PHASES[g.phase] : '친구들을 기다려요';
    $('mobile-phase').textContent = phase; $('chat-phase').textContent = phase;
    $('mobile-role').hidden = !g;
    const actionLabel = !g ? '준비 / 설정' : g.winner ? '결과 보기' : g.canAct ? (g.phase === 'vote' ? '투표하기' : '밤 행동') : g.phase === 'reveal' ? '내 카드' : g.self.alive ? '턴 종료 투표' : '진행 보기';
    $('action-jump').textContent = actionLabel; $('chat-action').textContent = actionLabel + ' →';
    $('action-jump').classList.toggle('needs-action', !!g?.canAct && !g.submitted);
    if (!g || g.winner) { $('timer').textContent = ''; $('mobile-timer').textContent = ''; $('chat-timer').textContent = ''; $('role-card-clock').textContent = g?.winner ? '마을의 이야기가 끝났어요.' : ''; return; }
    const untimed = g.deadline === null;
    $('timer').classList.toggle('untimed', untimed); $('timer').setAttribute('aria-label', untimed ? '낮 시간 제한 없음' : '남은 시간');
    if (untimed) {
      $('timer').textContent = '무제한'; $('timer').classList.remove('urgent');
      $('mobile-timer').textContent = '∞'; $('chat-timer').textContent = '무제한';
      $('role-card-clock').textContent = '낮 시간 무제한 · 과반수의 턴 종료 동의로 진행해요.'; return;
    }
    const n = Math.max(0, Math.ceil((g.deadline - Date.now() - offset) / 1000)); $('timer').textContent = n ? Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0') : '진행 중…'; $('timer').classList.toggle('urgent', n <= 10);
    $('mobile-timer').textContent = $('timer').textContent; $('chat-timer').textContent = $('timer').textContent;
    $('role-card-clock').textContent = g.phase === 'reveal' ? (n ? n + '초 후 낮이 시작돼요 · 직업 카드는 나중에도 볼 수 있어요.' : '낮이 시작됩니다…') : '카드를 닫고 ' + (PHASES[g.phase] || '게임') + '에 참여하세요.';
  }
  function currentChannel() { return state ? (state.game?.channels || ['all'])[0] : null; }
  function updateChat() {
    const channel = currentChannel(), labels = {all:'전체',mafia:'마피아만',ghost:'유령만'}, length = Array.from($('chat-input').value).length;
    $('chat-title').textContent = channel === 'mafia' ? '비밀 대화' : channel === 'ghost' ? '유령 대화' : '마을 대화'; $('chat-badge').textContent = labels[channel] || '읽기 전용';
    $('chat-hint').textContent = channel === 'mafia' ? '살아 있는 동료 마피아에게만 보여요. 공격 대상을 함께 정해요.' : channel === 'ghost' ? '탈락한 참가자끼리만 보여요. 살아 있는 친구에게는 전달되지 않아요.' : channel === 'all' ? '우리 마을 모두에게 보여요. 한마디도 단서가 될 수 있어요.' : '지금은 조용히 기다리는 시간이에요. 낮이 되면 전체 대화가 열려요.';
    $('chat-input').disabled = !connected || !channel; $('chat-send').disabled = !connected || !channel || !length || length > 2000 || !$('chat-input').value.trim();
    $('chat-count').textContent = length.toLocaleString('en-US') + ' / 2,000';
  }
  function renderChat(scroll = false) {
    const log = $('chat-log'), atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 80, top = log.scrollTop; log.replaceChildren();
    for (const m of messages) { const row = node('div', 'chat-row ' + m.channel + (m.sender === state?.you ? ' mine' : '')); row.append(node('b', '', m.name), node('small', '', {all:'전체',mafia:'비밀',ghost:'유령'}[m.channel] || ''), node('div', '', m.text)); log.append(row); }
    log.scrollTop = scroll && atBottom ? log.scrollHeight : top;
  }
  $('create').onclick = () => { reset(); clearSaved(); connect({type:'create', name:$('name').value}); };
  $('join').onclick = () => { reset(); clearSaved(); connect({type:'join', name:$('name').value, code:$('code').value.trim()}); };
  $('ready').onclick = () => send({type:'ready', ready:!state.players.find(p => p.id === state.you)?.ready});
  $('start').onclick = () => send({type:'start'}); $('rematch').onclick = () => send({type:'rematch'});
  $('day-untimed').onchange = () => { if (!send({type:'settings', dayUntimed:$('day-untimed').checked})) render(); };
  $('soldier').onchange = () => { if (!send({type:'settings', soldier:$('soldier').checked})) render(); };
  $('reveal-role').onclick = openRoleCard;
  $('role-close').onclick = closeRoleCard; $('role-confirm').onclick = closeRoleCard;
  $('role-dialog').addEventListener('cancel', e => { e.preventDefault(); closeRoleCard(); });
  $('role-flip').onclick = () => {
    if (cardRevealed || !state?.game) return;
    cardRevealed = true; paintRoleCard(); $('role-card').classList.add('is-revealed');
    $('role-card-front').setAttribute('aria-hidden', 'false'); $('role-card-front').inert = false;
    $('role-dialog-title').textContent = '당신의 비밀 직업';
    $('role-dialog-hint').textContent = '정체를 숨기고, 마을의 이야기를 시작하세요.';
    $('role-confirm').hidden = false; $('role-confirm').focus();
    $('role-flip').inert = true; $('role-flip').setAttribute('aria-hidden', 'true');
  };
  $('submit').onclick = () => {
    const g = state?.game; if (!g?.canAct || submitting) return; const target = chosen !== undefined ? chosen : g.submitted ? g.selected : undefined; if (target === undefined) return;
    if (send({type:'choose', phaseId:g.phaseId, target})) { submitting = true; renderAction(); renderSeats(); clearTimeout(pendingTimer); pendingTimer = setTimeout(() => { submitting = false; if (state) render(); status('저장 확인이 늦어요. 표시된 선택을 확인해주세요.', true); }, 5000); }
  };
  $('copy').onclick = async () => { try { await navigator.clipboard.writeText(state.code); status('초대 코드 ' + state.code + '을 복사했어요.'); } catch { status('친구에게 이 코드를 알려주세요: ' + state.code); } };
  $('leave').onclick = () => { if (state?.phase === 'play' && !confirm('게임 중 나가면 탈락해요. 나갈까요?')) return; if (!connected) exit(); else send({type:'leave'}); };
  function chat() {
    const text = $('chat-input').value, channel = currentChannel();
    if (!channel || !text.trim() || Array.from(text).length > 2000) return;
    const requestId = String(++chatSequence);
    if (send({type:'chat', channel, text, requestId})) { pendingChats.set(requestId, text); $('chat-input').value = ''; $('chat-error').textContent = ''; updateChat(); $('chat-input').focus(); }
  }
  $('end-phase-vote').onclick = () => {
    const v = state?.endVote; if (!v?.eligible || endVotePending) return;
    if (send({type:'end_phase_vote', phaseId:state.game.phaseId, agree:!v.voted})) {
      endVotePending = true; renderEndVote(); clearTimeout(endVoteTimer);
      endVoteTimer = setTimeout(() => { endVotePending = false; renderEndVote(); }, 5000);
    }
  };
  $('chat-form').onsubmit = e => { e.preventDefault(); chat(); }; $('chat-input').oninput = updateChat;
  $('chat-input').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); chat(); } };
  function closeChat() { document.body.classList.remove('chat-open'); $('chat-toggle').setAttribute('aria-expanded', 'false'); $('chat-input').blur(); }
  function jumpTo(target) { closeChat(); target.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block:'start'}); }
  function showAction() { if (state?.game?.phase === 'reveal') { closeChat(); openRoleCard(); return; } jumpTo(!state?.game ? $('lobby-settings') : state.game.winner ? $('result') : state.game.canAct ? $('action-panel') : $('turn-controls')); }
  $('chat-toggle').onclick = () => { document.body.classList.add('chat-open'); $('chat-toggle').setAttribute('aria-expanded','true'); unread = 0; $('unread').textContent = ''; $('chat-log').scrollTop = $('chat-log').scrollHeight; };
  $('chat-close').onclick = closeChat;
  $('action-jump').onclick = showAction; $('chat-action').onclick = showAction;
  $('village-jump').onclick = () => jumpTo($('village'));
  $('mobile-role').onclick = openRoleCard;
  function viewportChanged() {
    const v = window.visualViewport;
    document.documentElement.style.setProperty('--viewport-height', (v?.height || innerHeight) + 'px');
    document.documentElement.style.setProperty('--viewport-top', (v?.offsetTop || 0) + 'px');
    if (document.body.classList.contains('chat-open') && document.activeElement === $('chat-input')) requestAnimationFrame(() => { $('chat-log').scrollTop = $('chat-log').scrollHeight; });
  }
  window.visualViewport?.addEventListener('resize', viewportChanged); window.visualViewport?.addEventListener('scroll', viewportChanged); window.addEventListener('resize', viewportChanged); viewportChanged();
  setInterval(updateTimer, 250); const s = saved(); if (s?.code && s?.token) connect({type:'resume', ...s});
})();
