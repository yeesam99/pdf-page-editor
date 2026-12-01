(function(root){
'use strict';
const dirs=[[0,-1],[1,0],[0,1],[-1,0]],radius=.27;
function free(r,x,y,p){for(let ty=Math.floor(y-radius+.5);ty<=Math.floor(y+radius+.5);ty++)for(let tx=Math.floor(x-radius+.5);tx<=Math.floor(x+radius+.5);tx++){if(tx<0||ty<0||tx>=15||ty>=13||r.map[ty*15+tx])return false;for(const b of r.bombs)if(b.x===tx&&b.y===ty&&!p.passBombs?.includes(b.id))return false;}return true;}
function step(r,p,dir,dt){if(!Number.isFinite(p.x)||!Number.isFinite(p.y))return;p.passBombs=(p.passBombs||[]).filter(id=>r.bombs.some(b=>b.id===id&&Math.abs(b.x-p.x)<.5+radius&&Math.abs(b.y-p.y)<.5+radius));if(dir<0||dir>3||p.out||p.trapped)return;let distance=Math.min(.1,Math.max(0,dt))*(1000/Math.max(100,220-(p.speed||0)*25));const [dx,dy]=dirs[dir];while(distance>1e-7){const d=Math.min(.04,distance);distance-=d;const x=p.x+dx*d,y=p.y+dy*d;if(free(r,x,y,p)){p.x=x;p.y=y;continue;}
// Slide toward the adjacent lane center only when the desired lane is open.
const axis=dx?'y':'x',center=Math.round(p[axis]),delta=center-p[axis];if(Math.abs(delta)>.001&&Math.abs(delta)<=.48){const probeX=dx?p.x+dx*.32:center,probeY=dy?p.y+dy*.32:center;if(free(r,probeX,probeY,p)){const nx=dx?p.x:p.x+Math.sign(delta)*Math.min(d,Math.abs(delta)),ny=dy?p.y:p.y+Math.sign(delta)*Math.min(d,Math.abs(delta));if(free(r,nx,ny,p)){p.x=nx;p.y=ny;}}}}
}
const api={step,free,radius};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.WaterMotion=api;
})(typeof globalThis!=='undefined'?globalThis:this);
