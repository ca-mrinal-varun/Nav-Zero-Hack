/* Road Hazard Reporting: operator console (map, list, status management). Demo only, no authentication. */
(function () {
  const F = globalThis.FLOW;
  const age = (t) => { const h = (Date.now() - t) / 3600e3; return h < 1 ? Math.max(1, Math.round(h * 60)) + ' min' : h < 48 ? Math.round(h) + ' h' : Math.round(h / 24) + ' d'; };
  F.fmtAge = age;

  F.views.hazards = {
    mount(el) {
      const self = this; self.f = self.f || { status: 'open', type: 'all', sev: 'all' };
      el.innerHTML =
        '<div class="page-h"><h1>Road Hazard Reporting</h1>' + F.demoTag + '<span class="sp"></span><button class="btn" id="to-portal">' + F.icon('plus', 'sm') + '<span>Report a hazard</span></button></div>' +
        '<div class="kpis" id="hk"></div>' +
        '<div class="grid" style="grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);margin-top:12px;align-items:start" id="hg"><div class="card"><div class="card-h"><h2>Complaints</h2><span class="small muted" id="hcount"></span></div><div class="card-b row wrap" style="border-bottom:1px solid var(--border)"><select id="f-status" aria-label="Status filter" style="width:auto"></select><select id="f-type" aria-label="Category filter" style="width:auto"></select><select id="f-sev" aria-label="Severity filter" style="width:auto"></select></div><div class="tbl-wrap" style="max-height:480px;overflow:auto"><table class="t" id="ht"></table></div></div>' +
        '<div class="col"><div class="card" style="display:flex;flex-direction:column"><div class="card-h"><h2>Hazard map</h2></div><div id="hmap" style="height:430px"></div></div><div class="notice">' + F.icon('info', 'sm') + '<span><b>Operator console (demo).</b> Changing a status here updates this browser only. There is no authentication in this prototype, and complaints are not sent to any municipal authority.</span></div></div></div>';
      if (matchMedia('(max-width:1000px)').matches) F.$('#hg').style.gridTemplateColumns = '1fr';
      const fs = F.$('#f-status'), ft = F.$('#f-type'), fv = F.$('#f-sev');
      fs.innerHTML = [['open', 'Open (not resolved)'], ['all', 'All statuses']].concat(F.STATUSES.map((s) => [s, s])).map((o) => '<option value="' + o[0] + '">' + o[1] + '</option>').join('');
      ft.innerHTML = '<option value="all">All categories</option>' + F.HAZARD_TYPES.map((t) => '<option value="' + t.id + '">' + t.label + '</option>').join('');
      fv.innerHTML = '<option value="all">All severities</option>' + Object.entries(F.SEVERITY).map(([k, v]) => '<option value="' + k + '">' + v.label + '</option>').join('');
      fs.value = self.f.status; ft.value = self.f.type; fv.value = self.f.sev;
      [[fs, 'status'], [ft, 'type'], [fv, 'sev']].forEach(([s, k]) => (s.onchange = () => { self.f[k] = s.value; draw(); }));
      F.$('#to-portal').onclick = () => F.go('citizen');
      const layers = [F.L.roads({ neutral: true, toggle: false }), F.L.nodes({ labels: false }), F.L.hazards(), F.L.places()];
      layers[1].toggle = false; layers[3].label = 'Schools and hospitals';
      const map = new F.MapView(F.$('#hmap'), { layers, legend: '<span><i class="dot crit"></i>High</span><span><i class="dot heavy"></i>Medium</span><span><i class="dot warn"></i>Low</span>', onMarker(type, id) { if (type === 'haz') { const r = F.reports().find((q) => q.id === id); if (r) map.popup(F.hazPopupHtml(r), r.lat, r.lng); } else if (type === 'node') { const l = F.LOC[id]; map.popup(F.nodePopupHtml(id), l.lat, l.lng); } } });
      F.attachPopupNav(map); self.map = map;
      const filtered = () => F.reports().filter((r) => (self.f.status === 'open' ? r.status !== 'Resolved' : self.f.status === 'all' || r.status === self.f.status) && (self.f.type === 'all' || r.type === self.f.type) && (self.f.sev === 'all' || r.severity === self.f.sev));
      function kpis() {
        const all = F.reports(), res = all.filter((r) => r.status === 'Resolved'), open = all.length - res.length;
        const avgH = res.length ? F.mean(res.map((r) => (r.updated - r.created) / 3600e3)) : 0;
        F.$('#hk').innerHTML = F.kpi('Open complaints', open, '', 'not yet resolved', { icon: 'alert' }) + F.kpi('High severity open', all.filter((r) => r.status !== 'Resolved' && r.severity === 'high').length, '', 'needs priority', { icon: 'zap' }) + F.kpi('Resolved', res.length, '/' + all.length, all.length ? Math.round((res.length / all.length) * 100) + '% resolution rate' : '', { icon: 'check' }) + F.kpi('Average time to resolve', F.fmt.n(avgH, 1), 'h', res.length ? 'across resolved complaints' : 'no resolved complaints yet', { icon: 'clock' });
      }
      function draw() {
        kpis(); const list = filtered(); F.$('#hcount').textContent = list.length + ' shown';
        F.$('#ht').innerHTML = list.length ? '<thead><tr><th>Complaint</th><th>Category</th><th>Severity</th><th>Near</th><th>Age</th><th>Status</th></tr></thead><tbody>' + list.map((r) => '<tr data-id="' + F.esc(r.id) + '" style="cursor:pointer"><td class="mono small">' + F.esc(r.id) + (r.demo ? ' <span class="tag-demo">demo</span>' : '') + '</td><td>' + F.esc(F.HAZ[r.type].label) + '</td><td>' + F.badge(F.SEVERITY[r.severity].label, F.sevCls[r.severity]) + '</td><td class="small">' + F.esc(F.nearestNode(r, (n) => n.signal).node.short || F.nearestNode(r, (n) => n.signal).node.name) + '</td><td class="num small">' + age(r.created) + '</td><td><select data-st="' + F.esc(r.id) + '" aria-label="Status of ' + F.esc(r.id) + '" style="height:26px;min-width:110px">' + F.STATUSES.map((s) => '<option' + (s === r.status ? ' selected' : '') + '>' + s + '</option>').join('') + '</select></td></tr>').join('') + '</tbody>' : '<tbody><tr><td><div class="empty">No complaints match these filters.</div></td></tr></tbody>';
        map.render();
      }
      F.$('#ht').addEventListener('change', (e) => { const s = e.target.closest('[data-st]'); if (!s) return; F.setReportStatus(s.dataset.st, s.value); F.toast('Status changed to ' + s.value + '.'); });
      F.$('#ht').addEventListener('click', (e) => { if (e.target.closest('select')) return; const r = e.target.closest('tr[data-id]'); if (!r) return; const rep = F.reports().find((q) => q.id === r.dataset.id); if (rep) { map.center = { lat: rep.lat, lng: rep.lng }; map.zoom = Math.max(map.zoom, 14.5); map.render(); map.popup(F.hazPopupHtml(rep), rep.lat, rep.lng); } });
      draw();
      this.off = F.bus.on('reports', () => { if (!(document.activeElement && document.activeElement.tagName === 'SELECT' && F.$('#ht').contains(document.activeElement))) draw(); else kpis(); });
      this.off2 = F.bus.on('net', () => map.render());
    },
    unmount() { if (this.off) this.off(); if (this.off2) this.off2(); if (this.map) this.map.destroy(); },
  };
})();
