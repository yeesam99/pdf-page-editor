'use strict';

// Publish only lobby metadata. Never serialize players, sessions or game state.
function listRooms({rooms, phase, maxPlayers}) {
  return [...rooms.values()].reverse().filter(room =>
    room.phase === phase && !room.practice && room.players.some(player => player.client || player.ws?.readyState === 1)
  ).map(room => ({
    code: room.code,
    hostName: room.players.find(player => player.id === room.host)?.name || '방장',
    players: room.players.length,
    maxPlayers,
    mode: ['score', 'battle', 'team'].includes(room.mode) ? room.mode : null,
    joinable: room.players.length < maxPlayers
  }));
}

function serveRoomDirectory(req, res, url, games, allowedOrigins) {
  const allowed = new Set(allowedOrigins.split(',').map(value => value.trim()).filter(Boolean));
  allowed.add('http://' + req.headers.host);
  allowed.add('https://' + req.headers.host);
  res.setHeader('Vary', 'Origin');
  if (req.headers.origin) {
    if (!allowed.has(req.headers.origin)) {
      res.writeHead(403).end('Forbidden');
      return;
    }
    res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
  }
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'GET') {
    res.writeHead(405, {Allow: 'GET'}).end(JSON.stringify({error: 'Method not allowed'}));
    return;
  }
  const game = games.get(url.searchParams.get('game'));
  if (!game) {
    res.writeHead(400).end(JSON.stringify({error: 'Unknown game'}));
    return;
  }
  res.writeHead(200).end(JSON.stringify({rooms: listRooms(game)}));
}

module.exports = {listRooms, serveRoomDirectory};
