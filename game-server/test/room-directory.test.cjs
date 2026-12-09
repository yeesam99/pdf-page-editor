'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {once} = require('node:events');
const {setTimeout: delay} = require('node:timers/promises');
const {WebSocket} = require('ws');
const {createServer} = require('../server.cjs');

const games = [
  {game: 'block', path: '/ws', max: 4, extra: {protocol: 2}, ready: true},
  {game: 'maze', path: '/maze-ws', max: 4, extra: {version: 1}, ready: true},
  {game: 'puyo', path: '/puyo-ws', max: 4, extra: {protocol: 1}, ready: true},
  {game: 'code', path: '/code-ws', max: 6, extra: {version: 3}},
  {game: 'water', path: '/water-ws', max: 6},
  {game: 'penguin', path: '/penguin-ws', max: 6, ready: true}
];

async function fixture(t) {
  const app = createServer({allowedOrigins: 'https://arcade.example'});
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${app.server.address().port}`;
  t.after(() => app.close());
  return {origin, rooms: async game => {
    const response = await fetch(`${origin}/rooms?game=${game}`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return (await response.json()).rooms;
  }, client: async path => {
    const ws = new WebSocket(origin.replace('http:', 'ws:') + path, {origin});
    const queue = [], waiters = [];
    ws.on('message', data => {
      const message = JSON.parse(data);
      const index = waiters.findIndex(item => item.matches(message));
      if (index !== -1) { const item = waiters.splice(index, 1)[0]; clearTimeout(item.timer); item.resolve(message); }
      else { queue.push(message); if (queue.length > 64) queue.shift(); }
    });
    await once(ws, 'open');
    return {ws, send: message => ws.send(JSON.stringify(message)), next: matches => {
      const index = queue.findIndex(matches);
      if (index !== -1) return Promise.resolve(queue.splice(index, 1)[0]);
      return new Promise((resolve, reject) => {
        const item = {matches, resolve, timer: setTimeout(() => reject(Error('Socket response timeout')), 3000)};
        waiters.push(item);
      });
    }};
  }};
}

for (const config of games) test(`${config.game}: discover, join, full lobby, start and disconnected lobby`, async t => {
  const {rooms, client} = await fixture(t);
  assert.deepEqual(await rooms(config.game), []);
  const host = await client(config.path);
  const hostName = '<img src=x onerror=alert(1)>';
  host.send({type: 'create', name: hostName, ...config.extra});
  const joined = await host.next(m => m.type === 'joined');
  const listed = await rooms(config.game);
  assert.equal(listed.length, 1);
  assert.equal(listed[0].code, joined.code);
  assert.equal(listed[0].players, 1);
  assert.equal(listed[0].maxPlayers, config.max);
  assert.equal(listed[0].joinable, true);
  assert(listed[0].hostName.startsWith('<img'));
  assert.deepEqual(Object.keys(listed[0]).sort(), ['code', 'hostName', 'joinable', 'maxPlayers', 'mode', 'players'].sort());
  assert(!JSON.stringify(listed).includes(joined.token));
  assert.deepEqual(await rooms(config.game === 'block' ? 'maze' : 'block'), []);

  const players = [host];
  for (let i = 1; i < config.max; i++) {
    const player = await client(config.path);
    player.send({type: 'join', name: '참가자' + i, code: listed[0].code, ...config.extra});
    await player.next(m => m.type === 'joined');
    players.push(player);
  }
  const full = (await rooms(config.game))[0];
  assert.equal(full.players, config.max);
  assert.equal(full.joinable, false);
  const extra = await client(config.path);
  extra.send({type: 'join', name: '정원 초과', code: joined.code, ...config.extra});
  await extra.next(m => m.type === 'error');
  assert.equal((await rooms(config.game))[0].players, config.max);

  if (config.ready) for (const player of players) {
    player.send({type: 'ready', ready: true});
    await player.next(m => m.type === 'state' && m.players.find(p => p.id === m.you)?.ready);
  }
  host.send({type: 'start'});
  await host.next(m => m.type === 'state' && !['waiting', 'lobby'].includes(m.phase));
  assert.deepEqual(await rooms(config.game), []);

  const lone = await client(config.path);
  lone.send({type: 'create', name: '빈 방 테스트', ...config.extra});
  await lone.next(m => m.type === 'joined');
  assert.equal((await rooms(config.game)).length, 1);
  lone.ws.close();
  await once(lone.ws, 'close');
  // A local WebSocket close event does not mean the server's close handler
  // has run yet (notably on Windows). Check the public API until cleanup is
  // observable, and still fail if the room remains after the bounded wait.
  const deadline = Date.now() + 3000;
  let remaining = await rooms(config.game);
  while (remaining.length && Date.now() < deadline) {
    await delay(20);
    remaining = await rooms(config.game);
  }
  assert.deepEqual(remaining, [], 'Disconnected lobby must disappear within 3 seconds');
});

test('directory handles origins, bad games, methods and serves shared assets', async t => {
  const {origin} = await fixture(t);
  const allowed = await fetch(origin + '/rooms?game=block', {headers: {Origin: 'https://arcade.example'}});
  assert.equal(allowed.status, 200);
  assert.equal(allowed.headers.get('access-control-allow-origin'), 'https://arcade.example');
  assert.equal(allowed.headers.get('vary'), 'Origin');
  const denied = await fetch(origin + '/rooms?game=block', {headers: {Origin: 'https://other.example'}});
  assert.equal(denied.status, 403);
  assert.equal(denied.headers.get('access-control-allow-origin'), null);
  assert.equal((await fetch(origin + '/rooms?game=__proto__')).status, 400);
  assert.equal((await fetch(origin + '/rooms?game=block', {method: 'POST'})).status, 405);
  for (const asset of ['room-directory.js', 'room-directory.css']) {
    assert.equal((await fetch(origin + '/' + asset)).status, 200);
  }
});
