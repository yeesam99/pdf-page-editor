/* Shared public lobby list. Joining still goes through each game's existing socket flow. */
(() => {
  'use strict';
  const game = document.currentScript.dataset.game;
  const entry = document.getElementById(game === 'puyo' ? 'join-form' : 'entry');
  const codeInput = document.getElementById(['block', 'maze', 'puyo'].includes(game) ? 'room-code' : 'code');
  const join = document.getElementById(game === 'puyo' ? 'join-room' : 'join');
  if (!entry || !codeInput || !join) return;

  const panel = document.createElement('section');
  panel.className = 'room-directory';
  panel.setAttribute('aria-label', '참가할 수 있는 방');
  panel.innerHTML = '<div class="room-directory-heading"><h2>함께할 방 찾기</h2><button type="button" class="room-directory-refresh">새로고침</button></div><p class="room-directory-note">닉네임을 입력하고 참가하세요. 새로 만든 방은 이 목록에 공개됩니다.</p><p class="room-directory-status" role="status"></p><ul class="room-directory-list"></ul>';
  entry.append(panel);
  const refresh = panel.querySelector('button');
  const status = panel.querySelector('[role="status"]');
  const list = panel.querySelector('ul');
  const modeNames = {score: '점수 대결', battle: '공격 대전', team: '팀 대전'};
  let pending = false, stopped = false, controller, timer, lastKey = '', joiningUntil = 0;
  const visible = () => !document.hidden && !entry.closest('[hidden]');
  const enableButtons = () => {
    for (const button of list.querySelectorAll('button')) {
      button.disabled = button.dataset.full === 'true' || join.disabled || Date.now() < joiningUntil;
    }
  };

  function render(rooms) {
    // Keep focused buttons in place during automatic refreshes.
    const key = JSON.stringify(rooms);
    if (key !== lastKey) {
      lastKey = key;
      list.replaceChildren();
      for (const room of rooms) {
        const row = document.createElement('li');
        const info = document.createElement('div');
        const title = document.createElement('strong');
        title.textContent = room.hostName + '님의 방';
        const detail = document.createElement('span');
        detail.textContent = `${room.players}/${room.maxPlayers}명 · ${modeNames[room.mode] || '대기 중'} · ${room.code}`;
        info.append(title, detail);
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.full = String(!room.joinable);
        button.textContent = room.joinable ? '참가' : '정원 마감';
        button.setAttribute('aria-label', `${room.hostName}님의 방 ${room.code} ${button.textContent}`);
        button.addEventListener('click', () => {
          if (button.disabled || join.disabled) return;
          codeInput.value = room.code;
          joiningUntil = Date.now() + 1500;
          enableButtons();
          join.click();
        });
        row.append(info, button);
        list.append(row);
      }
    }
    enableButtons();
    status.textContent = rooms.length ? `대기 중인 방 ${rooms.length}개 · 3초마다 갱신` : '아직 대기 중인 방이 없어요. 첫 방을 만들어보세요!';
  }

  async function load() {
    if (pending || stopped || !visible()) return;
    pending = true;
    refresh.disabled = true;
    if (!lastKey) status.textContent = '방 목록을 불러오는 중…';
    controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const base = (window.BLOCK_ONLINE_SERVER || location.origin).replace(/^ws:/, 'http:').replace(/^wss:/, 'https:').replace(/\/$/, '');
      const response = await fetch(`${base}/rooms?game=${encodeURIComponent(game)}`, {signal: controller.signal, cache: 'no-store', credentials: 'omit'});
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const data = await response.json();
      if (!Array.isArray(data.rooms)) throw new Error('Invalid room list');
      if (!stopped) render(data.rooms);
    } catch (error) {
      if (!stopped) {
        lastKey = '';
        list.replaceChildren();
        status.textContent = '방 목록을 불러오지 못했어요. 잠시 후 다시 시도하거나 방 코드로 입장해주세요.';
      }
    } finally {
      clearTimeout(timeout);
      pending = false;
      refresh.disabled = false;
    }
  }

  refresh.addEventListener('click', load);
  document.addEventListener('visibilitychange', load);
  // Switching from solo to online (Puyo), or leaving a room, refreshes immediately.
  const observer = new MutationObserver(() => { enableButtons(); load(); });
  for (let node = entry; node; node = node.parentElement) observer.observe(node, {attributes: true, attributeFilter: ['hidden']});
  observer.observe(join, {attributes: true, attributeFilter: ['disabled']});
  function start() { stopped = false; clearInterval(timer); timer = setInterval(() => { enableButtons(); load(); }, 3000); load(); }
  window.addEventListener('pagehide', () => { stopped = true; clearInterval(timer); controller?.abort(); });
  window.addEventListener('pageshow', event => { if (event.persisted) start(); });
  start();
})();
