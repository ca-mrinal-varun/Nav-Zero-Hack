/* Emergency Green Corridor: simulated ambulance dispatch with pre-emptive signal clearing. All virtual. */
(function () {
  const F = globalThis.FLOW;
  const E = (F.emerg = { plan: null, t: 0, running: false, speed: 12, done: false, st: {}, result: null });
  let log = F.storage.get('flow.emerg', null);
  if (!log) { log = [{ demo: true, from: 'WT', to: 'Medical College Hospital', base: 905, corr: 742, n: 2 }, { demo: true, from: 'VN', to: 'Medical College Hospital', base: 780, corr: 651, n: 2 }, { demo: true, from: 'GW', to: 'Medical College Hospital', base: 1210, corr: 998, n: 3 }, { demo: true, from: 'MM', to: 'District Hospital (demo site)', base: 1010, corr: 842, n: 3 }, { demo: true, from: 'RJ', to: 'City Hospital (demo site)', base: 690, corr: 590, n: 2 }]; F.storage.set('flow.emerg', log); }
  F.emergLog = () => log;
  const armFrom = (prev, node) => { const A = F.NODES[prev], B = F.NODES[node]; const dy = A.lat - B.lat, dx = A.lng - B.lng; return Math.abs(dy) > Math.abs(dx) ? (dy > 0 ? 0 : 2) : dx > 0 ? 1 : 3; };
  const S_TXT = { normal: 'Normal operation', clearing: 'Clearing conflicting traffic', green: 'Green priority', restored: 'Normal restored' };
  F.emergencyLive = () => (E.plan && E.running || E.plan && !E.done ? Object.assign({ done: E.done }, F.emergencyPos(E.plan, E.t, 'C')) : null);

  F.emergStart = function (from, hid, speed) {
    F.emergReset(true);
    const h = F.HOSPITALS.find((x) => x.id === hid); const plan = F.emergencyPlan(from, h);
    if (!plan) { F.toast('No route could be found for that run.', 'err'); return false; }
    E.plan = plan; E.t = 0; E.running = true; E.done = false; E.speed = speed || E.speed; E.result = null; E.st = {}; E.baseDone = false;
    plan.intersections.forEach((x) => { x.arm = armFrom(plan.route.nodes[x.idx], x.node); E.st[x.node] = 'normal'; });
    F.netEvent('Ambulance dispatched from ' + F.LOC[from].short + ' to ' + h.name + '. Green corridor planned across ' + plan.intersections.length + ' signalised junction' + (plan.intersections.length === 1 ? '' : 's') + '.', 'info');
    F.bus.emit('emerg'); return true;
  };
  F.emergReset = function (silent) {
    if (E.plan) E.plan.intersections.forEach((x) => { if (F.net.nodes[x.node] && F.net.nodes[x.node].mode === 'emergency') { F.net.nodes[x.node].mode = 'auto'; F.net.nodes[x.node].emerg = null; } });
    E.plan = null; E.running = false; E.done = false; E.result = null; E.st = {}; E.t = 0; if (!silent) F.bus.emit('emerg');
  };
  setInterval(() => {
    if (!E.plan || !E.running) return; const dt = 0.1 * E.speed; E.t += dt; const p = E.plan;
    p.intersections.forEach((x) => {
      const t = E.t; const was = E.st[x.node]; let s = t < x.arriveC - 45 ? 'normal' : t < x.arriveC - 25 ? 'clearing' : t < x.arriveC + 4 ? 'green' : 'restored';
      if (s !== was) {
        E.st[x.node] = s; const nm = F.LOC[x.node].short;
        if (s === 'clearing') { F.setNodeMode(x.node, 'emergency', x.arm); F.netEvent(nm + ': green corridor pre-empting. Conflicting traffic is being cleared safely (amber, then all-red).', 'warn', x.node); }
        if (s === 'green') F.netEvent(nm + ': green priority for the ambulance on the ' + F.ARMS[x.arm] + ' approach.', 'info', x.node);
        if (s === 'restored') { const n = F.net.nodes[x.node]; n.mode = 'auto'; n.emerg = null; F.netEvent(nm + ': ambulance passed. Normal adaptive signal operation restored.', 'restore', x.node); }
      }
      if (s === 'clearing' || s === 'green') { const n = F.net.nodes[x.node]; if (n.emerg) n.emerg.until = F.net.clock + 1; }
    });
    if (E.t >= p.corridorTotal && !E.result) {
      E.result = { base: p.baselineTotal, corr: p.corridorTotal, saved: p.saved, n: p.intersections.length };
      log.unshift({ demo: false, when: Date.now(), from: p.from, to: p.hospital.name, base: p.baselineTotal, corr: p.corridorTotal, n: p.intersections.length }); log = log.slice(0, 40); F.storage.set('flow.emerg', log);
      F.netEvent('Ambulance reached ' + p.hospital.name + ' via the green corridor, about ' + Math.round(p.saved) + ' s ahead of the no-intervention estimate.', 'info'); F.bus.emit('emerg-done');
    }
    if (E.t >= p.baselineTotal + 5) { E.running = false; E.done = true; }
    F.bus.emit('emerg');
  }, 100);

  F.views.emergency = {
    mount(el) {
      const self = this;
      el.innerHTML = '<div class="page-h"><h1>Emergency Green Corridor</h1>' + F.demoTag + '<span class="sp"></span><button class="btn" id="asm">' + F.icon('info', 'sm') + '<span>Assumptions</span></button></div>' +
        '<div class="notice" style="margin-bottom:12px">' + F.icon('shield', 'sm') + '<span>Virtual emergency management. The ambulance and the signals are simulated; nothing here connects to real ambulances, hospitals or traffic infrastructure.</span></div>' +
        '<div class="grid" style="grid-template-columns:300px minmax(0,1fr);align-items:start" id="eg"><div class="col"><div class="card"><div class="card-h"><h2>Dispatch</h2></div><div class="card-b col"><label class="f"><span>From</span><select id="from">' + F.LOCATIONS.map((l) => '<option value="' + l.id + '">' + l.name + '</option>').join('') + '</select></label><label class="f"><span>To hospital</span><select id="to">' + F.HOSPITALS.map((h) => '<option value="' + h.id + '">' + h.name + '</option>').join('') + '</select></label><label class="f"><span>Playback speed</span><select id="spd"><option value="6">6× (slow)</option><option value="12">12×</option><option value="25">25×</option><option value="50">50× (fast)</option></select></label><div class="row"><button class="btn primary" id="go">' + F.icon('ambulance', 'sm') + '<span>Dispatch ambulance</span></button><button class="btn" id="rs">' + F.icon('reset', 'sm') + '<span>Reset</span></button></div></div></div><div class="card"><div class="card-h"><h2>Junctions on the route</h2></div><div id="xs" class="list"></div></div></div>' +
        '<div class="col" style="min-width:0"><div class="kpis" id="ek"></div><div class="card" style="display:flex;flex-direction:column"><div class="card-h"><h2>Live corridor map</h2><span class="small muted" id="mst"></span></div><div id="emap" style="height:460px"></div></div><div class="card"><div class="card-h"><h2>Earlier runs</h2></div><div class="tbl-wrap"><table class="t" id="hist"></table></div></div></div></div>';
      if (matchMedia('(max-width:1000px)').matches) F.$('#eg').style.gridTemplateColumns = '1fr';
      self.sel = self.sel || { from: 'VN', to: 'H1', speed: 12 };
      F.$('#from').value = self.sel.from; F.$('#to').value = self.sel.to; F.$('#spd').value = String(E.speed || 12);
      F.$('#asm').onclick = () => { const A = F.EMERGENCY_ASSUMPTIONS; F.modal('Corridor model assumptions', '<ul style="padding-left:18px;display:grid;gap:5px"><li>Ambulance speed without intervention: free-flow speed × ' + A.ambBoost + ' reduced by 45% of the local congestion, capped at ' + A.ambMaxKmh + ' km/h.</li><li>Delay at each signalised junction without intervention: ' + A.yield + ' × half the red time (' + A.redShare + ' s for fixed, ' + A.adaptiveRed + ' s for adaptive control) plus ' + A.h + ' s for each vehicle queued ahead.</li><li>With the corridor: conflicting traffic is cleared 45 to 25 s before arrival (amber then all-red), the ambulance gets green until 4 s after crossing, and junction delay is zero. Speed improves because the lane ahead is clear.</li><li>Distances use the demonstration road graph (simplified, not surveyed). Times are simulated, not measured.</li></ul>'); };
      F.$('#go').onclick = () => { self.sel = { from: F.$('#from').value, to: F.$('#to').value }; F.emergStart(F.$('#from').value, F.$('#to').value, +F.$('#spd').value); draw(); };
      F.$('#rs').onclick = () => { F.emergReset(); draw(); };
      F.$('#spd').onchange = (e) => { E.speed = +e.target.value; };
      const layers = [F.L.roads({ neutral: true, toggle: false }), F.L.nodes({ labels: true }), F.L.places(), { id: 'em', label: 'Corridor', toggle: false, draw: (ctx) => emLayer(ctx) }];
      layers[1].toggle = false;
      const map = new F.MapView(F.$('#emap'), { layers, layerPanel: false, legend: '<span><i class="dot" style="background:var(--crit)"></i>Ambulance with corridor</span><span><i class="dot" style="background:var(--neutral)"></i>Without intervention</span><span><i class="dot ok"></i>Corridor cleared</span>' });
      self.map = map;
      function emLayer(ctx) {
        const p = E.plan; if (!p) { const a = F.NODES[F.$('#from') ? F.$('#from').value : 'VN'], b = F.HOSPITALS.find((h) => h.id === (F.$('#to') ? F.$('#to').value : 'H1')); const pa = ctx.p(a.lat, a.lng), pb = ctx.p(b.lat, b.lng); return '<line x1="' + pa.x + '" y1="' + pa.y + '" x2="' + pb.x + '" y2="' + pb.y + '" stroke="' + ctx.c('text2') + '" stroke-dasharray="4 5" stroke-width="2"/><text x="' + (pa.x + pb.x) / 2 + '" y="' + ((pa.y + pb.y) / 2 - 8) + '" text-anchor="middle">Choose Dispatch to plan the route</text>'; }
        const pts = F.routeCoords(p.route).map((q) => ctx.p(q.lat, q.lng)); const d = pts.map((q, i) => (i ? 'L' : 'M') + q.x.toFixed(1) + ' ' + q.y.toFixed(1)).join('');
        let s = '<path d="' + d + '" fill="none" stroke="' + ctx.c('mapbg') + '" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/><path d="' + d + '" fill="none" stroke="' + ctx.c('neutral') + '" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity=".6"/>';
        // cleared portion up to corridor ambulance (green)
        const cp = F.emergencyPos(p, E.t, 'C'); const dd = [pts[0]]; for (let i = 0; i < cp.leg; i++) dd.push(pts[i + 1]); const cpp = ctx.p(cp.lat, cp.lng); dd.push(cpp);
        s += '<path d="' + dd.map((q, i) => (i ? 'L' : 'M') + q.x.toFixed(1) + ' ' + q.y.toFixed(1)).join('') + '" fill="none" stroke="' + ctx.c('ok') + '" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>';
        p.intersections.forEach((x) => { const n = F.NODES[x.node], q = ctx.p(n.lat, n.lng), st = E.st[x.node] || 'normal'; const col = st === 'clearing' ? 'warn' : st === 'green' ? 'ok' : st === 'restored' ? 'ok' : 'neutral'; s += '<circle cx="' + q.x + '" cy="' + q.y + '" r="' + (st === 'clearing' || st === 'green' ? 20 : 15) + '" fill="none" stroke="' + ctx.c(col) + '" stroke-width="3"' + (st === 'clearing' ? ' stroke-dasharray="4 3"' : '') + '/>'; });
        const bp = F.emergencyPos(p, E.t, 'B'); const b = ctx.p(bp.lat, bp.lng);
        s += '<g><circle cx="' + b.x + '" cy="' + b.y + '" r="9" fill="' + ctx.c('neutral') + '" stroke="' + ctx.c('card') + '" stroke-width="2.5"/><text x="' + b.x + '" y="' + (b.y + 3.5) + '" text-anchor="middle" style="font-size:9px;stroke:none;fill:#fff;font-weight:700">B</text></g>';
        s += '<g><circle cx="' + cpp.x + '" cy="' + cpp.y + '" r="11" fill="' + ctx.c('crit') + '" stroke="' + ctx.c('card') + '" stroke-width="2.5"/><text x="' + cpp.x + '" y="' + (cpp.y + 3.8) + '" text-anchor="middle" style="font-size:10px;stroke:none;fill:#fff;font-weight:700">A</text></g>';
        return s;
      }
      function draw() {
        const p = E.plan; const mm = (s) => F.fmt.mmss(s);
        const cleared = p ? p.intersections.filter((x) => ['green', 'restored'].includes(E.st[x.node])).length : 0, tot = p ? p.intersections.length : 0;
        const cp = p ? F.emergencyPos(p, E.t, 'C') : null;
        const near = p && cp ? (() => { const l = p.legs[cp.leg]; return F.NODES[l.to].name; })() : '–';
        F.$('#ek').innerHTML = F.kpi('Arrival without intervention', p ? mm(p.baselineTotal) : '–', p ? 'min:s' : '', p ? 'estimate, includes junction delays' : 'dispatch to calculate', { icon: 'clock' }) + F.kpi('Arrival with green corridor', p ? mm(p.corridorTotal) : '–', p ? 'min:s' : '', p ? 'ETA ' + mm(Math.max(0, p.corridorTotal - E.t)) + ' remaining' : '', { icon: 'zap' }) + F.kpi('Intersections cleared', p ? cleared : '–', p ? '/' + tot : '', p ? 'signalised junctions on route' : '', { icon: 'signal' }) + F.kpi('Simulated time saved', p ? '<span style="color:var(--ok-t)">' + mm(p.saved) + '</span>' : '–', p ? 'min:s' : '', p ? F.fmt.n((p.saved / p.baselineTotal) * 100, 0) + '% of the no-intervention trip' : '', { icon: 'ambulance' }) + F.kpi('Ambulance position', p ? Math.min(100, Math.round((E.t / p.corridorTotal) * 100)) : '–', p ? '%' : '', p ? (E.t >= p.corridorTotal ? 'arrived' : 'near ' + F.esc(near)) : '', { icon: 'pin' });
        F.$('#xs').innerHTML = p ? (p.intersections.length ? p.intersections.map((x) => { const s = E.st[x.node] || 'normal'; return '<div class="row"><span class="dot ' + (s === 'clearing' ? 'warn' : s === 'normal' ? '' : 'ok') + '"></span><div style="flex:1;min-width:0"><div>' + F.esc(x.name) + '</div><div class="small muted">' + S_TXT[s] + '</div></div><span class="num small muted">+' + mm(x.arriveC) + '</span></div>'; }).join('') : '<div class="empty">No signalised junction on this route.</div>') : '<div class="empty">Dispatch an ambulance to see the junctions that will be cleared.</div>';
        F.$('#mst').textContent = p ? (E.t >= p.corridorTotal ? (E.t >= p.baselineTotal ? 'Both vehicles arrived' : 'Corridor ambulance arrived. Baseline still en route.') : 'En route, clock ' + mm(E.t)) : 'Idle';
        const hist = log.slice(0, 8); F.$('#hist').innerHTML = '<thead><tr><th>Run</th><th class="r">Without</th><th class="r">With corridor</th><th class="r">Saved</th></tr></thead><tbody>' + hist.map((h) => '<tr><td class="small">' + F.esc(F.LOC[h.from] ? F.LOC[h.from].short : h.from) + ' to ' + F.esc(h.to) + (h.demo ? ' <span class="tag-demo">seeded</span>' : '') + '</td><td class="r num">' + mm(h.base) + '</td><td class="r num">' + mm(h.corr) + '</td><td class="r num" style="color:var(--ok-t)">' + mm(h.base - h.corr) + '</td></tr>').join('') + '</tbody>';
        map.render();
      }
      draw();
      this.off = F.bus.on('emerg', draw); this.off2 = F.bus.on('net', () => { if (!E.running) draw(); });
    },
    unmount() { if (this.off) this.off(); if (this.off2) this.off2(); if (this.map) this.map.destroy(); },
  };
})();
