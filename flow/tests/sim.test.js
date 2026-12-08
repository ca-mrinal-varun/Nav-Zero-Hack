const F=require('./load')(['core.js','data.js','signal.js','sim.js']);
function run(name,preset,secs,events){
  const p=new F.SimPair(4242); p.applyPreset(preset);
  const t0=Date.now(); let overlaps=0, nan=0;
  const steps=Math.round(secs/0.1);
  for(let i=0;i<steps;i++){ if(events) events(p,i*0.1); p.step(1);
    if(i%20===0){ for(const s of [p.conv,p.adapt]){ const vs=s.vehicles; for(let a=0;a<vs.length;a++){ if(!isFinite(vs[a].s)||!isFinite(vs[a].v)) nan++; for(let b=a+1;b<vs.length;b++){ const A=vs[a],B=vs[b]; if(A.arm===B.arm&&A.lane===B.lane&&A.s<70&&B.s<70&&!A.off&&!B.off){ const lead=A.s>B.s?A:B, fol=A.s>B.s?B:A; const g=(lead.s-lead.spec.len)-fol.s; if(g<-0.3) overlaps++; } } } } } }
  const c=F.comparePair(p);
  console.log('\n== '+name+' ('+secs+'s sim, '+(Date.now()-t0)+' ms) overlaps='+overlaps+' nan='+nan);
  const f=(m)=>`wait ${m.avgWait.toFixed(1)}s maxQ ${m.maxQueue} thr ${m.throughput.toFixed(0)}/h crossed ${m.crossed}/${m.arrived} idleFuel ${m.fuelIdle.toFixed(3)}L co2 ${m.co2.toFixed(2)}kg ped ${m.pedAvg.toFixed(1)}s pedX ${m.pedCrossed} amb ${m.ambDelay.toFixed(1)}`;
  console.log(' fixed   :',f(c.c)); console.log(' adaptive:',f(c.a));
  console.log(' improvement wait',c.pct.avgWait.toFixed(1)+'% queue',c.pct.maxQueue.toFixed(1)+'% thr',c.pct.throughput.toFixed(1)+'% fuel',c.pct.fuelIdle.toFixed(1)+'%');
  return p;
}
run('normal','normal',600);
run('peak','peak',600);
run('school','school',600);
const p=run('ambulance from West at 200s','peak',420,(p,t)=>{ if(Math.abs(t-200)<0.05) p.spawnAmbulance(3); });
console.log(' amb fixed exit',p.conv.stats.amb.exitTimes,'delays',p.conv.stats.amb.delays,' adaptive exit',p.adapt.stats.amb.exitTimes,'delays',p.adapt.stats.amb.delays);
const q=run('malfunction 100-250','normal',400,(p,t)=>{ if(Math.abs(t-100)<0.05) p.setMalfunction(true); if(Math.abs(t-250)<0.05) p.setMalfunction(false); });
run('obstruction north 100+','normal',400,(p,t)=>{ if(Math.abs(t-100)<0.05) p.setObstruction(0,true); });
console.log('adaptive log sample:'); (new F.SimPair()).adapt.log.slice(0,1);
const pp=new F.SimPair(4242); pp.step(3000); pp.adapt.log.slice(0,8).reverse().forEach(l=>console.log('  ',l.t.toFixed(0),l.text));
