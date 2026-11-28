/* AEROMIND V5 ALGORITHM ANALYSIS — independent Python runs, persisted SQLite, actual replay. */
(()=>{'use strict';
const $=id=>document.getElementById(id), bridge=()=>window.AeroMindBridge;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const api=async(path,body,method='POST')=>{const r=await fetch(path,{method,headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});if(!r.ok){let msg='Request failed';try{msg=(await r.json()).detail||msg}catch(e){}throw Error(msg)}return r.json()};
const labels={ucs:'Uniform Cost',astar:'A* Search',greedy:'Greedy Best-First',csp:'CSP Backtracking',anneal:'Simulated Annealing'};
const options={taxi:['ucs','astar','greedy'],route:['ucs','astar','greedy'],schedule:['csp','anneal']};
const lab={domain:'route',algorithm:'astar',key:null,runs:[],selected:null,detail:null,playing:false,step:0,rate:6,busy:false,contextToken:0,airports:[],origin:'IXM',goal:'GAU',via1:'',via2:'',weather:'clear',challenge:false};
window.AeroMindExperiments={get domain(){return lab.domain},scenarioChanged,updateDisplay:render,tick};
function status(text,kind='neutral'){$('labStatus').textContent=text;$('labStatus').dataset.state=kind;}
function isOpen(){return !($('labBoard')?.hidden);}
function params(){const c=bridge().getContext();const p={domain:lab.domain,algorithm:lab.algorithm};
 if(lab.domain==='taxi'){p.level=c.level;p.start=c.start;p.goal=c.goal;}
 if(lab.domain==='schedule'){p.level=c.level;p.seed=c.seed;p.runway_closed=c.runway_closed;p.challenge=lab.challenge;p.iterations=Math.min(2000,Math.max(30,+$('labIterations').value||350));}
 if(lab.domain==='route'){p.start=lab.origin;p.goal=lab.goal;p.via=[lab.via1,lab.via2].filter(Boolean);p.weather=lab.weather;}
 return p;
}
async function loadAirports(){try{const d=await api('/api/bootstrap',null,'GET');lab.airports=d.network.airports;$('labOrigin').innerHTML=lab.airports.map(a=>`<option value="${a.code}">${esc(a.code)} / ${esc(a.city)}</option>`).join('');$('labGoal').innerHTML=lab.airports.map(a=>`<option value="${a.code}">${esc(a.code)} / ${esc(a.city)}</option>`).join('');for(const id of ['labVia1','labVia2'])$(''+id).innerHTML='<option value="">No mandatory stop</option>'+lab.airports.map(a=>`<option value="${a.code}">${esc(a.city)} (${a.code})</option>`).join('');
 $('labOrigin').value=lab.origin;$('labGoal').value=lab.goal;$('labVia1').value=lab.via1;$('labVia2').value=lab.via2;}catch(e){console.warn('Airport list unavailable',e)}}
function renderSelectors(){document.querySelectorAll('[data-lab-domain]').forEach(b=>b.classList.toggle('active',b.dataset.labDomain===lab.domain));$('labAlgorithm').innerHTML=options[lab.domain].map(a=>`<option value="${a}">${labels[a]}</option>`).join('');if(!options[lab.domain].includes(lab.algorithm))lab.algorithm=options[lab.domain][0];$('labAlgorithm').value=lab.algorithm;
 $('labRouteControls').hidden=lab.domain!=='route';$('labChallengeWrap').hidden=lab.domain!=='schedule';$('labIterationsWrap').hidden=!(lab.domain==='schedule'&&lab.algorithm==='anneal');}
function renderScenario(){const p=params();let title,detail;
 if(p.domain==='taxi'){title=`${p.start} → ${p.goal}`;detail=`Ground graph · ${p.level} difficulty · start/goal fixed for fair comparison`;}
 else if(p.domain==='route'){title=[p.start,...p.via,p.goal].join(' → ');detail=`90-airport global network · ${p.weather} simulated weather · matching required connection stops`;}
 else{title=p.challenge?'BACKTRACKING CHALLENGE':`${p.level.toUpperCase()} / SEED ${p.seed}`;detail=p.challenge?'3-flight constrained gate scenario · forces actual search undo and retry':`${p.runway_closed?'Runway '+p.runway_closed+' closed':'Both runways available'} · same flights, stands and constraints`;}
 $('labScenario').innerHTML=`<strong>${esc(title)}</strong><small>${esc(detail)}</small><code>${esc(lab.key?.slice(0,10)||'NO CONTEXT')}</code>`;}
async function scenarioChanged(){if(!isOpen())return;
 const token=++lab.contextToken;renderSelectors();renderScenario();status('Loading saved runs for this exact scenario…');
 try{const res=await api('/api/experiments/context',params());if(token!==lab.contextToken)return;const changed=lab.key!==res.scenario_key;lab.key=res.scenario_key;lab.runs=res.runs;
 if(changed){lab.selected=null;lab.detail=null;lab.step=0;lab.playing=false;bridge().clearPath();}
 renderScenario();render();if(changed && lab.runs.length)await selectRun(lab.runs[0].id);
 else if(!changed && lab.detail)applyVisual(true);
 status(`${lab.runs.length} saved run${lab.runs.length===1?'':'s'} for the current scenario. Run another algorithm to compare.`,'success');
 }catch(e){if(token!==lab.contextToken)return;status(e.message,'error');}}
async function run(){if(lab.busy)return;lab.playing=false;lab.busy=true;$('labRun').disabled=true;$('labRun').querySelector('span').textContent='PYTHON IS COMPUTING…';status(`Running ${labels[lab.algorithm]} on the locked scenario…`);
 try{const p=params();const result=await api('/api/experiments/run',p);await scenarioChanged();await selectRun(result.id);status(`Saved ${labels[result.algorithm]} · Run ${result.id.slice(0,8)} · Replay anytime.`,'success');}
 catch(e){status('Algorithm failed: '+e.message,'error')}finally{lab.busy=false;$('labRun').disabled=false;$('labRun').querySelector('span').textContent='RUN SELECTED ALGORITHM';}}
async function selectRun(id){if(!id)return;try{const d=await api(`/api/experiments/${encodeURIComponent(id)}`,null,'GET');if(d.scenario_key!==lab.key){status('Run belongs to a different scenario; select its context first.','error');return;}lab.selected=id;lab.detail=d;lab.step=0;lab.playing=false;render();applyVisual(true);}catch(e){status(e.message,'error')}}
function pathSteps(r){return (r.trace||[]).length;}
function maxStep(){if(!lab.detail)return 0;const r=lab.detail.result;return lab.domain==='schedule'?(lab.detail.algorithm==='csp'?(r.trace||[]).length:Math.max(0,(r.history||[]).length-1)):pathSteps(r);}
function renderSaved(){const parent=$('labSaved');$('labCount').textContent=`${lab.runs.length} SAVED`;
 parent.innerHTML=lab.runs.length?lab.runs.map(r=>{const m=r.metrics,score=m.cost??m.objective;return `<button class="lab-run-row ${r.id===lab.selected?'selected':''}" data-lab-run="${r.id}"><span class="lab-run-bullet ${r.algorithm}"></span><span class="lab-run-info"><b>${esc(labels[r.algorithm])}</b><small>${esc(r.created_at.replace('T',' ').replace('+00:00','Z'))} · #${r.id.slice(0,7)}</small></span><span class="lab-run-score">${score==null?'NO PLAN':Number(score).toFixed(2)}<small>${r.domain==='schedule'?'OBJECTIVE':'COST'}</small></span></button>`}).join(''):'<p class="lab-empty">No saved runs for this scenario. Select an algorithm and press RUN.</p>';
}
function renderCompare(){const parent=$('labCompare');const methods={};for(const r of lab.runs){if(!methods[r.algorithm])methods[r.algorithm]=r;}const records=Object.values(methods).sort((a,b)=>options[lab.domain].indexOf(a.algorithm)-options[lab.domain].indexOf(b.algorithm));
 if(records.length<2){parent.innerHTML='<p class="lab-empty">Run a second algorithm on these exact inputs to unlock the comparison.</p>';return;}
 const costs=records.map(r=>r.metrics.cost??r.metrics.objective).filter(x=>x!=null);const best=costs.length?Math.min(...costs):null;
 parent.innerHTML=`<div class="lab-comp-head"><span>METHOD</span><span>${lab.domain==='schedule'?'SCORE':'COST'}</span><span>${lab.domain==='schedule'?'STATES / ITER.':'EXPLORED'}</span><span>MS</span></div>`+records.map(r=>{const m=r.metrics,v=m.cost??m.objective;const states=m.expanded??m.iterations??'—';return `<div class="lab-comp-line ${r.id===lab.selected?'current':''}" data-lab-compare="${r.id}"><span>${esc(r.algorithm.toUpperCase())}</span><b class="${v!=null&&v===best?'lab-best':''}">${v==null?'—':Number(v).toFixed(2)}</b><b>${states}</b><b>${Number(m.time_ms||0).toFixed(3)}</b></div>`}).join('')+
 `<p class="lab-compare-note">${lab.domain==='schedule'?'CSP time excludes subsequent optimization. Annealing time excludes the CSP setup; both use the same baseline schedule and objective.':'Lower cost is better. Expanded states and timings are measured for each independent Python run.'} Repeated timings can vary.</p>`;
}
function statsCard(label,v){return `<div class="lab-stat"><small>${esc(label)}</small><b>${esc(v??'—')}</b></div>`;}
function renderStats(){const d=lab.detail;$('labDelete').disabled=!d;if(!d){$('labStats').innerHTML='<p class="lab-empty">Select a saved run to replay its real execution trace.</p>';return;}
 const m=d.metrics;let cards=[];if(lab.domain==='schedule'){
 cards=[statsCard('OBJECTIVE',m.objective?.toFixed(2)),statsCard('SOLVED',m.complete?'YES':'NO'),statsCard('PYTHON MS',m.time_ms),statsCard(d.algorithm==='csp'?'EXPLORED':'ITERATIONS',m.expanded??m.iterations)];
 }else{cards=[statsCard('ROUTE COST',m.cost?.toFixed(2)),statsCard('EXPLORED',m.expanded),statsCard('TIME (MS)',m.time_ms),statsCard('FRONTIER PEAK',m.peak_frontier)];}
 $('labStats').innerHTML=`<div class="lab-stats-grid">${cards.join('')}</div>`;
 if(lab.domain==='schedule'&&d.algorithm==='anneal')$('labStats').innerHTML+=`<div class="lab-detail-line">Baseline ${m.baseline_objective?.toFixed(2)} → optimized ${m.objective?.toFixed(2)} · ${m.improvements} improvements · ${m.feasible_moves} feasible neighbors · ${m.baseline_csp_ms} ms CSP setup</div>`;
 else if(lab.domain==='schedule'&&d.algorithm==='csp')$('labStats').innerHTML+=`<div class="lab-detail-line">${m.rejections} rejected assignments · ${m.backtracks} backtracks · ${m.assigned} planned aircraft</div>`;
 else $('labStats').innerHTML+=`<div class="lab-detail-line">Path: ${esc(d.result.path?.join(' → ')||'No route found')}</div>`;
}
function updateProgress(){const max=maxStep();lab.step=Math.min(lab.step,max);$('labScrub').max=max;$('labScrub').value=Math.floor(lab.step);$('labProgress').textContent=`${Math.floor(lab.step)}/${max}`;$('labReplay').textContent=lab.playing?'Ⅱ PAUSE':'▶ PLAY';}
function traceDescription(ev,algorithm,domain){
 if(!ev)return 'Recorded decision ready.';
 if(domain==='route'||domain==='taxi'){
  const leg=ev.leg?' Leg '+ev.leg+' ('+ev.leg_start+' → '+ev.leg_goal+').':'';
  const factor=algorithm==='ucs'?'g':algorithm==='greedy'?'h':'g + h';
  if(ev.event==='expand')return `EXPAND ${ev.node}.${leg} Remove this state from the priority queue using ${factor} = ${ev.f??ev.g}. g=${ev.g}, h=${ev.h}, remaining frontier ${ev.frontier}. Its outgoing corridors will be checked.`;
  if(ev.event==='discover')return `DISCOVER ${ev.node} from ${ev.from}.${leg} Candidate g=${ev.g}, h=${ev.h}, priority=${ev.f}. ${ev.reason||'It improves the known route.'}`;
  if(ev.event==='prune')return `PRUNE ${ev.node} from ${ev.from}.${leg} The new candidate cost is ${ev.g}. ${ev.reason}. It is not inserted into the frontier.`;
  return `SEARCH: ${JSON.stringify(ev)}`;
 }
 if(algorithm==='csp'){
  if(ev.event==='domain')return `DOMAIN CHECK for ${ev.flight}. ${ev.gate_count} compatible gate(s), ${ev.runway_count} runway(s), arrival window ${ev.first_slot}–${ev.last_slot} minutes. ${ev.reason}`;
  if(ev.event==='reject')return `REJECT / PRUNE ${ev.flight} → ${ev.runway}, ${ev.gate} at minute ${ev.minute}. Reason: ${ev.reason}. The solver skips this impossible candidate.`;
  if(ev.event==='backtrack')return `BACKTRACK ${ev.flight}. Undo ${ev.gate} / ${ev.runway} at minute ${ev.minute} because later aircraft cannot be placed. Return to the previous search depth and try another legal choice.`;
  if(ev.event==='assign')return `ASSIGN ${ev.flight} → runway ${ev.runway}, stand ${ev.gate}, minute ${ev.landing??ev.minute}. ${ev.reason}. Continue to the next aircraft.`;
 }
 return `ITERATION ${ev.iteration}. ${String(ev.event||'candidate').toUpperCase()}: ${ev.reason||'Evaluated candidate'}. Temperature ${ev.temperature}; current cost ${ev.current}; best cost ${ev.best}.`;
}
function explain(){const d=lab.detail;if(!d){$('labExplain').textContent='Run a Python algorithm to inspect each decision. The timeline below shows actual expansions, prunes, assignments and backtracks.';$('labEventTrail').innerHTML='';return;}
 const r=d.result,k=Math.min(Math.floor(lab.step),maxStep());
 const events=lab.domain==='schedule'&&d.algorithm==='anneal'?(r.history||[]):(r.trace||[]);
 const ev=events[Math.max(0,k-1)]||events[0];
 $('labExplain').textContent=k===0?'Ready to replay. Every decision below comes from this saved Python execution.':traceDescription(ev,d.algorithm,lab.domain);
 const visible=events.slice(Math.max(0,k-5),k);
 $('labEventTrail').innerHTML=visible.slice().reverse().map((e,i)=>`<div class="lab-event-row ${esc(e.event||'')}"><b>${esc((e.event||'step').toUpperCase())}</b><span>${esc((e.flight||e.node||e.from||'ITER '+e.iteration)+' · '+(e.reason||e.explanation||'g='+e.g+', h='+e.h))}</span></div>`).join('');
}
function scheduleOverlay(){const d=lab.detail,r=d.result,k=Math.floor(lab.step);let assignment={},note='';
 if(d.algorithm==='csp'){for(const ev of (r.trace||[]).slice(0,k)){if(ev.event==='assign')assignment[ev.flight]={gate:ev.gate,runway:ev.runway};if(ev.event==='backtrack')delete assignment[ev.flight];}note=`${Object.keys(assignment).length} aircraft currently assigned`;}
 else{const h=r.history||[],iter=h[Math.min(k,h.length-1)]?.iteration||0;const best=(r.snapshots||[]).filter(s=>s.iteration<=iter).at(-1);assignment=best?.assignment||r.baseline_assignment||{};note=`BEST FEASIBLE SCHEDULE / ITERATION ${iter}`;}
 const gateMap={};for(const [flight,p] of Object.entries(assignment)){if(!gateMap[p.gate])gateMap[p.gate]=[];gateMap[p.gate].push(flight);}
 bridge().showSchedule?.(assignment);
 const items=Object.entries(gateMap).sort().slice(0,12).map(([gate,flights])=>`<div class="lab-gate-mini"><b>${esc(gate)}</b><span>${esc(flights.slice(0,2).join(', '))}</span><i>${flights.length} PLAN</i></div>`).join('');
 return `<div class="lab-overlay-kicker">AIRFIELD / PYTHON SOLVER TRACE</div><strong>${esc(note)}</strong><div class="lab-gate-grid">${items||'<span>Waiting for first feasible assignment…</span>'}</div>`;
}
function applyVisual(first=false){if(!isOpen()||!lab.detail)return;const d=lab.detail,r=d.result,k=Math.floor(lab.step);$('labMapOverlay').hidden=false;
 if(lab.domain==='route'){const visibleExpansions=(r.trace||[]).slice(0,k).filter(e=>e.event==='expand').length;
 if(first)bridge().showGlobal(r,d.algorithm,k);else bridge().showGlobalStep(k);$('labMapOverlay').innerHTML=`<div class="lab-overlay-kicker">LIVE / REPLAYABLE SEARCH</div><strong>${esc(labels[d.algorithm])}</strong><small>Recorded decisions: ${k}/${maxStep()} · ${visibleExpansions} airports expanded</small>`;}
 else if(lab.domain==='taxi'){bridge().showGround(r,k);$('labMapOverlay').innerHTML=`<div class="lab-overlay-kicker">AIRFIELD TAXI GRAPH</div><strong>${esc(labels[d.algorithm])}</strong><small>Expanded nodes: ${k} / ${maxStep()}</small>`;}
 else{bridge().clearPath();$('labMapOverlay').innerHTML=scheduleOverlay();}
 explain();updateProgress();}
function render(){if(!isOpen())return;renderSaved();renderCompare();renderStats();updateProgress();explain();}
function tick(dt){if(!isOpen()||!lab.playing||!lab.detail)return;lab.step=Math.min(maxStep(),lab.step+dt*lab.rate);if(lab.step>=maxStep()){lab.playing=false;}applyVisual(false);}
async function remove(){if(!lab.selected||!confirm('Delete this saved experiment result?'))return;try{await api('/api/experiments/'+encodeURIComponent(lab.selected),null,'DELETE');lab.selected=null;lab.detail=null;lab.step=0;await scenarioChanged();status('Saved experiment deleted.','success');}catch(e){status(e.message,'error')}}
function bind(){document.querySelectorAll('[data-lab-domain]').forEach(b=>b.addEventListener('click',()=>{lab.domain=b.dataset.labDomain;lab.algorithm=lab.domain==='schedule'?'csp':'astar';lab.playing=false;renderSelectors();bridge().changeLabDomain(lab.domain)}));
 $('labAlgorithm').addEventListener('change',e=>{lab.algorithm=e.target.value;renderSelectors();});
 $('labRun').addEventListener('click',run);
 $('labOrigin').addEventListener('change',e=>{lab.origin=e.target.value;scenarioChanged()});$('labGoal').addEventListener('change',e=>{lab.goal=e.target.value;scenarioChanged()});$('labVia1').addEventListener('change',e=>{lab.via1=e.target.value;scenarioChanged()});$('labVia2').addEventListener('change',e=>{lab.via2=e.target.value;scenarioChanged()});$('labWeather').addEventListener('change',e=>{lab.weather=e.target.value;scenarioChanged()});
 $('labChallenge').addEventListener('change',e=>{lab.challenge=e.target.value==='backtrack';scenarioChanged()});$('labSpeed').addEventListener('change',e=>lab.rate=+e.target.value);
 $('labSaved').addEventListener('click',e=>{const b=e.target.closest('[data-lab-run]');if(b)selectRun(b.dataset.labRun)});
 $('labCompare').addEventListener('click',e=>{const b=e.target.closest('[data-lab-compare]');if(b)selectRun(b.dataset.labCompare)});
 $('labReplay').addEventListener('click',()=>{if(!lab.detail)return;if(lab.step>=maxStep())lab.step=0;lab.playing=!lab.playing;applyVisual(false)});
 $('labBack').addEventListener('click',()=>{lab.playing=false;lab.step=Math.max(0,Math.floor(lab.step)-1);applyVisual(false)});
 $('labNext').addEventListener('click',()=>{lab.playing=false;lab.step=Math.min(maxStep(),Math.floor(lab.step)+1);applyVisual(false)});
 $('labScrub').addEventListener('input',e=>{lab.playing=false;lab.step=+e.target.value;applyVisual(false)});
 $('labExport').addEventListener('click',()=>{if(!lab.key)return;const a=document.createElement('a');a.href='/api/experiments/export?scenario_key='+encodeURIComponent(lab.key);a.download='aeromind-experiments-'+lab.key+'.json';document.body.appendChild(a);a.click();a.remove()});
 $('labDelete').addEventListener('click',remove);
}
bind();renderSelectors();loadAirports();
})();
