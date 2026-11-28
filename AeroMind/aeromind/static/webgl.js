/*
 * AEROMIND / 3D ENGINE — native WebGL, no CDNs, bundlers or third-party renderers.
 * All vertices are real 3D coordinates; the globe and airport share one GPU context.
 * CPU work is bounded: cached static meshes, capped pixel ratio, capped FPS,
 * bounded animation geometry. Use drag / wheel to orbit / zoom.
 */
(function () {
  'use strict';
  const D2R = Math.PI/180;
  const COLORS = {
    orange:[.99,.42,.29], lime:[.81,.98,.50], gold:[1,.77,.42],
    muted:[.38,.40,.38], white:[.98,.94,.84], purple:[.68,.54,.90],
    sky:[.38,.77,.80], graphite:[.22,.23,.21]
  };
  const VS = `
    attribute vec3 a_pos;
    attribute vec3 a_rgb;
    uniform vec2 u_rotation;
    uniform float u_distance;
    uniform float u_aspect;
    uniform float u_shift;
    uniform float u_size;
    varying vec3 v_rgb;
    varying float v_light;
    void main(){
      float sy=sin(u_rotation.x),cy=cos(u_rotation.x);
      float sp=sin(u_rotation.y),cp=cos(u_rotation.y);
      vec3 p=vec3(cy*a_pos.x+sy*a_pos.z, a_pos.y, -sy*a_pos.x+cy*a_pos.z);
      p=vec3(p.x,cp*p.y-sp*p.z,sp*p.y+cp*p.z);
      float z=u_distance-p.z;
      gl_Position=vec4((p.x+u_shift)*1.78/u_aspect, p.y*1.78, z*.72-1.85, z);
      gl_PointSize=u_size;
      v_rgb=a_rgb;
      v_light=clamp(.68+.34*dot(normalize(a_pos),normalize(vec3(-.4,.8,1.0))),.38,1.1);
    }
  `;
  const FS = `
    precision mediump float;
    varying vec3 v_rgb;
    varying float v_light;
    uniform float u_alpha;
    uniform float u_point;
    uniform float u_shade;
    void main(){
      if(u_point>0.5){
        float r=length(gl_PointCoord.xy-.5);
        if(r>.49)discard;
        float edge=smoothstep(.49,.25,r);
        gl_FragColor=vec4(v_rgb,edge*u_alpha);
      } else {
        gl_FragColor=vec4(v_rgb*mix(1.0,v_light,u_shade),u_alpha);
      }
    }
  `;
  const colorArr=(c,n=1)=>Array.from({length:n},()=>c).flat();
  const vec={
    add:(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],
    sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],
    mul:(a,t)=>[a[0]*t,a[1]*t,a[2]*t],
    dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
    cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],
    norm:(a)=>{const d=Math.hypot(...a)||1;return [a[0]/d,a[1]/d,a[2]/d]},
    lerp:(a,b,t)=>a.map((v,i)=>v*(1-t)+b[i]*t)
  };
  function sph(lat,lon,r=1){const a=lat*D2R,b=lon*D2R;return [r*Math.cos(a)*Math.sin(b),r*Math.sin(a),r*Math.cos(a)*Math.cos(b)];}
  function curve(a,b,t,alt=.10){const q=vec.norm(vec.lerp(sph(a.lat,a.lon),sph(b.lat,b.lon),t));return vec.mul(q,1.016+Math.sin(Math.PI*t)*alt);}
  function inside(pt,poly){let hit=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const xi=poly[i][0],yi=poly[i][1],xj=poly[j][0],yj=poly[j][1];
    const test=((yi>pt[1])!==(yj>pt[1])) &&(pt[0]<(xj-xi)*(pt[1]-yi)/(yj-yi)+xi);
    if(test)hit=!hit;
  }return hit;}
  // Artistic land silhouettes, intentionally approximate, not a geographic dataset.
  const landPolys=[
    [[-10,36],[9,36],[30,31],[37,12],[43,-10],[32,-34],[17,-35],[10,-18],[-1,-3],[-17,16]],
    [[-10,36],[-10,50],[10,57],[25,69],[54,65],[82,56],[107,57],[132,51],[145,45],[152,34],[139,23],[126,7],[111,0],[103,16],[92,22],[86,17],[76,9],[72,15],[68,23],[58,31],[50,32],[43,43],[32,40],[21,37],[13,43],[0,43]],
    [[68,24],[71,22],[77,8],[81,9],[88,22],[94,25],[87,28],[81,34],[76,33],[70,30]],
    [[96,21],[108,21],[118,9],[119,-8],[110,-8],[106,9]],
    [[116,-9],[132,-11],[146,-14],[153,-25],[147,-40],[131,-39],[115,-30]],
    [[-161,62],[-150,71],[-111,72],[-80,53],[-67,45],[-81,27],[-102,17],[-120,29],[-128,47]],
    [[-78,12],[-64,12],[-50,-1],[-54,-14],[-69,-40],[-74,-55],[-80,-29]],
    [[42,-14],[50,-13],[51,-25],[45,-27]]
  ];
  function onLand(lat,lon){return landPolys.some(p=>inside([lon,lat],p));}

  class AeroScene{
    constructor(canvas){
      this.canvas=canvas;
      this.gl=canvas.getContext('webgl',{antialias:true,depth:true,alpha:false,powerPreference:'high-performance'});
      if(!this.gl)throw new Error('WebGL unavailable');
      const gl=this.gl;this.program=this.programCreate(VS,FS);gl.useProgram(this.program);
      this.atPos=gl.getAttribLocation(this.program,'a_pos');this.atRGB=gl.getAttribLocation(this.program,'a_rgb');
      this.uni={};['u_rotation','u_distance','u_aspect','u_shift','u_size','u_alpha','u_point','u_shade'].forEach(n=>this.uni[n]=gl.getUniformLocation(this.program,n));
      gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
      gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
      gl.clearColor(.125,.124,.112,1);
      this.mode='globe';this.yaw=-1.38;this.pitch=.20;this.distance=3.05;this.shift=.12;
      this.net=null;this.routes=null;this.routeMethod='astar';this.routeStep=0;this.finalOnly=false;this.schedule=null;
      this.sceneTime=0;this.simTime=10;this.running=true;this.speed=1;this.preview=null;this.previewGeo=null;
      this.visited=[];this.start=null;this.goal=null;this.lastLabels=0;
      this.staticGlobe=this.buildGlobe();this.airportGeo=this.buildAirport();
      this.lastFrame=0;this.targetFPS=window.matchMedia('(prefers-reduced-motion: reduce)').matches?16:(window.innerWidth<750?35:50);
      this._drag=null;this.bindControls();
      window.addEventListener('resize',()=>this.resize());this.resize();
      this.frame=(t)=>this.render(t);
      document.addEventListener('visibilitychange',()=>{if(!document.hidden){this.lastFrame=0;requestAnimationFrame(this.frame);}});
      requestAnimationFrame(this.frame);
    }
    programCreate(vs,fs){const gl=this.gl;
      function shader(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s;}
      const p=gl.createProgram();gl.attachShader(p,shader(gl.VERTEX_SHADER,vs));gl.attachShader(p,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));return p;
    }
    bindControls(){const c=this.canvas;
      c.addEventListener('pointerdown',e=>{this._drag=[e.clientX,e.clientY,this.yaw,this.pitch];c.setPointerCapture(e.pointerId)});
      c.addEventListener('pointermove',e=>{if(!this._drag)return;this.yaw=this._drag[2]+(e.clientX-this._drag[0])*.007;this.pitch=Math.max(-1.28,Math.min(1.28,this._drag[3]+(e.clientY-this._drag[1])*.006));});
      c.addEventListener('pointerup',()=>this._drag=null);c.addEventListener('pointercancel',()=>this._drag=null);
      c.addEventListener('wheel',e=>{e.preventDefault();this.distance=Math.max(2.2,Math.min(7,this.distance+e.deltaY*.003));},{passive:false});
    }
    resize(){const c=this.canvas,rect=c.getBoundingClientRect();const dpr=Math.min(window.devicePixelRatio||1,window.innerWidth<750?1.2:1.55);const w=Math.max(2,Math.round(rect.width*dpr)),h=Math.max(2,Math.round(rect.height*dpr));if(c.width!==w||c.height!==h){c.width=w;c.height=h;}this.gl.viewport(0,0,w,h);}
    resetCamera(){if(this.mode==='globe')this.focusRoute();else{this.yaw=-.55;this.pitch=.67;this.distance=3.65;this.shift=0;}}
    focusRoute(){
      const r=this.routes?.results?.[this.routeMethod],network=this.net;
      if(!r?.path?.length||!network){this.yaw=-1.38;this.pitch=.20;this.distance=3.05;this.shift=0;return;}
      const nodes=Object.fromEntries(network.airports.map(a=>[a.code,a]));
      let sum=[0,0,0],count=0;
      for(const code of r.path){const a=nodes[code];if(!a)continue;const v=sph(a.lat,a.lon);sum=sum.map((n,i)=>n+v[i]);count++}
      if(!count)return;
      const unit=vec.norm(sum);
      this.yaw=-Math.atan2(unit[0],unit[2]);
      this.pitch=Math.atan2(unit[1],Math.hypot(unit[0],unit[2]));
      const arc=Math.min(1.8,Math.max(...r.path.map(code=>{const a=nodes[code];if(!a)return 0;const q=sph(a.lat,a.lon);return Math.acos(Math.max(-1,Math.min(1,vec.dot(q,unit))))})));
      this.distance=arc<.30?2.25:arc<.55?2.55:arc<.90?2.9:3.25;
      this.shift=0;
    }
    setMode(m){if(!['globe','airport'].includes(m))return;this.mode=m;this.resetCamera();this.updateLabels();}
    setNetwork(n){this.net=n;this.netGeo=this.makeNetGeo(n);this.updateLabels();}
    setRoute(routes,method,step){
      const previous=this.routes?.results?.[this.routeMethod]?.path?.join('|');
      this.routes=routes;this.routeMethod=method;this.routeStep=step;
      this.drawGeo=this.makeRouteGeo();
      const next=routes?.results?.[method]?.path?.join('|');
      if(next&&next!==previous)this.focusRoute();
      this.updateLabels();
    }
    setFinalOnly(on){this.finalOnly=!!on;this.drawGeo=this.makeRouteGeo();this.updateLabels();}
    setSchedule(schedule){this.schedule=schedule;this.simTime=8;this.setSchedulePreview(null,null);}
    setSchedulePreview(assignment,focus){
      this.preview=assignment?{assignment,focus}:null;
      if(this.previewGeo)this.free(this.previewGeo);
      if(!assignment){this.previewGeo=null;return;}
      const points=[],cols=[],focusPoints=[],focusCols=[];
      for(const [fid,position] of Object.entries(assignment)){
        const minute=position.minute;
        const runway=position.runway;
        const x=runway==='RWY 18'?1.11:-1.54+minute/135*2.6;
        const z=runway==='RWY 09'?-.62:runway==='RWY 27'?.15:-1.36+minute/135*2.6;
        if(fid===focus){focusPoints.push(x,-.036,z);focusCols.push(...COLORS.orange)}
        else{points.push(x,-.037,z);cols.push(...COLORS.lime)}
      }
      this.previewGeo={dots:this.makeBuffer(points,cols),focus:this.makeBuffer(focusPoints,focusCols)};
    }
    setTime(t){this.simTime=t;}
    setRunning(x){this.running=x;}
    setSpeed(x){this.speed=x;}
    updateStep(s){if(Math.floor(this.routeStep)===Math.floor(s))return;this.routeStep=s;this.drawGeo=this.makeRouteGeo();this.updateLabels();}
    makeBuffer(points,colors,usage){const gl=this.gl;const p=gl.createBuffer(),c=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,p);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(points),usage||gl.STATIC_DRAW);gl.bindBuffer(gl.ARRAY_BUFFER,c);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(colors),usage||gl.STATIC_DRAW);return {p,c,count:points.length/3};}
    free(geo){if(!geo)return;const gl=this.gl;for(const obj of Object.values(geo)){if(obj&&obj.p){gl.deleteBuffer(obj.p);gl.deleteBuffer(obj.c);}}}
    dynamicBuffer(name,positions,colors){
      const gl=this.gl;
      if(!this[name])this[name]={p:gl.createBuffer(),c:gl.createBuffer(),count:0};
      const obj=this[name];obj.count=positions.length/3;
      gl.bindBuffer(gl.ARRAY_BUFFER,obj.p);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(positions),gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER,obj.c);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(colors),gl.DYNAMIC_DRAW);
      return obj;
    }
    buildGlobe(){const sphereP=[],sphereC=[],gridP=[],gridC=[];
      const segments=86,bands=46;
      function tri(p,q,r,color){sphereP.push(...p,...q,...r);sphereC.push(...color,...color,...color);}
      for(let i=0;i<bands;i++)for(let j=0;j<segments;j++){
        const lat=-90+i*180/bands,lata=-90+(i+1)*180/bands,lon=-180+j*360/segments,lona=-180+(j+1)*360/segments;
        const land=onLand((lat+lata)/2,(lon+lona)/2);
        const noise=.93+.04*Math.cos(i*3.11+j*2.7);
        const color=land?[.48*noise,.44*noise,.38*noise]:[.20*noise,.265*noise,.263*noise];
        const a=sph(lat,lon),b=sph(lat, lona),c=sph(lata,lon),d=sph(lata,lona);
        tri(a,c,b,color);tri(b,c,d,color);
      }
      for(let lat=-75;lat<=75;lat+=15){for(let lon=-180;lon<180;lon+=3){gridP.push(...sph(lat,lon,1.003),...sph(lat,lon+3,1.003));gridC.push(...[.39,.39,.33],...[.39,.39,.33]);}}
      for(let lon=-180;lon<180;lon+=15){for(let lat=-90;lat<90;lat+=3){gridP.push(...sph(lat,lon,1.004),...sph(lat+3,lon,1.004));gridC.push(...[.35,.39,.35],...[.35,.39,.35]);}}
      return {sphere:this.makeBuffer(sphereP,sphereC),grid:this.makeBuffer(gridP,gridC)};
    }
    makeNetGeo(network){if(this.netGeo)this.free(this.netGeo);
      const lines=[],colors=[],blockedP=[],blockedC=[],dots=[],dotColors=[];
      const A=Object.fromEntries(network.airports.map(a=>[a.code,a]));
      for(const edge of network.corridors){const a=A[edge.a],b=A[edge.b];const c=edge.blocked?[.79,.29,.22]:[.41,.45,.39];
        for(let j=0;j<19;j++){const p=curve(a,b,j/19,.045),q=curve(a,b,(j+1)/19,.045);const target=edge.blocked?blockedP:lines,tc=edge.blocked?blockedC:colors;
          // Dotted dangerous corridors; continuous healthy corridors.
          if(!edge.blocked||j%3!==1){target.push(...p,...q);tc.push(...c,...c);}
        }
      }
      for(const a of network.airports){dots.push(...sph(a.lat,a.lon,1.032));dotColors.push(...(a.kind==='hub'?COLORS.gold:COLORS.white));}
      return {corridors:this.makeBuffer(lines,colors),blocked:this.makeBuffer(blockedP,blockedC),dots:this.makeBuffer(dots,dotColors)};
    }
    makeRouteGeo(){
      if(this.drawGeo)this.free(this.drawGeo);
      const P={finished:[],border:[],halo:[],visited:[],candidates:[],rejected:[],active:[],activeHalo:[],focus:[],endpoints:[]};
      const C=Object.fromEntries(Object.keys(P).map(k=>[k,[]]));
      const result=this.routes?.results?.[this.routeMethod];
      if(!result||!this.net){return Object.fromEntries(Object.keys(P).map(k=>[k,this.makeBuffer([],[])]));}
      const recorded=window.AeroReplay.search(result,Math.floor(this.routeStep));
      const state=this.finalOnly?window.AeroReplay.search(result,result.trace.length):recorded;
      this.searchState=recorded;
      const airports=Object.fromEntries(this.net.airports.map(a=>[a.code,a]));
      const segment=(key,p,q,width,color)=>{
        const tangent=vec.norm(vec.sub(q,p));
        const normal=vec.norm(vec.add(p,q));
        const perpendicular=vec.norm(vec.cross(tangent,normal));
        const d=vec.mul(perpendicular,width);
        const corners=[vec.add(p,d),vec.sub(p,d),vec.add(q,d),vec.sub(q,d)];
        P[key].push(...corners[0],...corners[1],...corners[2],...corners[2],...corners[1],...corners[3]);
        for(let i=0;i<6;i++)C[key].push(...color);
      };
      const ribbon=(a,b,key,color,width,alt=.10,samples=24)=>{
        if(!airports[a]||!airports[b])return;
        for(let i=0;i<samples;i++){
          const p=curve(airports[a],airports[b],i/samples,alt);
          const q=curve(airports[a],airports[b],(i+1)/samples,alt);
          segment(key,p,q,width,color);
        }
      };
      const chain=(path,key,color,width,alt,samples)=>{
        for(let i=0;i<path.length-1;i++)ribbon(path[i],path[i+1],key,color,width,alt,samples);
      };
      // Explored-but-unselected corridors are *visible* during the search, not 1px lines.
      for(const e of (this.finalOnly?[]:state.discovered.slice(-30)))ribbon(e.from,e.node,'candidates',[.76,.58,1],.010,.095,10);
      for(const e of (this.finalOnly?[]:state.rejected.slice(-6)))ribbon(e.from,e.node,'rejected',[1,.30,.27],.016,.115,12);
      for(const e of (this.finalOnly?[]:state.explored)){const a=airports[e.node];if(a){P.visited.push(...sph(a.lat,a.lon,1.12));C.visited.push(...COLORS.gold);}}
      for(const path of (this.finalOnly?[]:state.completedLegs)){chain(path,'activeHalo',[.08,.15,.12],.030,.12,18);chain(path,'active',[.72,.93,.48],.019,.122,18);}
      if(!state.complete && state.activePath.length>1){
        chain(state.activePath,'activeHalo',[.08,.16,.13],.051,.17,26);
        chain(state.activePath,'active',[.86,1,.33],.034,.173,26);
      }
      if(!state.complete && state.current&&airports[state.current]){
        const a=airports[state.current];P.focus.push(...sph(a.lat,a.lon,1.194));C.focus.push(...COLORS.lime);
      }
      // The definitive orange itinerary is awarded ONLY after the actual trace ends.
      if(state.complete && result.path?.length>1){
        chain(result.path,'halo',[.04,.11,.10],.041,.085,42);
        chain(result.path,'border',[.99,.96,.78],.031,.087,42);
        chain(result.path,'finished',[1,.38,.17],.021,.089,42);
      }
      const marks=result.waypoints||[this.routes.start,this.routes.goal];
      for(const [i,code] of marks.entries()){
        const a=airports[code];if(!a)continue;
        P.endpoints.push(...sph(a.lat,a.lon,1.15));
        C.endpoints.push(...(i===0?COLORS.lime:i===marks.length-1?COLORS.orange:COLORS.gold));
      }
      return Object.fromEntries(Object.keys(P).map(k=>[k,this.makeBuffer(P[k],C[k])]));
    }
    // Airport construction: low-poly boxes, runway slabs, terminal, tower, stripes.
    buildAirport(){const tris=[],colors=[],lines=[],lineColors=[];
      const triangle=(a,b,c,col)=>{tris.push(...a,...b,...c);colors.push(...col,...col,...col);};
      const quad=(a,b,c,d,col)=>{triangle(a,b,c,col);triangle(a,c,d,col);};
      const box=(x,y,z,w,h,d,col)=>{
        const x1=x-w/2,x2=x+w/2,y1=y,y2=y+h,z1=z-d/2,z2=z+d/2;
        quad([x1,y2,z1],[x2,y2,z1],[x2,y2,z2],[x1,y2,z2],col);
        const side=col.map(v=>v*.75);
        quad([x1,y1,z1],[x2,y1,z1],[x2,y2,z1],[x1,y2,z1],side);
        quad([x2,y1,z2],[x1,y1,z2],[x1,y2,z2],[x2,y2,z2],side);
        quad([x1,y1,z2],[x1,y1,z1],[x1,y2,z1],[x1,y2,z2],side);
        quad([x2,y1,z1],[x2,y1,z2],[x2,y2,z2],[x2,y2,z1],side);
      };
      quad([-1.8,-.14,-1.5],[1.8,-.14,-1.5],[1.8,-.14,1.5],[-1.8,-.14,1.5],[.22,.26,.23]);
      for(let x=-1.75;x<=1.75;x+=.25){lines.push(x,-.132,-1.48,x,-.132,1.48);lineColors.push(...COLORS.muted,...COLORS.muted);}
      for(let z=-1.45;z<=1.45;z+=.25){lines.push(-1.77,-.132,z,1.77,-.132,z);lineColors.push(...COLORS.muted,...COLORS.muted);}
      const runway=[{z:-.62,type:'horizontal'},{z:.15,type:'horizontal'},{x:1.11,type:'vertical'}];
      for(const r of runway){if(r.type==='horizontal'){
        box(-.22,-.128,r.z,2.80,.024,.20,[.13,.14,.14]);
        for(let x=-1.48;x<1.06;x+=.21)box(x,-.102,r.z,.11,.006,.012,[.84,.81,.71]);
        for(let side of [-1,1]){box(-.22,-.101,r.z+side*.085,2.75,.002,.008,[.65,.69,.58]);}
      }else{
        box(r.x,-.128,-.14,.20,.024,2.7,[.14,.15,.14]);
        for(let z=-1.4;z<1.13;z+=.21)box(r.x,-.102,z,.012,.006,.11,[.84,.81,.71]);
      }}
      // Taxiways & aprons
      box(-.9,-.128,.70,1.54,.018,.18,[.42,.37,.29]);
      box(-1.57,-.125,.05,.16,.018,1.42,[.42,.37,.29]);
      box(.55,-.128,.71,1.19,.020,.18,[.42,.37,.29]);
      // Terminal buildings, tall air traffic control tower, hangars
      box(-1.05,-.10,1.14,.84,.29,.42,[.72,.63,.48]);
      box(-.38,-.10,1.15,.43,.21,.40,[.73,.60,.43]);
      box(.34,-.10,1.14,.36,.17,.40,[.61,.57,.45]);
      box(-.54,-.10,1.28,.095,.79,.095,[.70,.72,.62]);
      box(-.54,.67,1.28,.25,.12,.25,[.98,.56,.36]);
      box(-.54,.78,1.28,.32,.035,.32,[.95,.85,.61]);
      for(let i=0;i<7;i++){box(-1.5+i*.27,-.085,.87,.09,.012,.09,[.84,.79,.60]);}
      for(let x=-1.4;x<1.4;x+=.35){box(x,-.12,-1.29,.09,.022,.09,[.96,.61,.35]);}
      return {mesh:this.makeBuffer(tris,colors),lines:this.makeBuffer(lines,lineColors)};
    }
    makeAirportPlanes(){const positions=[],colors=[];
      const rows=this.schedule?.flights||[];
      const assignment=this.schedule?.annealing?.assignment||this.schedule?.csp?.assignment||{};
      const demoRows=rows.length?rows.slice(0,24):Array.from({length:11},(_,i)=>({id:String(i),type:i%2?'DEP':'ARR'}));
      function triangle(a,b,c,col){positions.push(...a,...b,...c);colors.push(...col,...col,...col);}
      for(let i=0;i<demoRows.length;i++){
        const f=demoRows[i],slot=assignment[f.id];let runway=slot?.runway||['RWY 09','RWY 27','RWY 18'][i%3];
        let minute=slot?slot.minute:(i*9)%105;
        const phase=((this.simTime-minute+15+125)%125)-15;
        if(phase<-9||phase>16)continue;
        const progress=Math.max(0,Math.min(1,(phase+9)/25));
        const x=runway==='RWY 18'?1.11:-1.55+progress*2.7;
        const z=runway==='RWY 09'?-.62:runway==='RWY 27'?.15:-1.4+progress*2.55;
        const heading=(f.type==='ARR'?-1:1);
        const col=(f.type==='ARR')?COLORS.lime:COLORS.orange;
        const y=-.05+Math.max(0,Math.sin(progress*Math.PI))*0.04;
        const nose=runway==='RWY 18'?[0,0,.09*heading]:[.09*heading,0,0];
        const wing=runway==='RWY 18'?[.061,0,0]:[0,0,.061];
        const center=[x,y,z],front=vec.add(center,nose),back=vec.sub(center,vec.mul(nose,.8));
        const l=vec.add(center,wing),r=vec.sub(center,wing);
        triangle(front,l,back,col);triangle(front,back,r,col);
        triangle(vec.sub(center,vec.mul(nose,.5)),vec.add(center,vec.mul(wing,.65)),vec.sub(center,vec.mul(nose,1.05)),COLORS.white);
      }
      return this.dynamicBuffer('dynamicAirportPlanes',positions,colors);
    }
    setUniforms(size=1,alpha=1,point=0,shade=0){const gl=this.gl,u=this.uni;
      gl.uniform2f(u.u_rotation,this.yaw,this.pitch);
      gl.uniform1f(u.u_distance,this.distance);gl.uniform1f(u.u_aspect,this.canvas.width/this.canvas.height);
      gl.uniform1f(u.u_shift,this.shift);gl.uniform1f(u.u_size,size*Math.min(window.devicePixelRatio||1,1.65));
      gl.uniform1f(u.u_alpha,alpha);gl.uniform1f(u.u_point,point);gl.uniform1f(u.u_shade,shade);
    }
    draw(geo,primitive,size=1,alpha=1,point=0,shade=0){if(!geo||geo.count===0)return;
      const gl=this.gl;this.setUniforms(size,alpha,point,shade);
      gl.bindBuffer(gl.ARRAY_BUFFER,geo.p);gl.enableVertexAttribArray(this.atPos);gl.vertexAttribPointer(this.atPos,3,gl.FLOAT,false,0,0);
      gl.bindBuffer(gl.ARRAY_BUFFER,geo.c);gl.enableVertexAttribArray(this.atRGB);gl.vertexAttribPointer(this.atRGB,3,gl.FLOAT,false,0,0);
      gl.drawArrays(primitive,0,geo.count);
    }
    staticFlightPath(){const network=this.net;if(!network||!this.routes)return null;
      const r=this.routes.results?.[this.routeMethod];if(!r||r.path.length<2||!this.searchState?.complete)return null;
      const map=Object.fromEntries(network.airports.map(a=>[a.code,a]));
      const path=r.path;
      const step=(this.sceneTime*0.1*this.speed)%(path.length-1);
      const idx=Math.floor(step),t=step-idx;
      return {position:curve(map[path[idx]],map[path[idx+1]],t,.11),ahead:curve(map[path[idx]],map[path[idx+1]],Math.min(1,t+.008),.11)};
    }
    makeGlobePlane(){const step=this.staticFlightPath();if(!step)return null;
      const p=step.position,t=vec.norm(vec.sub(step.ahead,p)),up=vec.norm(p),wing=vec.norm(vec.cross(t,up));
      const front=vec.add(p,vec.mul(t,.065)),rear=vec.sub(p,vec.mul(t,.055));
      const wingL=vec.add(p,vec.mul(wing,.027)),wingR=vec.sub(p,vec.mul(wing,.027));
      const tail=vec.sub(p,vec.mul(t,.032));
      const P=[...front,...wingL,...rear,...front,...rear,...wingR,...tail,...vec.add(tail,vec.mul(wing,.015)),...rear];
      return this.dynamicBuffer('dynamicGlobePlane',P,colorArr(COLORS.lime,9));
    }
    render(timestamp){if(document.hidden)return;
      requestAnimationFrame(this.frame);
      if(!this.running && this.lastFrame && timestamp-this.lastFrame < 1000/18)return;
      const cap=1000/this.targetFPS;
      if(this.lastFrame && timestamp-this.lastFrame<cap)return;
      const dt=this.lastFrame?Math.min(.06,(timestamp-this.lastFrame)/1000):0;
      this.lastFrame=timestamp;
      if(this.running){this.sceneTime+=dt;this.simTime=(this.simTime+dt*2.15*this.speed)%127;}
      this.resize();const gl=this.gl;gl.viewport(0,0,this.canvas.width,this.canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      if(this.mode==='globe'){
        gl.enable(gl.DEPTH_TEST);
        this.draw(this.staticGlobe.sphere,gl.TRIANGLES,1,1,0,1);
        this.draw(this.staticGlobe.grid,gl.LINES,1,.25);
        if(this.netGeo){if(!this.finalOnly){this.draw(this.netGeo.corridors,gl.LINES,1,.16);this.draw(this.netGeo.blocked,gl.LINES,1,.38);}
          this.draw(this.netGeo.dots,gl.POINTS,4.4,1,1);}
        if(this.drawGeo){
          this.draw(this.drawGeo.candidates,gl.TRIANGLES,1,.68);
          this.draw(this.drawGeo.rejected,gl.TRIANGLES,1,.92);
          this.draw(this.drawGeo.activeHalo,gl.TRIANGLES,1,.95);
          this.draw(this.drawGeo.active,gl.TRIANGLES,1,1);
          this.draw(this.drawGeo.halo,gl.TRIANGLES,1,.88);
          this.draw(this.drawGeo.border,gl.TRIANGLES,1,1);
          this.draw(this.drawGeo.finished,gl.TRIANGLES,1,1);
          this.draw(this.drawGeo.visited,gl.POINTS,10,.95,1);
          if(this.drawGeo.focus?.count)this.draw(this.drawGeo.focus,gl.POINTS,22+3*Math.sin(this.sceneTime*6),1,1);
          this.draw(this.drawGeo.endpoints,gl.POINTS,18,1,1);}
        if(this.running){const p=this.makeGlobePlane();if(p)this.draw(p,gl.TRIANGLES,1,1);}
      }else{
        this.draw(this.airportGeo.mesh,gl.TRIANGLES,1,1);
        this.draw(this.airportGeo.lines,gl.LINES,1,.34);
        const planeMesh=this.makeAirportPlanes();this.draw(planeMesh,gl.TRIANGLES,1,1);
        if(this.previewGeo){this.draw(this.previewGeo.dots,gl.POINTS,12,1,1);this.draw(this.previewGeo.focus,gl.POINTS,20,1,1);}
      }
      if(timestamp-this.lastLabels>200){this.updateLabels();this.lastLabels=timestamp;}
    }
    project(p){const sy=Math.sin(this.yaw),cy=Math.cos(this.yaw),sp=Math.sin(this.pitch),cp=Math.cos(this.pitch);
      const x=cy*p[0]+sy*p[2],z=-sy*p[0]+cy*p[2],y=cp*p[1]-sp*z,z2=sp*p[1]+cp*z;
      const depth=this.distance-z2;if(depth<.1)return null;
      const w=this.canvas.clientWidth,h=this.canvas.clientHeight;
      return {x:w/2+(x+this.shift)*1.78*h/(depth*2),y:h/2-y*1.78*h/(depth*2),front:z2>-.10};
    }
    updateLabels(){const host=document.getElementById('sceneLabels');if(!host)return;
      if(this.mode!=='globe'||!this.net){host.innerHTML='';return;}
      const labels=[];
      const active=this.routes?.results?.[this.routeMethod];
      const featured=this.routes?(this.finalOnly?[...(active?.path||[])]:[...(active?.waypoints||[this.routes.start,this.routes.goal]), ...(this.searchState?.current?[this.searchState.current]:[]),'MAA','DEL','BOM','BLR','SIN']):['MAA','DEL','BOM','BLR','SIN'];
      const uniq=[...new Set(featured)];const map=Object.fromEntries(this.net.airports.map(a=>[a.code,a]));
      for(const code of uniq){const a=map[code];if(!a)continue;const pos=this.project(sph(a.lat,a.lon,1.11));
        if(pos&&pos.front&&pos.x>35&&pos.x<this.canvas.clientWidth-40&&pos.y>35&&pos.y<this.canvas.clientHeight-35){
          const className=this.routes&&code===this.routes.start?'origin':this.routes&&code===this.routes.goal?'destination':'';
          labels.push(`<span class="scene-label ${className}" style="left:${pos.x.toFixed(1)}px;top:${(pos.y-12).toFixed(1)}px">${code}</span>`);
        }
      }
      host.innerHTML=labels.join('');
    }
  }
  window.AeroScene=AeroScene;
})();
