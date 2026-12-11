'use strict';
const {randomInt, randomUUID} = require('node:crypto');
const {WebSocketServer} = require('ws');
const Core = require('./mafia-core.cjs');
function attachMafia(server, {allowedOrigins = '', now = () => Date.now()} = {}) {
  const rooms = new Map(), wss = new WebSocketServer({noServer: true, maxPayload: 16384, perMessageDeflate: false});
  function send(ws, message) {
    if (ws?.readyState !== 1) return;
    if (ws.bufferedAmount > 1024 * 1024) { ws.close(1013); return; }
    ws.send(JSON.stringify(message));
  }
  function view(r, p) {
    return {type: 'state', version: 1, code: r.code, you: p.id, host: r.host, phase: r.phase, options: r.options,
      now: now(), roles: Core.ROLES, composition: r.players.length >= 3 ? Core.composition(r.players.length, r.options.soldier) : null,
      endVote: endVoteState(r, p), players: r.players.map(q => ({id: q.id, name: q.name, ready: q.ready, connected: !!q.ws})), game: Core.view(r.game, p.id)};
  }
  function publish(r) { for (const p of r.players) send(p.ws, view(r, p)); }
  function host(r) { if (!r.players.some(p => p.id === r.host && p.ws)) r.host = r.players.find(p => p.ws)?.id; }
  function sync(r) { if (r.game?.winner) r.phase = 'finished'; }
  function endVoteState(r, p) {
    if (r.phase !== 'play' || !r.game || r.game.winner) return null;
    if (r.endVotes?.phaseId !== r.game.phaseId) r.endVotes = {phaseId: r.game.phaseId, voters: new Set()};
    const live = r.game.players.filter(q => q.alive), eligible = live.some(q => q.id === p?.id);
    const count = live.filter(q => r.endVotes.voters.has(q.id)).length;
    return {count, required: Math.floor(live.length / 2) + 1, total: live.length, eligible, voted: eligible && r.endVotes.voters.has(p.id)};
  }
  function finishVotedPhase(r) {
    const vote = endVoteState(r);
    if (!vote || vote.count < vote.required) return;
    r.game.events.push({id: ++r.game.eventSeq, text: `생존자 ${vote.count}/${vote.total}명의 동의로 현재 단계를 마쳤어요.`});
    r.game.events = r.game.events.slice(-60);
    r.game.deadline = now(); Core.advance(r.game, now()); sync(r);
  }
  function expirePhase(r) { if (r.phase === 'play' && Core.advance(r.game, now())) { sync(r); publish(r); } }
  function visible(m, p) { return m.audience === null || m.audience.includes(p.id); }
  function publicChat(m) { const {audience, ...safe} = m; return safe; }
  function sendChat(r, p, m) {
    const channels = Core.channels(r.game, p.id);
    if (!channels.includes(m.channel)) throw Error('지금은 이 채널에 말할 수 없어요.');
    if (typeof m.text !== 'string' || Array.from(m.text).length > 2000) throw Error('채팅은 최대 2,000자까지 입력해주세요.');
    const text = m.text.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '').trim();
    if (!text) throw Error('메시지를 입력해주세요.');
    const at = now();
    const audience = m.channel === 'all' ? null : r.game.players.filter(q => m.channel === 'mafia' ? q.alive && q.role === 'mafia' : !q.alive).map(q => q.id);
    const message = {id: ++r.chatSeq, at, channel: m.channel, text, sender: p.id, name: p.name, audience};
    r.chat.push(message); r.chat = r.chat.slice(-100);
    for (const q of r.players) if (visible(message, q)) send(q.ws, {type: 'chat', message: publicChat(message)});
  }
  function lobbyChanged(r) {
    if (r.players.length < 5 && r.options.soldier) { r.options.soldier = false; r.players.forEach(q => q.ready = false); }
  }
  function upgrade(req, socket, head) {
    if (req.url !== '/mafia-ws') return;
    const allowed = new Set(allowedOrigins.split(',').map(s => s.trim()).filter(Boolean));
    allowed.add('http://' + req.headers.host); allowed.add('https://' + req.headers.host);
    if (!allowed.has(req.headers.origin) || wss.clients.size >= 200) { socket.destroy(); return; }
    wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws));
  }
  server.on('upgrade', upgrade);
  wss.on('connection', ws => {
    let r, p, count = 0, windowAt = now(); ws.alive = true; ws.on('pong', () => ws.alive = true);
    const hello = setTimeout(() => ws.close(1008, 'Join timeout'), 15000);
    ws.on('message', (raw, binary) => {
      let m;
      try {
        if (binary) throw Error('텍스트 요청만 지원해요.');
        try { m = JSON.parse(raw); } catch { throw Error('올바르지 않은 요청이에요.'); }
        if (!m || typeof m !== 'object' || Array.isArray(m)) throw Error('올바르지 않은 요청이에요.');
        // Registered chat has no message-rate cooldown. Keep control-request and transport bounds.
        if (!(r && p?.ws === ws && m.type === 'chat')) {
          if (now() - windowAt >= 1000) { count = 0; windowAt = now(); }
          if (++count > 30) { ws.close(1008, 'Rate limit'); return; }
        }
        if (m.type === 'ping') { send(ws, {type: 'pong'}); return; }
        if (!r) {
          if (!['create', 'join', 'resume'].includes(m.type)) throw Error('먼저 방에 입장해주세요.');
          let target;
          if (m.type === 'create') {
            if (rooms.size >= 50) throw Error('방이 가득 찼어요. 잠시 후 다시 시도해주세요.');
            let code; do { code = String(randomInt(100000, 1000000)); } while (rooms.has(code));
            target = {code, players: [], phase: 'lobby', options: {soldier: false, dayUntimed: false}, game: null, chat: [], chatSeq: 0, emptyAt: null};
          } else target = rooms.get(String(m.code));
          if (!target) throw Error('방이 없어요. 초대 코드를 확인해주세요.');
          let member;
          if (m.type === 'resume') {
            member = target.players.find(q => typeof m.token === 'string' && q.token === m.token);
            if (!member) throw Error('재접속할 수 없는 방이에요.');
            if (member.ws) { const old = member.ws; member.ws = null; old.close(1000, 'Session resumed'); }
          } else {
            if (target.phase !== 'lobby') throw Error('이미 시작한 방이에요.');
            if (target.players.length >= 10) throw Error('최대 10명까지 입장할 수 있어요.');
            const name = typeof m.name === 'string' ? m.name.trim().replace(/[\x00-\x1f\x7f]/g, '').slice(0, 12) : '';
            if (!name) throw Error('닉네임을 입력해주세요.');
            member = {id: randomUUID(), token: randomUUID(), name, ready: false};
            target.players.push(member); target.host ??= member.id;
          }
          r = target; p = member; p.ws = ws; p.gone = null; r.emptyAt = null; rooms.set(r.code, r);
          clearTimeout(hello); host(r); send(ws, {type: 'joined', code: r.code, token: p.token});
          expirePhase(r); publish(r); send(ws, {type: 'chat_history', messages: r.chat.filter(m => visible(m, p)).map(publicChat)}); return;
        }
        if (p.ws !== ws) throw Error('다른 창에서 접속했어요.');
        expirePhase(r);
        if (m.type === 'chat') { sendChat(r, p, m); send(ws, {type: 'chat_sent', requestId: typeof m.requestId === 'string' ? m.requestId.slice(0, 80) : undefined}); return; }
        if (m.type === 'leave') {
          if (r.phase === 'play') { Core.abandon(r.game, p.id); p.token = null; p.ws = null; p.gone = now(); sync(r); finishVotedPhase(r); }
          else r.players = r.players.filter(q => q !== p);
          host(r); lobbyChanged(r); if (!r.players.some(q => q.ws)) r.emptyAt = now(); publish(r);
          r = null; p = null; send(ws, {type: 'left'}); ws.close(1000); return;
        }
        switch (m.type) {
          case 'settings':
            if (r.phase !== 'lobby' || r.host !== p.id) throw Error('대기실에서 방장만 설정할 수 있어요.');
            if (m.soldier === undefined && m.dayUntimed === undefined) throw Error('변경할 설정을 확인해주세요.');
            if (m.soldier !== undefined && typeof m.soldier !== 'boolean') throw Error('군인 옵션을 확인해주세요.');
            if (m.dayUntimed !== undefined && typeof m.dayUntimed !== 'boolean') throw Error('낮 시간 옵션을 확인해주세요.');
            if (m.soldier && r.players.length < 5) throw Error('군인은 5인 이상일 때 포함할 수 있어요.');
            if (m.soldier !== undefined) r.options.soldier = m.soldier;
            if (m.dayUntimed !== undefined) r.options.dayUntimed = m.dayUntimed;
            r.players.forEach(q => q.ready = false); break;
          case 'ready':
            if (r.phase !== 'lobby') throw Error('대기실에서 준비해주세요.');
            p.ready = m.ready === true; break;
          case 'start':
            if (r.phase !== 'lobby' || r.host !== p.id) throw Error('방장만 게임을 시작할 수 있어요.');
            if (r.players.length < 3 || r.players.some(q => !q.ws || !q.ready)) throw Error('3명 이상 모두 준비해야 시작할 수 있어요.');
            r.game = Core.create(r.players, r.options, now()); r.phase = 'play';
            r.chat = []; for (const q of r.players) send(q.ws, {type: 'chat_history', messages: []}); break;
          case 'end_phase_vote': {
            if (r.phase !== 'play') throw Error('진행 중인 게임에서 투표해주세요.');
            if (m.phaseId !== r.game.phaseId) throw Error('진행 단계가 바뀌었어요. 현재 단계를 확인해주세요.');
            const vote = endVoteState(r, p);
            if (!vote?.eligible) throw Error('생존자만 단계 종료에 투표할 수 있어요.');
            if (typeof m.agree !== 'boolean') throw Error('찬성 여부를 확인해주세요.');
            if (m.agree) r.endVotes.voters.add(p.id); else r.endVotes.voters.delete(p.id);
            finishVotedPhase(r); break;
          }
          case 'choose':
            if (r.phase !== 'play') throw Error('진행 중인 게임이 아니에요.');
            Core.act(r.game, p.id, m);
            // Private submissions never broadcast activity to uninvolved players.
            if (r.game.phase === 'night' && r.game.players.find(q => q.id === p.id).role === 'mafia') {
              for (const q of r.players) if (r.game.players.find(v => v.id === q.id)?.role === 'mafia') send(q.ws, view(r, q));
            } else send(ws, view(r, p));
            return;
          case 'rematch':
            if (r.phase !== 'finished' || r.host !== p.id) throw Error('게임 종료 후 방장이 다시 시작할 수 있어요.');
            r.players = r.players.filter(q => q.ws); r.players.forEach(q => q.ready = false);
            r.phase = 'lobby'; r.game = null; r.chat = []; lobbyChanged(r);
            for (const q of r.players) send(q.ws, {type: 'chat_history', messages: []}); break;
          default: throw Error('지원하지 않는 요청이에요.');
        }
        publish(r);
      } catch (e) { send(ws, {type: 'error', scope: m?.type === 'chat' ? 'chat' : 'game', requestId: typeof m?.requestId === 'string' ? m.requestId.slice(0, 80) : undefined, message: e.message}); }
    });
    ws.on('close', () => {
      clearTimeout(hello);
      if (r && p?.ws === ws) { p.ws = null; p.ready = false; p.gone = now(); host(r); if (!r.players.some(q => q.ws)) r.emptyAt = now(); publish(r); }
    });
    ws.on('error', () => {});
  });
  const tick = setInterval(() => {
    for (const [code, r] of rooms) {
      let changed = false;
      for (const p of [...r.players]) if (!p.ws && p.gone != null && now() - p.gone >= 60000) {
        if (r.phase === 'play') { Core.abandon(r.game, p.id); p.gone = null; p.token = null; sync(r); finishVotedPhase(r); }
        else { r.players = r.players.filter(q => q !== p); lobbyChanged(r); }
        changed = true;
      }
      if (!r.players.some(p => p.ws)) { r.emptyAt ??= now(); if (!r.players.length || now() - r.emptyAt >= 120000) rooms.delete(code); continue; }
      expirePhase(r); if (changed) { host(r); publish(r); }
    }
  }, 250);
  const heartbeat = setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) ws.terminate(); else { ws.alive = false; ws.ping(); } } }, 15000);
  return {rooms, view, close() { clearInterval(tick); clearInterval(heartbeat); server.removeListener('upgrade', upgrade); for (const ws of wss.clients) ws.terminate(); wss.close(); }};
}
module.exports = {attachMafia};
