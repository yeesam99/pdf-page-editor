(() => {
  'use strict';
  const $ = id => document.getElementById(id), C = window.DalmutiCore, storageKey = 'mongle-dalmuti-v1';
  const element = (tag, cls, text) => { const el = document.createElement(tag); if (cls) el.className = cls; if (text !== undefined) el.textContent = text; return el; };
  let ws, state, connected = false, intentional = false, busy = false, selected = new Set(), suggestion = 0, retryTimer, retryUntil = 0, offset = 0, lastMessage = 0;
  function saved() { try { return JSON.parse(sessionStorage.getItem(storageKey)); } catch { return null; } }
  function save(value) { try { if (value) sessionStorage.setItem(storageKey, JSON.stringify(value)); else sessionStorage.removeItem(storageKey); } catch {} }
  function status(text, error = false) { $('status').textContent = text; $('status').classList.toggle('error', error); }
  function entry() { state = null; selected.clear(); document.body.classList.remove('in-room'); $('entry').hidden = false; $('room').hidden = true; }
  function send(message) {
    if (!connected || ws?.readyState !== 1) { status('서버에 연결한 뒤 다시 시도해주세요.', true); return false; }
    ws.send(JSON.stringify(message)); return true;
  }
  function action(type, extra = {}) { if (busy || !state) return; if (send({type, revision: state.revision, ...extra})) { busy = true; render(); } }
  function connect(request) {
    clearTimeout(retryTimer); intentional = false; connected = false; busy = false;
    const previous = ws;
    const base = (window.BLOCK_ONLINE_SERVER || location.origin).replace(/^http/, 'ws').replace(/\/$/, '');
    const socket = new WebSocket(base + '/dalmuti-ws'); ws = socket; previous?.close();
    status('작은 왕국에 연결하고 있어요…');
    $('create').disabled = $('join').disabled = $('practice').disabled = true;
    const timeout = setTimeout(() => socket.close(), 15000);
    socket.onopen = () => socket.send(JSON.stringify({...request, version: 1}));
    socket.onmessage = event => {
      if (socket !== ws) return;
      let message; try { message = JSON.parse(event.data); } catch { return; }
      lastMessage = Date.now();
      if (message.type === 'pong') return;
      if (message.type === 'joined') { clearTimeout(timeout); connected = true; save({code: message.code, token: message.token}); status('연결됐어요. 화면의 안내를 따라 함께 시작해보세요.'); return; }
      if (message.type === 'error') {
        busy = false; status(message.message, true);
        if (!connected) { intentional = true; clearTimeout(timeout); socket.close(); if (request.type === 'resume') { save(null); entry(); } }
        render(); return;
      }
      if (message.type === 'left') { intentional = true; save(null); socket.close(); entry(); status('방에서 나왔어요. 다른 방이나 연습방에 입장해보세요.'); return; }
      if (message.type === 'state') {
        if (message.version !== 1) { status('페이지를 새로고침해주세요.', true); return; }
        if (state?.revision !== message.revision) {
          const keepTaxSelection = state?.phase === 'tax' && message.phase === 'tax' && !message.taxSubmitted;
          if (!keepTaxSelection) selected.clear();
          suggestion = 0;
        }
        state = message; busy = false; offset = message.now - Date.now();
        document.body.classList.add('in-room'); $('entry').hidden = true; $('room').hidden = false; render();
      }
    };
    socket.onclose = event => {
      clearTimeout(timeout); if (socket !== ws) return;
      const wasConnected = connected; connected = false; busy = false;
      $('create').disabled = $('join').disabled = $('practice').disabled = false;
      if (event.code === 1000 && event.reason === 'Session resumed') {
        intentional = true; save(null); entry(); status('다른 창에서 이 방에 재접속했어요. 그 창에서 계속 플레이해주세요.'); return;
      }
      if (intentional) return;
      if (wasConnected) retryUntil = Date.now() + 55000;
      const session = saved();
      if (session && Date.now() < retryUntil) { status('연결이 끊겼어요. 자동으로 재접속하고 있어요…', true); retryTimer = setTimeout(() => connect({type: 'resume', ...session}), 1800); render(); }
      else { save(null); entry(); status('연결할 수 없어요. 잠시 후 다시 입장해주세요. 서버 배포 직후에는 시간이 걸릴 수 있어요.', true); }
    };
    socket.onerror = () => status('게임 서버 연결을 확인하고 있어요…', true);
  }
  function enter(type, practice = false) {
    let name = $('name').value.trim();
    if (practice && !name) name = '연습생';
    if (!name) { status('먼저 닉네임을 입력해주세요.', true); $('name').focus(); return; }
    const code = $('code').value.trim();
    if (type === 'join' && !/^\d{6}$/.test(code)) { status('6자리 방 코드를 입력해주세요.', true); return; }
    try { localStorage.setItem('mongle-dalmuti-name', name); } catch {}
    save(null); connect({type, name, code, practice});
  }
  $('create').onclick = () => enter('create'); $('join').onclick = () => enter('join'); $('practice').onclick = () => enter('create', true);
  $('code').onkeydown = event => { if (event.key === 'Enter') enter('join'); };
  const me = () => state?.players.find(p => p.id === state.you);
  const mine = () => state?.phase === 'play' && state.turn === state.you && connected && !busy;
  const taxing = () => state?.phase === 'tax' && state.taxCount > 0 && !state.taxSubmitted && connected && !busy;
  $('ready').onclick = () => action('ready', {ready: !me()?.ready}); $('start').onclick = () => action('start');
  $('rounds').onchange = () => action('settings', {rounds: Number($('rounds').value)});
  $('next').onclick = () => action('next'); $('rematch').onclick = () => action('rematch');
  $('revolution-yes').onclick = () => action('revolution', {declare: true}); $('revolution-no').onclick = () => action('revolution', {declare: false});
  $('submit').onclick = () => action(state.phase === 'tax' ? 'tax' : 'play', {cards: [...selected]});
  $('pass').onclick = () => action('pass'); $('clear').onclick = () => { selected.clear(); renderHand(); };
  $('suggest').onclick = () => {
    if (taxing()) selected = new Set(state.hand.slice().sort((a, b) => b.rank - a.rank).slice(0, state.taxCount).map(c => c.id));
    else if (mine()) { const moves = C.options(state.hand, state.table); if (moves.length) selected = new Set(moves[suggestion++ % moves.length].ids); }
    renderHand();
  };
  $('copy').onclick = async () => { try { await navigator.clipboard.writeText(state.code); status('방 코드를 복사했어요.'); } catch { status('친구에게 이 코드를 알려주세요: ' + state.code); } };
  $('leave').onclick = () => {
    if (state && !['lobby', 'finished'].includes(state.phase) && !confirm('나가면 이번 경기는 자동 플레이가 이어받습니다. 나갈까요?')) return;
    if (!send({type: 'leave'})) { intentional = true; clearTimeout(retryTimer); save(null); ws?.close(); entry(); }
  };
  function cardNode(card, button = false) {
    const rank = card.rank, el = element(button ? 'button' : 'div', 'card' + (rank === 13 ? ' joker' : rank <= 4 ? ' tier-royal' : rank <= 8 ? ' tier-middle' : ''));
    el.append(element('span', 'corner', rank === 13 ? 'WILD' : String(rank)), element('strong', '', rank === 13 ? '★' : String(rank)), element('small', '', rank === 13 ? '광대' : rank === 1 ? '최강 · 1' : `${rank}등급`));
    return el;
  }
  const cardText = cards => cards.map(c => c.rank === 13 ? '광대' : c.rank).join(', ');
  function renderHand() {
    if (!state) return;
    const previousFocus = document.activeElement?.dataset.card;
    const canChoose = mine() || taxing(), moves = mine() ? C.options(state.hand, state.table) : [];
    const playable = new Set(moves.flatMap(m => m.ids));
    $('hand').replaceChildren(); $('hand-count').textContent = `${state.hand.length}장`;
    for (const card of state.hand) {
      const el = cardNode(card, true); el.type = 'button'; el.dataset.card = card.id; el.disabled = !canChoose;
      el.classList.toggle('selected', selected.has(card.id)); el.classList.toggle('playable', playable.has(card.id));
      el.setAttribute('aria-pressed', String(selected.has(card.id)));
      el.setAttribute('aria-label', `${card.rank === 13 ? '광대' : card.rank + ' 카드'}${selected.has(card.id) ? ', 선택됨' : ''}`);
      el.onclick = () => { if (selected.has(card.id)) selected.delete(card.id); else selected.add(card.id); renderHand(); };
      $('hand').append(el);
    }
    if (previousFocus) Array.from($('hand').children).find(el => el.dataset.card === previousFocus)?.focus({preventScroll: true});
    let valid = false, message = '', invalid = false;
    if (busy) message = '선택한 행동을 확인하고 있어요…';
    else if (!connected) message = '다시 연결하는 동안 기다려주세요.';
    else if (taxing()) { valid = selected.size === state.taxCount; message = `${selected.size}/${state.taxCount}장 선택 · 하인에게 돌려줄 카드를 고르세요.`; }
    else if (mine()) {
      if (!selected.size) message = moves.length ? '카드를 누르거나 ‘조합 추천’을 눌러보세요.' : '낼 수 있는 조합이 없어요. 패스 버튼을 누르세요.';
      else try { const set = C.combination(state.hand, [...selected], state.table); valid = true; message = `${set.rank === 13 ? '광대(13)' : set.rank} ${set.count}장 · 낼 수 있어요! 아래 제출 버튼을 누르세요.`; } catch (error) { invalid = true; message = error.message; }
    } else message = state.phase === 'tax' && state.taxSubmitted ? '교환 카드 선택 완료. 다른 참가자의 선택을 기다려요.' : state.phase === 'lobby' ? '준비가 끝나면 카드를 나눠드려요.' : !state.hand.length ? '손패를 모두 비웠어요! 다른 참가자를 응원해주세요.' : '지금은 기다리는 차례예요. 다음에 낼 카드를 살펴보세요.';
    $('selection-note').textContent = message; $('selection-note').classList.toggle('invalid', invalid);
    $('submit').textContent = state.phase === 'tax' ? `${state.taxCount || ''}장 교환하기` : selected.size ? `선택한 ${selected.size}장 내기` : '카드 선택 후 내기';
    $('submit').disabled = !canChoose || !valid;
    $('pass').hidden = state.phase !== 'play'; $('pass').disabled = !mine() || !state.table;
    $('suggest').textContent = taxing() ? '약한 카드부터 추천' : '낼 수 있는 조합 추천';
    $('suggest').disabled = !canChoose || (mine() && !moves.length); $('clear').disabled = !canChoose || !selected.size;
    $('hand-note').textContent = taxing() ? '큰 숫자가 약한 카드예요. 광대는 세금에서는 가장 약하지만, 함께 낼 때 유용해요.' : state.phase === 'play' && state.table ? `지금은 ${state.table.rank}보다 작은 숫자로 정확히 ${state.table.count}장. 내 차례에는 낼 수 있는 조합에 초록 표시가 생겨요.` : '같은 숫자를 원하는 장수만큼 내세요. 광대는 숫자 카드와 함께 내면 그 숫자가 됩니다.';
    $('receipt').hidden = !state.taxReceipt;
    if (state.taxReceipt) $('receipt-text').textContent = `내가 준 카드: ${cardText(state.taxReceipt.given)} / 받은 카드: ${cardText(state.taxReceipt.received)}`;
  }
  function render() {
 globalThis.MongleResult?.update('dalmuti',state);
    if (!state) return;
    const isHost = state.host === state.you, lobby = state.phase === 'lobby', human = me(), turn = state.players.find(p => p.id === state.turn);
    $('room-code').textContent = state.code; $('round-label').textContent = `${state.practice ? 'AI 연습' : '온라인 대전'} · ${lobby ? `${state.totalRounds}판 경기` : `${state.round} / ${state.totalRounds}판`}`;
    $('ready').hidden = !lobby; $('ready').textContent = human?.ready ? '준비 취소' : '준비 완료'; $('ready').disabled = !connected || busy;
    $('start').hidden = !lobby || !isHost; $('start').disabled = !connected || busy || state.players.length < 4 || state.players.some(p => !p.ready || !p.connected);
    $('round-setting').hidden = !lobby; $('rounds').disabled = !isHost || !connected || busy; $('rounds').value = state.totalRounds;
    $('next').hidden = !isHost || state.phase !== 'roundEnd'; $('rematch').hidden = !isHost || state.phase !== 'finished';
    $('next').disabled = $('rematch').disabled = !connected || busy;
    $('player-count').textContent = `${state.players.length}/8명`; $('players').replaceChildren();
    state.players.forEach((p, i) => {
      const rank = state.finished.indexOf(p.id), row = element('div', 'member' + (state.turn === p.id ? ' active' : '') + (rank >= 0 ? ' done' : ''));
      const info = element('div'); info.append(element('strong', '', p.name + (p.id === state.you ? ' · 나' : '')), element('small', '', lobby ? (p.ready ? '준비 완료' : '준비 중') : `${p.role} · ${rank >= 0 ? rank + 1 + '등 완료' : p.count + '장'}`));
      const flags = [p.id === state.host ? '방장' : '', state.passes.includes(p.id) ? '패스' : '', p.automatic ? 'AI 자동' : !p.connected ? '재접속 대기' : ''].filter(Boolean);
      if (flags.length) info.append(element('small', '', ' · ' + flags.join(' · ')));
      const score = element('div', 'score'); score.append(element('b', '', p.score + '점'), element('span', '', lobby ? '' : '누적'));
      row.append(element('span', 'seat', !lobby && i === 0 ? '♛' : String(i + 1)), info, score); $('players').append(row);
    });
    $('log').replaceChildren(); for (const line of state.log.slice(-6)) $('log').append(element('li', '', line));
    let title, instruction, step;
    if (lobby) { step = 'STEP 01 · 함께 준비하기'; title = state.practice ? 'AI 친구들이 기다리고 있어요' : '모두 모이면 시작해요'; instruction = state.players.length < 4 ? `4명부터 시작할 수 있어요. ${4 - state.players.length}명이 더 필요해요. 친구를 초대해주세요.` : '모두 준비 완료를 누르면 방장이 시작할 수 있어요. 첫 판은 세금 없이 진행합니다.'; }
    else if (state.phase === 'revolution') { step = 'STEP 02 · 혁명 확인'; title = state.canRevolution ? '광대 두 장으로 기회를 바꿔요!' : '혁명 여부를 확인하고 있어요'; instruction = state.canRevolution ? '아래에서 혁명 여부를 고르세요. 20초 동안 선택하지 않으면 하지 않기로 진행합니다.' : '광대 두 장을 받은 참가자가 결정하면 곧 시작해요. 내 손패를 살펴보세요.'; }
    else if (state.phase === 'tax') { step = 'STEP 02 · 세금 교환'; title = state.taxCount ? '하인에게 줄 카드를 고르세요' : '계급에 따라 카드를 교환해요'; instruction = state.taxCount ? `내 계급은 ${human.role}. 원하는 ${state.taxCount}장을 선택해 교환해주세요. 제출한 선택은 바꿀 수 없어요.` : ['큰 하인', '작은 하인'].includes(human.role) ? `${human.role === '큰 하인' ? '2' : '1'}장의 가장 좋은 카드를 자동으로 납부하고, 달무티 쪽이 고른 카드를 받아요. 기다리면 교환됩니다.` : '평민은 세금을 교환하지 않아요. 달무티 두 명의 선택을 기다려주세요.'; }
    else if (state.phase === 'play') { step = 'STEP 03 · 내 카드 비우기'; title = state.turn === state.you ? '내 차례예요!' : `${turn?.name || '친구'}님의 차례`; instruction = !state.table ? '새로운 시작! 같은 숫자를 원하는 장수만큼 골라 내세요. 이때는 패스할 수 없어요.' : `${state.table.rank}보다 작은 숫자로 정확히 ${state.table.count}장을 내세요. 카드가 없거나 아끼고 싶다면 패스!`; }
    else { step = 'STEP 04 · 결과 확인'; title = state.phase === 'finished' ? '오늘의 왕국, 최종 결과!' : `${state.round}번째 판이 끝났어요`; instruction = state.phase === 'finished' ? '각 판의 점수를 합쳤어요. 가장 높은 점수는 공동 우승도 가능해요.' : isHost ? '아래 순위가 다음 판 계급이 됩니다. 위의 ‘다음 판 시작’을 눌러주세요.' : '이번 순위로 다음 계급이 정해져요. 방장이 다음 판을 시작합니다.'; }
    $('step-label').textContent = step; $('turn-title').textContent = title; $('instruction').textContent = instruction; $('instruction').parentElement.classList.toggle('mine', mine() || taxing() || state.canRevolution);
    $('decision').hidden = !state.canRevolution;
    $('revolution-note').textContent = human?.role === '큰 하인' ? '지금 큰 하인이므로 대혁명! 모든 계급이 뒤집혀 내가 달무티가 되고, 이번 판 세금도 없어져요.' : '선언하면 이번 판은 세금 없이 진행해요. 카드를 바꾸거나 없애는 행동은 아니에요.';
    $('revolution-yes').disabled = $('revolution-no').disabled = !connected || busy;
    $('table-rule').textContent = state.phase === 'play' ? state.table ? `${state.table.count}장 · ${state.table.rank} 미만` : '숫자 · 장수 자유' : '진행 안내';
    $('table-cards').replaceChildren();
    if (state.table) { for (const c of state.table.cards) $('table-cards').append(cardNode(c)); $('table-caption').textContent = `${state.players.find(p => p.id === state.table.by)?.name || ''}님이 낸 카드 · ${state.table.rank === 13 ? '광대(13)' : state.table.rank} ${state.table.count}장`; }
    else { const empty = element('div', 'empty-table'); empty.append(element('b', '', '♛'), element('span', '', state.phase === 'play' ? '아직 카드가 없어요. 첫 조합을 기다려요.' : '왕국의 다음 이야기를 기다려요.')); $('table-cards').append(empty); $('table-caption').textContent = '숫자는 작게, 장수는 같게. 이것만 기억하세요.'; }
    const result = ['roundEnd', 'finished'].includes(state.phase); $('results').hidden = !result;
    if (result) {
      $('result-title').textContent = state.phase === 'finished' ? '누적 점수 순위' : '이번 판 순위 → 다음 계급';
      const ordered = state.phase === 'finished' ? state.players.slice().sort((a, b) => b.score - a.score) : state.finished.map(id => state.players.find(p => p.id === id));
      $('result-note').textContent = state.phase === 'finished' ? '우승: ' + ordered.filter(p => p.score === ordered[0].score).map(p => p.name).join(', ') : '먼저 비운 순서예요. 다음 판은 새 계급에 맞게 세금을 교환합니다.';
      $('rankings').replaceChildren(); ordered.forEach((p, i) => { const row = element('li'); row.append(element('strong', '', `${state.phase === 'finished' ? ordered.findIndex(q => q.score === p.score) + 1 : i + 1}등 · ${p.name}`), element('b', '', state.phase === 'finished' ? `${p.score}점` : `${C.role(i, ordered.length)} · +${p.delta}점`)); $('rankings').append(row); });
    }
    renderHand(); updateTimer();
  }
  function updateTimer() { $('timer').textContent = state?.deadline && ['play', 'tax', 'revolution'].includes(state.phase) ? Math.max(0, Math.ceil((state.deadline - Date.now() - offset) / 1000)) + '초' : ''; }
  setInterval(updateTimer, 250);
  setInterval(() => { if (connected) { if (Date.now() - lastMessage > 20000) ws.close(); else send({type: 'ping'}); } }, 6000);
  $('help').onclick = () => $('tutorial').showModal(); $('close-help').onclick = $('finish-help').onclick = () => $('tutorial').close();
  for (const button of document.querySelectorAll('[data-demo]')) button.onclick = () => {
    $('demo-feedback').textContent = button.dataset.demo === 'correct' ? '정답! 같은 세 장이고, 6은 8보다 작아서 낼 수 있어요.' : button.dataset.demo === 'count' ? '숫자는 좋지만 장수가 달라요. 이번에는 세 장을 맞춰야 해요.' : '장수는 맞지만 9는 8보다 커서 약해요. 8보다 작은 숫자를 골라보세요.';
  };
  try { $('name').value = localStorage.getItem('mongle-dalmuti-name') || ''; } catch {}
  const session = saved(); if (session) { retryUntil = Date.now() + 55000; connect({type: 'resume', ...session}); }
})();
