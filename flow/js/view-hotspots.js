/* Accident Hotspots: seeded demonstration incidents, heat grid, risk scoring, preventive measures. NOT official police records. */
(function () {
  const F = globalThis.FLOW;
  const BANDS = { all: ['All day', 0, 24], night: ['Night 00:00 to 06:00', 0, 6], am: ['Morning peak 06:00 to 10:00', 6, 10], mid: ['Midday 10:00 to 16:00', 10, 16], pm: ['Evening peak 16:00 to 21:00', 16, 21], late: ['Late evening 21:00 to 24:00', 21, 24] };
  const CATS = { all: 'All vehicle types', 'two-wheeler': 'Two-wheeler', car: 'Car', heavy: 'Bus or truck', pedestrian: 'Pedestrian involved' };
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const SW = { fatal: 5, serious: 3, minor: 1 };

  F.riskScores = function (list) {
    const by = {}; F.LOCATIONS.forEach((l) => (by[l.id] = { id: l.id, n: 0, w: 0, causes: {}, cats: {}, night: 0, fatal: 0 }));
    list.forEach((i) => { const b = by[i.node]; b.n++; b.w += SW[i.sev]; b.causes[i.cause] = (b.causes[i.cause] || 0) + 1; b.cats[i.cat] = (b.cats[i.cat] || 0) + 1; if (i.hour >= 21 || i.hour < 6) b.night++; if (i.sev === 'fatal') b.fatal++; });
    const maxN = Math.max(1, ...Object.values(by).map((b) => b.n)), maxW = Math.max(1, ...Object.values(by).map((b) => b.w));
    Object.values(by).forEach((b) => {
      const l = F.LOC[b.id]; const traffic = F.mean([540, 1110].map((m) => F.estimateCI(b.id, m))) / 100; const hz = Math.min(1, F.hazardNear(l, 300).count / 3);
      b.F = b.n / maxN; b.S = b.w / maxW; b.T = traffic; b.H = hz; b.score = Math.round(100 * (0.35 * b.F + 0.30 * b.S + 0.20 * b.T + 0.15 * b.H));
    });
    return by;
  };
  F.measuresFor = function (b) {
    const out = []; if (!b.n) return ['Too few incidents in the current selection to suggest measures.'];
    const top = Object.entries(b.causes).sort((a, c) => c[1] - a[1])[0];
    const share = (k) => (b.cats[k] || 0) / b.n;
    const map = { 'Over-speeding': 'Speed calming near the approach: rumble strips and speed-limit signage.', 'Signal violation': 'Red-light enforcement and clearer, better-placed signal heads.', 'Poor visibility': 'Improve street lighting and reflective road markings.', 'Wrong-side driving': 'Median barriers and lane-discipline signage.', 'Pedestrian crossing conflict': 'Refuge island, raised zebra crossing and a protected pedestrian phase.', 'Pothole / road surface': 'Prioritise resurfacing and pothole repair at this junction.', 'Stray animal': 'Stray-cattle removal drive and fencing along the median.', 'Illegal parking': 'No-parking enforcement within 100 m of the junction.' };
    if (top) out.push('Most frequent cause here is ' + top[0].toLowerCase() + '. ' + map[top[0]]);
    if (share('two-wheeler') > 0.5) out.push('Two-wheelers are ' + Math.round(share('two-wheeler') * 100) + '% of incidents: helmet-compliance drives and advance stop boxes for motorcycles.');
    if (share('pedestrian') > 0.2) out.push('Pedestrians are involved in ' + Math.round(share('pedestrian') * 100) + '%: add a pedestrian phase and barricading.');
    if (share('heavy') > 0.2) out.push('Bus and truck share is ' + Math.round(share('heavy') * 100) + '%: time-restricted heavy vehicle entry at peak hours.');
    if (b.night / b.n > 0.3) out.push(Math.round((b.night / b.n) * 100) + '% occur at night: improve lighting and add night enforcement.');
    if (b.H > 0) out.push('Open complaints within 300 m add to the risk: resolve them first.');
    return out;
  };

  F.views.hotspots = {
    mount(el) {
      const self = this; const st = (self.st = self.st || { sev: { minor: true, serious: true, fatal: true }, band: 'all', cat: 'all', sel: null });
      if (F.pendingNode) { st.sel = F.pendingNode; F.pendingNode = null; }
      el.innerHTML = '<div class="page-h"><h1>Accident Hotspots</h1>' + F.demoTag + '<span class="sp"></span><button class="btn" id="how">' + F.icon('info', 'sm') + '<span>How risk is scored</span></button></div>' +
        '<div class="notice" style="margin-bottom:12px">' + F.icon('info', 'sm') + '<span>Seeded demonstration dataset of ' + F.INCIDENTS.length + ' incidents over 24 months. It is not an official police or transport record, and risk scores are illustrative.</span></div>' +
        '<div class="card"><div class="card-b row wrap"><div class="row" id="sevs"></div><select id="band" style="width:auto" aria-label="Time of day"></select><select id="cat" style="width:auto" aria-label="Vehicle category"></select><span class="sp"></span><span class="small muted" id="cnt"></span></div></div><div class="kpis" id="k" style="margin-top:12px"></div>' +
        '<div class="grid" style="grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);margin-top:12px;align-items:start" id="hg"><div class="card" style="display:flex;flex-direction:column"><div class="card-h"><h2>Incident heatmap and risk by junction</h2></div><div id="hmap" style="height:470px"></div></div><div class="col"><div class="card"><div class="card-h"><h2>Risk ranking</h2></div><div class="tbl-wrap" style="max-height:300px;overflow:auto"><table class="t" id="rk"></table></div></div><div class="card"><div class="card-h"><h2 id="sel-t">Suggested preventive measures</h2></div><div class="card-b small" id="sel"></div></div></div></div>' +
        '<div class="grid g3" style="margin-top:12px"><div class="card"><div class="card-h"><h2>Monthly trend</h2></div><div class="card-b"><div id="c1"></div></div></div><div class="card"><div class="card-h"><h2>Incidents by hour</h2></div><div class="card-b"><div id="c2"></div></div></div><div class="card"><div class="card-h"><h2>Severity</h2></div><div class="card-b"><div id="c3"></div></div></div></div>';
      if (matchMedia('(max-width:1000px)').matches) F.$('#hg').style.gridTemplateColumns = '1fr';
      F.$('#band').innerHTML = Object.entries(BANDS).map(([k, v]) => '<option value="' + k + '">' + v[0] + '</option>').join(''); F.$('#cat').innerHTML = Object.entries(CATS).map(([k, v]) => '<option value="' + k + '">' + v + '</option>').join('');
      F.$('#band').value = st.band; F.$('#cat').value = st.cat;
      const sevs = () => (F.$('#sevs').innerHTML = ['minor', 'serious', 'fatal'].map((s) => '<button class="btn sm ' + (st.sev[s] ? 'on' : '') + '" data-sv="' + s + '" aria-pressed="' + st.sev[s] + '">' + s[0].toUpperCase() + s.slice(1) + '</button>').join('')); sevs();
      F.$('#sevs').onclick = (e) => { const b = e.target.closest('[data-sv]'); if (!b) return; st.sev[b.dataset.sv] = !st.sev[b.dataset.sv]; sevs(); draw(); };
      F.$('#band').onchange = (e) => { st.band = e.target.value; draw(); }; F.$('#cat').onchange = (e) => { st.cat = e.target.value; draw(); };
      F.$('#how').onclick = () => F.modal('How the illustrative risk score works', '<p>For each junction the score is <b>100 × (0.35 × frequency + 0.30 × severity + 0.20 × traffic density + 0.15 × open hazards)</b>.</p><ul style="padding-left:18px;display:grid;gap:4px"><li><b>Frequency</b>: incidents in the current filter, relative to the busiest junction.</li><li><b>Severity</b>: fatal counts 5, serious 3, minor 1, relative to the highest total.</li><li><b>Traffic density</b>: average modelled congestion index at the morning and evening peaks.</li><li><b>Open hazards</b>: unresolved complaints within 300 m (capped at 3).</li></ul><p class="muted" style="margin-top:8px">Scores of 60 or more are shown as high-risk junctions. The dataset is seeded demonstration data, not official records.</p>');
      let by = {}, list = [];
      const heat = { id: 'heat', label: 'Incident heatmap', draw(ctx) {
        const dl = 0.0042, dg = 0.0046, cells = {}; let mx = 0;
        list.forEach((i) => { const k = Math.floor(i.lat / dl) + ':' + Math.floor(i.lng / dg); cells[k] = (cells[k] || 0) + SW[i.sev]; mx = Math.max(mx, cells[k]); });
        return Object.entries(cells).map(([k, v]) => { const [a, b] = k.split(':').map(Number); const p0 = ctx.p((a + 1) * dl, b * dg), p1 = ctx.p(a * dl, (b + 1) * dg); const o = 0.10 + 0.55 * (v / mx); return '<rect x="' + p0.x.toFixed(1) + '" y="' + p0.y.toFixed(1) + '" width="' + (p1.x - p0.x + 0.5).toFixed(1) + '" height="' + (p1.y - p0.y + 0.5).toFixed(1) + '" fill="' + ctx.c('crit') + '" opacity="' + o.toFixed(2) + '"/>'; }).join('');
      } };
      const dots = { id: 'dots', label: 'Individual incidents', visible: false, draw(ctx) { return list.map((i) => { const p = ctx.p(i.lat, i.lng); return '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + (i.sev === 'fatal' ? 4 : i.sev === 'serious' ? 3 : 2) + '" fill="' + ctx.c(i.sev === 'fatal' ? 'crit' : i.sev === 'serious' ? 'heavy' : 'warn') + '" stroke="' + ctx.c('card') + '" stroke-width=".8"/>'; }).join(''); } };
      const risk = { id: 'risk', label: 'Junction risk score', toggle: false, draw(ctx) { return F.LOCATIONS.map((l) => { const b = by[l.id]; if (!b) return ''; const p = ctx.p(l.lat, l.lng), col = b.score >= 60 ? 'crit' : b.score >= 40 ? 'heavy' : b.score >= 25 ? 'warn' : 'ok', sel = st.sel === l.id; return '<g class="mk" data-mk="node:' + l.id + '"><circle cx="' + p.x + '" cy="' + p.y + '" r="' + (sel ? 17 : 14) + '" fill="' + ctx.c('card') + '" stroke="' + ctx.c(col) + '" stroke-width="' + (sel ? 4 : 3) + '"/><text x="' + p.x + '" y="' + (p.y + 3.6) + '" text-anchor="middle" style="font-size:10px;font-weight:700;stroke:none;font-family:var(--mono)">' + b.score + '</text><text x="' + p.x + '" y="' + (p.y + 27) + '" text-anchor="middle">' + F.esc(l.short) + '</text></g>'; }).join(''); } };
      const map = new F.MapView(F.$('#hmap'), { layers: [F.L.roads({ neutral: true, toggle: false }), heat, dots, F.L.hazards(), risk], legend: '<span><i class="dot crit" style="opacity:.5"></i>Incident density</span><span>Circle = illustrative risk score (0 to 100)</span>', onMarker(type, id) { if (type === 'node') { st.sel = id; sel(); rank(); map.render(); } else if (type === 'haz') { const r = F.reports().find((q) => q.id === id); if (r) map.popup(F.hazPopupHtml(r), r.lat, r.lng); } } });
      self.map = map;
      function sel() {
        const id = st.sel || Object.values(by).sort((a, b) => b.score - a.score)[0].id; const b = by[id]; const l = F.LOC[id];
        F.$('#sel-t').textContent = 'Preventive measures: ' + l.name;
        F.$('#sel').innerHTML = '<div class="row wrap" style="gap:14px;margin-bottom:6px"><span>Risk <b class="num">' + b.score + '</b></span><span>Incidents <b class="num">' + b.n + '</b></span><span>Fatal <b class="num">' + b.fatal + '</b></span></div><ul style="margin:0;padding-left:16px;display:grid;gap:5px">' + F.measuresFor(b).map((m) => '<li>' + F.esc(m) + '</li>').join('') + '</ul>';
      }
      function rank() {
        const rows = Object.values(by).sort((a, b) => b.score - a.score);
        F.$('#rk').innerHTML = '<thead><tr><th>Junction</th><th class="r">Incidents</th><th class="r">Fatal</th><th style="width:30%">Risk</th></tr></thead><tbody>' + rows.map((b) => '<tr data-id="' + b.id + '" style="cursor:pointer;' + (st.sel === b.id ? 'background:var(--sel)' : '') + '"><td>' + F.esc(F.LOC[b.id].name) + (b.score >= 60 ? ' ' + F.badge('High risk', 'crit') : '') + '</td><td class="r num">' + b.n + '</td><td class="r num">' + b.fatal + '</td><td><div class="row" style="gap:6px"><div class="bar ' + (b.score >= 60 ? 'crit' : b.score >= 40 ? 'heavy' : b.score >= 25 ? 'warn' : 'ok') + '" style="flex:1"><i style="width:' + b.score + '%"></i></div><span class="num small">' + b.score + '</span></div></td></tr>').join('') + '</tbody>';
      }
      F.$('#rk').onclick = (e) => { const r = e.target.closest('tr[data-id]'); if (r) { st.sel = r.dataset.id; sel(); rank(); const l = F.LOC[st.sel]; map.center = { lat: l.lat, lng: l.lng }; map.render(); } };
      function draw() {
        const b0 = BANDS[st.band];
        list = F.INCIDENTS.filter((i) => st.sev[i.sev] && i.hour >= b0[1] && i.hour < b0[2] && (st.cat === 'all' || i.cat === st.cat));
        by = F.riskScores(list); F.$('#cnt').textContent = list.length + ' of ' + F.INCIDENTS.length + ' incidents shown';
        const top = Object.values(by).sort((a, b) => b.score - a.score); const hi = top.filter((b) => b.score >= 60).length;
        F.$('#k').innerHTML = F.kpi('Incidents in selection', list.length, '', 'of ' + F.INCIDENTS.length + ' in 24 months', { icon: 'flame' }) + F.kpi('Fatal', list.filter((i) => i.sev === 'fatal').length, '', 'seeded demo records', { icon: 'alert' }) + F.kpi('Highest risk junction', F.esc(F.LOC[top[0].id].short), '', 'score ' + top[0].score, { icon: 'target' }) + F.kpi('High-risk junctions', hi, '/13', 'score 60 or more', { icon: 'shield' });
        const months = Array.from({ length: 24 }, () => 0); list.forEach((i) => (months[(i.year - 2025) * 12 + i.month]++));
        F.chart(F.$('#c1'), { labels: months.map((_, k) => MON[k % 12] + " '" + (25 + Math.floor(k / 12))), series: [{ name: 'Incidents', data: months, color: 'crit', type: 'area' }], h: 170, title: 'Monthly incidents', xEvery: 4 });
        const hrs = Array.from({ length: 24 }, () => 0); list.forEach((i) => hrs[i.hour]++);
        F.chart(F.$('#c2'), { labels: hrs.map((_, h) => String(h).padStart(2, '0')), series: [{ name: 'Incidents', data: hrs, color: 'neutral', type: 'bar' }], h: 170, title: 'Incidents by hour', xEvery: 3 });
        F.donut(F.$('#c3'), [{ name: 'Minor', v: list.filter((i) => i.sev === 'minor').length, color: 'warn' }, { name: 'Serious', v: list.filter((i) => i.sev === 'serious').length, color: 'heavy' }, { name: 'Fatal', v: list.filter((i) => i.sev === 'fatal').length, color: 'crit' }], { title: 'Severity split' });
        rank(); sel(); map.render();
      }
      draw();
      this.off = F.bus.on('reports', draw);
    },
    unmount() { if (this.off) this.off(); if (this.map) this.map.destroy(); },
  };
})();
