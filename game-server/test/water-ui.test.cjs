'use strict';
const test=require('node:test'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
test('renderer handles preview, lobby, play, countdown and result',()=>{
 const context=new Proxy({measureText:s=>({width:s.length*8}),createRadialGradient:()=>({addColorStop(){}})}, {get:(o,k)=>o[k]||(()=>{})});
 const nodes=new Map();const node=()=>({value:'',style:{},getContext:()=>context,replaceChildren(){},append(){},setPointerCapture(){}});
 const sandbox={document:{getElementById:id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id);},createElement:node,querySelectorAll:()=>[],addEventListener(){}},WaterMotion:require('../../frontend/water-motion.js'),window:{},sessionStorage:{getItem:()=>null,removeItem(){}},requestAnimationFrame(){},setInterval(){},addEventListener(){},Date,console};
 vm.createContext(sandbox);vm.runInContext(fs.readFileSync(path.join(__dirname,'../../frontend/water-game.js'),'utf8'),sandbox);vm.runInContext(`draw();state={map:Array(195).fill(0),items:{16:{available:0,kind:0},17:{available:0,kind:1},18:{available:0,kind:2}},bombs:[{x:2,y:3}],waves:[{cells:[[3,3],[4,3]]}],players:[{id:'a',name:'테스트',x:1,y:1,trapped:Date.now()+3000}],you:'a',ends:Date.now()+180000,begins:Date.now()+3000,winner:'테스트'};for(const phase of ['lobby','countdown','play','done']){state.phase=phase;draw();}state.motionVersion=3;state.phase='play';state.players[0].trapped=0;reconcile(state);ws={readyState:1};dir=1;lastFrame=Date.now()-16;draw();`,sandbox);
});
