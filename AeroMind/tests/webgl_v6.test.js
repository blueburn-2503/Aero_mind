/* Backward compatible camera/route geometry smoke test. Run: node tests/webgl_v6.test.js */
const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const folder=path.join(__dirname,'..','aeromind','static');
const Replay=require(path.join(folder,'replay-model.js'));
const context={window:{AeroReplay:Replay,matchMedia:()=>({matches:false})},document:{},devicePixelRatio:1,requestAnimationFrame:()=>{},console};
vm.runInNewContext(fs.readFileSync(path.join(folder,'webgl.js'),'utf8'),context);
vm.runInNewContext(fs.readFileSync(path.join(folder,'ops3d.js'),'utf8'),context);
const scene=Object.create(context.window.AeroScene.prototype);
scene.net={airports:[{code:'IXM',lat:9.8345,lon:78.0934},{code:'MAA',lat:12.994,lon:80.1709},{code:'GAU',lat:26.1061,lon:91.5859}]};
scene.routes={start:'IXM',goal:'GAU',results:{astar:{path:['IXM','MAA','GAU'],visited_order:['IXM','MAA','GAU'],expanded:3,trace:[
{event:'expand',node:'IXM'}, {event:'discover',from:'IXM',node:'MAA'}, {event:'expand',node:'MAA'},
{event:'discover',from:'MAA',node:'GAU'},{event:'expand',node:'GAU'}],waypoints:['IXM','GAU']}}};
scene.routeMethod='astar';scene.routeStep=0;
scene.makeBuffer=(p,c)=>({count:p.length/3,points:p,colors:c});scene.free=()=>{};
let g=scene.makeRouteGeo();assert.equal(g.finished.count,0,'No prematurely revealed solution');
scene.routeStep=2;g=scene.makeRouteGeo();assert(g.active.count>0,'Visible current candidate route');
scene.routeStep=5;g=scene.makeRouteGeo();assert(g.finished.count>0,'Complete route at final step');
scene.focusRoute();assert(Math.abs(scene.yaw)>0.8,'camera should face India');assert(scene.distance<3,'regional route zoom');
const air=Object.create(context.window.AirfieldView.prototype);air.setCamera('eagle');assert(air.pitch>1.5);air.setCamera('apron');assert(air.pitch>1.2);
console.log('V7 progressive route and overhead camera smoke test passed');
