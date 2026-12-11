'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict');
const C = require('../mafia-core.cjs');
const players = n => Array.from({length:n}, (_, i) => ({id:'p'+i, name:'친구'+i}));
function game(roles) { const g = C.create(players(roles.length), {}, 0); g.players.forEach((p, i) => { p.role = roles[i]; p.shield = roles[i] === 'soldier'; }); return g; }
function step(g) { C.advance(g, g.deadline); }
function night(g) { g.phase = 'night'; g.deadline = 100; g.choices = {}; }
for (let n = 3; n <= 10; n++) for (const soldier of [false, true]) test(`${n} players, soldier ${soldier}: exact roles and unbiased shuffle bounds`, () => {
  const counts = C.composition(n, soldier), calls = [];
  assert.equal(Object.values(counts).reduce((a,b)=>a+b), n);
  assert.equal(counts.mafia, n >= 7 ? 2 : 1); assert.equal(counts.police, n >= 4 ? 1 : 0); assert.equal(counts.doctor, n >= 5 ? 1 : 0); assert.equal(counts.soldier, n >= 5 && soldier ? 1 : 0);
  const g = C.create(players(n), {soldier}, 0, max => { calls.push(max); return max - 1; });
  assert.deepEqual(calls, Array.from({length:n-1},(_,i)=>n-i));
  for (const [role,count] of Object.entries(counts)) assert.equal(g.players.filter(p=>p.role===role).length,count);
});
test('reject unsupported counts; 3-player first day offers a real vote before any attack', () => {
  for(const n of [0,2,11,3.1]) assert.throws(()=>C.composition(n));
  const g=game(['mafia','citizen','citizen']);step(g);assert.equal(g.phase,'discussion');step(g);assert.equal(g.phase,'vote');
  for(const id of ['p1','p2']) C.act(g,id,{phaseId:g.phaseId,target:'p0'});step(g);assert.equal(g.winner,'town');
});
test('vote tie and abstention skip exile, choices can change and stale actions are rejected',()=>{
  const g=game(['mafia','police','doctor','citizen','citizen']);step(g);step(g);
  assert.throws(()=>C.act(g,'p0',{phaseId:g.phaseId-1,target:'p1'}));assert.throws(()=>C.act(g,'p0',{phaseId:g.phaseId,target:'p0'}));
  C.act(g,'p0',{phaseId:g.phaseId,target:'p1'});C.act(g,'p0',{phaseId:g.phaseId,target:'p2'});C.act(g,'p1',{phaseId:g.phaseId,target:'p2'});step(g);
  assert.ok(g.players.every(p=>p.alive));assert.equal(g.lastVote.find(v=>v.voter==='p0').target,'p2');
  const h=game(['mafia','police','citizen','citizen']);step(h);step(h);for(const [a,b] of [['p0','p1'],['p1','p0'],['p2','p1'],['p3','p0']]) C.act(h,a,{phaseId:h.phaseId,target:b});step(h);assert.ok(h.players.every(p=>p.alive));
});
test('doctor saves soldier without consuming shield, then soldier blocks only once',()=>{
  const g=game(['mafia','police','doctor','soldier','citizen']);night(g);
  g.choices={p0:'p3',p2:'p3'};step(g);assert.equal(g.players[3].shield,true);assert.equal(g.players[3].alive,true);
  night(g);g.choices={p0:'p3'};step(g);assert.equal(g.players[3].shield,false);assert.equal(g.players[3].alive,true);
  night(g);g.choices={p0:'p3'};step(g);assert.equal(g.players[3].alive,false);
});
test('soldier cannot block exile; doctor can self-protect; police reports arrive only at dawn',()=>{
  const g=game(['mafia','police','doctor','soldier','citizen']);night(g);
  C.act(g,'p1',{phaseId:g.phaseId,target:'p0'});C.act(g,'p2',{phaseId:g.phaseId,target:'p2'});C.act(g,'p0',{phaseId:g.phaseId,target:'p2'});
  assert.deepEqual(C.view(g,'p1').self.reports,[]);step(g);assert.equal(g.players[2].alive,true);assert.equal(C.view(g,'p1').self.reports[0].mafia,true);
  assert.deepEqual(C.view(g,'p0').self.reports,[]);assert.equal(C.view(g,'p2').players[1].reports,undefined);
  g.phase='vote';g.deadline=100;g.choices={p0:'p3',p1:'p3',p2:'p3',p4:'p3'};step(g);assert.equal(g.players[3].alive,false);
});
test('two mafias must agree; missing choices do not attack; teammate targeting is denied',()=>{
  const g=game(['mafia','mafia','police','doctor','citizen','citizen','citizen']);night(g);
  assert.throws(()=>C.act(g,'p0',{phaseId:g.phaseId,target:'p1'}));g.choices={p0:'p4',p1:'p5'};step(g);assert.ok(g.players.every(p=>p.alive));
  night(g);g.choices={p0:'p4'};step(g);assert.ok(g.players.every(p=>p.alive));
  night(g);g.choices={p0:'p4',p1:'p4'};step(g);assert.equal(g.players[4].alive,false);
});
test('private views expose no other role, choices, shields, or investigation reports',()=>{
  const g=game(['mafia','mafia','police','doctor','soldier','citizen','citizen']);night(g);g.choices={p0:'p4',p2:'p0',p3:'p5'};
  const citizen=C.view(g,'p5'), mafia=C.view(g,'p1');assert.equal(citizen.selected,null);assert.equal(citizen.submitted,false);assert.deepEqual(citizen.teammates,[]);
  assert.ok(citizen.players.every(p=>p.role===undefined&&p.reports===undefined&&p.shield===undefined));assert.equal(citizen.choices,undefined);
  assert.equal(mafia.teammates.find(p=>p.id==='p0').choice,'p4');assert.equal(mafia.teammates.length,2);
  g.players[1].alive=false;assert.ok(C.view(g,'p1').teammates.every(p=>p.choice===undefined));
});
test('phase-limited channels and action authorization, victory and disconnect cleanup',()=>{
  const g=game(['mafia','police','doctor','citizen','citizen']);night(g);
  assert.deepEqual(C.channels(g,'p0'),['mafia']);assert.deepEqual(C.channels(g,'p1'),[]);
  assert.throws(()=>C.act(g,'p3',{phaseId:g.phaseId,target:null}));C.abandon(g,'p4');assert.deepEqual(C.channels(g,'p4'),['ghost']);assert.throws(()=>C.act(g,'p4',{phaseId:g.phaseId,target:null}));
  g.choices={p0:'p3',p1:'p3'};C.abandon(g,'p3');assert.deepEqual(g.choices,{p0:null,p1:null});
  C.abandon(g,'p2');assert.equal(g.winner,'mafia');assert.ok(C.view(g,'p1').players.every(p=>p.role));assert.deepEqual(C.channels(g,'p4'),['all']);
});
test('hard deadlines cannot advance early; no-action games terminate in 20 days',()=>{
  const g=game(['mafia','police','doctor','citizen','citizen']);assert.equal(C.advance(g,1),false);
  for(let i=0;i<150&&!g.winner;i++) step(g);assert.equal(g.winner,'draw');assert.equal(g.day,20);
});

test('untimed days never expire; reveal, results and nights still use deadlines across days',()=>{
 const g=C.create(players(5),{dayUntimed:true},0);g.players.forEach((p,i)=>p.role=i===4?'mafia':'citizen');
 assert.equal(g.deadline,10000);C.advance(g,10000);assert.equal(g.phase,'discussion');assert.equal(g.deadline,null);
 assert.equal(C.advance(g,10**12),false);assert.equal(g.phase,'discussion');
 g.deadline=20000;C.advance(g,20000);assert.equal(g.phase,'vote');assert.equal(g.deadline,null);
 C.act(g,'p0',{phaseId:g.phaseId,target:null});assert.equal(C.advance(g,10**12),false);assert.equal(g.choices.p0,null);
 g.deadline=30000;C.advance(g,30000);assert.equal(g.phase,'verdict');assert.equal(g.deadline,36500);
 C.advance(g,36500);assert.equal(g.phase,'night');assert.equal(g.deadline,66500);
 C.advance(g,66500);assert.equal(g.phase,'dawn');assert.equal(g.deadline,73000);
 C.advance(g,73000);assert.equal(g.day,2);assert.equal(g.phase,'discussion');assert.equal(g.deadline,null);
 assert.equal(C.view(g,'p0').deadline,null);assert.equal(C.advance(g,10**12),false);
});
