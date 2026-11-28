const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const base=path.join(__dirname,'..','aeromind','static');
const Replay=require(path.join(base,'replay-model.js'));
const route={path:['IXM','MAA','GAU'],waypoints:['IXM','GAU'],trace:[
 {event:'expand',node:'IXM',leg:1,leg_start:'IXM'},
 {event:'discover',from:'IXM',node:'MAA',leg:1,leg_start:'IXM'},
 {event:'prune',from:'IXM',node:'DXB',leg:1,leg_start:'IXM',reason:'worse'},
 {event:'expand',node:'MAA',leg:1,leg_start:'IXM'},
 {event:'discover',from:'MAA',node:'GAU',leg:1,leg_start:'IXM'},
 {event:'expand',node:'GAU',leg:1,leg_start:'IXM'}
]};
assert.equal(Replay.search(route,0).complete,false);
assert.deepEqual(Replay.search(route,2).activePath,['IXM','MAA']);
assert.equal(Replay.search(route,3).pruned,1);
assert.deepEqual(Replay.search(route,5).activePath,['IXM','MAA','GAU']);
assert.equal(Replay.search(route,5).complete,false);
assert.equal(Replay.search(route,6).complete,true);
const assignments=[{event:'assign',flight:'A',gate:'G01',runway:'09L',landing:10},
 {event:'reject',flight:'B',gate:'G01',runway:'09L',reason:'occupied'},
 {event:'backtrack',flight:'A',gate:'G01',runway:'09L'},
 {event:'assign',flight:'A',gate:'G02',runway:'09R',landing:10}];
assert.equal(Object.keys(Replay.gate(assignments,1).assignment).length,1);
assert.equal(Replay.gate(assignments,2).counts.reject,1);
assert.equal(Object.keys(Replay.gate(assignments,3).assignment).length,0);
assert.equal(Replay.gate(assignments,4).assignment.A.gate,'G02');
// WebGL geometry must exclude final route until the search trace is actually finished.
const ctx={window:{AeroReplay:Replay,matchMedia:()=>({matches:false})},document:{},devicePixelRatio:1,
 requestAnimationFrame:()=>{},console};
vm.runInNewContext(fs.readFileSync(path.join(base,'webgl.js'),'utf8'),ctx);
const scene=Object.create(ctx.window.AeroScene.prototype);
scene.net={airports:[{code:'IXM',lat:9.8,lon:78.1},{code:'MAA',lat:13,lon:80},{code:'GAU',lat:26,lon:91},{code:'DXB',lat:25,lon:55}]};
scene.routes={start:'IXM',goal:'GAU',results:{astar:route}};scene.routeMethod='astar';scene.routeStep=2;
scene.makeBuffer=(p,c)=>({count:p.length/3,points:p,colors:c});scene.free=()=>{};
const early=scene.makeRouteGeo();
assert.equal(early.finished.count,0,'Final route must not be revealed while still searching');
assert(early.active.count>0,'Active candidate must be wide 3D triangles');
scene.routeStep=3;const pruned=scene.makeRouteGeo();assert(pruned.rejected.count>0,'Pruned edge has visible triangle geometry');
scene.routeStep=route.trace.length;const complete=scene.makeRouteGeo();
assert(complete.finished.count>0,'Only the completed replay reveals orange solution');
assert.equal(complete.active.count,0,'Candidate overlay is replaced by the final route');
console.log('V7 replay model, progressive route geometry and CSP undo tests passed');
