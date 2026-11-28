/* AEROMIND V5 / offline interactive cartographic fallback when WebGL is blocked.
   It is a schematic visualization, not satellite imagery or live flight data. */
(function(){'use strict';
const landmasses=[
 [[-168,65],[-139,69],[-125,58],[-130,51],[-124,42],[-116,32],[-110,28],[-97,15],[-85,13],[-81,25],[-76,34],[-66,45],[-59,51],[-82,60],[-105,69],[-140,73]],
 [[-81,12],[-74,7],[-64,10],[-51,4],[-35,-5],[-40,-20],[-49,-28],[-55,-39],[-69,-56],[-77,-42],[-81,-20]],
 [[-20,35],[-8,37],[10,37],[28,31],[41,10],[50,-11],[38,-27],[19,-35],[11,-31],[3,-15],[-14,4]],
 [[-12,36],[-7,48],[-18,56],[-7,63],[16,71],[38,70],[56,62],[78,60],[101,66],[130,58],[151,55],[167,60],[178,50],[163,42],[141,38],[125,22],[108,13],[102,0],[115,-8],[107,-8],[104,-1],[100,10],[84,19],[73,8],[67,23],[55,26],[47,41],[28,42],[15,48],[1,45],[-9,41]],
 [[112,-12],[126,-12],[139,-14],[152,-24],[151,-39],[139,-44],[115,-35]],
 [[48,-13],[51,-15],[49,-26],[45,-24]],
 [[130,31],[136,34],[142,43],[146,41],[141,34]],
 [[-11,50],[-5,51],[-5,58],[-9,60],[-11,55]],
 [[167,-35],[176,-40],[178,-45],[173,-47],[168,-43]]
];
class AeroGlobeFallback{
 constructor(canvas){this.canvas=canvas;this.ctx=canvas.getContext('2d');this.net=null;this.data=null;this.method='astar';this.step=0;
  this.finalOnly=false;this.zoom=1;this.panX=0;this.panY=0;this.drag=null;this.lastStep=-1;this.lastRouteKey='';this.phase=0;this.lastDraw=0;
  canvas.addEventListener('wheel',e=>{e.preventDefault();this.zoom=Math.max(.75,Math.min(12.0,this.zoom*(e.deltaY<0?1.12:.90)));this.draw();},{passive:false});
  canvas.addEventListener('pointerdown',e=>{this.drag=[e.clientX,e.clientY,this.panX,this.panY];canvas.setPointerCapture(e.pointerId)});
  canvas.addEventListener('pointermove',e=>{if(!this.drag)return;this.panX=this.drag[2]+e.clientX-this.drag[0];this.panY=this.drag[3]+e.clientY-this.drag[1];this.draw()});
  for(const name of ['pointerup','pointercancel'])canvas.addEventListener(name,()=>this.drag=null);
  this.draw();
  const loop=t=>{requestAnimationFrame(loop);if(document.hidden||!this.canvas.isConnected||this.canvas.style.display==='none'||t-this.lastDraw<65)return;
   this.lastDraw=t;this.phase+=.035;this.draw();};requestAnimationFrame(loop);
 }
 setMode(){}
 setFinalOnly(on){this.finalOnly=!!on;this.draw();}
 focusRoute(){
  const r=this.data?.results?.[this.method],map=Object.fromEntries((this.net?.airports||[]).map(a=>[a.code,a]));
  const pts=(r?.path||[]).map(c=>map[c]).filter(Boolean);if(!pts.length){this.zoom=1;this.panX=0;this.panY=0;return;}
  const lons=pts.map(a=>a.lon),lats=pts.map(a=>a.lat);
  const midLon=(Math.min(...lons)+Math.max(...lons))/2,midLat=(Math.min(...lats)+Math.max(...lats))/2;
  const spanLon=Math.max(...lons)-Math.min(...lons),spanLat=Math.max(...lats)-Math.min(...lats);
  this.zoom=Math.max(1,Math.min(9,Math.min(210/Math.max(12,spanLon),78/Math.max(8,spanLat))));
  const w=this.canvas.clientWidth||900,h=this.canvas.clientHeight||600;
  this.panX=-(midLon/360)*w*this.zoom;
  this.panY=(midLat/180)*h*this.zoom;
 }
 resetCamera(){this.focusRoute();this.draw()}
 setNetwork(n){this.net=n;this.draw()}
 setRoute(d,m,s){const previous=this.data?.results?.[this.method]?.path?.join('|');this.data=d;this.method=m;this.step=s;
  const next=d?.results?.[m]?.path?.join('|');if(next!==previous)this.focusRoute();this.draw()}
 updateStep(s){if(Math.floor(s)===Math.floor(this.step))return;this.step=s;this.draw()}
 resize(){this.draw()}
 draw(){const c=this.canvas,x=this.ctx,w=c.clientWidth||900,h=c.clientHeight||600;
  const dpr=Math.min(devicePixelRatio||1,1.5),W=Math.round(w*dpr),H=Math.round(h*dpr);
  if(c.width!==W||c.height!==H){c.width=W;c.height=H;}
  x.setTransform(dpr,0,0,dpr,0,0);x.clearRect(0,0,w,h);
  const sea=x.createLinearGradient(0,0,w,h);sea.addColorStop(0,'#192a26');sea.addColorStop(1,'#304c3e');x.fillStyle=sea;x.fillRect(0,0,w,h);
  const pos=a=>{const lon=a.lon??a[0],lat=a.lat??a[1];return [((lon+180)/360*w-w/2)*this.zoom+w/2+this.panX,((90-lat)/180*h-h/2)*this.zoom+h/2+this.panY]};
  const path=pts=>{x.beginPath();pts.forEach((a,i)=>{const v=pos(a);if(i)x.lineTo(...v);else x.moveTo(...v)});};
  x.lineWidth=1;
  for(let lat=-60;lat<=75;lat+=15){const v=pos([0,lat]);x.strokeStyle='#a7b7aa12';x.beginPath();x.moveTo(0,v[1]);x.lineTo(w,v[1]);x.stroke()}
  for(let lon=-180;lon<=180;lon+=30){const v=pos([lon,0]);x.strokeStyle='#a7b7aa12';x.beginPath();x.moveTo(v[0],0);x.lineTo(v[0],h);x.stroke()}
  for(const shape of landmasses){path(shape);x.closePath();x.fillStyle='#63705a';x.fill();x.strokeStyle='#95a28c';x.lineWidth=.65;x.stroke();}
  if(!this.net)return;
  const airports=Object.fromEntries(this.net.airports.map(a=>[a.code,a]));
  const arc=(start,end,color,width,alpha=1)=>{
   const a=pos(start),b=pos(end);x.strokeStyle=color;x.lineWidth=width;x.globalAlpha=alpha;
   x.beginPath();x.moveTo(...a);const bend=Math.min(33,Math.hypot(a[0]-b[0],a[1]-b[1])*.10);
   x.quadraticCurveTo((a[0]+b[0])/2,(a[1]+b[1])/2-bend,...b);x.stroke();x.globalAlpha=1;
  };
  for(const edge of (this.finalOnly?[]:this.net.corridors)){const a=airports[edge.a],b=airports[edge.b];if(!a||!b)continue;arc(a,b,edge.blocked?'#e58a68':'#b6c99b',edge.blocked?1.3:.65,edge.blocked?.22:.12)}
  const r=this.data?.results?.[this.method];if(r){
   const state=window.AeroReplay.search(r,this.finalOnly?r.trace.length:Math.floor(this.step));
   const routeLine=(codes,outer='#112720',inner='#e0ff66',width=11)=>{
    for(let j=0;j<codes.length-1;j++){
     const aa=airports[codes[j]],bb=airports[codes[j+1]];
     if(aa&&bb){arc(aa,bb,outer,width+8,.96);arc(aa,bb,inner,width,.97);}
    }
   };
   // Search-space discoveries and decisions: actual recorded Python graph edges.
   for(const ev of (this.finalOnly?[]:state.discovered.slice(-35))){const aa=airports[ev.from],bb=airports[ev.node];
    if(aa&&bb)arc(aa,bb,'#c58dff',3.2,.70);
   }
   for(const ev of (this.finalOnly?[]:state.rejected.slice(-8))){const aa=airports[ev.from],bb=airports[ev.node];
    if(aa&&bb)arc(aa,bb,'#ff5358',4.6,.9);
   }
   for(const ev of (this.finalOnly?[]:state.explored)){const a=airports[ev.node];if(!a)continue;
    const p=pos(a);x.fillStyle='#ffce6a';x.beginPath();x.arc(...p,4.8,0,Math.PI*2);x.fill();
   }
   for(const p of (this.finalOnly?[]:state.completedLegs))routeLine(p,'#172920','#a3db6a',8);
   if(!state.complete){
    if(state.activePath.length>1)routeLine(state.activePath,'#112923','#d8ff65',13);
    if(state.current&&airports[state.current]){
     const p=pos(airports[state.current]),size=11+2.5*Math.sin(this.phase*3);
     x.shadowColor='#e1ff78';x.shadowBlur=27;
     x.fillStyle='#f3ff9d';x.beginPath();x.arc(...p,size,0,Math.PI*2);x.fill();x.shadowBlur=0;
     x.strokeStyle='#162a22';x.lineWidth=3;x.stroke();
    }
   }else{
    routeLine(r.path,'#132920','#fff5be',17);routeLine(r.path,'#fff5be','#ff7449',10);
   }
   const points=state.complete?[...new Set(r.path||[])]:[...new Set([this.data.start,this.data.goal,r.waypoints?.[0],r.waypoints?.at(-1)].filter(Boolean))];
   points.forEach((code,idx)=>{const a=airports[code];if(!a)return;const p=pos(a);
    x.strokeStyle='#1d2b24';x.lineWidth=2;x.fillStyle=idx===0?'#d4f17e':idx===points.length-1?'#ee895b':'#ffdd8a';
    x.beginPath();x.arc(...p,6,0,7);x.fill();x.stroke();
    x.fillStyle='#f7fae8';x.font='bold 11px Consolas';x.fillText(code,p[0]+8,p[1]-8);
   });
   if(state.complete&&r.path.length>1){const i=Math.floor(this.phase)%(r.path.length-1),t=this.phase%1,a=airports[r.path[i]],b=airports[r.path[i+1]];
    if(a&&b){const p=pos(a),q=pos(b),xx=p[0]+(q[0]-p[0])*t,yy=p[1]+(q[1]-p[1])*t-Math.min(33,Math.hypot(q[0]-p[0],q[1]-p[1])*.10)*2*(1-t)*t;
     x.fillStyle='#ffeaa5';x.shadowColor='#ff8649';x.shadowBlur=21;x.beginPath();x.arc(xx,yy,7,0,7);x.fill();x.shadowBlur=0;
    }
   }
  }
  x.fillStyle='#e5eedf';for(const airport of (this.finalOnly?[]:this.net.airports)){const p=pos(airport);x.beginPath();x.arc(...p,airport.kind==='hub'?2.5:1.5,0,Math.PI*2);x.fill()}
  x.fillStyle='#edeee4cc';x.font='10px Consolas';x.fillText(`WORLD CORRIDOR NETWORK  /  ${this.net.airports.length} AIRPORTS  /  ${this.net.corridors.length} LINKS`,20,h-20);
 }
}
window.AeroGlobeFallback=AeroGlobeFallback;
})();
