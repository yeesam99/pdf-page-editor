'use strict';
const {randomInt} = require('node:crypto');
const ROLES = {
  mafia: {name: '마피아', icon: '🎭', help: '밤마다 공격할 한 명을 고르세요. 동료가 있다면 같은 대상을 선택해야 해요.'},
  police: {name: '경찰', icon: '🔎', help: '밤마다 한 명을 조사하세요. 다음 아침에 나만 결과를 확인해요.'},
  doctor: {name: '의사', icon: '💊', help: '밤마다 한 명을 보호하세요. 나 자신도 보호할 수 있어요.'},
  soldier: {name: '군인', icon: '🛡️', help: '밤의 공격을 딱 한 번 버텨요. 투표로 추방되면 방어할 수 없어요.'},
  citizen: {name: '시민', icon: '🕯️', help: '낮의 대화를 듣고 마피아를 찾아 투표하세요. 밤에는 기다려요.'}
};
const DURATIONS = {reveal: 10000, discussion: 90000, vote: 30000, verdict: 6500, night: 30000, dawn: 6500};
function composition(n, soldier = false) {
  if (!Number.isInteger(n) || n < 3 || n > 10) throw Error('3~10명이 모여야 시작할 수 있어요.');
  const result = {mafia: n >= 7 ? 2 : 1, police: n >= 4 ? 1 : 0, doctor: n >= 5 ? 1 : 0, soldier: n >= 5 && soldier ? 1 : 0};
  result.citizen = n - Object.values(result).reduce((a, b) => a + b, 0);
  return result;
}
function create(players, options = {}, now = Date.now(), pick = randomInt) {
  const counts = composition(players.length, options.soldier);
  const deck = Object.entries(counts).flatMap(([role, count]) => Array(count).fill(role));
  for (let i = deck.length - 1; i > 0; i--) { const j = pick(i + 1); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  return {players: players.map((p, i) => ({id: p.id, name: p.name, role: deck[i], alive: true, shield: deck[i] === 'soldier', reports: []})),
    counts, dayUntimed: options.dayUntimed === true, day: 1, phase: 'reveal', phaseId: 1, deadline: now + DURATIONS.reveal, choices: {}, winner: null,
    events: [{id: 1, text: '역할이 배정됐어요. 첫날은 대화와 투표부터 시작해요.'}], eventSeq: 1, lastVote: null};
}
function event(g, text) { g.events.push({id: ++g.eventSeq, text}); g.events = g.events.slice(-60); }
function transition(g, phase, now) { g.phase = phase; g.phaseId++; g.choices = {}; g.deadline = g.dayUntimed && ['discussion', 'vote'].includes(phase) ? null : now + DURATIONS[phase]; }
function alive(g) { return g.players.filter(p => p.alive); }
function finish(g, winner) { g.winner = winner; g.phase = 'finished'; g.phaseId++; g.deadline = 0; g.choices = {}; event(g, winner === 'town' ? '시민 팀 승리! 마피아를 모두 찾았어요.' : winner === 'mafia' ? '마피아 팀 승리! 마을을 장악했어요.' : '20일 동안 승부가 나지 않아 무승부로 마칩니다.'); }
function checkWin(g) {
  const live = alive(g), mafia = live.filter(p => p.role === 'mafia').length;
  if (!mafia) finish(g, 'town'); else if (mafia >= live.length - mafia) finish(g, 'mafia');
  return !!g.winner;
}
function candidates(g, id) {
  const p = g.players.find(p => p.id === id);
  if (!p?.alive || g.winner) return [];
  if (g.phase === 'vote') return alive(g).filter(q => q.id !== id).map(q => q.id);
  if (g.phase !== 'night' || !['mafia', 'police', 'doctor'].includes(p.role)) return [];
  return alive(g).filter(q => p.role === 'doctor' || (q.id !== id && (p.role !== 'mafia' || q.role !== 'mafia'))).map(q => q.id);
}
function act(g, id, m) {
  const p = g.players.find(p => p.id === id);
  if (!p?.alive || g.winner) throw Error('지금은 선택할 수 없어요.');
  if (m.phaseId !== g.phaseId) throw Error('진행 단계가 바뀌었어요. 다시 선택해주세요.');
  if (g.phase !== 'vote' && !(g.phase === 'night' && ['mafia', 'police', 'doctor'].includes(p.role))) throw Error('지금은 선택할 차례가 아니에요.');
  if (m.target !== null && !candidates(g, id).includes(m.target)) throw Error('선택할 수 없는 대상이에요.');
  g.choices[id] = m.target;
}
function resolveVote(g) {
  const live = alive(g), counts = new Map([[null, 0]]);
  g.lastVote = live.map(p => ({voter: p.id, target: g.choices[p.id] ?? null}));
  for (const {target} of g.lastVote) counts.set(target, (counts.get(target) || 0) + 1);
  const max = Math.max(...counts.values()), top = [...counts].filter(([, n]) => n === max);
  if (top.length === 1 && top[0][0] !== null) {
    const p = g.players.find(p => p.id === top[0][0]);
    if (p?.alive) { p.alive = false; event(g, `${p.name}님이 ${max}표로 추방됐어요. 직업은 게임 종료 후 공개해요.`); }
  } else event(g, '동률 또는 기권 최다로 이번 낮에는 아무도 추방되지 않았어요.');
}
function resolveNight(g) {
  const live = alive(g), mafias = live.filter(p => p.role === 'mafia');
  const targets = mafias.map(p => g.choices[p.id] ?? null);
  const target = targets.length && targets.every(id => id === targets[0]) ? targets[0] : null;
  for (const p of live.filter(p => p.role === 'police')) {
    const q = live.find(q => q.id === g.choices[p.id]);
    if (q) p.reports.push({day: g.day, target: q.id, name: q.name, mafia: q.role === 'mafia'});
  }
  const victim = live.find(p => p.id === target);
  const protectedIds = live.filter(p => p.role === 'doctor').map(p => g.choices[p.id]);
  if (victim && !protectedIds.includes(victim.id)) {
    if (victim.shield) { victim.shield = false; event(g, '아침이 밝았어요. 밤사이 희생자는 없었어요.'); }
    else { victim.alive = false; event(g, `아침이 밝았어요. ${victim.name}님이 밤사이 희생됐어요.`); }
  } else event(g, '아침이 밝았어요. 밤사이 희생자는 없었어요.');
}
function advance(g, now = Date.now()) {
  if (g.winner || g.deadline === null || now < g.deadline) return false;
  switch (g.phase) {
    case 'reveal': transition(g, 'discussion', now); event(g, '1일 차 낮 · 서로 이야기하고 수상한 사람을 찾아보세요.'); break;
    case 'discussion': transition(g, 'vote', now); event(g, '투표 시간이에요. 마감 전까지 선택을 바꿀 수 있어요.'); break;
    case 'vote': resolveVote(g); if (!checkWin(g)) transition(g, 'verdict', now); break;
    case 'verdict': transition(g, 'night', now); event(g, '밤이 됐어요. 각자의 역할을 수행해주세요.'); break;
    case 'night': resolveNight(g); if (!checkWin(g)) { if (g.day >= 20) finish(g, 'draw'); else transition(g, 'dawn', now); } break;
    case 'dawn': g.day++; transition(g, 'discussion', now); event(g, `${g.day}일 차 낮 · 지난밤의 일을 이야기해보세요.`); break;
  }
  return true;
}
function abandon(g, id) {
  const p = g.players.find(p => p.id === id);
  if (!p?.alive || g.winner) return;
  p.alive = false; delete g.choices[id];
  for (const [actor, target] of Object.entries(g.choices)) if (target === id) g.choices[actor] = null;
  event(g, `${p.name}님이 퇴장하여 탈락했어요.`); checkWin(g);
}
function channels(g, id) {
  if (!g || g.winner) return ['all'];
  const p = g.players.find(p => p.id === id);
  if (!p?.alive) return ['ghost'];
  if (['discussion', 'vote'].includes(g.phase)) return ['all'];
  if (g.phase === 'night' && p.role === 'mafia') return ['mafia'];
  return [];
}
function view(g, id) {
  if (!g) return null;
  const p = g.players.find(p => p.id === id), team = p?.role === 'mafia' ? g.players.filter(q => q.role === 'mafia') : [];
  return {phase: g.phase, phaseId: g.phaseId, day: g.day, deadline: g.deadline, winner: g.winner, counts: g.counts,
    players: g.players.map(q => ({id: q.id, name: q.name, alive: q.alive, role: g.winner ? q.role : undefined})),
    self: p ? {role: p.role, alive: p.alive, shield: p.role === 'soldier' ? p.shield : undefined, reports: p.reports.slice()} : null,
    teammates: team.map(q => ({id: q.id, alive: q.alive, choice: p.alive && g.phase === 'night' && q.alive ? g.choices[q.id] : undefined})),
    canAct: !!p?.alive && !g.winner && (g.phase === 'vote' || g.phase === 'night' && ['mafia', 'police', 'doctor'].includes(p.role)),
    targets: candidates(g, id), selected: g.choices[id] ?? null, submitted: Object.hasOwn(g.choices, id),
    channels: channels(g, id), events: g.events, lastVote: g.phase === 'night' || g.phase === 'verdict' || g.winner ? g.lastVote : null};
}
module.exports = {ROLES, DURATIONS, composition, create, act, advance, abandon, channels, view};
