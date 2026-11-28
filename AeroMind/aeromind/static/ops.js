/* AEROMIND V5 — airport operations and replayable AI evidence. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const minute=m=>{m=Math.max(0,Math.round(m));return `${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`};
const LEVELS=['training','busy','peak','gridlock','extreme'];
const savedLabels=(()=>{try{return localStorage.getItem('aeromind.labels')}catch{return null}})();
const st={level:'busy',seed:22,closure:'',data:null,selected:null,filter:'all',dock:'csp',workspace:'gate',running:true,speed:1,time:0,maxTime:200,lastFrame:0,method:'astar',searches:null,searchStep:0,searchRunning:false,cspStep:0,cspRunning:false,annealStep:0,annealRunning:false,globalRoutes:null,globalOrigin:'IXM',globalGoal:'GAU',globalVia1:'',globalVia2:'',globalManual:false,globalScenario:'clear',globalMethod:'astar',globalStep:0,globalPlaying:false,gatePlanning:false,globalAirports:[],routeOptionsReady:false,busy:false,labelMode:(savedLabels==='callsigns'?'callsigns':'numbers'),planMode:'baseline',globalOnly:false};
let renderer=null,globe=null,lastListUpdate=0,session=0;
function flightName(id,compact=false){const f=st.data?.flights?.find(x=>x.id===id);return st.labelMode==='numbers'&&f?(compact?'#'+(f.index+1):'Flight '+(f.index+1)):id;}
function displayData(){const d=st.data;if(!d?.solved||st.planMode!=='baseline')return d;
 return {...d,assignment:d.baseline_assignment,taxi_paths:d.baseline_taxi_paths,
  departures:d.baseline_departures,departure_paths:d.baseline_departure_paths};}
function applyPlan(mode){if(!st.data?.solved)return;
 if(st.gatePlanning){st.cspRunning=false;st.gatePlanning=false;st.cspStep=st.data.csp.trace.length;
  renderer.setPlanningReplay(null);updateGateHud();st.running=true;$('play').textContent='Ⅱ';}
 st.planMode=mode==='optimized'?'optimized':'baseline';renderer.setData(displayData());renderer.setLabelMode(st.labelMode);
 renderer.setTime(st.time);renderer.select(st.selected);renderSummary();renderFlightList();renderDock();loadSearch();
 showToast(st.planMode==='optimized'?'Showing Simulated Annealing best feasible schedule':'Showing original CSP feasible schedule');}
const api=async(url,body)=>{const r=await fetch(url,{method:body?'POST':'GET',headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});if(!r.ok){let detail='Request failed';try{detail=(await r.json()).detail||detail}catch(e){}throw Error(typeof detail==='string'?detail:JSON.stringify(detail))}return r.json()};
const showToast=(msg)=>{let e=$('toast');e.textContent=msg;e.hidden=false;clearTimeout(showToast.timer);showToast.timer=setTimeout(()=>e.hidden=true,4400)};
const busy=b=>{st.busy=b;$('generate').disabled=b;$('generate').querySelector('span').textContent=b?'COMPUTING PLAN...':'RUN GATE ALGORITHM'};
function updateLevel(){let idx=LEVELS.indexOf(st.level),cfg=st.data?.level===st.level?st.data?.difficulty:null;
 $('levelBadge').textContent=`0${idx+1} / 05`;
 const presets={training:'9 aircraft · 14 gates',busy:'18 aircraft · 11 gates',peak:'30 aircraft · 8 gates',gridlock:'43 aircraft · 6 gates',extreme:'58 aircraft · 5 gates'};
 $('pressureDescription').textContent=presets[st.level];$('difficultyTrack').querySelectorAll('span').forEach((el,i)=>el.classList.toggle('on',i<=idx));
 }
async function generate(){if(st.busy)return;let token=++session;busy(true);$('mapStatus').textContent='PYTHON / SOLVING CONSTRAINTS';$('engineMessage').textContent='Search for a feasible runway + gate allocation is running';
 try{
 const result=await api('/api/operations/generate',{level:st.level,seed:st.seed,runway_closed:st.closure||null,iterations:st.level==='extreme'?170:340});
 if(token!==session)return;
 st.data=result;st.planMode='baseline';renderer.setData(displayData());renderer.setLabelMode(st.labelMode);st.searches=null;st.selected=result.flights?.[0]?.id||null;st.searchStep=0;st.cspStep=0;st.annealStep=0;st.searchRunning=false;st.cspRunning=false;st.gatePlanning=false;
 st.time=Math.max(0,Math.round((result.flights?.[Math.floor(result.flights.length/4)]?.preferred||18)+3));
 const last=result.solved?Math.max(...result.flights.map(f=>Math.max(result.departures[f.id].takeoff+6,result.baseline_departures[f.id].takeoff+6))):150;
 st.maxTime=Math.ceil((last+5)/10)*10;$('timeline').max=st.maxTime;$('timeline').value=st.time;$('endClock').textContent=`END ${minute(st.maxTime)}`;
 if(result.solved){st.gatePlanning=true;st.cspRunning=true;st.cspStep=0;st.running=false;renderer.setPlanningReplay(window.AeroReplay.gate(result.csp.trace,0));updateGateHud();renderer.select(st.selected);$('play').textContent='▶';$('mapStatus').textContent='CSP / FINDING GATE ASSIGNMENTS';$('engineMessage').textContent=`CSP ${result.csp.expanded} states · A* taxi routing · annealing ${result.annealing.iterations} iterations`;
 showToast(`CSP ready: ${result.csp.trace.length} recorded decisions — showing search before final plan`);
 }else{$('mapStatus').textContent='NO FEASIBLE PLAN';$('engineMessage').textContent=result.reason||'Constraint search did not find a valid plan';showToast('No feasible schedule under these constraints');}
 renderSummary();renderFlightList();renderDock();if(result.solved)await loadSearch();
 if(st.workspace==='lab')window.AeroMindExperiments?.scenarioChanged();
 }catch(e){console.error(e);$('engineMessage').textContent=e.message;showToast('Planning error: '+e.message);}
 finally{if(token===session)busy(false)}
}
function renderSummary(){const d=st.data;if(!d?.solved){for(const id of ['metricFlights','metricGates','metricDelay','metricOnTime','boardSolved'])$(id).textContent='—';return;}
 $('metricFlights').textContent=d.metrics.flights;$('metricGates').textContent=d.metrics.gates;
 const active=displayData(),delays=d.flights.map(f=>active.assignment[f.id].landing-f.preferred);
 $('metricDelay').textContent=st.gatePlanning?'SEARCH':(delays.reduce((a,b)=>a+b,0)/delays.length).toFixed(2)+'m';
 $('metricOnTime').textContent=st.gatePlanning?'PENDING':delays.filter(x=>x<=5).length;
 $('boardSolved').textContent=st.gatePlanning?`${Object.keys(window.AeroReplay.gate(d.csp.trace,st.cspStep).assignment).length}/${d.flights.length}`:d.flights.length+'/'+d.flights.length;
}
function flightStatus(f){const d=st.data;if(!d?.solved)return {status:'UNPLANNED',active:false};
 const p=renderer.positions[f.id];if(p)return {status:p.status,active:true};
 const a=displayData().assignment[f.id];return {status:st.time<a.landing-13?'QUEUED':'COMPLETED',active:false};
}
function renderFlightList(){const d=st.data,host=$('flightList');if(!d?.solved){host.innerHTML=`<div class="empty-message">No valid flight plan. Change difficulty or reopen the runway.</div>`;return;}
 let flights=[...d.flights].sort((a,b)=>d.assignment[a.id].landing-d.assignment[b.id].landing);
 if(st.filter==='active')flights=flights.filter(f=>flightStatus(f).active);
 if(st.filter==='delayed')flights=flights.filter(f=>d.assignment[f.id].landing-f.preferred>5);
 host.innerHTML=flights.map(f=>{const p=d.assignment[f.id],s=flightStatus(f),delay=p.landing-f.preferred;
 return `<button type="button" class="flight-row ${st.selected===f.id?'selected':''}" data-flight="${esc(f.id)}"><div><div class="flight-name">${esc(flightName(f.id))} <span class="flight-status ${delay>5?'delayed':''}">${st.gatePlanning?'PLANNING':esc(s.status)}</span></div><div class="flight-meta">${esc(f.origin.toUpperCase())} / ${f.weight} · ${st.gatePlanning?'AWAITING CSP':minute(p.landing)}</div></div><div class="flight-assignment"><strong>${st.gatePlanning?'—':p.gate}</strong><small>${st.gatePlanning?'NOT YET COMMITTED':p.runway+' · +'+delay+'m'}</small></div></button>`}).join('')||'<div class="empty-message">No flights match this filter at the current time.</div>';
}
async function selectFlight(fid){if(st.gatePlanning)return;if(!st.data?.solved||!displayData().assignment[fid])return;st.selected=fid;renderer.select(fid);st.searchStep=0;st.searchRunning=false;renderFlightList();renderDock();await loadSearch();if(st.workspace==='lab')window.AeroMindExperiments?.scenarioChanged();}
async function loadSearch(){if(!st.data?.solved||!st.selected)return;const chosen=st.selected,p=displayData().assignment[chosen];
 try{const result=await api('/api/operations/taxi-compare',{level:st.level,start:'EXIT_'+p.runway,goal:p.gate});
 if(chosen!==st.selected)return;
 st.searches=result.results;st.searchStep=0;renderer.setSearch(st.searches[st.method],0);if(st.dock==='search')renderDock();
 }catch(e){console.error(e);showToast('Taxi search unavailable: '+e.message)}
}
function refreshSearch(){if(!st.searches)return;const r=st.searches[st.method];st.searchStep=Math.max(0,Math.min(st.searchStep,r.trace.length));renderer.setSearch(r,st.searchStep);if(st.dock==='search')renderDock();}
const makeStat=(title,value,detail)=>`<div class="insight-card"><span>${esc(title)}</span><strong>${esc(value)}</strong><p>${esc(detail)}</p></div>`;
function flightDock(){const d=displayData();if(!d?.solved)return `<p class="dock-note">No plan found. Select a different airport scenario and press REPLAN.</p>`;
 const f=d.flights.find(x=>x.id===st.selected)||d.flights[0],p=d.assignment[f.id],path=d.taxi_paths[f.id],s=flightStatus(f);
 return `<div class="insight-grid">
 ${makeStat('SELECTED AIRCRAFT',flightName(f.id),`${f.airline} · ${f.weight} · ${f.id}`)}
 ${makeStat('ASSIGNED STAND',p.gate,`Gate ${d.graph.gates.find(g=>g.id===p.gate)?.type||'STANDARD'} · runway ${p.runway}`)}
 ${makeStat('LANDING SLOT',minute(p.landing),`Preferred ${minute(f.preferred)} · +${p.landing-f.preferred} min`)}
 ${makeStat('TAKEOFF SLOT',minute(d.departures[f.id]?.takeoff??0),`After outbound A* taxi · ${s.status}`)}
 </div><div class="dock-note" style="margin-top:12px"><strong>Full ground journey:</strong> landing on ${p.runway} → <span class="text-inbound">LIME inbound A* taxi (${path.nodes.length} nodes)</span> → parked at ${p.gate} → pushback → <span class="text-outbound">CYAN outbound A* taxi (${d.departure_paths[f.id]?.nodes?.length||0} nodes)</span> → runway threshold → line-up → takeoff roll → climb. <strong>${st.planMode==='baseline'?'CSP baseline':'Annealing-optimized schedule'}</strong>. Departure runway times are reserved around other arrivals and takeoffs.</div>`;
}
function searchDock(){const r=st.searches?.[st.method];if(!r)return `<div class="dock-note">Select a flight to calculate and inspect its A*, UCS and Greedy taxi searches.</div>`;
 const current=r.trace[Math.min(st.searchStep,r.trace.length-1)];
 const cells=['ucs','astar','greedy'].map(m=>{const s=st.searches[m];return `<button class="inline-button ${m===st.method?'active':''}" data-method="${m}">${m.toUpperCase()} · ${s.expanded} states</button>`}).join('');
 return `<div class="dock-bits">${cells}<button class="inline-button" id="tracePlay">${st.searchRunning?'Ⅱ PAUSE':'▶ REPLAY'}</button><input class="trace-slider" id="traceSlider" type="range" min="0" max="${r.trace.length}" value="${st.searchStep}"/>
 <span class="metrics-minor">${st.searchStep}/${r.trace.length}</span></div>
 <div class="trace-step" style="margin-top:8px"><strong>${esc(current?.node||'Ready to search')}</strong> · ${st.searchStep===0?'Press REPLAY to watch the frontier expand.':esc(current?.explanation||'Goal reached.')}
 &nbsp; Path: ${esc(r.path.join(' → '))} · Cost ${r.cost?.toFixed(3)} · Peak frontier ${r.peak_frontier} · Python ${r.time_ms} ms</div>`;
}
function cspDock(){const d=st.data;if(!d?.solved)return `<p class="dock-note">Generate a scenario to see the gate constraint solver.</p>`;
 const state=window.AeroReplay.gate(d.csp.trace,st.cspStep),e=state.last;
 const narration=!e?'Start: no aircraft have a gate yet. Each candidate is tested against separation and stand-occupancy constraints.':
 e.event==='domain'?`DOMAIN ${flightName(e.flight)}: checking ${e.gate_count} compatible gates, ${e.runway_count} runway(s), from ${minute(e.first_slot)} to ${minute(e.last_slot)}.`:
 e.event==='assign'?`ASSIGN ${flightName(e.flight)} to ${e.gate} on ${e.runway} at ${minute(e.landing)}. The gate lights up GREEN because this candidate is valid so far.`:
 e.event==='reject'?`REJECT ${flightName(e.flight)} at ${e.gate}: ${e.reason}. The candidate flashes RED and is pruned.`:
 `BACKTRACK ${flightName(e.flight)}: remove ${e.gate}, because ${e.reason}. The previous stand becomes available again.`;
 const trail=state.recent.map(x=>`<span class="decision-pill ${esc(x.event)}">${esc(x.event.toUpperCase())} · ${esc(flightName(x.flight||'DOMAIN'))} ${esc(x.gate||'')} ${esc(x.reason||'')}</span>`).join('');
 return `<div class="dock-bits"><span class="trace-title">GATE SEARCH · ${state.complete?'FEASIBLE PLAN FOUND':'LIVE CSP DECISIONS'}</span><button id="cspPlay" class="inline-button">${st.cspRunning?'Ⅱ PAUSE':'▶ PLAY'}</button>
 <input type="range" class="trace-slider" id="cspSlider" min="0" max="${state.total}" value="${state.step}"/><span class="metrics-minor">${state.step}/${state.total}</span></div>
 <div class="gate-live-count"><b>${Object.keys(state.assignment).length}</b> temporarily assigned &nbsp; <b>${state.counts.reject}</b> demonstrated rejections &nbsp; <b>${state.counts.backtrack}</b> demonstrated undos</div>
 <div class="trace-step"><strong>${esc(narration)}</strong><div class="decision-trail">${trail}</div>
 <small>Python totals: ${d.csp.expanded} expanded, ${d.csp.rejections} tested candidates rejected, ${d.csp.backtracks} backtracks, ${d.csp.time_ms} ms. The animation uses the recorded Python trace; it does not fabricate extra decisions.</small></div>`;
}
function chartSVG(history){if(!history?.length)return '';
 let lo=Math.min(...history.map(x=>x.best)),hi=Math.max(...history.map(x=>x.best));let span=Math.max(1,hi-lo);
 const pts=history.map((e,i)=>`${(i/(history.length-1||1)*490).toFixed(1)},${(50-(e.best-lo)/span*44).toFixed(1)}`).join(' ');
 return `<svg class="mini-chart" viewBox="0 0 500 57" preserveAspectRatio="none" aria-label="Real simulated annealing best objective graph"><path d="M1 50H499 M1 28H499 M1 6H499" fill="none" stroke="#c8d6c1" stroke-width="1"/><polyline points="${pts}" fill="none" stroke="#f06b4a" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}
function annealDock(){const d=st.data;if(!d?.solved)return '<p class="dock-note">Generate a schedule first.</p>';
 const a=d.annealing,h=a.history,at=h[Math.min(Math.floor(st.annealStep),h.length-1)]||h[0];
 const better=a.initial_objective-a.objective,pct=a.initial_objective?100*better/a.initial_objective:0;
 const changed=d.flights.filter(f=>{const before=d.baseline_assignment[f.id],after=d.assignment[f.id];return before.landing!==after.landing||before.gate!==after.gate||before.runway!==after.runway;});
 const chosen=changed.slice(0,4).map(f=>{const prev=d.baseline_assignment[f.id],next=d.assignment[f.id];return `<span class="schedule-change">${esc(flightName(f.id))}: ${esc(prev.gate)} ${minute(prev.landing)} → ${esc(next.gate)} ${minute(next.landing)}</span>`;}).join('');
 return `<div class="opt-summary"><div class="opt-explanation"><strong>WHAT DOES OPTIMIZATION CHANGE?</strong><p>The CSP solver finds any <b>valid</b> runway-and-gate assignment. Simulated Annealing tries alternative feasible gate, runway and landing-time choices to minimize <b>priority-weighted delay + 5 × A* taxi cost</b>. It never deliberately accepts a schedule that breaks modeled runway or stand constraints.</p>
 <div class="opt-controls"><button id="showBaseline" class="inline-button ${st.planMode==='baseline'?'active':''}">VIEW CSP BASELINE</button><button id="showOptimized" class="inline-button ${st.planMode==='optimized'?'active':''}">APPLY OPTIMIZED SCHEDULE</button><button id="annealPlay" class="inline-button">${st.annealRunning?'Ⅱ PAUSE':'▶ REPLAY OPTIMIZATION'}</button></div></div>
 <div class="opt-performance"><div><small>BEFORE / CSP</small><b>${a.initial_objective.toFixed(1)}</b></div><div><small>AFTER / ANNEALING</small><b>${a.objective.toFixed(1)}</b></div><div><small>SAVINGS</small><b>${better.toFixed(1)} <em>(${pct.toFixed(1)}%)</em></b></div><div><small>FLIGHTS CHANGED</small><b>${changed.length} / ${d.flights.length}</b></div></div></div>
 <div class="opt-playback"><div class="opt-chart">${chartSVG(h)}</div><input class="trace-slider" id="annealSlider" type="range" min="0" max="${Math.max(0,h.length-1)}" value="${Math.floor(st.annealStep)}"/><span class="metrics-minor">Iteration ${at.iteration}/${a.iterations} · ${esc(at.event.toUpperCase())} · Temp ${at.temperature.toFixed(2)} · Best ${at.best.toFixed(1)}</span></div>
 <div class="opt-changes">${chosen||'No improvement found in this seed; the feasible CSP schedule is retained.'}<small>${a.feasible_moves} feasible candidates, ${a.accepted} accepted, ${a.improvements} best-score improvements. Optimization is not guaranteed to beat every baseline.</small></div>`;
}
function cleanRouteDiagram(path){const A=Object.fromEntries((st.globalRoutes?.network?.airports||[]).map(a=>[a.code,a]));
 const nodes=path.map(code=>A[code]).filter(Boolean);if(nodes.length<2)return '<div class="clean-placeholder">No route available</div>';
 const unwrapped=[];for(const a of nodes){let x=a.lon;if(unwrapped.length){const prev=unwrapped.at(-1).x;while(x-prev>180)x-=360;while(x-prev< -180)x+=360;}unwrapped.push({x,y:a.lat,code:a.code});}
 let minX=Math.min(...unwrapped.map(a=>a.x)),maxX=Math.max(...unwrapped.map(a=>a.x)),minY=Math.min(...unwrapped.map(a=>a.y)),maxY=Math.max(...unwrapped.map(a=>a.y));
 const spanX=Math.max(13,maxX-minX),spanY=Math.max(12,maxY-minY),xx=a=>20+(a.x-minX)/spanX*480,yy=a=>144-(a.y-minY)/spanY*121;
 const pts=unwrapped.map(a=>`${xx(a).toFixed(1)},${yy(a).toFixed(1)}`).join(' ');
 const dots=unwrapped.map((a,i)=>{const important=i===0||i===unwrapped.length-1||((i%Math.max(1,Math.ceil(unwrapped.length/6)))===0);return `<circle cx="${xx(a).toFixed(1)}" cy="${yy(a).toFixed(1)}" r="${important?5.8:3}" fill="${i===0?'#c5ff6c':i===unwrapped.length-1?'#ff7751':'#ffffff'}" stroke="#1a3429" stroke-width="2"/>${important?`<text x="${xx(a).toFixed(1)}" y="${(yy(a)-11).toFixed(1)}" text-anchor="middle" fill="#fbfaeb" font-size="11" font-weight="700">${esc(a.code)}</text>`:''}`;}).join('');
 return `<svg class="route-clean-svg" viewBox="0 0 520 166" role="img" aria-label="Only the computed final itinerary; no explored or rejected paths"><rect width="520" height="166" rx="10" fill="#213c30"/><g stroke="#7d9b8060" stroke-width=".6">${[35,68,101,134].map(y=>`<line x1="0" y1="${y}" x2="520" y2="${y}"/>`).join('')}${[70,150,230,310,390,470].map(x=>`<line x1="${x}" y1="0" x2="${x}" y2="166"/>`).join('')}</g><polyline points="${pts}" fill="none" stroke="#162a20" stroke-width="14" stroke-linejoin="round" stroke-linecap="round"/><polyline points="${pts}" fill="none" stroke="#fff1b4" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"/><polyline points="${pts}" fill="none" stroke="#ff754e" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>${dots}</svg>`;
}
function globalDock(){
 const r=st.globalRoutes?.results?.[st.globalMethod];
 if(!r)return `<div class="dock-note">Choose departure, destination and weather. Press SEARCH FLIGHT ROUTES to watch the algorithm work.</div>`;
 const state=window.AeroReplay.search(r,st.globalStep),e=state.last;
 const completed=state.complete;
 const legs=(r.legs||[]).map((leg,i)=>`<span class="leg-chip">LEG ${i+1} · ${esc(leg.start)} → ${esc(leg.goal)}</span>`).join('');
 return `<div class="route-readout"><div class="route-result-primary"><div class="route-readout-title">${esc(st.globalMethod.toUpperCase())} / ${completed?'ROUTE FOUND':'EXPLORING AIRPORT GRAPH'}</div>
 <b>${esc((completed?r.path:state.activePath).join(' → ')||(e?'Evaluating '+e.node:'Waiting to expand departure airport'))}</b>
 <div class="leg-chips">${legs}</div></div>
 <div class="route-numbers"><div><small>${completed?'FINAL COST':'BEST CANDIDATE'}</small><strong>${completed?(r.cost===null?'—':r.cost.toFixed(1)+' min'):(e?.g!==undefined?e.g+' min':'—')}</strong></div>
 <div><small>EXPANDED SO FAR</small><strong>${state.expanded}</strong></div><div><small>PRUNED SO FAR</small><strong>${state.pruned}</strong></div><div><small>PYTHON COMPUTATION</small><strong>${r.time_ms}<em> ms</em></strong></div></div>
 <div class="route-step-explain"><span class="event-tag ${esc(e?.event||'ready')}">${esc((e?.event||'ready').toUpperCase())}</span>
 ${!e?'The algorithm has not expanded the first airport yet.':`<strong>${esc(e.node||'')}</strong>${e.from?' from '+esc(e.from):''} · ${esc(e.reason||e.explanation||'Expanding the cheapest candidate in the priority queue.')}`}
 <span class="metrics-minor">${state.step}/${state.total} actual decisions · ${completed?'SOLVED':'SEARCH IN PROGRESS'}</span></div>
 <div class="route-final-side"><div class="final-compare"><div><small>OPTIMAL REFERENCE / UCS</small><strong>${st.globalRoutes.results.ucs.cost?.toFixed(1)??'—'} <em>min</em></strong></div><div><small>SELECTED METHOD / ${esc(st.globalMethod.toUpperCase())}</small><strong>${completed?r.cost?.toFixed(1)+' min':'Finish the search to reveal'}</strong></div><div><small>EXCESS COST</small><strong>${completed&&r.cost!=null&&st.globalRoutes.results.ucs.cost!=null?Math.max(0,100*(r.cost/st.globalRoutes.results.ucs.cost-1)).toFixed(2)+'%':'—'}</strong></div></div>
 <div class="clean-title"><strong>FINAL PATH ONLY</strong><span>No search branches, rejected edges or distracting corridors</span></div>
 ${completed?cleanRouteDiagram(r.path):'<div class="clean-placeholder">Finish the algorithm replay to reveal the clean result here. The search visual stays separate.</div>'}
 </div></div>`;
}
function updateRouteMode(){
 $('routeViaGroup').hidden=!st.globalManual;
 $('routeAuto').classList.toggle('active',!st.globalManual);
 $('routeManual').classList.toggle('active',st.globalManual);
 $('routeAuto').setAttribute('aria-pressed',String(!st.globalManual));
 $('routeManual').setAttribute('aria-pressed',String(st.globalManual));
 $('routeModeHint').textContent=st.globalManual?'The selected VIA airports become mandatory. This can cause large detours.':'No forced connections. AI finds the cheapest feasible route, choosing transfers only when useful.';
}
function fillRouteInputs(){if(st.routeOptionsReady||!st.globalAirports.length)return;
 const airportList=[...st.globalAirports].sort((a,b)=>a.city.localeCompare(b.city));
 const normal=airportList.map(a=>`<option value="${a.code}">${esc(a.city)} (${a.code})</option>`).join('');
 for(const id of ['routeOrigin','routeGoal','routeVia1','routeVia2']){
  const el=$(id);const blank=id.startsWith('routeVia')?'<option value="">No mandatory stop</option>':'';
  el.innerHTML=blank+normal;
 }
 $('routeOrigin').value=st.globalOrigin;$('routeGoal').value=st.globalGoal;
 $('routeVia1').value=st.globalVia1;$('routeVia2').value=st.globalVia2;
 updateRouteMode();
 st.routeOptionsReady=true;
}
async function loadGlobal(){try{
 if(!st.globalAirports.length){const boot=await api('/api/bootstrap');st.globalAirports=boot.network.airports;}
 fillRouteInputs();
 const chosenVia=st.globalManual?[st.globalVia1,st.globalVia2].filter(Boolean):[];
 const data=await api('/api/routes/compare',{start:st.globalOrigin,goal:st.globalGoal,
   via:chosenVia,scenario:st.globalScenario});
 st.globalRoutes=data;st.globalStep=0;st.globalPlaying=true;st.globalOnly=false;if(globe?.setFinalOnly)globe.setFinalOnly(false);updateFinalOnlyButton();
 if(globe){globe.setNetwork(data.network);globe.setRoute(data,st.globalMethod,0);}
 const r=data.results[st.globalMethod];
 const connectionCount=Math.max(0,(r.path||[]).length-2),mode=chosenVia.length?'REQUIRED STOPS':'AUTO / SHORTEST AVAILABLE';
 $('routeSummary').innerHTML=`<b>SEARCH IN PROGRESS · ${esc(st.globalMethod.toUpperCase())}</b><p>Watching actual Python frontier expansion, candidate discovery, and pruning. The final route stays hidden until the last search event.</p><p>${chosenVia.length?`Mandatory stops: ${esc(chosenVia.join(', '))}`:'Automatic best-route mode'}</p>`;
 $('routeSummary').dataset.completionKey='';
 $('mapStatus').textContent='FLIGHT CORRIDORS / SEARCHING LIVE TRACE';
 $('engineMessage').textContent=`UCS ${data.results.ucs.expanded} explored · A* ${data.results.astar.expanded} explored · Greedy ${data.results.greedy.expanded} explored`;
 updateRouteControls();renderDock();
 }catch(e){console.error(e);showToast('Flight route search: '+e.message);}}
function updateRouteControls(){const r=st.globalRoutes?.results?.[st.globalMethod];
 document.querySelectorAll('[data-global-method]').forEach(b=>b.classList.toggle('active',b.dataset.globalMethod===st.globalMethod));
 if(!r)return;
 updateFinalOnlyButton();
 const state=window.AeroReplay.search(r,st.globalStep),card=$('routeMapCard');card.hidden=false;
 const key=[st.globalMethod,st.globalRoutes.start,st.globalRoutes.goal,state.step,state.complete].join('|');
 if(card.dataset.routeKey!==key){
  card.dataset.routeKey=key;
  const showPath=state.complete?r.path:state.activePath;
  const mode=st.globalRoutes.via.length?'MANDATORY STOPS':'AUTO SEARCH';
  const icon=state.complete?'✓ SOLUTION VERIFIED':state.last?'◉ SEARCHING · '+state.last.event.toUpperCase():'◉ SEARCH INITIALIZING';
  card.innerHTML=`<div class="route-card-kicker">${esc(st.globalMethod.toUpperCase())} · ${mode} · ${esc(icon)}</div>
  <div class="route-card-nodes">${showPath.length?showPath.map((code,i)=>`<span class="${i===0?'origin':i===showPath.length-1?'destination':''}">${esc(code)}</span>`).join('<i>→</i>'):'<span>Waiting for first expansion...</span>'}</div>
  <div class="route-card-footer"><strong>${state.complete?(r.cost===null?'No path':r.cost.toFixed(1)+' simulated min'):'CURRENT CANDIDATE · '+(state.last?.node||'START')}</strong><span>${state.expanded} expanded · ${state.pruned} pruned</span></div>`;
 }
 $('globalSlider').max=state.total;$('globalSlider').value=state.step;
 $('routeStepLabel').textContent=`${state.step} / ${state.total}`;
 $('globalPlayback').textContent=st.globalPlaying?'Ⅱ PAUSE':state.complete?'↺ REPLAY':'▶ PLAY';
 if(state.complete){
  $('mapStatus').textContent='FLIGHT CORRIDORS / FINAL ROUTE FOUND';
  const summaryKey=[st.globalMethod,st.globalRoutes.start,st.globalRoutes.goal,st.globalRoutes.scenario,st.globalRoutes.via.join(',')].join('|');
  if($('routeSummary').dataset.completionKey!==summaryKey){$('routeSummary').dataset.completionKey=summaryKey;
    const connections=Math.max(0,r.path.length-2);
    $('routeSummary').innerHTML=`<b>SEARCH COMPLETED · ${connections} CONNECTIONS</b><p class="route-strong-path">${esc(r.path.join(' → '))}</p><p>${r.cost===null?'No feasible route':r.cost.toFixed(1)+' simulated minutes'} · ${r.expanded} expanded · ${r.time_ms} ms Python</p>`;
  }
 }
}
function updateFinalOnlyButton(){const btn=$('routeFinalOnly');if(!btn)return;btn.hidden=st.workspace!=='route'||!st.globalRoutes;
 document.querySelector('.map-shell')?.classList.toggle('final-only-mode',st.globalOnly);btn.classList.toggle('active',st.globalOnly);btn.setAttribute('aria-pressed',String(st.globalOnly));
 btn.textContent=st.globalOnly?'◉ FINAL-ONLY VIEW':'◎ FINAL PATH ONLY';}
function updateGateHud(){
 const box=$('gateSearchHud');if(!box)return;
 const show=st.workspace==='gate'&&st.gatePlanning&&st.data?.solved;
 box.hidden=!show;if(!show)return;
 const state=window.AeroReplay.gate(st.data.csp.trace,st.cspStep),e=state.last;
 const label=e?`${e.event.toUpperCase()} / ${flightName(e.flight||'DOMAIN')}${e.gate?' → '+e.gate:''}`:'STARTING CONSTRAINT SOLVER';
 $('gateHudTitle').textContent=label;
 $('gateHudTrail').textContent=`${Object.keys(state.assignment).length}/${st.data.flights.length} assigned · ${state.counts.reject} rejected · ${state.counts.backtrack} undone · ${state.step}/${state.total} steps`;
 $('gateHudBar').style.width=(state.total?(100*state.step/state.total).toFixed(1):0)+'%';
 box.classList.toggle('rejected',e?.event==='reject'||e?.event==='backtrack');
}
function renderDock(){document.querySelector('.map-column')?.classList.toggle('dock-optimization',st.workspace==='gate'&&st.dock==='anneal');const titles={flight:'Aircraft & its path',search:'Algorithm exploration',csp:'Gate assignment decisions',anneal:'Schedule optimization'};
 $('dockTitle').textContent=st.workspace==='route'?'Intercity flight-route search':titles[st.dock];document.querySelectorAll('[data-dock]').forEach(b=>b.classList.toggle('active',b.dataset.dock===st.dock));
 $('dockContent').innerHTML=st.workspace==='route'?globalDock():st.dock==='flight'?flightDock():st.dock==='search'?searchDock():st.dock==='csp'?cspDock():annealDock();
}
function renderWorkspace(){
 document.querySelectorAll('[data-workspace]').forEach(e=>e.classList.toggle('active',e.dataset.workspace===st.workspace));
 const sections={gate:['GATE PLANNING','Gate assignments & runway approaches','csp'],
 route:['FLIGHT CONNECTIONS','Flight route search & transfers','search'],
 lab:['ALGORITHM ANALYSIS','Search decisions, pruning & saved comparisons','search']};
 const [label,title,dock]=sections[st.workspace];$('workspaceLabel').textContent=label;$('viewTitle').textContent=title;st.dock=dock;
 const root=document.querySelector('.workspace');root.classList.toggle('lab-mode',st.workspace==='lab');root.classList.toggle('route-mode',st.workspace==='route');root.classList.toggle('gate-mode',st.workspace==='gate');
 const gateForm=document.querySelector('.config-for-gate'),routeForm=document.querySelector('.config-for-route');
 gateForm.hidden=st.workspace!=='gate';routeForm.hidden=st.workspace!=='route';
 $('labBoard').hidden=st.workspace!=='lab';$('labMapOverlay').hidden=st.workspace!=='lab';
 $('routeMapCard').hidden=st.workspace!=='route';
 const global=st.workspace==='route'||(st.workspace==='lab'&&window.AeroMindExperiments?.domain==='route');
 document.querySelector('.map-shell').classList.toggle('global-mode',global);
 if(global){
  if(!globe){try{globe=new AeroScene($('globeCanvas'));globe.setMode('globe');}
  catch(e){console.warn('WebGL unavailable; using static fallback',e);globe=new AeroGlobeFallback($('globeCanvas'));}}
  if(st.workspace==='route'){if(!st.globalRoutes)loadGlobal();else{globe.setNetwork(st.globalRoutes.network);globe.setRoute(st.globalRoutes,st.globalMethod,Math.floor(st.globalStep));}}
  $('resetView').textContent='◎ FOCUS ROUTE';
 $('mapStatus').textContent='WORLD AIRPORT GRAPH / AI SEARCH';
 }else{$('resetView').textContent='↺ TRUE TOP VIEW';$('mapStatus').textContent=st.data?.solved?'AIRFIELD / VALID GATE PLAN':'AIRFIELD / WAITING FOR PLAN';}
 renderer.setAnalysisMode(st.workspace==='lab'&&!global);
 if(st.workspace==='gate'||st.workspace==='lab'&&!global)renderer.setCamera('eagle');
 if(st.workspace==='lab')window.AeroMindExperiments?.scenarioChanged();
 updateGateHud();updateFinalOnlyButton();renderDock();
 if(globe)globe.resize();renderer.resize();
}
function updateTime(dt){if(st.running&&st.data?.solved){st.time+=dt*.52*st.speed*3.0;if(st.time>st.maxTime)st.time=0;renderer.setTime(st.time);$('timeline').value=st.time;}
 $('clock').textContent=minute(st.time);
 if(st.searchRunning&&st.searches){const max=st.searches[st.method].trace.length;st.searchStep+=dt*12;if(st.searchStep>=max){st.searchStep=max;st.searchRunning=false;}renderer.setSearch(st.searches[st.method],Math.floor(st.searchStep));}
 if(st.cspRunning&&st.data?.csp){
  const prev=Math.floor(st.cspStep);st.cspStep=Math.min(st.data.csp.trace.length,st.cspStep+dt*Number($('gateTraceSpeed')?.value||8));
  if(Math.floor(st.cspStep)!==prev&&st.workspace==='gate'){renderer.setPlanningReplay(window.AeroReplay.gate(st.data.csp.trace,st.cspStep));updateGateHud();}
  if(st.cspStep>=st.data.csp.trace.length){st.cspRunning=false;
   if(st.gatePlanning){st.gatePlanning=false;renderer.setPlanningReplay(null);updateGateHud();st.running=true;renderer.setTime(st.time);$('play').textContent='Ⅱ';$('mapStatus').textContent='AIRFIELD / CONSTRAINT-VALID PLAN';renderSummary();renderFlightList();showToast('CSP complete — now aircraft follow their actual Python A* taxi routes');}
  }
 }
 if(st.workspace==='route'&&st.globalPlaying&&st.globalRoutes){const total=st.globalRoutes.results[st.globalMethod].trace.length;st.globalStep+=dt*Number($('globalSpeed')?.value||15);if(st.globalStep>=total){st.globalStep=total;st.globalPlaying=false;}if(globe)globe.updateStep(Math.floor(st.globalStep));updateRouteControls();}
 if(st.annealRunning&&st.data?.annealing){const prev=Math.floor(st.annealStep);st.annealStep=Math.min(st.data.annealing.history.length-1,st.annealStep+dt*9);if(st.annealStep>=st.data.annealing.history.length-1)st.annealRunning=false;if(prev!==Math.floor(st.annealStep)&&st.dock==='anneal'&&st.workspace==='gate')renderDock();}
 window.AeroMindExperiments?.tick(dt);
}
function animate(t){requestAnimationFrame(animate);let dt=Math.min(.12,(t-st.lastFrame)/1000||0);st.lastFrame=t;if(document.hidden)return;
 updateTime(dt);
 if(t-lastListUpdate>500){if(st.workspace==='gate')renderFlightList();if((st.workspace==='route'||st.workspace==='gate'&&st.dock!=='flight') && !document.activeElement?.matches('#cspSlider,#traceSlider,#annealSlider'))renderDock();lastListUpdate=t;}
}
function bind(){
 $('difficulty').addEventListener('change',e=>{st.level=e.target.value;updateLevel();});
 $('seed').addEventListener('change',e=>st.seed=Math.max(0,Math.min(100000,+e.target.value||42)));
 $('runwayClosure').addEventListener('change',e=>st.closure=e.target.value);
 $('generate').addEventListener('click',generate);
 for(const [id,key] of [['routeOrigin','globalOrigin'],['routeGoal','globalGoal'],['routeVia1','globalVia1'],['routeVia2','globalVia2'],['routeWeather','globalScenario']])
  $(id).addEventListener('change',e=>{st[key]=e.target.value;$('routeSummary').innerHTML='<b>Inputs changed.</b><p>Press SEARCH FLIGHT ROUTES to calculate this itinerary.</p>';});
 $('routeAuto').addEventListener('click',()=>{st.globalManual=false;updateRouteMode();loadGlobal();});
 $('routeManual').addEventListener('click',()=>{st.globalManual=true;updateRouteMode();$('routeSummary').innerHTML='<b>Mandatory stops mode.</b><p>Select VIA airports, then press Search. Forced stops may increase cost.</p>';});
 $('routePlan').addEventListener('click',loadGlobal);
 $('routeFinalOnly').addEventListener('click',()=>{if(!st.globalRoutes)return;
  st.globalOnly=!st.globalOnly;if(globe?.setFinalOnly)globe.setFinalOnly(st.globalOnly);
  updateFinalOnlyButton();if(st.globalOnly)showToast('Final-only globe: showing the solution without search branches. Replay remains available below.');});
 $('flightLabelMode').checked=st.labelMode==='callsigns';
 $('flightLabelMode').addEventListener('change',e=>{st.labelMode=e.target.checked?'callsigns':'numbers';
  try{localStorage.setItem('aeromind.labels',st.labelMode)}catch{}renderer.setLabelMode(st.labelMode);renderFlightList();renderDock();updateGateHud();});
 $('globalPlayback').addEventListener('click',()=>{if(!st.globalRoutes)return;const n=st.globalRoutes.results[st.globalMethod].trace.length;if(st.globalStep>=n)st.globalStep=0;st.globalPlaying=!st.globalPlaying;updateRouteControls();});
 $('routePrev').addEventListener('click',()=>{if(!st.globalRoutes)return;st.globalPlaying=false;st.globalStep=Math.max(0,Math.floor(st.globalStep)-1);if(globe)globe.updateStep(st.globalStep);updateRouteControls();renderDock();});
 $('routeNext').addEventListener('click',()=>{if(!st.globalRoutes)return;st.globalPlaying=false;st.globalStep=Math.min(st.globalRoutes.results[st.globalMethod].trace.length,Math.floor(st.globalStep)+1);if(globe)globe.updateStep(st.globalStep);updateRouteControls();renderDock();});
 $('globalSlider').addEventListener('input',e=>{if(!st.globalRoutes)return;st.globalPlaying=false;st.globalStep=+e.target.value;if(globe)globe.updateStep(Math.floor(st.globalStep));updateRouteControls();renderDock();});

 $('play').addEventListener('click',()=>{st.running=!st.running;$('play').textContent=st.running?'Ⅱ':'▶'});
 $('restart').addEventListener('click',()=>{st.time=0;renderer.setTime(0);$('timeline').value=0;});
 $('resetView').addEventListener('click',()=>{if(st.workspace==='gate'||st.workspace==='lab'&&window.AeroMindExperiments?.domain!=='route')renderer.setCamera('eagle');else if(globe)globe.resetCamera();});
 $('expandMap').addEventListener('click',()=>{const isBig=document.querySelector('.map-column').classList.toggle('expanded');$('expandMap').textContent=isBig?'↙ RETURN TO DESK':'⤢ EXPAND MAP';renderer.resize();if(globe)globe.resize();});
 $('speed').addEventListener('change',e=>st.speed=+e.target.value);
 $('timeline').addEventListener('input',e=>{st.time=+e.target.value;renderer.setTime(st.time);$('clock').textContent=minute(st.time);renderFlightList();});
 document.querySelectorAll('[data-camera]').forEach(e=>e.addEventListener('click',()=>{renderer.setCamera(e.dataset.camera);document.querySelectorAll('[data-camera]').forEach(b=>b.classList.toggle('active',b===e));}));
 document.querySelectorAll('[data-workspace]').forEach(e=>e.addEventListener('click',()=>{st.workspace=e.dataset.workspace;renderWorkspace();}));
 document.querySelectorAll('[data-dock]').forEach(e=>e.addEventListener('click',()=>{st.dock=e.dataset.dock;renderDock();}));
 document.querySelectorAll('[data-filter]').forEach(e=>e.addEventListener('click',()=>{st.filter=e.dataset.filter;document.querySelectorAll('[data-filter]').forEach(b=>b.classList.toggle('active',b===e));renderFlightList();}));
 document.addEventListener('click',e=>{
 const f=e.target.closest('[data-flight],[data-aircraft]');if(f){selectFlight(f.dataset.flight||f.dataset.aircraft);return;}
 const m=e.target.closest('[data-method]');if(m){st.method=m.dataset.method;st.searchStep=0;st.searchRunning=false;refreshSearch();return;}
 if(e.target.closest('#tracePlay')){st.searchRunning=!st.searchRunning;if(st.searchStep>=st.searches[st.method].trace.length)st.searchStep=0;renderDock();}
 if(e.target.closest('#cspPlay')){if(!st.data?.solved)return;
  if(st.cspStep>=st.data.csp.trace.length){st.cspStep=0;st.gatePlanning=true;st.running=false;}
  st.cspRunning=!st.cspRunning;
  renderer.setPlanningReplay(window.AeroReplay.gate(st.data.csp.trace,st.cspStep));updateGateHud();renderDock();}

 const routeMethod=e.target.closest('[data-global-method]');if(routeMethod){st.globalMethod=routeMethod.dataset.globalMethod;st.globalStep=0;st.globalPlaying=true;$('routeSummary').dataset.completionKey='';if(globe&&st.globalRoutes)globe.setRoute(st.globalRoutes,st.globalMethod,0);updateRouteControls();renderDock();}

 if(e.target.closest('#showBaseline')){applyPlan('baseline');return;}
 if(e.target.closest('#showOptimized')){applyPlan('optimized');return;}
 if(e.target.closest('#annealPlay')){st.annealRunning=!st.annealRunning;if(st.annealStep>=st.data.annealing.history.length-1)st.annealStep=0;renderDock();}
 });
 document.addEventListener('input',e=>{
 if(e.target.id==='traceSlider'){st.searchStep=+e.target.value;st.searchRunning=false;refreshSearch();}
 if(e.target.id==='cspSlider'){st.cspStep=+e.target.value;st.cspRunning=false;
  st.gatePlanning=st.cspStep<st.data?.csp?.trace?.length;
  renderer.setPlanningReplay(st.gatePlanning?window.AeroReplay.gate(st.data.csp.trace,st.cspStep):null);updateGateHud();
  if(!st.gatePlanning){st.running=true;$('play').textContent='Ⅱ';renderSummary();}
  renderDock();}

 if(e.target.id==='annealSlider'){st.annealStep=+e.target.value;st.annealRunning=false;renderDock();}
 });
 document.addEventListener('keydown',e=>{if(e.target.matches('input,select,textarea'))return;if(e.code==='Space'){e.preventDefault();st.running=!st.running;$('play').textContent=st.running?'Ⅱ':'▶';}});
}
window.AeroMindBridge={getContext(){const d=st.data,p=d?.assignment?.[st.selected];return {level:d?.level||st.level,seed:d?.seed??st.seed,runway_closed:d?.closed_runway||null,start:p?'EXIT_'+p.runway:'EXIT_09L',goal:p?.gate||'G01',selected:st.selected,airports:st.globalAirports,origin:st.globalOrigin,destination:st.globalGoal,weather:st.globalScenario};},showGround(result,step){renderer.setSearch(result,step);},showSchedule(assignment){renderer.setAnalysisAssignment(assignment);},showGlobal(result,algorithm,step){if(!globe)return;globe.setNetwork(result.network);globe.setRoute({results:{[algorithm]:result}},algorithm,step);},showGlobalStep(step){if(globe)globe.updateStep(step);},changeLabDomain(domain){if(st.workspace==='lab')renderWorkspace();},clearPath(){renderer.setSearch(null,0);},selectFlight(id){selectFlight(id);}};
async function boot(){renderer=new AirfieldView($('airfieldCanvas'));renderer.setCamera('eagle');bind();updateLevel();renderWorkspace();requestAnimationFrame(animate);
 try{const health=await api('/api/health');$('backendStatus').textContent='PYTHON ENGINE / CONNECTED';$('engineMessage').textContent=`FastAPI ${health.version} connected`;}
 catch(e){$('backendStatus').textContent='BACKEND OFFLINE';showToast('Python server connection failed');}
 await generate();}
boot();
})();
