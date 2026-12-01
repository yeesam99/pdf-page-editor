'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),m=require('../../frontend/water-motion.js'),core=require('../water-core.cjs');
const room=()=>({map:Array(195).fill(0),bombs:[],waves:[],items:{},players:[],serial:0,phase:'play'});
test('continuous movement is independent of frame rate',()=>{const r=room(),a={x:3,y:3,speed:0},b={...a};for(let i=0;i<60;i++)m.step(r,a,1,1/60);for(let i=0;i<120;i++)m.step(r,b,1,1/120);assert(Math.abs(a.x-b.x)<1e-8);assert(a.x>7&&a.x<8);});
test('wall and crate collision prevent tunneling',()=>{for(const v of [1,2]){const r=room(),p={x:3,y:3,speed:4};r.map[3*15+4]=v;for(let i=0;i<30;i++)m.step(r,p,1,.1);assert(p.x<=3.23);assert(m.free(r,p.x,p.y,p));}});
test('placed balloon allows exit but blocks reentry',()=>{const r=room(),p={id:'a',x:3.1,y:3,speed:0,capacity:1,power:2};r.players=[p];core.bomb(r,p,0);assert.equal(r.bombs[0].x,3);assert(p.passBombs.includes(r.bombs[0].id));for(let i=0;i<15;i++)m.step(r,p,1,1/60);assert(p.x>4);for(let i=0;i<30;i++)m.step(r,p,3,1/60);assert(p.x>=3.77);});
test('turn assist centers player into an open corridor',()=>{const r=room(),p={x:3.35,y:3,speed:0};r.map[4*15+4]=1;for(let i=0;i<30;i++)m.step(r,p,2,1/60);assert(p.x<=3.23);assert(p.y>4);});
test('release stops immediately and trapped players cannot move',()=>{const r=room(),p={x:3,y:3};m.step(r,p,-1,.1);assert.equal(p.x,3);p.trapped=100;m.step(r,p,1,.1);assert.equal(p.x,3);});
test('fractional positions collect items and collide with waves',()=>{const r=room(),p={id:'a',name:'A',x:3.12,y:3.08,power:2,speed:0,capacity:1,dir:-1},q={id:'b',x:9,y:9,dir:-1};r.players=[p,q];r.items[48]={kind:1,available:0};r.waves=[{cells:[[3,3]],until:1000}];core.tick(r,100);assert.equal(p.power,3);assert(p.trapped);});
