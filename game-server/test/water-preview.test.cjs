'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../../frontend/water-game.js'),'utf8');
const sandbox={};vm.createContext(sandbox);vm.runInContext(source.slice(source.indexOf('function blastPreview('),source.indexOf('function drawOwnPreview(')),sandbox);
const preview=(...args)=>JSON.parse(JSON.stringify(sandbox.blastPreview(...args)));
test('preview matches server blast with walls and crates',()=>{const core=require('../water-core.cjs');const map=Array(195).fill(0);map[5*15+7]=1;map[7*15+5]=2;const b={x:5,y:5,power:4};const expected=preview(map,b,[b]);const r={map:[...map],bombs:[b],items:{},waves:[]};core.explode(r,b,0);assert.deepEqual(expected,r.waves[0].cells);});
test('preview refreshes after crate removal and uses placed bomb power',()=>{const map=Array(195).fill(0),b={x:5,y:5,power:3};map[5*15+6]=2;assert(!preview(map,b,[b]).some(([x,y])=>x===7&&y===5));map[5*15+6]=0;assert(preview(map,b,[b]).some(([x,y])=>x===8&&y===5));assert(!preview(map,b,[b]).some(([x,y])=>x===9&&y===5));});
test('direct preview stops at other bombs and map boundaries',()=>{const map=Array(195).fill(0),b={x:0,y:0,power:7},other={x:2,y:0,power:7};const cells=preview(map,b,[b,other]);assert(cells.some(([x,y])=>x===2&&y===0));assert(!cells.some(([x,y])=>x===3&&y===0));assert(cells.every(([x,y])=>x>=0&&y>=0&&x<15&&y<13));});
