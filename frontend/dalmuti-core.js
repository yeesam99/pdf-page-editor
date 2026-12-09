(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DalmutiCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';
  const fail = message => { throw new Error(message); };
  function deck() {
    const cards = [];
    for (let rank = 1; rank <= 13; rank++) for (let i = 0; i < (rank === 13 ? 2 : rank); i++) cards.push({id: `${rank}-${i}`, rank});
    return cards;
  }
  function shuffle(items, random = Math.random) {
    const result = items.slice();
    for (let i = result.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [result[i], result[j]] = [result[j], result[i]]; }
    return result;
  }
  const sort = cards => cards.sort((a, b) => a.rank - b.rank || a.id.localeCompare(b.id));
  function role(index, count) { return index === 0 ? '달무티' : index === 1 ? '부달무티' : index === count - 1 ? '큰 하인' : index === count - 2 ? '작은 하인' : '평민'; }
  function selected(hand, ids) {
    if (!Array.isArray(ids) || !ids.length || ids.length > 80 || new Set(ids).size !== ids.length) fail('카드를 중복 없이 선택해주세요.');
    const cards = ids.map(id => hand.find(card => card.id === id));
    if (cards.some(card => !card)) fail('내 손에 있는 카드만 낼 수 있어요.');
    return cards;
  }
  function combination(hand, ids, table) {
    const cards = selected(hand, ids), ranks = [...new Set(cards.filter(c => c.rank !== 13).map(c => c.rank))];
    if (ranks.length > 1) fail('같은 숫자끼리 선택하세요. 광대는 함께 낼 수 있어요.');
    const rank = ranks[0] || 13;
    if (table && cards.length !== table.count) fail(`이번에는 정확히 ${table.count}장을 내야 해요.`);
    if (table && rank >= table.rank) fail(`${table.rank}보다 작은 숫자를 내야 해요. 같은 숫자는 안 돼요.`);
    return {rank, count: cards.length, cards};
  }
  function options(hand, table) {
    const result = [], jokers = hand.filter(c => c.rank === 13);
    for (let rank = 13; rank >= 1; rank--) {
      if (table && rank >= table.rank) continue;
      const normal = hand.filter(c => c.rank === rank);
      if (!normal.length) continue;
      const count = table ? table.count : normal.length;
      const cards = normal.slice(0, count);
      if (rank !== 13 && cards.length < count) cards.push(...jokers.slice(0, count - cards.length));
      if (cards.length === count) result.push({rank, count, ids: cards.map(c => c.id)});
    }
    return result;
  }
  function note(r, text) { r.log = [...(r.log || []), text].slice(-12); }
  function player(r, id) { return r.players.find(p => p.id === id) || fail('참가자를 찾을 수 없어요.'); }
  function check(r, revision, phase) {
    if (r.phase !== phase) fail('현재 단계에서는 할 수 없는 행동이에요.');
    if (revision !== r.revision) fail('상황이 바뀌었어요. 화면을 확인하고 다시 선택해주세요.');
  }
  function beginPlay(r, message) {
    r.phase = 'play'; r.turn = r.players[0].id; r.table = null; r.passes = [];
    note(r, message || '세금 교환 완료! 달무티부터 카드를 냅니다.');
  }
  function beginTax(r) {
    if (r.round === 1) { beginPlay(r, '첫 판은 연습을 위해 세금 없이 시작해요. 숫자가 작을수록 강해요!'); return; }
    r.phase = 'tax'; r.turn = null; r.taxChoices = {};
    note(r, '세금 교환: 달무티는 2장, 부달무티는 1장을 골라 하인에게 줍니다.');
  }
  function deal(r, random) {
    r.round++; r.revision++; r.finished = []; r.table = null; r.passes = []; r.discard = []; r.taxChoices = {}; r.revolutionId = null;
    for (const p of r.players) { p.hand = []; p.taxReceipt = null; p.delta = 0; }
    shuffle(deck(), random).forEach((card, i) => r.players[i % r.players.length].hand.push(card));
    for (const p of r.players) sort(p.hand);
    const candidate = r.players.find(p => p.hand.filter(c => c.rank === 13).length === 2);
    if (candidate) { r.phase = 'revolution'; r.turn = null; r.revolutionId = candidate.id; note(r, '광대 두 장을 가진 참가자의 혁명 결정을 기다립니다.'); }
    else beginTax(r);
  }
  function start(r, random = Math.random) {
    if (r.phase !== 'lobby') fail('대기실에서 시작할 수 있어요.');
    if (r.players.length < 4 || r.players.length > 8) fail('4~8명이 필요해요. 혼자라면 AI 연습을 이용하세요.');
    r.players = shuffle(r.players, random); r.round = 0; r.revision ||= 0; r.log = [];
    r.totalRounds = [3, 5, 10].includes(r.totalRounds) ? r.totalRounds : 3;
    for (const p of r.players) p.score = 0;
    note(r, '첫 계급은 무작위로 정했습니다. 이번 판 순위가 다음 판 계급이 돼요.');
    deal(r, random);
  }
  function revolution(r, id, declare, revision) {
    check(r, revision, 'revolution');
    if (id !== r.revolutionId) fail('광대 두 장을 받은 사람만 결정할 수 있어요.');
    if (typeof declare !== 'boolean') fail('혁명 여부를 선택해주세요.');
    r.revision++;
    if (!declare) { note(r, '혁명을 선언하지 않았습니다.'); beginTax(r); return; }
    const great = r.players[r.players.length - 1].id === id;
    if (great) r.players.reverse();
    beginPlay(r, great ? '대혁명! 모든 계급을 뒤집고, 이번 판 세금을 없앴어요.' : '혁명! 이번 판은 세금 없이 시작해요.');
  }
  function taxCount(r, id) { const i = r.players.findIndex(p => p.id === id); return r.phase === 'tax' ? (i === 0 ? 2 : i === 1 ? 1 : 0) : 0; }
  function tax(r, id, ids, revision) {
    check(r, revision, 'tax'); const count = taxCount(r, id), p = player(r, id);
    if (!count) fail('하인이 내는 세금은 좋은 카드부터 자동으로 정해져요.');
    if (r.taxChoices[id]) fail('이미 교환할 카드를 결정했어요.');
    const cards = selected(p.hand, ids);
    if (cards.length !== count) fail(`교환할 카드 ${count}장을 선택하세요.`);
    r.taxChoices[id] = ids.slice(); r.revision++;
    if (!r.players.slice(0, 2).every(p => r.taxChoices[p.id])) return;
    // Compute both sides from the original hands before transferring any cards.
    const transfers = [];
    for (let i = 0; i < 2; i++) {
      const high = r.players[i], low = r.players[r.players.length - 1 - i], n = 2 - i;
      transfers.push({from: high, to: low, cards: selected(high.hand, r.taxChoices[high.id])});
      transfers.push({from: low, to: high, cards: sort(low.hand.slice()).slice(0, n)});
    }
    for (const t of transfers) {
      t.from.hand = t.from.hand.filter(c => !t.cards.some(g => g.id === c.id));
      t.from.taxReceipt = {given: t.cards, received: []};
    }
    for (const t of transfers) { t.to.hand.push(...t.cards); sort(t.to.hand); t.to.taxReceipt.received = t.cards; }
    beginPlay(r);
  }
  function nextActive(r, after) {
    const start = r.players.findIndex(p => p.id === after);
    for (let i = 1; i <= r.players.length; i++) { const p = r.players[(start + i) % r.players.length]; if (p.hand.length && !r.finished.includes(p.id)) return p.id; }
    return null;
  }
  function finish(r) {
    const remaining = r.players.filter(p => !r.finished.includes(p.id));
    if (remaining.length > 1) return false;
    r.finished.push(...remaining.map(p => p.id)); r.phase = r.round >= r.totalRounds ? 'finished' : 'roundEnd'; r.turn = null;
    r.finished.forEach((id, index) => { const p = player(r, id); p.delta = r.players.length - 1 - index; p.score += p.delta; });
    note(r, `${player(r, r.finished[0]).name}님이 이번 판 1등! 순위에 따라 다음 계급이 정해져요.`);
    return true;
  }
  function play(r, id, ids, revision) {
    check(r, revision, 'play'); if (r.turn !== id) fail('내 차례를 기다려주세요.');
    const p = player(r, id), move = combination(p.hand, ids, r.table);
    p.hand = p.hand.filter(c => !ids.includes(c.id));
    if (r.table) r.discard.push(...r.table.cards);
    r.table = {...move, by: id}; r.passes = []; r.revision++;
    note(r, `${p.name}: ${move.rank === 13 ? '광대' : move.rank} ${move.count}장 제출`);
    if (!p.hand.length) { r.finished.push(id); note(r, `${p.name}님 손패 완료 · ${r.finished.length}등!`); }
    if (!finish(r)) r.turn = nextActive(r, id);
  }
  function pass(r, id, revision) {
    check(r, revision, 'play'); if (r.turn !== id) fail('내 차례를 기다려주세요.');
    if (!r.table) fail('새로 시작하는 사람은 카드를 내야 해요.');
    r.passes.push(id); r.revision++; note(r, `${player(r, id).name}: 패스`);
    const opponents = r.players.filter(p => p.hand.length && !r.finished.includes(p.id) && p.id !== r.table.by);
    if (opponents.every(p => r.passes.includes(p.id))) {
      const last = r.table.by;
      r.discard.push(...r.table.cards); r.table = null; r.passes = [];
      r.turn = player(r, last).hand.length ? last : nextActive(r, last);
      note(r, `모두 패스! ${player(r, r.turn).name}님이 숫자와 장수를 새로 정해요.`);
    } else r.turn = nextActive(r, id);
  }
  function next(r, random = Math.random) {
    if (r.phase !== 'roundEnd') fail('이번 판이 끝나야 다음 판을 시작해요.');
    r.players = r.finished.map(id => player(r, id)); deal(r, random);
  }
  function automatic(r, id) {
    const p = player(r, id);
    if (r.phase === 'revolution') revolution(r, id, true, r.revision);
    else if (r.phase === 'tax') tax(r, id, p.hand.slice().sort((a, b) => b.rank - a.rank).slice(0, taxCount(r, id)).map(c => c.id), r.revision);
    else if (r.phase === 'play') { const move = options(p.hand, r.table)[0]; if (move) play(r, id, move.ids, r.revision); else pass(r, id, r.revision); }
  }
  return {deck, shuffle, sort, role, combination, options, start, revolution, tax, taxCount, play, pass, next, automatic};
});
