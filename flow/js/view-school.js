/* Safe School Routes: A* / Dijkstra route options with an illustrative safety score. */
(function () {
  const F = globalThis.FLOW;
  const COL = { fastest: { c: 'text', dash: '9 7', w: 4 }, safest: { c: 'ok', w: 7 }, least: { c: 'neutral', w: 5 } };
  const scls = (s) => (s >= 75 ? 'ok' : s >= 60 ? 'warn' : s >= 45 ? 'heavy' : 'crit');
  const COMP = { congestion: 'Traffic congestion', hazards: 'Reported hazards', accident: 'Accident risk', crossing: 'Missing pedestrian crossings', signals: 'Signal gaps', obstruction: 'Obstruction reports' };
  F.schoolDefault = { from: 'RS', to: 'S4' };

  F.views.school = {
    mount(el) {
      const self = this; const st = (self.st = self.st || { from: F.schoolDefault.from, to: F.schoolDefault.to, sel: 'safest' }); let res = null, prev = null, note = '';
      el.innerHTML = '<div class="page-h"><h1>Safe School Routes</h1>' + F.demoTag + '<span class="sp"></span><button class="btn" id="simhz">' + F.icon('alert', 'sm') + '<span>Simulate a cattle report on the safest route</span></button></div>' +
        '<div class="notice" style="margin-bottom:12px">' + F.icon('info', 'sm') + '<span>Safety scores are illustrative, calculated from simulated congestion, seeded incident history and open complaints. They are not certified real-world safety assessments.</span></div>' +
        '<div class="grid" style="grid-template-columns:minmax(0,1fr) minmax(0,1.25fr);align-items:start" id="sg"><div class="col"><div class="card"><div class="card-h"><h2>Plan a commute</h2></div><div class="card-b col"><label class="f"><span>Start location</span><select id="from">' + F.LOCATIONS.map((l) => '<option value="' + l.id + '">' + l.name + '</option>').join('') + '</select></label><label class="f"><span>Destination school</span><select id="to">' + F.SCHOOLS.map((s) => '<option value="' + s.id + '">' + s.name + '</option>').join('') + '</select></label><div class="small muted">You can also click the map to set the start: it snaps to the nearest junction.</div></div></div><div id="notice"></div><div id="cards" class="col"></div><div class="card"><div class="card-h"><h2>Why this route</h2></div><div class="card-b col small" id="why"></div></div></div>' +
        '<div class="col"><div class="card" style="display:flex;flex-direction:column"><div class="card-h"><h2>Route map</h2></div><div id="smap" style="height:480px"></div></div><div class="card"><div class="card-h"><h2>Safety breakdown</h2><span class="small muted" id="bk-t"></span></div><div class="card-b col" id="bk"></div></div></div></div>';
      if (matchMedia('(max-width:1000px)').matches) F.$('#sg').style.gridTemplateColumns = '1fr';
      F.$('#from').value = st.from; F.$('#to').value = st.to;
      F.$('#from').onchange = (e) => { st.from = e.target.value; prev = null; note = ''; calc(); }; F.$('#to').onchange = (e) => { st.to = e.target.value; prev = null; note = ''; calc(); };
      const legend = '<span><i class="dot" style="background:var(--ok)"></i>Safest</span><span><i class="dot" style="background:var(--text)"></i>Fastest</span><span><i class="dot" style="background:var(--neutral)"></i>Least congested</span>';
      const map = new F.MapView(F.$('#smap'), {
        layers: [F.L.roads({ neutral: true, toggle: false }), F.L.nodes({ labels: false }), F.L.hazards(), F.L.places(), F.L.route(() => (res ? ['least', 'fastest', 'safest'].filter((k) => res[k]).map((k) => ({ route: res[k], color: (ctx) => ctx.c(COL[k].c), w: st.sel === k ? COL[k].w + 3 : COL[k].w, dash: COL[k].dash })) : [])), F.L.pins(() => [{ lat: F.NODES[st.from].lat, lng: F.NODES[st.from].lng, color: 'text', fg: 'var(--card)', t: 'A' }, { lat: F.NODES[st.to].lat, lng: F.NODES[st.to].lng, color: 'text', t: 'B' }])],
        legend, onMarker(type, id) { if (type === 'node') { st.from = id; F.$('#from').value = id; prev = null; calc(); } else if (type === 'haz') { const r = F.reports().find((q) => q.id === id); if (r) map.popup(F.hazPopupHtml(r), r.lat, r.lng); } },
        onClick(g) { const n = F.nearestNode(g, (x) => x.signal || x.link); if (n.node) { st.from = n.node.id; if (F.LOC[n.node.id]) F.$('#from').value = n.node.id; prev = null; calc(); } },
      });
      F.attachPopupNav(map); self.map = map;
      function calc() {
        const old = res; res = F.routeSet(st.from, st.to);
        if (old && prev && old.safest && res.safest && old.safest.nodes.join() !== res.safest.nodes.join() && prev === 'reports') {
          const avoided = old.safest.hazards.filter((h) => !res.safest.hazards.find((x) => x.id === h.id));
          note = 'Route recalculated after the new report. Safest route changed from ' + old.safest.nodes.filter((n) => F.LOC[n]).map((n) => F.LOC[n].short).join(' → ') + ' to ' + res.safest.nodes.filter((n) => F.LOC[n]).map((n) => F.LOC[n].short).join(' → ') + '. Safety score ' + old.safest.safety + ' → ' + res.safest.safety + '.';
        } else if (old && prev === 'reports' && old.safest && res.safest && old.safest.nodes.join() === res.safest.nodes.join()) note = 'Route recalculated after the new report. The safest route is unchanged, but its safety score moved from ' + old.safest.safety + ' to ' + res.safest.safety + ' because of the hazard it still passes.';
        prev = null; F.lastRoutes = res; render();
      }
      function render() {
        F.$('#notice').innerHTML = note ? '<div class="notice" style="border-color:var(--text2);color:var(--text)">' + F.icon('route', 'sm') + '<span>' + F.esc(note) + '</span></div>' : '';
        F.$('#cards').innerHTML = ['safest', 'fastest', 'least'].map((k) => { const r = res[k]; if (!r) return ''; const names = r.nodes.filter((n) => F.LOC[n]).map((n) => F.LOC[n].short).join(' → ');
          return '<div class="card" data-k="' + k + '" style="cursor:pointer;' + (st.sel === k ? 'border-color:var(--text2);box-shadow:inset 3px 0 0 var(--' + COL[k].c + ')' : '') + '" tabindex="0" role="button" aria-pressed="' + (st.sel === k) + '"><div class="card-b col" style="gap:6px"><div class="row"><b style="flex:1">' + F.ROUTE_CRIT[k] + ' route</b>' + (k === 'safest' ? F.badge('Recommended', 'ok') : '') + '</div><div class="row" style="gap:16px;flex-wrap:wrap"><div><div class="num" style="font-size:20px;font-weight:600">' + (r.dist / 1000).toFixed(2) + '<small class="muted"> km</small></div></div><div><div class="num" style="font-size:20px;font-weight:600">' + Math.round(r.time / 60) + '<small class="muted"> min</small></div></div><div><div class="num" style="font-size:20px;font-weight:600;color:var(--' + scls(r.safety) + '-t)">' + r.safety + '<small class="muted"> /100 safety</small></div></div></div><div class="small muted">' + F.esc(names) + '</div><div class="small">' + (r.hazards.length ? '<span style="color:var(--heavy-t)">' + r.hazards.length + ' reported hazard' + (r.hazards.length > 1 ? 's' : '') + ' nearby: ' + r.hazards.slice(0, 3).map((h) => F.esc(F.HAZ[h.type].label)).join(', ') + '</span>' : 'No open hazards reported near this route') + '</div></div></div>'; }).join('');
        F.$('#why').innerHTML = res.explain.map((t) => '<div>' + F.esc(t) + '</div>').join('') + '<div class="muted" style="margin-top:4px">Computed with A* search (' + res.fastest.expanded + ' of ' + Object.keys(F.NODES).length + ' junctions expanded for the fastest route) on the local road graph. The safest route is the best safety score among the three computed options.</div>';
        const r = res[st.sel]; F.$('#bk-t').textContent = F.ROUTE_CRIT[st.sel] + ' route';
        F.$('#bk').innerHTML = Object.entries(COMP).map(([k, l]) => '<div class="score-row" style="grid-template-columns:150px 1fr 38px"><span class="small">' + l + '</span><div class="bar ' + (r.comps[k] > 0.5 ? 'crit' : r.comps[k] > 0.3 ? 'heavy' : r.comps[k] > 0.15 ? 'warn' : 'ok') + '"><i style="width:' + Math.round(Math.min(1, r.comps[k]) * 100) + '%"></i></div><span class="num small">' + Math.round(r.comps[k] * 100) + '%</span></div>').join('') + '<div class="tiny muted">Bars show the penalty from each factor (lower is safer). Signals working on route: ' + r.signalsOk + '/' + r.signalsTotal + '.</div>';
        map.render();
      }
      F.$('#cards').addEventListener('click', (e) => { const c = e.target.closest('[data-k]'); if (c) { st.sel = c.dataset.k; render(); } });
      F.$('#cards').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { const c = e.target.closest('[data-k]'); if (c) { e.preventDefault(); st.sel = c.dataset.k; render(); } } });
      F.$('#simhz').onclick = () => { const s = res.safest; const e = s.edges[Math.floor(s.edges.length / 2)]; const A = F.NODES[e.a], B = F.NODES[e.b]; prev = 'reports'; F.addReport({ type: 'cattle', severity: 'high', desc: 'Stray cattle on the carriageway (simulated for the route demo).', lat: (A.lat + B.lat) / 2, lng: (A.lng + B.lng) / 2, mine: true }); F.toast('Cattle report added. Recalculating the route.'); };
      calc();
      this.off = F.bus.on('reports', () => { prev = 'reports'; calc(); });
      this.off2 = F.bus.on('net', () => { if (res) { const keep = res; res = F.routeSet(st.from, st.to); F.lastRoutes = res; render(); } });
    },
    unmount() { if (this.off) this.off(); if (this.off2) this.off2(); if (this.map) this.map.destroy(); },
  };
})();
