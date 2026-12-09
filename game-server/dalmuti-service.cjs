'use strict';
const {randomInt, randomUUID} = require('node:crypto');
const {WebSocketServer} = require('ws');
const C = require('../frontend/dalmuti-core.js');

function attachDalmuti(server, {allowedOrigins = '', now = () => Date.now(), botDelay = 1000} = {}) {
  const rooms = new Map(), wss = new WebSocketServer({noServer: true, maxPayload: 4096, perMessageDeflate: false});
  const random = () => randomInt(0x1000000) / 0x1000000;
  const send = (ws, data) => {
    if (ws?.readyState !== 1) return;
    if (ws.bufferedAmount > 1024 * 1024) return ws.close(1013);
    ws.send(JSON.stringify(data));
  };
  function view(r, p) {
    return {
      type: 'state', version: 1, code: r.code, you: p.id, host: r.host, phase: r.phase,
      practice: r.practice, round: r.round, totalRounds: r.totalRounds, revision: r.revision,
      now: now(), deadline: r.deadline, turn: r.turn, table: r.table, passes: r.passes || [],
      finished: r.finished || [], log: r.log || [], hand: p.hand || [], taxReceipt: p.taxReceipt,
      canRevolution: r.phase === 'revolution' && r.revolutionId === p.id,
      taxCount: C.taxCount(r, p.id), taxSubmitted: !!r.taxChoices?.[p.id],
      players: r.players.map((q, i) => ({id: q.id, name: q.name, role: C.role(i, r.players.length),
        ready: q.ready, connected: !!q.ws || q.bot, bot: q.bot, automatic: q.substitute || q.bot,
        count: q.hand?.length || 0, score: q.score || 0, delta: q.delta || 0,
        taxSubmitted: !!r.taxChoices?.[q.id]}))
    };
  }
  function host(r) {
    if (!r.players.some(p => p.id === r.host && p.ws)) r.host = r.players.find(p => p.ws)?.id || null;
  }
  function publish(r) { for (const p of r.players) send(p.ws, view(r, p)); }
  function schedule(r) {
    const key = r.phase + ':' + r.turn;
    if (key !== r.clockKey) {
      r.clockKey = key;
      r.deadline = ['play', 'tax', 'revolution'].includes(r.phase) ? now() + (r.phase === 'tax' ? 60000 : r.phase === 'revolution' ? 20000 : r.practice ? 90000 : 45000) : 0;
    }
    r.botAt = now() + botDelay;
  }
  function reset(r) {
    r.players = r.players.filter(p => p.ws || (r.practice && p.bot));
    r.phase = 'lobby'; r.round = 0; r.table = null; r.turn = null; r.finished = []; r.passes = []; r.log = []; r.taxChoices = {}; r.revolutionId = null; r.revision++;
    for (const p of r.players) Object.assign(p, {hand: [], score: 0, ready: !!p.bot, taxReceipt: null, substitute: false});
    host(r); schedule(r);
  }
  function upgrade(req, socket, head) {
    if (req.url !== '/dalmuti-ws') return;
    const origins = new Set(allowedOrigins.split(',').map(x => x.trim()).filter(Boolean));
    origins.add('http://' + req.headers.host); origins.add('https://' + req.headers.host);
    if (!origins.has(req.headers.origin) || wss.clients.size >= 300) return socket.destroy();
    wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws));
  }
  server.on('upgrade', upgrade);
  wss.on('connection', ws => {
    let r, p, count = 0, windowAt = now();
    const hello = setTimeout(() => ws.close(1008, 'Join timeout'), 20000);
    ws.alive = true; ws.on('pong', () => { ws.alive = true; });
    ws.on('message', (raw, binary) => {
      try {
        if (binary) return ws.close(1003);
        if (now() - windowAt >= 1000) { count = 0; windowAt = now(); }
        if (++count > 40) return ws.close(1008, 'Rate limit');
        const m = JSON.parse(raw);
        if (!m || typeof m !== 'object' || Array.isArray(m)) throw Error('잘못된 요청이에요.');
        if (m.type === 'ping') { send(ws, {type: 'pong'}); return; }
        if (!r) {
          if (!['create', 'join', 'resume'].includes(m.type) || m.version !== 1) throw Error('페이지를 새로고침하고 입장해주세요.');
          let target, member;
          if (m.type === 'create') {
            if (rooms.size >= 100) throw Error('방이 가득 찼어요. 잠시 후 다시 시도해주세요.');
            let code; do { code = String(randomInt(100000, 1000000)); } while (rooms.has(code));
            target = {code, players: [], phase: 'lobby', practice: m.practice === true, round: 0, totalRounds: 3, revision: 0, log: []};
          } else target = rooms.get(String(m.code));
          if (!target) throw Error('방이 없어요. 목록을 새로고침해주세요.');
          if (m.type === 'resume') {
            member = target.players.find(q => q.token === m.token && !q.abandoned && !q.bot);
            if (!member) throw Error('재접속할 수 없어요. 새 방에 입장해주세요.');
            // A refresh may reconnect before the previous socket's close arrives.
            // Possession of the private session token transfers control atomically.
            member.ws?.close(1000, 'Session resumed');
          } else {
            if (target.phase !== 'lobby' || target.players.length >= 8) throw Error('이미 시작했거나 정원이 찬 방이에요.');
            if (m.type === 'join' && target.practice) throw Error('연습방은 혼자 이용하는 방이에요.');
            const name = String(m.name || '').trim().replace(/[\x00-\x1f]/g, '').slice(0, 12);
            if (!name) throw Error('닉네임을 입력해주세요.');
            member = {id: randomUUID(), token: randomUUID(), name, hand: [], ready: false, score: 0, bot: false};
            target.players.push(member); target.host ||= member.id;
            if (target.practice) {
              member.ready = true;
              for (const name of ['몽글 AI', '보리 AI', '두부 AI']) target.players.push({id: randomUUID(), name, bot: true, ready: true, score: 0, hand: []});
            }
          }
          r = target; p = member; p.ws = ws; p.gone = null; p.substitute = false; r.emptyAt = null;
          rooms.set(r.code, r); clearTimeout(hello); host(r); schedule(r);
          send(ws, {type: 'joined', code: r.code, token: p.token}); publish(r); return;
        }
        if (p.ws !== ws) return ws.close(1008, 'Session replaced');
        if (m.type === 'leave') {
          const old = r;
          p.ws = null; p.gone = now(); p.token = randomUUID(); p.abandoned = true; p.substitute = true;
          if (r.phase === 'lobby') r.players = r.players.filter(q => q !== p);
          r = null; p = null; host(old); publish(old); send(ws, {type: 'left'}); ws.close(); return;
        }
        switch (m.type) {
          case 'ready':
            if (r.phase !== 'lobby') throw Error('대기실에서 준비해주세요.');
            p.ready = m.ready === true; break;
          case 'settings':
            if (r.phase !== 'lobby' || r.host !== p.id || ![3, 5, 10].includes(m.rounds)) throw Error('방장이 대기실에서 판 수를 정할 수 있어요.');
            r.totalRounds = m.rounds; break;
          case 'start':
            if (r.host !== p.id || r.players.some(q => !q.ready || (!q.ws && !q.bot))) throw Error('모두 준비한 뒤 방장이 시작해주세요.');
            C.start(r, random); break;
          case 'play': C.play(r, p.id, m.cards, m.revision); break;
          case 'pass': C.pass(r, p.id, m.revision); break;
          case 'tax': C.tax(r, p.id, m.cards, m.revision); break;
          case 'revolution': C.revolution(r, p.id, m.declare, m.revision); break;
          case 'next': if (r.host !== p.id) throw Error('방장이 다음 판을 시작할 수 있어요.'); C.next(r, random); break;
          case 'rematch':
            if (r.host !== p.id || r.phase !== 'finished') throw Error('경기 종료 후 방장이 다시 준비할 수 있어요.');
            reset(r); break;
          default: throw Error('지원하지 않는 요청이에요.');
        }
        schedule(r); publish(r);
      } catch (error) { send(ws, {type: 'error', message: error.message}); }
    });
    ws.on('close', () => {
      clearTimeout(hello);
      if (p?.ws === ws) { p.ws = null; p.gone = now(); p.ready = false; host(r); publish(r); }
    });
    ws.on('error', () => {});
  });
  const timer = setInterval(() => {
    for (const [code, r] of rooms) {
      let changed = false;
      for (const p of [...r.players]) if (!p.bot && !p.ws && p.gone != null && now() - p.gone >= 60000 && !p.substitute) {
        if (r.phase === 'lobby') r.players = r.players.filter(q => q !== p);
        else p.substitute = true;
        changed = true;
      }
      if (!r.players.some(p => p.ws)) { r.emptyAt ??= now(); if (now() - r.emptyAt > 120000) rooms.delete(code); continue; }
      r.emptyAt = null; host(r);
      const actors = r.phase === 'revolution' ? r.players.filter(p => p.id === r.revolutionId) : r.phase === 'tax' ? r.players.slice(0, 2).filter(p => !r.taxChoices[p.id]) : r.phase === 'play' ? r.players.filter(p => p.id === r.turn) : [];
      const actor = actors.find(p => ((p.bot || p.substitute) && now() >= r.botAt) || now() >= r.deadline);
      if (actor) {
        if(r.phase === 'revolution' && !actor.bot && !actor.substitute) C.revolution(r, actor.id, false, r.revision);
        else C.automatic(r, actor.id);
        schedule(r); changed = true;
      }
      if (changed) publish(r);
    }
  }, 200);
  const heartbeat = setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) ws.terminate(); else { ws.alive = false; ws.ping(); } } }, 15000);
  return {rooms, view, close() { clearInterval(timer); clearInterval(heartbeat); server.removeListener('upgrade', upgrade); for (const ws of wss.clients) ws.terminate(); wss.close(); }};
}
module.exports = {attachDalmuti};
