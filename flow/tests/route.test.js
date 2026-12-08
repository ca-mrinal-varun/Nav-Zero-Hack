const F=require('./load')(['core.js','data.js','signal.js','sim.js','network.js','routing.js']);
let fail=0; const ok=(c,m)=>{ if(!c){fail++;console.log('FAIL',m);} };
// A* equals Dijkstra on all pairs, all criteria
let pairs=0;
const ids=Object.keys(F.NODES);
for(const a of ids.slice(0,20)) for(const b of ids.slice(0,20)){ if(a===b) continue; for(const c of ['fastest','safest','least']){ const x=F.findRoute(a,b,c,'astar'), y=F.findRoute(a,b,c,'dijkstra'); pairs++; ok(x&&y&&Math.abs(x.cost-y.cost)<1e-6, `A* != Dijkstra ${a}-${b} ${c}`); } }
console.log('A* vs Dijkstra checked',pairs,'cases');
const set=F.routeSet('RS','S2');
for(const k of ['fastest','safest','least']){ const r=set[k]; console.log(k.padEnd(8),r.nodes.join('>'),(r.dist/1000).toFixed(2)+'km',Math.round(r.time/60*10)/10+'min','safety',r.safety,'hz',r.hazards.length,'exp',r.expanded); }
console.log(set.explain.join('\n'));
// hazard reroute test: add high cattle report on a safest edge midpoint
const s=set.safest; const e=s.edges[Math.floor(s.edges.length/2)]; const A=F.NODES[e.a],B=F.NODES[e.b];
F.addReport({type:'cattle',severity:'high',desc:'test',lat:(A.lat+B.lat)/2,lng:(A.lng+B.lng)/2});
const s2=F.routeSet('RS','S2');
console.log('after cattle on',e.a+'-'+e.b,'safest:',s2.safest.nodes.join('>'),'safety',s2.safest.safety,'changed',s2.safest.nodes.join()!==s.nodes.join());
// emergency plan
for(const from of ['WT','VN','GW']){ const pl=F.emergencyPlan(from,F.HOSPITALS[0]); console.log('EMERG',from,'->H1',pl.route.nodes.join('>'),'base',Math.round(pl.baselineTotal),'s corridor',Math.round(pl.corridorTotal),'s saved',Math.round(pl.saved),'s xs',pl.intersections.length); }
const pl=F.emergencyPlan('VN',F.HOSPITALS[0]); const p0=F.emergencyPos(pl,0,'C'),p1=F.emergencyPos(pl,9999,'B'); ok(p1.done,'ends'); 
// net sanity
F.netTick(1); console.log('net agg',JSON.stringify(F.net.agg), 'clock',F.fmt.clock(F.net.clock));
console.log('CI by node',F.LOCATIONS.map(l=>l.id+':'+Math.round(F.net.nodes[l.id].ci)).join(' '));
for(const m of [300,540,720,1110,1380]) console.log(F.fmt.clock(m), 'est CI mean', F.mean(F.LOCATIONS.map(l=>F.estimateCI(l.id,m))).toFixed(0));
for(let i=0;i<120;i++) F.netTick(1); console.log('after 120 ticks clock',F.fmt.clock(F.net.clock),'ci',F.net.agg.ci.toFixed(1),'veh',F.net.agg.vehicles,'events',F.net.evts.length);
console.log(fail?('FAILURES '+fail):'ALL OK');
