/* Command Centre: map, KPIs, incident feed, forecast. */
(function () {
  const F = globalThis.FLOW;
  const ARM = ['N', 'E', 'S', 'W'];

  F.nodePopupHtml = function (id) {
    const l = F.LOC[id], n = F.net.nodes[id], eq = F.net.eq || F.equipment(); const lvl = F.ciLevel(n.ci);
    const maxq = Math.max(8, ...n.q);
    const sig = n.kind === 'G' ? 'Green ' + ARM[n.arm] : n.kind === 'A' ? 'Amber ' + ARM[n.arm] : 'All red';
    const hz = F.hazardNear(l, 350);
    return '<div class="ph"><b style="flex:1">' + F.esc(l.name) + '</b>' + F.badge(lvl.label, lvl.cls) + '<button class="btn icon sm" data-pop-close aria-label="Close">' + F.icon('x', 'sm') + '</button></div><div class="pb">' +
      '<div class="row wrap" style="gap:12px"><span>Congestion <b class="num">' + Math.round(n.ci) + '</b>/100</span><span>Wait <b class="num">' + Math.round(n.wait) + ' s</b></span></div>' +
      '<div>' + [0, 1, 2, 3].map((a) => '<div class="score-row" style="grid-template-columns:20px 1fr 28px"><span class="muted">' + ARM[a] + '</span><div class="bar ' + F.levelColor(Math.min(100, (n.q[a] / maxq) * 100)) + '"><i style="width:' + Math.round((n.q[a] / maxq) * 100) + '%"></i></div><span class="num">' + Math.round(n.q[a]) + '</span></div>').join('') + '</div>' +
      '<dl class="kv"><dt>Signal</dt><dd>' + (eq.sigFault[id] ? '<span style="color:var(--crit-t)">Fault, fixed timer</span>' : 'Operational') + '</dd><dt>Phase</dt><dd>' + sig + ' · ' + n.remain + ' s</dd><dt>Mode</dt><dd>' + ({ auto: 'Adaptive', fixed: 'Fixed timer', manual: 'Manual (sim)', emergency: 'Emergency' })[n.mode] + '</dd><dt>CCTV</dt><dd>' + (eq.cctvOff[id] ? '<span style="color:var(--crit-t)">Offline</span>' : 'Online') + '</dd><dt>Open hazards ≤350 m</dt><dd>' + hz.count + '</dd></dl>' +
      '<div class="row"><button class="btn sm" data-go="signals" data-node="' + id + '">Signal panel</button><button class="btn sm" data-go="hotspots" data-node="' + id + '">Risk</button></div><div class="tiny muted">Simulated demonstration data.</div></div>';
  };
  F.hazPopupHtml = function (r) {
    const h = F.HAZ[r.type];
    return '<div class="ph"><b style="flex:1">' + F.esc(h.label) + '</b>' + F.badge(F.SEVERITY[r.severity].label, F.sevCls[r.severity]) + '<button class="btn icon sm" data-pop-close aria-label="Close">' + F.icon('x', 'sm') + '</button></div><div class="pb"><div>' + F.esc(r.desc || 'No description') + '</div><dl class="kv"><dt>Complaint</dt><dd>' + F.esc(r.id) + '</dd><dt>Status</dt><dd>' + F.esc(r.status) + '</dd><dt>Reported</dt><dd>' + F.fmt.date(r.created) + '</dd><dt>Nearest junction</dt><dd>' + F.esc(F.nearestNode(r, (n) => n.signal).node.name) + '</dd></dl>' + (r.photo ? '<img class="photo-prev" alt="Photo attached to complaint" src="' + r.photo + '">' : '') + (r.demo ? '<div class="tiny muted">Seeded demonstration complaint.</div>' : '') + '</div>';
  };
  F.attachPopupNav = function (map) { map.el.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) { F.pendingNode = b.dataset.node; F.go(b.dataset.go); } }); };

  F.views.command = {
    mount(el) {
      const ev = [];
      el.innerHTML =
        '<div class="page-h"><h1>Command Centre</h1>' + F.demoTag + '<span class="sp"></span><span class="muted small hide-m">Map positions are real Jabalpur geography; traffic, incidents and complaints are simulated.</span></div>' +
        '<div class="kpis" id="kpis"></div>' +
        '<div class="cc" style="margin-top:12px"><div class="card" style="display:flex;flex-direction:column"><div class="card-h"><h2>Live traffic map</h2><span class="small muted" id="map-sub"></span></div><div id="map" style="flex:1;min-height:440px;border:0;border-radius:0"></div></div>' +
        '<div class="cc-side"><div class="card"><div class="card-h"><h2>Live incident feed</h2>' + F.demoTag + '</div><div class="list" id="feed" style="max-height:250px;overflow:auto"></div></div>' +
        '<div class="card"><div class="card-h"><h2>Congestion forecast</h2></div><div class="card-b col" id="fc"></div></div></div></div>' +
        '<div class="grid g2" style="margin-top:12px"><div class="card"><div class="card-h"><h2>Network congestion index, today</h2></div><div class="card-b"><div id="ch1"></div></div></div>' +
        '<div class="card"><div class="card-h"><h2>Most congested intersections</h2></div><div class="tbl-wrap"><table class="t" id="top"></table></div></div></div>';
      const layers = [F.L.roads({ toggle: true }), F.L.nodes(), F.L.cctv(), F.L.hazards(), F.L.places(), { id: 'amb', label: 'Emergency vehicles', draw: (ctx) => ambLayer(ctx) }];
      layers[0].label = 'Congestion on roads'; layers[1].label = 'Traffic signals and density'; layers[3].label = 'Reported road hazards';
      const map = new F.MapView(F.$('#map'), {
        layers, legend: F.mapLegendCong + '<span><i class="dot" style="background:var(--crit);border-radius:2px"></i>Hazard or fault</span>', label: 'Jabalpur live traffic map',
        onMarker(type, id, x, y) {
          if (type === 'node') { const l = F.LOC[id]; map.popup(F.nodePopupHtml(id), l.lat, l.lng); }
          else if (type === 'haz') { const r = F.reports().find((q) => q.id === id); if (r) map.popup(F.hazPopupHtml(r), r.lat, r.lng); }
          else if (type === 'cctv') { const l = F.LOC[id]; const off = (F.net.eq || F.equipment()).cctvOff[id]; map.popup('<div class="ph"><b style="flex:1">CCTV at ' + F.esc(l.name) + '</b>' + F.badge(off ? 'Offline' : 'Online', off ? 'crit' : 'ok') + '<button class="btn icon sm" data-pop-close aria-label="Close">' + F.icon('x', 'sm') + '</button></div><div class="pb small muted">' + (off ? 'Camera not reporting. A "Non-functional CCTV" complaint or seeded fault marks it offline.' : 'Camera reporting normally (simulated).') + '</div>', l.lat, l.lng); }
          else if (type === 'school') { const s = F.SCHOOLS.find((q) => q.id === id); map.popup('<div class="ph"><b style="flex:1">' + F.esc(s.name) + '</b><button class="btn icon sm" data-pop-close aria-label="Close">' + F.icon('x', 'sm') + '</button></div><div class="pb small muted">Demonstration school location used by the Safe School Routes module.</div>', s.lat, s.lng); }
          else if (type === 'hosp') { const s = F.HOSPITALS.find((q) => q.id === id); map.popup('<div class="ph"><b style="flex:1">' + F.esc(s.name) + '</b><button class="btn icon sm" data-pop-close aria-label="Close">' + F.icon('x', 'sm') + '</button></div><div class="pb"><div class="small muted">Hospital destination for the Emergency Corridor module.</div><button class="btn sm" data-go="emergency">Plan an emergency run</button></div>', s.lat, s.lng); }
        },
      });
      F.attachPopupNav(map);
      function ambLayer(ctx) {
        let s = ''; const a = F.emergencyLive && F.emergencyLive();
        F.HOSPITALS.forEach((h, i) => { const p = ctx.p(h.lat, h.lng); s += '<g><rect x="' + (p.x + 8) + '" y="' + (p.y - 14) + '" width="22" height="13" rx="3" fill="' + ctx.c('card') + '" stroke="' + ctx.c('neutral') + '"/><text x="' + (p.x + 19) + '" y="' + (p.y - 4.5) + '" text-anchor="middle" style="font-size:8px;stroke:none">stby</text></g>'; });
        if (a) { const p = ctx.p(a.lat, a.lng); s += '<g><circle cx="' + p.x + '" cy="' + p.y + '" r="9" fill="' + ctx.c('crit') + '" stroke="' + ctx.c('card') + '" stroke-width="2.5"/><text x="' + p.x + '" y="' + (p.y + 3.5) + '" text-anchor="middle" style="font-size:9px;stroke:none;fill:#fff;font-weight:700">A</text></g>'; }
        return s;
      }
      function kpis() {
        const a = F.net.agg, nh = F.activeHazards().length;
        const plan = F.emergencyPlan('RS', F.HOSPITALS[0]); let free = 0; plan.legs.forEach((lg) => (free += lg.len / (Math.min(60, lg.edge.vff * 1.25) / 3.6)));
        const delay = Math.max(0, plan.baselineTotal - free) / 60;
        F.$('#kpis').innerHTML =
          F.kpi('Vehicles on monitored roads', F.fmt.n(a.vehicles), '', 'estimated, 13 junctions', { icon: 'car' }) +
          F.kpi('Average waiting time', F.fmt.n(a.wait), 's', 'per vehicle at signals', { icon: 'clock' }) +
          F.kpi('Congestion index', '<span style="color:var(--' + F.levelColor(a.ci) + '-t)">' + Math.round(a.ci) + '</span>', '/100', F.ciLevel(a.ci).label + ' network', { icon: 'gauge' }) +
          F.kpi('Active road hazards', nh, '', F.reports().length - nh + ' resolved', { icon: 'alert' }) +
          F.kpi('Operational traffic signals', a.signalsOk, '/' + a.signalsTotal, a.signalsTotal - a.signalsOk ? '<span style="color:var(--crit-t)">' + (a.signalsTotal - a.signalsOk) + ' malfunction alert</span>' : 'all operating', { icon: 'signal' }) +
          F.kpi('Estimated fuel wastage', F.fmt.n(a.fuelLph), 'L/h', 'idling in queues, ' + a.camsOk + '/' + a.camsTotal + ' CCTV online', { icon: 'fuel' }) +
          F.kpi('Emergency response delay', F.fmt.n(delay, 1), 'min', 'Rly Stn to Medical College vs free flow', { icon: 'ambulance' });
        F.$('#map-sub').textContent = 'Simulated clock ' + F.fmt.clock(F.net.clock);
      }
      function feed() {
        const e = F.net.evts.slice(0, 14);
        const hz = F.reports().filter((r) => !r.demo || r.status !== 'Resolved').slice(0, 3).map((r) => ({ t: -1, text: 'Complaint ' + r.id + ': ' + F.HAZ[r.type].label + ' (' + r.status + ')', kind: r.severity === 'high' ? 'crit' : 'info', stamp: F.fmt.date(r.created) }));
        const rows = e.map((x) => ({ text: x.text, kind: x.kind, stamp: F.fmt.clock(x.t) }));
        const all = rows.concat(hz);
        F.$('#feed').innerHTML = all.length ? all.map((x) => '<div class="feed-i"><span class="dot ' + (x.kind === 'crit' ? 'crit' : x.kind === 'warn' ? 'warn' : 'neutral') + '" style="margin-top:5px"></span><div style="flex:1;min-width:0">' + F.esc(x.text) + '</div><span class="tm">' + x.stamp + '</span></div>').join('') : '<div class="empty">No incidents yet. Alerts appear as congestion builds.</div>';
      }
      let fcNode = null;
      function forecast() {
        const ranked = Object.values(F.net.nodes).sort((a, b) => b.ci - a.ci); const id = fcNode || ranked[0].id;
        const host = F.$('#fc'); const keep = host.querySelector('select'); const focused = document.activeElement && host.contains(document.activeElement);
        if (focused) return; // do not rebuild while user is interacting with the selects
        const rows = [15, 30, 60].map((d) => { const p = F.predictCI(id, d); return { d, p }; });
        const cur = F.net.nodes[id].ci; const adv = F.predictionAdvice(id, 30, rows[1].p.value);
        host.innerHTML = '<div class="row"><select id="fc-node" aria-label="Forecast intersection">' + F.LOCATIONS.map((l) => '<option value="' + l.id + '"' + (l.id === id ? ' selected' : '') + '>' + F.esc(l.name) + '</option>').join('') + '</select></div>' +
          '<div class="row" style="gap:6px"><div class="kpi" style="flex:1;padding:6px 8px"><div class="l">Now</div><div class="v" style="font-size:16px">' + Math.round(cur) + '</div></div>' + rows.map((r) => '<div class="kpi" style="flex:1;padding:6px 8px"><div class="l">+' + r.d + ' min</div><div class="v" style="font-size:16px;color:var(--' + F.levelColor(r.p.value) + '-t)">' + Math.round(r.p.value) + '</div><div class="s tiny">' + F.ciLevel(r.p.value).label + '</div></div>').join('') + '</div>' +
          '<div class="row"><select id="fc-w" aria-label="Simulated weather">' + Object.entries(F.WEATHER).map(([k, v]) => '<option value="' + k + '"' + (F.settings.weather === k ? ' selected' : '') + '>' + v.label + '</option>').join('') + '</select><select id="fc-e" aria-label="Special event">' + Object.entries(F.EVENTS).map(([k, v]) => '<option value="' + k + '"' + (F.settings.event === k ? ' selected' : '') + '>' + v.label + '</option>').join('') + '</select></div>' +
          '<div class="small"><b>Recommended actions (+30 min)</b><ul style="margin:4px 0 0;padding-left:16px">' + adv.map((a) => '<li>' + F.esc(a) + '</li>').join('') + '</ul></div>' +
          '<details class="small muted"><summary style="cursor:pointer">How this is calculated</summary>Expected index at the target time (time-of-day profile, school hours, weather, events, open hazards) plus today\'s current deviation from that pattern, which fades with a 25 minute time constant. A transparent formula, not a trained AI model.</details>';
        F.$('#fc-node').onchange = (e) => { fcNode = e.target.value; forecast(); };
        F.$('#fc-w').onchange = (e) => { F.setSetting('weather', e.target.value); };
        F.$('#fc-e').onchange = (e) => { F.setSetting('event', e.target.value); };
      }
      function charts() {
        const h = F.net.hist; F.chart(F.$('#ch1'), { labels: h.map((x) => F.fmt.clock(x.min)), series: [{ name: 'Network congestion index', data: h.map((x) => x.ci), color: 'neutral', type: 'area' }], h: 180, yMax: 100, title: 'Network congestion index today', xEvery: Math.max(1, Math.ceil(h.length / 8)) });
        const top = Object.values(F.net.nodes).sort((a, b) => b.ci - a.ci).slice(0, 6);
        F.$('#top').innerHTML = '<thead><tr><th>Intersection</th><th>Level</th><th class="r">Index</th><th class="r">Wait</th><th style="width:30%">Density</th></tr></thead><tbody>' + top.map((n) => '<tr><td>' + F.esc(F.LOC[n.id].name) + '</td><td>' + F.levelBadge(n.ci) + '</td><td class="r num">' + Math.round(n.ci) + '</td><td class="r num">' + Math.round(n.wait) + ' s</td><td><div class="bar ' + F.levelColor(n.ci) + '"><i style="width:' + Math.round(n.ci) + '%"></i></div></td></tr>').join('') + '</tbody>';
      }
      function tick() { kpis(); map.render(); feed(); charts(); forecast(); }
      tick();
      this.offs = [F.bus.on('net', tick), F.bus.on('reports', tick), F.bus.on('settings', forecast)];
      this.map = map;
    },
    unmount() { (this.offs || []).forEach((o) => o()); if (this.map) this.map.destroy(); },
  };
})();
