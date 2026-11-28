/* AeroMind Airfield Renderer V3 — entirely local WebGL1. Real triangle geometry:
   taxiways, two runways, terminal glazing, jetbridges, 3D aircraft with wings,
   fuselage, vertical tail, engines and live path overlays. Shader uses basic
   lambert-like per-face coloring; geometry is batched into three GPU buffers.
*/
(function(){'use strict';
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),lerp=(a,b,t)=>a+(b-a)*t;
const PAL={grass:[.24,.32,.25],grass2:[.29,.36,.28],apron:[.36,.39,.37],apron2:[.40,.43,.41],
 road:[.24,.27,.25],runway:[.12,.14,.135],edge:[.71,.71,.64],white:[.92,.94,.87],
 yellow:[.95,.72,.26],lime:[.78,.98,.37],orange:[1,.39,.24],glass:[.39,.64,.62],
 terminal:[.68,.70,.64],concrete:[.51,.53,.49],shadow:[.10,.14,.12],red:[.93,.30,.22],sky:[.76,.86,.80],
 light:[.92,.85,.66],dark:[.22,.27,.25],roof:[.78,.80,.72]};
const VERT=`attribute vec3 p;attribute vec3 rgb;uniform vec2 rot;uniform float dist;uniform vec2 target;uniform float aspect;uniform float pointSize;varying vec3 vcol;void main(){vec3 pp=p-vec3(target.x,0.,target.y);float cy=cos(rot.x),sy=sin(rot.x),cp=cos(rot.y),sp=sin(rot.y);pp=vec3(cy*pp.x+sy*pp.z,pp.y,-sy*pp.x+cy*pp.z);pp=vec3(pp.x,cp*pp.y-sp*pp.z,sp*pp.y+cp*pp.z);float z=dist-pp.z;gl_Position=vec4(pp.x*2.08/aspect,pp.y*2.08,z*.72-1.9,z);gl_PointSize=pointSize;vcol=rgb;}`;
const FRAG=`precision mediump float;varying vec3 vcol;uniform float alpha;uniform float isPoint;void main(){if(isPoint>.5){vec2 u=gl_PointCoord-.5;if(dot(u,u)>.23)discard;}gl_FragColor=vec4(vcol,alpha);}`;
function newBuilder(){return {pos:[],col:[],lines:[],lcol:[]};}
function face(b,points,col){for(let i=1;i<points.length-1;i++){b.pos.push(...points[0],...points[i],...points[i+1]);b.col.push(...col,...col,...col);}}
function darken(c,f=.76){return c.map(v=>v*f)}
function lighten(c,f=1.15){return c.map(v=>Math.min(1,v*f))}
function box(b,x,y,z,w,h,d,col){let a=x-w/2,c=x+w/2,l=z-d/2,r=z+d/2,t=y+h;
 face(b,[[a,t,l],[c,t,l],[c,t,r],[a,t,r]],lighten(col,1.04));
 face(b,[[a,y,l],[c,y,l],[c,t,l],[a,t,l]],darken(col,.78));
 face(b,[[c,y,r],[a,y,r],[a,t,r],[c,t,r]],darken(col,.68));
 face(b,[[a,y,r],[a,y,l],[a,t,l],[a,t,r]],darken(col,.82));
 face(b,[[c,y,l],[c,y,r],[c,t,r],[c,t,l]],darken(col,.71));}
function quad(b,x0,z0,x1,z1,y,col){face(b,[[x0,y,z0],[x1,y,z0],[x1,y,z1],[x0,y,z1]],col);}
function line(b,a,c,col){b.lines.push(...a,...c);b.lcol.push(...col,...col)}
function cylinder(b,x0,x1,y,z,rad0,rad1,color,parts=8){for(let i=0;i<parts;i++){let a=i*2*Math.PI/parts,n=(i+1)*2*Math.PI/parts;
 const l=[x0,y+Math.sin(a)*rad0,z+Math.cos(a)*rad0],r=[x0,y+Math.sin(n)*rad0,z+Math.cos(n)*rad0];
 const q=[x1,y+Math.sin(a)*rad1,z+Math.cos(a)*rad1],s=[x1,y+Math.sin(n)*rad1,z+Math.cos(n)*rad1];
 face(b,[l,r,s,q],color.map(v=>v*(.74+.24*(1+Math.sin(a))/2)));}}
function airplane(b,px,py,pz,heading,scale,livery,active){
 const whites=[PAL.white,[.91,.94,.91],[.95,.91,.83],[.88,.91,.96],[.99,.92,.82]];
 const colors=[PAL.orange,PAL.lime,[.39,.76,.76],[.94,.72,.31],[.78,.57,.79],[.88,.41,.37]];
 const paint=colors[livery%colors.length],body=whites[livery%whites.length];
 const co=Math.cos(heading),si=Math.sin(heading);
 const tr=(x,y,z)=>[px+(x*co-z*si)*scale,py+y*scale,pz+(x*si+z*co)*scale];
 const fc=(points,color)=>face(b,points.map(p=>tr(...p)),color);
 // Ground shadow and displaced wings. Body points nose toward +X.
 fc([[-.118,-.031,-.016],[.121,-.031,-.016],[.121,-.031,.016],[-.118,-.031,.016]],PAL.shadow);
 function cyl(x0,x1,y,z,r0,r1,col,segments=10){for(let i=0;i<segments;i++){
   const a=i*2*Math.PI/segments,c=(i+1)*2*Math.PI/segments;
   const p0=[x0,y+Math.sin(a)*r0,z+Math.cos(a)*r0],p1=[x0,y+Math.sin(c)*r0,z+Math.cos(c)*r0];
   const p2=[x1,y+Math.sin(c)*r1,z+Math.cos(c)*r1],p3=[x1,y+Math.sin(a)*r1,z+Math.cos(a)*r1];
   fc([p0,p1,p2,p3],col.map(v=>v*(.71+.28*Math.max(0,Math.sin(a)))));
 }}
 cyl(-.136,.105,.026,0,.022,.020,body,12);cyl(.105,.149,.026,0,.02,.001,body,10);
 // swept wing upper & lower, aileron accent, tailplane
 fc([[.025,.041,-.022],[-.037,.038,-.158],[-.080,.031,-.158],[-.086,.028,-.024]],body);
 fc([[.025,.041,.022],[-.037,.038,.158],[-.080,.031,.158],[-.086,.028,.024]],body);
 fc([[-.04,.039,-.143],[-.075,.034,-.142],[-.08,.034,-.127],[-.03,.039,-.127]],paint);
 fc([[-.04,.039,.143],[-.075,.034,.142],[-.08,.034,.127],[-.03,.039,.127]],paint);
 fc([[-.10,.038,-.012],[-.135,.039,-.068],[-.145,.038,-.068],[-.132,.038,-.011]],body);
 fc([[-.10,.038,.012],[-.135,.039,.068],[-.145,.038,.068],[-.132,.038,.011]],body);
 // vertical stabilizer with colored livery
 fc([[-.136,.035,-.006],[-.135,.097,-.004],[-.087,.041,-.004]],paint);
 fc([[-.136,.035,.006],[-.135,.097,.004],[-.087,.041,.004]],paint);
 // engines below the wings and landing gear
 cyl(-.015,.04,.008,-.082,.015,.014,darken(body,.63),7);
 cyl(-.015,.04,.008,.082,.015,.014,darken(body,.63),7);
 fc([[.119,.048,-.011],[.14,.045,-.013],[.134,.057,-.003],[.121,.056,-.004]],PAL.glass);
 fc([[.119,.048,.011],[.14,.045,.013],[.134,.057,.003],[.121,.056,.004]],PAL.glass);
 for(let i=0;i<9;i++){const x=-.084+i*.019;fc([[x,.036,-.023],[x+.008,.036,-.023],[x+.008,.042,-.022],[x,.042,-.022]],PAL.dark);}
 // tiny status lamp
 if(active)fc([[-.038,.05,-.149],[-.029,.051,-.149],[-.029,.051,-.141]],PAL.red);
}
function makeAirportStatic(graph){const b=newBuilder();const {nodes,edges,gates}=graph;
 // high-detail terrain and service strips
 quad(b,-2.28,-1.77,2.28,1.78,-.120,PAL.grass);
 for(let i=0;i<90;i++){const x=-2.20+(i*0.137)%4.4,z=-1.62+(i*0.253)%3.1;
  quad(b,x,z,x+.10,z+.045,-.119,i%3===0?PAL.grass2:[.255,.34,.267]);}
 // wide apron and two physically separated runways
 quad(b,-1.92,.23,1.92,1.58,-.116,PAL.apron);
 quad(b,-1.90,-1.11,1.90,-.18,-.113,PAL.grass2);
 quad(b,-1.9,-1.31,1.90,-1.10,-.116,PAL.concrete);
 for(const r of graph.runways){const z=r.z;
    box(b,0,-.117,z,3.98,.015,.235,PAL.runway);
    for(let x=-1.73;x<1.79;x+=.227)box(b,x,-.094,z,.12,.002,.011,PAL.white);
    for(let dz of [-.107,.107])box(b,0,-.094,z+dz,3.86,.001,.006,PAL.edge);
    for(let k=0;k<6;k++){
      box(b,-1.73+k*.055,-.091,z-.057,.034,.002,.009,PAL.white);
      box(b,-1.73+k*.055,-.091,z+.057,.034,.002,.009,PAL.white);
    }
    for(let i=0;i<20;i++){
     const x=-1.89+i*.201;box(b,x,-.087,z-.145,.008,.004,.011,i%2===0?PAL.white:PAL.orange);
     box(b,x,-.087,z+.145,.008,.004,.011,i%2===0?PAL.white:PAL.orange);
    }
 }
 // taxiways from the actual ground graph. Separate shaded roadbed and safety edges.
 for(let row of ['T','M','A']){const z=nodes[row+'0'].z;
  box(b,0,-.107,z,3.57,.009,.09,row==='A'?PAL.apron2:PAL.road);
  for(let i=0;i<39;i+=2){const x=nodes[row+i].x;box(b,x,-.089,z,.048,.002,.005,PAL.yellow);}
 }
 for(let j of [3,10,17,24,31,38]){
  let x=nodes['M'+j].x;
  box(b,x,-.11,.235,.076,.01,.55,PAL.road);
  box(b,x,-.094,.235,.007,.002,.52,PAL.yellow);
  box(b,x,-.109,-.43,.085,.008,.84,PAL.road);
  box(b,x,-.092,-.43,.007,.002,.83,PAL.yellow);
 }
 // passenger terminal and parking stands / white lead-in lines
 box(b,-.03,-.112,1.55,3.71,.18,.32,PAL.terminal);
 box(b,-.03,.067,1.55,3.78,.065,.36,PAL.roof);
 box(b,-.03,.127,1.55,3.65,.012,.31,darken(PAL.roof,.89));
 for(let i=0;i<35;i++){
  const x=-1.73+i*.101;
  box(b,x,-.075,1.356,.053,.13,.014,PAL.glass);
  box(b,x,.061,1.36,.073,.016,.025,PAL.concrete);
 }
 // connected vertical jet bridges at each gate; more intricate ramp apron
 for(let i=0;i<20;i++){
  const g={x:-1.68+i*.175,z:1.205},active=i<gates.length;
  // Unavailable stands darkened to show capacity pressure.
  quad(b,g.x-.079,.83,g.x+.079,1.34,-.101,active?PAL.apron2:darken(PAL.apron,.68));
  line(b,[g.x,-.079,.82],[g.x,-.079,1.26],active?PAL.yellow:PAL.muted||PAL.edge);
  for(let a of [-1,1]){
   line(b,[g.x+a*.063,-.078,1.06],[g.x+a*.045,-.078,1.24],PAL.edge);
  }
  box(b,g.x+.032,.060,1.354,.036,.032,.14,active?PAL.white:PAL.concrete);
  box(b,g.x+.05,.035,1.292,.041,.049,.055,active?PAL.roof:PAL.concrete);
  box(b,g.x+.062,.034,1.25,.065,.019,.022,PAL.glass);
  if(active){box(b,g.x,-.08,1.207,.028,.003,.034,PAL.yellow);}
 }
 // large air traffic tower, multiple hangars, jet fuel tanks and apron equipment
 box(b,1.70,-.104,1.55,.10,.38,.10,PAL.concrete);
 box(b,1.70,.274,1.55,.22,.098,.23,PAL.glass);
 box(b,1.70,.37,1.55,.26,.019,.26,PAL.roof);
 for(let i=0;i<3;i++){
  box(b,-1.78+i*.54,-.105,-1.52,.46,.22,.38,[.61,.66,.59]);
  box(b,-1.78+i*.54,.113,-1.52,.49,.045,.40,PAL.roof);
 }
 for(let i=0;i<6;i++){
  const x=1.15+i*.125;box(b,x,-.105,-1.55,.070,.081,.070,PAL.concrete);box(b,x,-.02,-1.55,.07,.011,.07,PAL.roof);
 }
 // Service vehicles, boarding buses and ground support
 for(let i=0;i<13;i++){
  const x=-1.6+i*.25,z=1.325-((i%3)*.045);
  box(b,x,-.102,z,.061,.030,.028,i%2?PAL.yellow:PAL.white);
  box(b,x+.026,-.078,z,.022,.015,.022,PAL.glass);
 }
 // airport perimeter edge and road
 box(b,0,-.11,1.742,4.55,.018,.064,PAL.road);
 for(let i=0;i<38;i++){let x=-2.22+i*.12;box(b,x,-.082,1.742,.056,.002,.009,PAL.edge);}
 return b;
}
// Solid ground-level taxi ribbon: triangles instead of GL_LINES (which is often capped at 1px).
function taxiRibbon(b,graph,path){
 const pts=path.map(id=>graph.nodes[id]).filter(Boolean);
 for(let i=0;i<pts.length-1;i++){
  const a=pts[i],c=pts[i+1],dx=c.x-a.x,dz=c.z-a.z,mag=Math.hypot(dx,dz)||1;
  const nx=-dz/mag,nz=dx/mag;
  for(const [width,y,color] of [[.055,.002,[.05,.20,.16]],[.038,.007,[.99,.89,.55]],[.021,.011,[.86,1,.49]]]){
   const sx=nx*width,sz=nz*width;
   face(b,[[a.x+sx,y,a.z+sz],[c.x+sx,y,c.z+sz],[c.x-sx,y,c.z-sz],[a.x-sx,y,a.z-sz]],color);
  }
 }
}
function planningRibbon(b,graph,path,rejected=false){
 const pts=path.map(id=>graph.nodes[id]).filter(Boolean);
 for(let i=0;i<pts.length-1;i++){
  const a=pts[i],c=pts[i+1],dx=c.x-a.x,dz=c.z-a.z,mag=Math.hypot(dx,dz)||1;
  const nx=-dz/mag,nz=dx/mag;
  for(const [width,y,color] of [[.082,.025,[.07,.15,.12]],[.057,.031,rejected?[1,.45,.39]:[.99,.96,.76]],[.035,.036,rejected?[1,.21,.17]:[.81,1,.33]]]){
   const sx=nx*width,sz=nz*width;
   face(b,[[a.x+sx,y,a.z+sz],[c.x+sx,y,c.z+sz],[c.x-sx,y,c.z-sz],[a.x-sx,y,a.z-sz]],color);
  }
 }
}
function departureRibbon(b,graph,path){
 const pts=path.map(id=>graph.nodes[id]).filter(Boolean);
 for(let i=0;i<pts.length-1;i++){
  const a=pts[i],c=pts[i+1],dx=c.x-a.x,dz=c.z-a.z,m=Math.hypot(dx,dz)||1,nx=-dz/m,nz=dx/m;
  for(const [width,y,color] of [[.065,.015,[.09,.20,.22]],[.042,.021,[.92,1,.96]],[.025,.026,[.27,.87,.99]]]){
    const x=nx*width,z=nz*width;
    face(b,[[a.x+x,y,a.z+z],[c.x+x,y,c.z+z],[c.x-x,y,c.z-z],[a.x-x,y,a.z-z]],color);
  }
 }
}
function geometryForPath(b,graph,path,color=PAL.lime){for(let i=0;i<path.length-1;i++){
 const a=graph.nodes[path[i]],c=graph.nodes[path[i+1]];if(!a||!c)continue;
 line(b,[a.x,-.063,a.z],[c.x,-.063,c.z],color);
 }}
function lerpPoints(pts,t){if(!pts.length)return [0,0,0];if(pts.length===1)return [pts[0][0],0,pts[0][1]];
 const ds=[];let length=0;
 for(let i=0;i<pts.length-1;i++){let d=Math.hypot(pts[i+1][0]-pts[i][0],pts[i+1][1]-pts[i][1]);length+=d;ds.push(d);}
 let wanted=t*length;
 for(let i=0;i<ds.length;i++){
  if(wanted<=ds[i]||i===ds.length-1){const alpha=clamp(wanted/Math.max(.00001,ds[i]),0,1);
   return [lerp(pts[i][0],pts[i+1][0],alpha),0,lerp(pts[i][1],pts[i+1][1],alpha)];}
  wanted-=ds[i];
 }
 return [pts.at(-1)[0],0,pts.at(-1)[1]];
}
// Movement phases use A*-computed inbound and outbound taxiway nodes. The aircraft
// can only lift off AFTER reaching its assigned runway threshold and rolling.
function poseFor(f,assignment,ground,time,departure=null,outbound=null){if(!assignment)return null;
 const land=assignment.landing,z=assignment.runway==='09L'?-.85:-.41;
 const path=ground?.points||[[1.4,z],[0,.48],[0,1.205]];
 const gate=path.at(-1)||[0,1.205];
 const taxiTime=7.5+(ground?.cost||2)*1.05;
 const parkedAt=land+1.2+taxiTime;
 const pushbackAt=departure?.pushback??parkedAt+f.service;
 const outboundPoints=outbound?.points||[gate,[gate[0],.78],[-1.83,z]];
 const outgoingTaxi=departure?.outbound_taxi_minutes??(7.0+(outbound?.cost||3)*1.05);
 const takeoff=departure?.takeoff??Math.ceil(pushbackAt+2+outgoingTaxi+1.5);
 const departureEnd=takeoff+5.5;
 if(time<f.preferred-8||time>departureEnd)return null;
 const moving=(pts,t,status)=>{
   const tt=clamp(t,0,1),point=lerpPoints(pts,tt),before=lerpPoints(pts,clamp(tt-.005,0,1)),after=lerpPoints(pts,clamp(tt+.005,0,1));
   return {x:point[0],y:.008,z:point[2],heading:Math.atan2(after[2]-before[2],after[0]-before[0]),status};
 };
 if(time<land-5){const t=time-Math.max(0,f.preferred-8),a=t*.55+(f.index%13)*.483;
  return {x:-2.02+.28*Math.cos(a),y:.22+.014*(f.index%7)+.035*Math.sin(a*2),z:z+.30*Math.sin(a)+.06*((f.index%3)-1),heading:a+Math.PI/2,status:'HOLDING'};}
 if(time<land-1.3){const t=(time-(land-5))/3.7;
  return {x:lerp(-2.2,-1.55,t),y:lerp(.24,.035,t),z:z+.04*(1-t),heading:0,status:'ON FINAL'};}
 if(time<land+1.2){const t=(time-(land-1.3))/2.5;
  return {x:lerp(-1.55,1.4,t),y:lerp(.035,.014,clamp(t*1.6,0,1)),z,heading:0,status:'LANDING'};}
 if(time<parkedAt)return moving(path,(time-(land+1.2))/taxiTime,'TAXI IN');
 if(time<pushbackAt)return {x:gate[0],y:.008,z:gate[1],heading:-Math.PI/2,status:'AT GATE'};
 const pushEnd=pushbackAt+2;
 if(time<pushEnd){const frac=(time-pushbackAt)/2;
   // First taxi-edge from gate stand to apron lead-in; no teleport over terminal.
   const first=outboundPoints[1]||gate;
   return {x:lerp(gate[0],first[0],frac),y:.008,z:lerp(gate[1],first[1],frac),heading:Math.atan2(first[1]-gate[1],first[0]-gate[0]),status:'PUSHBACK'};
 }
 if(time<pushEnd+outgoingTaxi){const startPt=outboundPoints[1]||outboundPoints[0];
   return moving([startPt,...outboundPoints.slice(2)],(time-pushEnd)/outgoingTaxi,'TAXI OUT');}
 const threshold=outboundPoints.at(-1)||[-1.83,z];
 if(time<takeoff-1.5)return {x:threshold[0],y:.009,z:threshold[1],heading:0,status:'HOLD SHORT'};
 if(time<takeoff)return {x:threshold[0],y:.009,z:threshold[1],heading:0,status:'LINE UP'};
 if(time<takeoff+3.0){const t=(time-takeoff)/3;
   return {x:lerp(-1.83,1.91,t),y:.012+Math.max(0,(t-.76))*.09,z,heading:0,status:t>.76?'ROTATING':'TAKEOFF ROLL'};}
 const t=clamp((time-takeoff-3)/2.5,0,1);
 return {x:lerp(1.91,2.55,t),y:lerp(.034,.48,t),z:z+.12*t,heading:.08,status:'AIRBORNE'};
}
class AirfieldView{
 constructor(canvas){this.canvas=canvas;this.gl=null;this.ctx=null;this.ground=null;this.data=null;
 this.yaw=-.10;this.pitch=1.52;this.dist=3.65;this.target=[0,.10];this.focus=null;this.time=10;
 this.camera='eagle';this.labelMode='numbers';this.analysisMode=false;this.analysisAssignment={};this.lastLabel=0;this.lastFrame=0;this.drag=null;this.positions={};this.rendering=true;this.search=null;this.searchStep=0;
 try{this.gl=canvas.getContext('webgl',{antialias:true,depth:true,powerPreference:'high-performance'});}catch(e){}
 if(this.gl){try{this.setupGL()}catch(e){this.gl=null;}}
 if(!this.gl)this.ctx=canvas.getContext('2d');
 this.bind();this.resize();window.addEventListener('resize',()=>this.resize());
 this.frame=(t)=>this.tick(t);requestAnimationFrame(this.frame);
 }
 shader(type,src){const g=this.gl,s=g.createShader(type);g.shaderSource(s,src);g.compileShader(s);if(!g.getShaderParameter(s,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(s));return s;}
 setupGL(){const g=this.gl,p=g.createProgram();g.attachShader(p,this.shader(g.VERTEX_SHADER,VERT));g.attachShader(p,this.shader(g.FRAGMENT_SHADER,FRAG));g.linkProgram(p);if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p));this.prog=p;g.useProgram(p);
 this.attrs=[g.getAttribLocation(p,'p'),g.getAttribLocation(p,'rgb')];this.u={};for(const name of ['rot','dist','target','aspect','pointSize','alpha','isPoint'])this.u[name]=g.getUniformLocation(p,name);
 g.enable(g.DEPTH_TEST);g.depthFunc(g.LEQUAL);g.enable(g.BLEND);g.blendFunc(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA);g.clearColor(.19,.25,.20,1);
 }
 gpu(b,kind='tri'){const g=this.gl,positions=kind==='tri'?b.pos:b.lines,colors=kind==='tri'?b.col:b.lcol;
 let pb=g.createBuffer(),cb=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,pb);g.bufferData(g.ARRAY_BUFFER,new Float32Array(positions),g.STATIC_DRAW);g.bindBuffer(g.ARRAY_BUFFER,cb);g.bufferData(g.ARRAY_BUFFER,new Float32Array(colors),g.STATIC_DRAW);return {pb,cb,count:positions.length/3};}
 free(obj){if(obj&&this.gl){this.gl.deleteBuffer(obj.pb);this.gl.deleteBuffer(obj.cb);}}
 setData(d){this.data=d;this.ground=d?.graph||null;
 if(this.gl&&this.ground){this.free(this.staticMesh);this.free(this.staticLines);let b=makeAirportStatic(this.ground);this.staticMesh=this.gpu(b);this.staticLines=this.gpu(b,'lines');}
 this.updateLabels();}
 setTime(x){this.time=x;}
 setLabelMode(mode){this.labelMode=mode==='callsigns'?'callsigns':'numbers';this.updateLabels();}
 displayFlightId(id){const f=this.data?.flights?.find(x=>x.id===id);return this.labelMode==='numbers'&&f?'#'+(f.index+1):id;}
 setAnalysisMode(on){this.analysisMode=!!on;this.updateLabels();}
 setAnalysisAssignment(data){this.analysisAssignment=data||{};}
 setPlanningReplay(data){this.planningState=data?{...data,active:true}:null;this.updateLabels();}
 setSearch(search,step){this.search=search;this.searchStep=step;}
 select(fid){this.focus=fid;this.updateLabels();}
 setCamera(mode){this.camera=mode;
 if(mode==='eagle'){this.pitch=1.545;this.yaw=0;this.dist=3.25;this.target=[0,.10];}
 if(mode==='apron'){this.pitch=1.37;this.yaw=-.10;this.dist=2.30;this.target=[0,1.06];}
 if(mode==='approach'){this.pitch=1.05;this.yaw=.42;this.dist=3.1;this.target=[-.80,-.66];}
 if(mode==='tower'){this.pitch=1.10;this.yaw=-.45;this.dist=3.05;this.target=[.6,.45];}
 if(mode==='follow'){this.pitch=1.30;this.dist=2.25;}
 }
 bind(){const c=this.canvas;
 c.addEventListener('pointerdown',e=>{this.drag=[e.clientX,e.clientY,this.yaw,this.pitch];c.setPointerCapture(e.pointerId)});
 c.addEventListener('pointermove',e=>{if(!this.drag)return;this.yaw=this.drag[2]+(e.clientX-this.drag[0])*.004;this.pitch=clamp(this.drag[3]-(e.clientY-this.drag[1])*.0035,0.80,1.555);});
 for(const event of ['pointerup','pointercancel'])c.addEventListener(event,()=>this.drag=null);
 c.addEventListener('wheel',e=>{e.preventDefault();this.dist=clamp(this.dist+e.deltaY*.003,1.45,7.5);},{passive:false});
 }
 resize(){let r=this.canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,1.5),w=Math.max(2,Math.floor(r.width*dpr)),h=Math.max(2,Math.floor(r.height*dpr));
 if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h;}if(this.gl)this.gl.viewport(0,0,w,h);}
 draw(gpu,mode,alpha=1){if(!gpu||!gpu.count)return;let g=this.gl;
 g.uniform2f(this.u.rot,this.yaw,this.pitch);g.uniform1f(this.u.dist,this.dist);g.uniform2f(this.u.target,...this.target);g.uniform1f(this.u.aspect,this.canvas.width/this.canvas.height);g.uniform1f(this.u.pointSize,8);
 g.uniform1f(this.u.alpha,alpha);g.uniform1f(this.u.isPoint,0);
 g.bindBuffer(g.ARRAY_BUFFER,gpu.pb);g.enableVertexAttribArray(this.attrs[0]);g.vertexAttribPointer(this.attrs[0],3,g.FLOAT,false,0,0);
 g.bindBuffer(g.ARRAY_BUFFER,gpu.cb);g.enableVertexAttribArray(this.attrs[1]);g.vertexAttribPointer(this.attrs[1],3,g.FLOAT,false,0,0);
 g.drawArrays(mode,0,gpu.count);
 }
 project(p){const y0=p[1],x=p[0]-this.target[0],z=p[2]-this.target[1],cy=Math.cos(this.yaw),sy=Math.sin(this.yaw),cp=Math.cos(this.pitch),sp=Math.sin(this.pitch);
 const xx=cy*x+sy*z,zz=-sy*x+cy*z,yy=cp*y0-sp*zz,zz2=sp*y0+cp*zz,dist=this.dist-zz2;const h=this.canvas.clientHeight,w=this.canvas.clientWidth;
 return {x:w/2+xx*2.08*h/(dist*2),y:h/2-yy*2.08*h/(dist*2),vis:dist>0};}
 getAircraft(){if(this.analysisMode||this.planningState?.active||!this.data?.solved)return [];
 const out=[];
 for(const f of this.data.flights){const pos=poseFor(f,this.data.assignment[f.id],this.data.taxi_paths[f.id],this.time,this.data.departures?.[f.id],this.data.departure_paths?.[f.id]);
  if(pos)out.push({...pos,id:f.id,flight:f,gate:this.data.assignment[f.id].gate,runway:this.data.assignment[f.id].runway});}
 return out;
 }
 tick(t){requestAnimationFrame(this.frame);if(document.hidden)return;
 let frameWait=1000/(window.innerWidth<700?28:48);if(t-this.lastFrame<frameWait)return;this.lastFrame=t;
 this.resize();let actors=this.getAircraft();this.positions=Object.fromEntries(actors.map(a=>[a.id,a]));
 if(this.camera==='follow'&&this.focus&&this.positions[this.focus]){const a=this.positions[this.focus];this.target[0]=lerp(this.target[0],a.x,.11);this.target[1]=lerp(this.target[1],a.z,.11);}
 if(this.gl){const g=this.gl;g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);if(this.staticMesh)this.draw(this.staticMesh,g.TRIANGLES);
  if(this.staticLines)this.draw(this.staticLines,g.LINES,.75);
  if(this.data?.solved){const d=newBuilder(),lineB=newBuilder(),gateB=newBuilder();
   if(this.search?.trace){const nodes=this.ground.nodes,visited=newBuilder();
     for(const event of this.search.trace.slice(0,this.searchStep)){const node=nodes[event.node];if(node)box(visited,node.x,-.066,node.z,.021,.006,.021,PAL.orange);}
     let visitedGPU=this.gpu(visited);this.draw(visitedGPU,g.TRIANGLES);this.free(visitedGPU);}
   const selected=(this.analysisMode||this.planningState?.active)?null:this.focus, f=this.data.flights.find(x=>x.id===selected);
   if(selected&&f){const path=this.data.taxi_paths[selected],assign=this.data.assignment[selected];
     if(assign){const z=assign.runway==='09L'?-.85:-.41;
       for(let j=0;j<12;j++){const t=j/12,q=(j+1)/12;line(lineB,[-2.38+3.78*t,.35*(1-t)-.05,z],[-2.38+3.78*q,.35*(1-q)-.05,z],PAL.orange);}}
     if(path){taxiRibbon(d,this.ground,path.nodes);geometryForPath(lineB,this.ground,path.nodes,PAL.lime);}
     const departing=this.data.departure_paths?.[selected];
     if(departing?.nodes?.length)departureRibbon(d,this.ground,departing.nodes);}
   if(this.planningState?.active){
     for(const placement of Object.values(this.planningState.assignment)){
       const stand=this.ground.gates.find(g=>g.id===placement.gate);
       if(stand)box(d,stand.x,.018,stand.z,.10,.09,.10,PAL.lime);
     }
     const event=this.planningState.last;
     if(event?.gate){const stand=this.ground.gates.find(g=>g.id===event.gate);
       const isReject=event.event==='reject'||event.event==='backtrack';
       if(stand)box(d,stand.x,.02,stand.z,.18,.16,.18,isReject?PAL.red:PAL.yellow);
       const candidate=this.data.candidate_taxi_paths?.[`${event.runway}:${event.gate}`];
       if(candidate?.length>1)planningRibbon(d,this.ground,candidate,isReject);
     }
   }
   for(const a of actors){airplane(d,a.x,a.y,a.z,a.heading,(a.flight.weight==='HEAVY'?1.15:.82),a.flight.livery,a.id===selected);
    if(a.id===selected){line(gateB,[a.x,-.045,a.z],[a.x,.18,a.z],PAL.orange);}}
   if(this.planningState?.active){
   for(const placement of Object.values(this.planningState.assignment)){
    const gate=this.ground.gates.find(g=>g.id===placement.gate);if(!gate)continue;
    const v=P(gate.x,gate.z,.13);c.fillStyle='#d9ff70';c.strokeStyle='#182b23';c.lineWidth=3;
    c.beginPath();c.arc(v.x,v.y,10,0,7);c.fill();c.stroke();
   }
   const ev=this.planningState.last;
   if(ev?.gate){
    const gate=this.ground.gates.find(g=>g.id===ev.gate),bad=['reject','backtrack'].includes(ev.event);
    const nodes=this.data.candidate_taxi_paths?.[`${ev.runway}:${ev.gate}`];
    if(nodes?.length>1){const pts=nodes.map(id=>this.ground.nodes[id]).filter(Boolean).map(q=>[q.x,q.z,.08]);
     stroke(pts,'#182a22',22);stroke(pts,'#fff7c7',16);stroke(pts,bad?'#ff5756':'#ccff53',10);
    }
    if(gate){const point=P(gate.x,gate.z,.2);c.shadowColor=bad?'#ff4949':'#ceff70';c.shadowBlur=23;
     c.fillStyle=bad?'#fb5954':'#dcff74';c.beginPath();c.arc(point.x,point.y,15,0,7);c.fill();c.shadowBlur=0;
     c.strokeStyle='#1b3024';c.lineWidth=3;c.stroke();}
   }
  }
  if(this.analysisMode){for(const [fid,assign] of Object.entries(this.analysisAssignment)){const gate=this.ground.gates.find(q=>q.id===assign.gate);if(gate){box(d,gate.x,.09,gate.z,.055,.075,.055,PAL.lime);}}}
   let planeGPU=this.gpu(d),pathGPU=this.gpu(lineB,'lines');this.draw(planeGPU,g.TRIANGLES);this.draw(pathGPU,g.LINES,1);this.free(planeGPU);this.free(pathGPU);
  }
 }else this.canvasFallback(actors);
 if(t-this.lastLabel>200){this.updateLabels(actors);this.lastLabel=t;}
 }
 freeTemp(...builders){/* Buffers are created for frame primitives; release without allocations leak. */
   // no-op replaced by tracked buffer release in tick helpers
 }
 canvasFallback(actors){
  // Detailed, perspective-aware 2.5D overhead view for restricted-GPU browsers.
  // Project every ground feature with the same camera as labels and aircraft.
  const c=this.ctx;if(!c)return;const w=this.canvas.clientWidth,h=this.canvas.clientHeight;
  c.setTransform(this.canvas.width/w,0,0,this.canvas.height/h,0,0);c.clearRect(0,0,w,h);
  const g=c.createLinearGradient(0,0,w,h);g.addColorStop(0,'#314937');g.addColorStop(1,'#496044');c.fillStyle=g;c.fillRect(0,0,w,h);
  const P=(x,z,y=0)=>this.project([x,y,z]);
  const polygon=(pts,color,stroke=null)=>{c.beginPath();pts.forEach((p,i)=>{const pt=P(p[0],p[1],p[2]||0);if(i)c.lineTo(pt.x,pt.y);else c.moveTo(pt.x,pt.y)});c.closePath();c.fillStyle=color;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke();}};
  const rect=(x0,z0,x1,z1,y,col,edge=null)=>polygon([[x0,z0,y],[x1,z0,y],[x1,z1,y],[x0,z1,y]],col,edge);
  const stroke=(pts,color,width=2,dash=[])=>{c.beginPath();pts.forEach((a,i)=>{const p=P(a[0],a[1],a[2]||0);if(i)c.lineTo(p.x,p.y);else c.moveTo(p.x,p.y)});c.strokeStyle=color;c.lineWidth=width;c.setLineDash(dash);c.stroke();c.setLineDash([]);};
  const block=(x,z,wx,wz,ht,color,roof)=>{const y0=-.1,y1=y0+ht;
   polygon([[x-wx/2,z+wz/2,y0],[x+wx/2,z+wz/2,y0],[x+wx/2,z+wz/2,y1],[x-wx/2,z+wz/2,y1]],color);
   polygon([[x+wx/2,z-wz/2,y0],[x+wx/2,z+wz/2,y0],[x+wx/2,z+wz/2,y1],[x+wx/2,z-wz/2,y1]],'#64796c');
   rect(x-wx/2,z-wz/2,x+wx/2,z+wz/2,y1,roof||color,'#e2e5cd');};
  // Geometric ground markings; not a satellite photograph.
  for(let x=-2.1;x<2.15;x+=.19)for(let z=-1.65;z<1.67;z+=.21){
   if((Math.round(x*100)+Math.round(z*100))%7===0)rect(x,z,x+.13,z+.07,-.116,'#52694a36');
  }
  rect(-1.94,.22,1.94,1.64,-.112,'#858a7a');
  rect(-1.95,-1.02,1.94,-.23,-.109,'#3f533f');
  // Runway surface 09L / 09R, taxiway row network, threshold bars.
  if(this.ground){
   for(const r of RUNWAYS){rect(-1.91,r.z-.115,1.92,r.z+.115,-.09,'#242c29','#9aaca0');
    stroke([[-1.86,r.z],[1.83,r.z]],'#f4e9c8',2,[18,13]);
    for(let q=0;q<4;q++){const xx=-1.78+q*.06;
     rect(xx,r.z-.09,xx+.027,r.z-.05,-.08,'#f3ebd6');
     rect(xx,r.z+.05,xx+.027,r.z+.09,-.08,'#f3ebd6');
    }
   }
   const nodes=this.ground.nodes;
   for(const row of ['T','M','A']){
    const n0=nodes[row+'0'],n40=nodes[row+'40'];if(!n0||!n40)continue;
    stroke([[n0.x,n0.z],[n40.x,n40.z]],'#596057',15);
    stroke([[n0.x,n0.z],[n40.x,n40.z]],'#d9b66c',1.8,[12,7]);
   }
   for(const i of [3,10,17,24,31,38]){
    const x=nodes['A'+i].x;stroke([[x,-.85],[x,.78]],'#6d7165',9);
    stroke([[x,-.85],[x,.78]],'#ddc17c',1.6,[8,6]);
   }
   for(const gate of this.ground.gates){
    const x=gate.x;stroke([[x,.80],[x,1.19]],'#eef0db',1.6,[8,4]);
    rect(x-.045,1.08,x+.045,1.25,-.08,gate.type==='WIDE'?'#a3aa8e':'#979f8f','#dfe3cb');
    stroke([[x,1.20],[x,1.40]],'#e4cc87',4); // fixed aircraft bridge
    rect(x-.023,1.36,x+.023,1.43,-.042,'#c7cbb9');
   }
   // Main passenger terminal, glass glazing, skylights and airside facade.
   block(0,1.51,3.66,.35,.26,'#667c6f','#d4d9c2');
   for(let x=-1.68;x<1.73;x+=.12){rect(x,1.329,x+.07,1.352,.012,'#749899');
    rect(x,1.46,x+.07,1.53,.176,'#b6bda8');}
   block(.98,1.80,.68,.24,.18,'#798978','#bec8b1');
   block(-1.48,1.80,.42,.27,.16,'#748776','#c6cebd');
   block(-.82,1.74,.24,.21,.47,'#56695d','#e7c27b'); // control tower
   for(let k=0;k<16;k++){const x=-1.78+k*.225;
    stroke([[x,.22],[x,.82]],'#f0d7a3',1,[3,9]);
   }
   // Selected plane's real Python-computed taxi path.
   const path=(this.analysisMode||this.planningState?.active)?null:this.data?.taxi_paths?.[this.focus]?.nodes;
   if(path?.length){const pts=path.map(id=>nodes[id]).filter(Boolean).map(n=>[n.x,n.z,-.035]);
    stroke(pts,'#1e3a25',7);stroke(pts,'#d6f575',4);
    const start=pts[0],goal=pts.at(-1);if(start){const u=P(start[0],start[1]);c.fillStyle='#f8b45b';c.beginPath();c.arc(u.x,u.y,7,0,7);c.fill();}if(goal){const v=P(goal[0],goal[1]);c.fillStyle='#d4f672';c.beginPath();c.arc(v.x,v.y,7,0,7);c.fill();}
   }
   const depart=this.data?.departure_paths?.[this.focus]?.nodes;
   if(depart?.length&&!this.analysisMode&&!this.planningState?.active){const pts=depart.map(id=>nodes[id]).filter(Boolean).map(n=>[n.x,n.z,.04]);
    stroke(pts,'#193739',9);stroke(pts,'#e8ffff',6);stroke(pts,'#4bdef5',4);
   }
   // Genuine graph-expansion trace points, revealed by playback.
   if(this.search?.trace){let count=Math.min(this.searchStep,this.search.trace.length);
    for(const ev of this.search.trace.slice(0,count)){
     const n=nodes[ev.node];if(!n)continue;const u=P(n.x,n.z,-.028);c.fillStyle='#ec905f';c.beginPath();c.arc(u.x,u.y,2.6,0,7);c.fill();
    }
   }
  }
  if(this.planningState?.active){
   for(const placement of Object.values(this.planningState.assignment)){
    const gate=this.ground.gates.find(g=>g.id===placement.gate);if(!gate)continue;
    const v=P(gate.x,gate.z,.13);c.fillStyle='#d9ff70';c.strokeStyle='#182b23';c.lineWidth=3;
    c.beginPath();c.arc(v.x,v.y,10,0,7);c.fill();c.stroke();
   }
   const ev=this.planningState.last;
   if(ev?.gate){
    const gate=this.ground.gates.find(g=>g.id===ev.gate),bad=['reject','backtrack'].includes(ev.event);
    const nodes=this.data.candidate_taxi_paths?.[`${ev.runway}:${ev.gate}`];
    if(nodes?.length>1){const pts=nodes.map(id=>this.ground.nodes[id]).filter(Boolean).map(q=>[q.x,q.z,.08]);
     stroke(pts,'#182a22',22);stroke(pts,'#fff7c7',16);stroke(pts,bad?'#ff5756':'#ccff53',10);
    }
    if(gate){const point=P(gate.x,gate.z,.2);c.shadowColor=bad?'#ff4949':'#ceff70';c.shadowBlur=23;
     c.fillStyle=bad?'#fb5954':'#dcff74';c.beginPath();c.arc(point.x,point.y,15,0,7);c.fill();c.shadowBlur=0;
     c.strokeStyle='#1b3024';c.lineWidth=3;c.stroke();}
   }
  }
  if(this.analysisMode){for(const [fid,assign] of Object.entries(this.analysisAssignment)){const gate=this.ground?.gates?.find(q=>q.id===assign.gate);if(gate){const v=P(gate.x,gate.z,.10);c.fillStyle='#d9f57e';c.strokeStyle='#283b30';c.lineWidth=2;c.beginPath();c.arc(v.x,v.y,9,0,7);c.fill();c.stroke();}}}
  // Aircraft shapes with fuselage, swept wings, tail, wingtip lights, shadows.
  for(const a of actors){const p=P(a.x,a.z,a.y+.07),nose=P(a.x+Math.cos(a.heading)*.2,a.z+Math.sin(a.heading)*.2,a.y+.07);
   const ang=Math.atan2(nose.y-p.y,nose.x-p.x);c.save();c.translate(p.x,p.y);c.rotate(ang);
   const scale=a.flight.weight==='HEAVY'?1.16:.9;c.scale(scale,scale);
   c.fillStyle='#14251b8a';c.beginPath();c.ellipse(3,6,23,7,0,0,7);c.fill();
   c.fillStyle=a.id===this.focus?'#faf2dc':'#ebeee8';
   c.beginPath();c.moveTo(23,0);c.quadraticCurveTo(21,-4,16,-4);c.lineTo(-20,-4);c.quadraticCurveTo(-23,0,-20,4);c.lineTo(16,4);c.closePath();c.fill();
   c.beginPath();c.moveTo(1,-3);c.lineTo(-8,-24);c.lineTo(-17,-24);c.lineTo(-13,-3);c.lineTo(-13,3);c.lineTo(-17,24);c.lineTo(-8,24);c.lineTo(1,3);c.fill();
   c.fillStyle=a.id===this.focus?'#ef885c':'#a7c6b8';c.beginPath();c.moveTo(-16,-3);c.lineTo(-23,-11);c.lineTo(-27,-11);c.lineTo(-25,-2);c.lineTo(-25,2);c.lineTo(-27,11);c.lineTo(-23,11);c.lineTo(-16,3);c.closePath();c.fill();
   c.fillStyle='#314d58';c.beginPath();c.ellipse(12,0,5,2.6,0,0,7);c.fill();
   c.fillStyle='#d8f385';c.beginPath();c.arc(-9,-23,2,0,7);c.fill();c.fillStyle='#ff7c5e';c.beginPath();c.arc(-9,23,2,0,7);c.fill();
   if(a.id===this.focus){c.strokeStyle='#edf7b1';c.lineWidth=1.2;c.beginPath();c.arc(0,0,32,0,7);c.stroke();}
   c.restore();
  }
 }
 updateLabels(actors=this.getAircraft()){const el=document.getElementById('airportLabels');if(!el||!this.ground)return;let html='';
 for(let i=0;i<this.ground.gates.length;i++){
  const gate=this.ground.gates[i];const p=this.project([gate.x,.12,gate.z]);if(p.vis&&p.x>0&&p.x<this.canvas.clientWidth&&p.y>0&&p.y<this.canvas.clientHeight)
   html+=`<span class="gate-marker" style="left:${p.x.toFixed(0)}px;top:${p.y.toFixed(0)}px">${gate.id}</span>`;
 }
 for(const r of RUNWAYS){let p=this.project([-1.66,.05,r.z]);
  html+=`<span class="runway-marker" style="left:${p.x.toFixed(0)}px;top:${p.y.toFixed(0)}px">${r.id}</span>`;
 }
 if(this.planningState?.active&&this.planningState.last?.gate){const e=this.planningState.last;
  const gate=this.ground.gates.find(g=>g.id===e.gate);
  if(gate){const p=this.project([gate.x,.34,gate.z]);html+=`<span class="plane-marker ${e.event==='reject'?'rejected':'selected'}" style="left:${p.x.toFixed(0)}px;top:${p.y.toFixed(0)}px;pointer-events:none"><span>${this.displayFlightId(e.flight)||'CSP'}</span><small>${e.event.toUpperCase()} ${e.gate}</small></span>`;}
 }
 for(const a of actors.slice(0,42)){let p=this.project([a.x,a.y+.12,a.z]);if(!p.vis)continue;
  const selected=a.id===this.focus;
  html+=`<button data-aircraft="${a.id}" class="plane-marker ${selected?'selected':''}" style="left:${p.x.toFixed(0)}px;top:${p.y.toFixed(0)}px"><span>${this.displayFlightId(a.id)}</span><small>${a.status}</small></button>`;
 }
 el.innerHTML=html;
 }
}
const RUNWAYS=[{id:'09L',z:-.85},{id:'09R',z:-.41}];
window.AirfieldView=AirfieldView;
window.AirfieldPose=poseFor;
})();
