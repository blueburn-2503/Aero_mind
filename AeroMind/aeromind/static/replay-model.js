/* Real-time deterministic replay state reconstructed from Python algorithm events.
 * Never manufactures search decisions; works for multi-leg itineraries and CSP undo.
 * Exported for Node regression tests and the browser's 3D/Canvas renderers.
 */
(function(root){'use strict';
 function search(result, count){
  const events=result?.trace||[],n=Math.max(0,Math.min(events.length,Math.floor(count)||0));
  const parents=new Map(),explored=[],discovered=[],rejected=[],completedLegs=[];
  let current=null,activeLeg=1,last=null;
  for(let i=0;i<n;i++){
   const e=events[i];last=e;const leg=Number(e.leg||1);
   if(leg!==activeLeg){activeLeg=leg;}
   const id=code=>`${leg}:${code}`;
   if(e.event==='discover'&&e.from&&e.node){parents.set(id(e.node),e.from);discovered.push(e);}
   if(e.event==='expand'){explored.push(e);current=e.node;}
   if(e.event==='prune'){rejected.push(e);current=e.from||e.node;}
   if(e.event==='discover')current=e.node;
  }
  const leg=last?.leg||1;
  const legInfo=(result.legs||[])[leg-1]||{};
  const legStart=last?.leg_start||legInfo.start||result.waypoints?.[0]||result.path?.[0];
  function chain(node){
   if(!node||!legStart)return [];
   const seen=new Set(),arr=[node];let cur=node;
   while(cur!==legStart&&parents.has(`${leg}:${cur}`)&&arr.length<130){
    const p=parents.get(`${leg}:${cur}`);if(seen.has(p))break;seen.add(p);arr.push(p);cur=p;
   }
   return arr.at(-1)===legStart?arr.reverse():[node];
  }
  let activePath=chain(current);
  if(last?.event==='prune'&&last.from&&last.node){activePath=chain(last.from);}
  const completed=n>=events.length&&events.length>0;
  // Already finished mandatory legs are legitimate solved paths, never future legs.
  for(const done of (result.legs||[]).slice(0,Math.max(0,leg-1))){
   if(done.path?.length>1)completedLegs.push(done.path);
  }
  return {step:n,total:events.length,complete:completed,current,last,activePath,
   completedLegs,explored,discovered:discovered.slice(-48),rejected:rejected.slice(-12),
   expanded:explored.length,pruned:rejected.length};
 }
 function gate(trace,count){
  const t=trace||[],n=Math.max(0,Math.min(t.length,Math.floor(count)||0));
  const assignment={},events=[],counts={domain:0,assign:0,reject:0,backtrack:0};
  for(let i=0;i<n;i++){
   const e=t[i];if(Object.hasOwn(counts,e.event))counts[e.event]++;
   if(e.event==='assign')assignment[e.flight]={runway:e.runway,gate:e.gate,landing:e.landing};
   if(e.event==='backtrack')delete assignment[e.flight];
   events.push(e);
  }
  return {assignment,last:events.at(-1)||null,recent:events.slice(-6),counts,
   complete:t.length>0&&n===t.length,step:n,total:t.length};
 }
 const api={search,gate};root.AeroReplay=api;
 if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
