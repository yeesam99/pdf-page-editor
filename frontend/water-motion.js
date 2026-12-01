(function(root){
'use strict';
const dirs=[[0,-1],[1,0],[0,1],[-1,0]],radius=.27,STEP=1/60;
function free(r,x,y,p){const tx=Math.round(x),ty=Math.round(y);return tx>=0&&ty>=0&&tx<15&&ty<13&&!r.map[ty*15+tx]&&!r.bombs.some(b=>b.x===tx&&b.y===ty&&!p.passBombs?.includes(b.id));}
function step(r,p,dir,dt){if(!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.out||p.trapped)return;let distance=Math.min(.1,Math.max(0,dt))*1000/Math.max(100,220-(p.speed||0)*25);while(distance>1e-8){if(p.targetX==null){p.x=Math.round(p.x);p.y=Math.round(p.y);p.passBombs=(p.passBombs||[]).filter(id=>r.bombs.some(b=>b.id===id&&b.x===p.x&&b.y===p.y));if(!dirs[dir])break;const [dx,dy]=dirs[dir],x=p.x+dx,y=p.y+dy;if(!free(r,x,y,p))break;p.targetX=x;p.targetY=y;}const remaining=Math.abs(p.targetX-p.x)+Math.abs(p.targetY-p.y);if(remaining<1e-8){p.x=p.targetX;p.y=p.targetY;p.targetX=p.targetY=null;continue;}const d=Math.min(distance,remaining);p.x+=Math.sign(p.targetX-p.x)*d;p.y+=Math.sign(p.targetY-p.y)*d;distance-=d;if(d>=remaining-1e-8){p.x=p.targetX;p.y=p.targetY;p.targetX=p.targetY=null;}}}
function replay(r,authoritative,pending){const p={...authoritative,passBombs:[...(authoritative.passBombs||[])]};for(const command of pending)if(command.seq>(authoritative.ack||0))step(r,p,command.dir,STEP);return p;}
function consume(r,p,dt){p.moveBudget=Math.min(.1,(p.moveBudget||0)+dt);while(p.inputs?.length&&p.moveBudget+1e-9>=STEP){const command=p.inputs.shift();step(r,p,command.dir,STEP);p.dir=command.dir;p.ack=command.seq;p.moveBudget-=STEP;}}
const api={step,free,radius,STEP,replay,consume};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.WaterMotion=api;
})(typeof globalThis!=='undefined'?globalThis:this);
