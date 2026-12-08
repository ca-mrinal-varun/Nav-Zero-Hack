/* Analytics and Reports, CSV export, printable summary. */
(function () {
  const F = globalThis.FLOW;

  F.saveFile = async function (filename, text) {
    try { if (window.claude && window.claude.use) { const d = await window.claude.use('downloads'); if (d) { await d.save({ filename, data: text }); return 'saved'; } } } catch (e) { if (e && e.code === 'declined') return 'declined'; }
    try { const b = new Blob([text], { type: 'text/csv;charset=utf-8' }); const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); return 'download'; } catch (e) { return 'failed'; }
  };

  // day multipliers for the multi-day views (seeded, deterministic)
  const dayFactor = (d) => { const r = F.mulberry32(d * 7919 + 13)(); const dow = new Date(d * 86400e3).getUTCDay(); return (dow === 0 ? 0.72 : dow === 6 ? 0.86 : 1) * (0.94 + r * 0.12); };
  const volumeAt = (loc, min) => (loc === 'all' ? F.sum(F.LOCATIONS.map((l) => F.sum(F.armRates(l.id, min)))) : F.sum(F.armRates(loc, min))) * 3600;
  const ciAt = (loc, min) => (loc === 'all' ? F.mean(F.LOCATIONS.map((l) => F.estimateCI(l.id, min))) : F.estimateCI(loc, min));
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  F.analyticsModel = function (range, loc) {
    const m = {}; const clock = F.net.clock;
    if (range === 'today') {
      const slots = []; for (let t = 0; t <= clock; t += 10) slots.push(t);
      m.volLabels = slots.map(F.fmt.clock); m.vol = slots.map((t) => Math.round(volumeAt(loc, t))); m.volType = 'line'; m.volTitle = 'Traffic volume today (vehicles per hour, modelled)';
    } else {
      const n = range === '7d' ? 7 : 30, today = Math.floor(Date.now() / 86400e3); const days = []; for (let i = n - 1; i >= 0; i--) days.push(today - i);
      m.volLabels = days.map((d) => { const dt = new Date(d * 86400e3); return dt.getUTCDate() + ' ' + MON[dt.getUTCMonth()]; });
      m.vol = days.map((d) => { let s = 0; for (let h = 0; h < 24; h++) s += volumeAt(loc, h * 60 + 30); return Math.round((s * dayFactor(d)) / 1000); });
      m.volType = 'bar'; m.volTitle = 'Daily traffic volume (thousand vehicles, modelled)';
    }
    const cmp = F.comparePair(F.pair); m.ratio = cmp.c.avgWait > 0 && cmp.a.avgWait > 0 ? F.clamp(cmp.a.avgWait / cmp.c.avgWait, 0.35, 1.4) : 0.75; m.cmp = cmp;
    m.hours = Array.from({ length: 24 }, (_, h) => h); m.waitConv = m.hours.map((h) => 8 + 0.85 * ciAt(loc, h * 60 + 30)); m.waitAd = m.waitConv.map((v) => v * m.ratio);
    m.junctions = F.LOCATIONS.map((l) => ({ id: l.id, name: l.name, short: l.short, ci: F.net.nodes[l.id].ci, peak: Math.max(F.estimateCI(l.id, 540), F.estimateCI(l.id, 1110)) })).sort((a, b) => b.ci - a.ci);
    const reps = F.reports(); m.types = F.HAZARD_TYPES.map((t) => ({ name: t.label, v: reps.filter((r) => r.type === t.id).length })).filter((x) => x.v).sort((a, b) => b.v - a.v);
    m.status = F.STATUSES.map((s) => ({ s, v: reps.filter((r) => r.status === s).length })); const res = reps.filter((r) => r.status === 'Resolved'); m.resRate = reps.length ? res.length / reps.length : 0; m.avgRes = res.length ? F.mean(res.map((r) => (r.updated - r.created) / 3600e3)) : 0;
    const c = cmp.c, a = cmp.a, t = Math.max(1, c.t); const perHrFuel = ((c.fuelIdle - a.fuelIdle) / t) * 3600, perHrCo2 = ((c.co2 - a.co2) / t) * 3600;
    m.env = { perHrFuel, perHrCo2, dayFuel: perHrFuel * 13 * 6, dayCo2: perHrCo2 * 13 * 6, ready: cmp.ready };
    m.em = F.emergLog().slice(0, 8).reverse();
    return m;
  };

  F.reportCSV = function (range, loc) {
    const m = F.analyticsModel(range, loc), q = (v) => '"' + String(v).replace(/"/g, '""') + '"', row = (a) => a.map(q).join(','), L = [];
    L.push(row(['FLOW Smart Mobility Jabalpur report'])); L.push(row(['Generated', new Date().toISOString()])); L.push(row(['Data notice', 'Simulated demonstration data. Not live municipal, police or emergency data.'])); L.push(row(['Range', range, 'Location', loc === 'all' ? 'All junctions' : F.LOC[loc].name])); L.push('');
    L.push(row(['Traffic volume', m.volTitle])); L.push(row(['Time', 'Value'])); m.volLabels.forEach((l, i) => L.push(row([l, m.vol[i]]))); L.push('');
    L.push(row(['Average waiting time by hour (s)', 'Hour', 'Conventional baseline', 'Adaptive projection (ratio ' + m.ratio.toFixed(2) + ')'])); m.hours.forEach((h) => L.push(row(['', h, m.waitConv[h].toFixed(1), m.waitAd[h].toFixed(1)]))); L.push('');
    L.push(row(['Junction congestion', 'Junction', 'Current index', 'Peak-hour estimate'])); m.junctions.forEach((j) => L.push(row(['', j.name, j.ci.toFixed(1), j.peak.toFixed(1)]))); L.push('');
    const c = m.cmp.c, a = m.cmp.a; L.push(row(['Signal comparison (live simulation)', 'Metric', 'Conventional', 'Adaptive', 'Improvement %']));
    [['Average waiting time s', c.avgWait, a.avgWait, m.cmp.pct.avgWait], ['Max queue vehicles', c.maxQueue, a.maxQueue, m.cmp.pct.maxQueue], ['Vehicles crossed', c.crossed, a.crossed, m.cmp.pct.crossed], ['Throughput veh/h', c.throughput, a.throughput, m.cmp.pct.throughput], ['Idle fuel L', c.fuelIdle, a.fuelIdle, m.cmp.pct.fuelIdle], ['CO2 kg', c.co2, a.co2, m.cmp.pct.co2]].forEach((r) => L.push(row(['', r[0], (+r[1]).toFixed(2), (+r[2]).toFixed(2), (+r[3]).toFixed(1)]))); L.push('');
    L.push(row(['Complaints', 'ID', 'Category', 'Severity', 'Status', 'Latitude', 'Longitude', 'Created', 'Seeded demo'])); F.reports().forEach((r) => L.push(row(['', r.id, F.HAZ[r.type].label, r.severity, r.status, r.lat.toFixed(5), r.lng.toFixed(5), new Date(r.created).toISOString(), r.demo ? 'yes' : 'no']))); L.push('');
    L.push(row(['Emergency runs', 'From', 'To', 'Without corridor s', 'With corridor s', 'Saved s'])); F.emergLog().forEach((r) => L.push(row(['', r.from, r.to, Math.round(r.base), Math.round(r.corr), Math.round(r.base - r.corr)])));
    return L.join('\n');
  };
  F.reportHTML = function (range, loc) {
    const m = F.analyticsModel(range, loc), c = m.cmp.c, a = m.cmp.a, f = (v, d) => F.fmt.n(v, d);
    return '<div class="rpt"><h1>FLOW Smart Mobility Jabalpur: summary report</h1><p>Generated ' + new Date().toLocaleString('en-IN') + '. <b>All figures are simulated demonstration data</b>, not live municipal, police or emergency data.</p>' +
      '<h2>Network</h2><p>Congestion index ' + Math.round(F.net.agg.ci) + '/100, ' + F.net.agg.vehicles + ' vehicles on monitored roads (estimated), ' + F.net.agg.signalsOk + '/' + F.net.agg.signalsTotal + ' signals operational, ' + F.activeHazards().length + ' open hazards.</p>' +
      '<h2>Conventional vs adaptive signals (live simulation, ' + F.fmt.mmss(F.pair.conv.t) + ' simulated)</h2><table><tr><th>Metric</th><th>Conventional</th><th>Adaptive</th><th>Change</th></tr>' +
      [['Average waiting time (s)', c.avgWait, a.avgWait, m.cmp.pct.avgWait, 1], ['Max queue (vehicles)', c.maxQueue, a.maxQueue, m.cmp.pct.maxQueue, 0], ['Throughput (veh/h)', c.throughput, a.throughput, m.cmp.pct.throughput, 0], ['Idle fuel (L)', c.fuelIdle, a.fuelIdle, m.cmp.pct.fuelIdle, 2], ['CO2 (kg)', c.co2, a.co2, m.cmp.pct.co2, 1]].map((r) => '<tr><td>' + r[0] + '</td><td>' + f(r[1], r[4]) + '</td><td>' + f(r[2], r[4]) + '</td><td>' + F.fmt.pct(r[3], 1) + '</td></tr>').join('') + '</table>' +
      '<h2>Most congested junctions</h2><table><tr><th>Junction</th><th>Index now</th><th>Peak estimate</th></tr>' + m.junctions.slice(0, 6).map((j) => '<tr><td>' + F.esc(j.name) + '</td><td>' + Math.round(j.ci) + '</td><td>' + Math.round(j.peak) + '</td></tr>').join('') + '</table>' +
      '<h2>Complaints</h2><p>' + F.reports().length + ' total, ' + Math.round(m.resRate * 100) + '% resolved' + (m.avgRes ? ', average ' + f(m.avgRes, 1) + ' h to resolve' : '') + '.</p>' +
      '<h2>Emergency corridor</h2><p>' + m.em.length + ' recorded runs, average simulated time saved ' + F.fmt.mmss(F.mean(m.em.map((r) => r.base - r.corr))) + ' (min:s).</p><p style="margin-top:10px;font-size:11px">Assumptions: see the in-app notes for fuel, emission, signal and corridor models.</p></div>';
  };
  F.printReport = function (range, loc) {
    const html = F.reportHTML(range, loc); F.$('#print-root').innerHTML = html;
    const mdl = F.modal('Print summary', '<div style="background:#fff;color:#000;padding:12px;border-radius:6px;border:1px solid var(--border)" class="prevbox">' + html.replace(/class="rpt"/, 'class="rpt" style="color:#000"') + '</div><div class="row" style="margin-top:10px"><button class="btn primary" id="pp">' + F.icon('printer', 'sm') + '<span>Print</span></button><span class="small muted">If printing is blocked here, use your browser\'s print command (Ctrl+P or Cmd+P) with this view open.</span></div>');
    F.$('#pp').onclick = () => { try { window.print(); } catch (e) { F.toast('Printing is blocked in this view. Use the browser print command.', 'err'); } };
  };

  F.views.analytics = {
    mount(el) {
      const self = this; const st = (self.st = self.st || { range: 'today', loc: 'all' });
      el.innerHTML = '<div class="page-h"><h1>Analytics and Reports</h1>' + F.demoTag + '<span class="sp"></span><select id="a-range" style="width:auto" aria-label="Date range"><option value="today">Today so far</option><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option></select><select id="a-loc" style="width:auto" aria-label="Location"><option value="all">All junctions</option>' + F.LOCATIONS.map((l) => '<option value="' + l.id + '">' + l.name + '</option>').join('') + '</select><button class="btn" id="csv">' + F.icon('download', 'sm') + '<span>Export CSV</span></button><button class="btn" id="cpy">' + F.icon('copy', 'sm') + '<span>Copy CSV</span></button><button class="btn" id="prn">' + F.icon('printer', 'sm') + '<span>Print summary</span></button></div>' +
        '<div class="kpis" id="ak"></div><div class="grid g2" style="margin-top:12px"><div class="card"><div class="card-h"><h2 id="t1"></h2></div><div class="card-b"><div id="c1"></div></div></div><div class="card"><div class="card-h"><h2>Average vehicle waiting time by hour</h2></div><div class="card-b"><div id="c2"></div><div class="small muted" id="c2n" style="margin-top:6px"></div></div></div>' +
        '<div class="card"><div class="card-h"><h2>Most congested intersections</h2></div><div class="card-b"><div id="c3"></div></div></div><div class="card"><div class="card-h"><h2>Signal efficiency: conventional vs adaptive</h2></div><div class="tbl-wrap"><table class="t" id="c4"></table></div></div>' +
        '<div class="card"><div class="card-h"><h2>Hazard categories</h2></div><div class="card-b"><div id="c5"></div></div></div><div class="card"><div class="card-h"><h2>Complaint resolution</h2></div><div class="card-b"><div id="c6"></div><div class="small muted" id="c6n" style="margin-top:6px"></div></div></div>' +
        '<div class="card"><div class="card-h"><h2>Estimated environmental impact</h2></div><div class="card-b col" id="c7"></div></div><div class="card"><div class="card-h"><h2>Emergency vehicle time savings</h2></div><div class="card-b"><div id="c8"></div></div></div></div>';
      F.$('#a-range').value = st.range; F.$('#a-loc').value = st.loc;
      F.$('#a-range').onchange = (e) => { st.range = e.target.value; draw(); }; F.$('#a-loc').onchange = (e) => { st.loc = e.target.value; draw(); };
      F.$('#csv').onclick = async () => { const r = await F.saveFile('flow-report.csv', F.reportCSV(st.range, st.loc)); F.toast(r === 'declined' ? 'Download cancelled.' : r === 'failed' ? 'Download was blocked. Use Copy CSV instead.' : 'CSV report ready.', r === 'failed' ? 'err' : ''); };
      F.$('#cpy').onclick = () => { const t = F.reportCSV(st.range, st.loc); try { navigator.clipboard.writeText(t).then(() => F.toast('CSV copied to the clipboard.'), () => fallback(t)); } catch (e) { fallback(t); } };
      const fallback = (t) => { F.modal('CSV report', '<p class="small muted" style="margin-bottom:6px">Clipboard access is blocked here. Select all and copy.</p><textarea style="height:300px;font-family:var(--mono);font-size:11px" readonly id="csvt"></textarea>'); const ta = F.$('#csvt'); ta.value = t; ta.focus(); ta.select(); };
      F.$('#prn').onclick = () => F.printReport(st.range, st.loc);
      function draw() {
        const m = F.analyticsModel(st.range, st.loc); const c = m.cmp.c, a = m.cmp.a;
        F.$('#ak').innerHTML = F.kpi('Network congestion now', Math.round(F.net.agg.ci), '/100', F.ciLevel(F.net.agg.ci).label, { icon: 'gauge' }) + F.kpi('Wait reduction (simulation)', m.cmp.ready ? F.fmt.pct(m.cmp.pct.avgWait, 0) : '–', '', m.cmp.ready ? 'adaptive vs conventional' : 'collecting data', { icon: 'clock' }) + F.kpi('Complaints resolved', Math.round(m.resRate * 100), '%', F.reports().length + ' complaints', { icon: 'check' }) + F.kpi('Emergency time saved (avg)', F.fmt.mmss(F.mean(m.em.map((r) => r.base - r.corr))), 'min:s', m.em.length + ' runs', { icon: 'ambulance' });
        F.$('#t1').textContent = m.volTitle;
        F.chart(F.$('#c1'), { labels: m.volLabels, series: [{ name: 'Volume', data: m.vol, color: 'neutral', type: m.volType === 'bar' ? 'bar' : 'area' }], h: 200, title: m.volTitle, xEvery: Math.ceil(m.volLabels.length / 8) });
        F.chart(F.$('#c2'), { labels: m.hours.map((h) => String(h).padStart(2, '0')), series: [{ name: 'Conventional baseline', data: m.waitConv, color: 'neutral' }, { name: 'Adaptive (projected)', data: m.waitAd, color: 'ok' }], h: 200, unit: ' s', fmt: (v) => F.fmt.n(v, 0), title: 'Average waiting time by hour', xEvery: 3 });
        F.$('#c2n').textContent = 'Baseline from the congestion model; the adaptive line scales it by ' + m.ratio.toFixed(2) + ', the ratio measured in the live simulation (' + (m.cmp.ready ? 'ready' : 'still collecting data') + ').';
        F.chart(F.$('#c3'), { labels: m.junctions.slice(0, 6).map((j) => j.short), series: [{ name: 'Index now', data: m.junctions.slice(0, 6).map((j) => j.ci), color: 'heavy', type: 'bar' }, { name: 'Peak-hour estimate', data: m.junctions.slice(0, 6).map((j) => j.peak), color: 'neutral', type: 'bar' }], h: 200, yMax: 100, title: 'Most congested intersections', xEvery: 1, fmt: (v) => F.fmt.n(v, 0) });
        const rw = (l, cv, av, d, p) => '<tr><td>' + l + '</td><td class="r num">' + F.fmt.n(cv, d) + '</td><td class="r num">' + F.fmt.n(av, d) + '</td><td class="r num" style="color:var(--' + (p > 0 ? 'ok' : 'crit') + '-t)">' + (m.cmp.ready ? F.fmt.pct(p, 1) : '–') + '</td></tr>';
        F.$('#c4').innerHTML = '<thead><tr><th>Metric</th><th class="r">Conventional</th><th class="r">Adaptive</th><th class="r">Change</th></tr></thead><tbody>' + rw('Average wait (s)', c.avgWait, a.avgWait, 1, m.cmp.pct.avgWait) + rw('Max queue (veh)', c.maxQueue, a.maxQueue, 0, m.cmp.pct.maxQueue) + rw('Throughput (veh/h)', c.throughput, a.throughput, 0, m.cmp.pct.throughput) + rw('Idle fuel (L)', c.fuelIdle, a.fuelIdle, 2, m.cmp.pct.fuelIdle) + rw('CO2 (kg)', c.co2, a.co2, 1, m.cmp.pct.co2) + '</tbody>';
        F.donut(F.$('#c5'), m.types.map((t, i) => ({ name: t.name, v: t.v, color: ['crit', 'heavy', 'warn', 'ok', 'neutral'][i % 5] })), { title: 'Hazard categories' });
        F.chart(F.$('#c6'), { labels: m.status.map((s) => s.s), series: [{ name: 'Complaints', data: m.status.map((s) => s.v), color: 'ok', type: 'bar' }], h: 170, title: 'Complaints by status', xEvery: 1 });
        F.$('#c6n').textContent = Math.round(m.resRate * 100) + '% resolved' + (m.avgRes ? '. Average ' + F.fmt.n(m.avgRes, 1) + ' h from report to resolution.' : '.');
        F.$('#c7').innerHTML = '<dl class="kv"><dt>Idle fuel saved per junction-hour</dt><dd>' + F.fmt.n(m.env.perHrFuel, 2) + ' L</dd><dt>CO2 avoided per junction-hour</dt><dd>' + F.fmt.n(m.env.perHrCo2, 1) + ' kg</dd><dt>Projection, 13 junctions × 6 peak-equivalent hours</dt><dd>' + F.fmt.n(m.env.dayFuel, 0) + ' L, ' + F.fmt.n(m.env.dayCo2, 0) + ' kg CO2 per day</dd></dl><div class="small muted">' + (m.env.ready ? 'Derived from the live simulation and scaled by an explicit assumption (13 junctions, 6 hours). It is a projection for the current scenario, not a measurement.' : 'Run the simulation for a minute to generate this projection.') + ' ' + F.esc(F.FUEL_ASSUMPTIONS.note) + '</div>';
        F.chart(F.$('#c8'), { labels: m.em.map((r, i) => (F.LOC[r.from] ? F.LOC[r.from].short : r.from)), series: [{ name: 'Without corridor (min)', data: m.em.map((r) => r.base / 60), color: 'neutral', type: 'bar' }, { name: 'With corridor (min)', data: m.em.map((r) => r.corr / 60), color: 'ok', type: 'bar' }], h: 200, title: 'Emergency runs', xEvery: 1, fmt: (v) => F.fmt.n(v, 1) });
      }
      draw();
      this.off = F.bus.on('reports', draw); this.off2 = F.bus.on('emerg-done', draw);
      this.iv = setInterval(() => { if (!document.activeElement || !/SELECT|INPUT/.test(document.activeElement.tagName)) draw(); }, 5000);
    },
    unmount() { if (this.off) this.off(); if (this.off2) this.off2(); clearInterval(this.iv); },
  };
})();
