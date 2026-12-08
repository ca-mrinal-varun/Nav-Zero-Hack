/* Smart Signal Management: virtual control panel for multiple intersections. */
(function () {
  const F = globalThis.FLOW;
  const ARM = ['North', 'East', 'South', 'West'];
  const MODES = [['auto', 'Automatic adaptive'], ['fixed', 'Conventional fixed timer'], ['manual', 'Manual simulation'], ['emergency', 'Emergency priority']];

  F.views.signals = {
    mount(el) {
      const self = this; let sel = F.pendingNode || (self.sel || 'RS'); F.pendingNode = null; self.sel = sel; let emArm = 0;
      el.innerHTML =
        '<div class="page-h"><h1>Smart Signal Management</h1>' + F.demoTag + '<span class="sp"></span></div>' +
        '<div class="notice" style="margin-bottom:12px">' + F.icon('shield', 'sm') + '<span>Virtual control panel. Every control here acts only on the in-browser simulation. This prototype does not connect to, and cannot command, any real traffic infrastructure.</span></div>' +
        '<div class="grid" style="grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);align-items:start" id="sg"><div class="card"><div class="card-h"><h2>Intersections</h2><span class="small muted">select a row</span></div><div class="tbl-wrap"><table class="t" id="tb"></table></div></div><div class="col" id="det"></div></div>';
      if (matchMedia('(max-width:1000px)').matches) F.$('#sg').style.gridTemplateColumns = '1fr';
      const rows = () => {
        const nodes = Object.values(F.net.nodes).sort((a, b) => b.ci - a.ci);
        F.$('#tb').innerHTML = '<thead><tr><th>Intersection</th><th>Mode</th><th>Phase</th><th class="r">Left</th><th>Density</th><th class="r">Rec. green</th></tr></thead><tbody>' + nodes.map((n) => {
          const lamp = n.kind === 'G' ? 'ok' : n.kind === 'A' ? 'warn' : 'crit';
          return '<tr data-id="' + n.id + '" style="cursor:pointer;' + (n.id === sel ? 'background:var(--sel)' : '') + '" tabindex="0"><td>' + F.esc(F.LOC[n.id].name) + (n.fault ? ' ' + F.badge('Fault', 'crit') : '') + '</td><td class="small">' + ({ auto: 'Adaptive', fixed: 'Fixed', manual: 'Manual', emergency: 'Emergency' })[n.mode] + '</td><td><span class="dot ' + lamp + '"></span> ' + (n.kind === 'AR' ? 'All red' : ARM[n.arm][0]) + '</td><td class="r num">' + n.remain + ' s</td><td style="width:22%"><div class="bar ' + F.levelColor(n.ci) + '"><i style="width:' + Math.round(n.ci) + '%"></i></div></td><td class="r num">' + F.esc(n.rec) + '</td></tr>';
        }).join('') + '</tbody>';
      };
      const detail = () => {
        const n = F.net.nodes[sel], l = F.LOC[sel], C = F.SignalCfg; const maxq = Math.max(10, ...n.q);
        const keep = document.activeElement && F.$('#det').contains(document.activeElement) && /SELECT/.test(document.activeElement.tagName);
        if (keep) { upd(n); return; }
        F.$('#det').innerHTML =
          '<div class="card"><div class="card-h"><h2>' + F.esc(l.name) + '</h2>' + F.levelBadge(n.ci) + '</div><div class="card-b col">' +
          '<div><div class="small muted" style="margin-bottom:4px">Control mode</div><div class="seg" id="modes" style="flex-wrap:wrap">' + MODES.map((m) => '<button type="button" data-m="' + m[0] + '" aria-pressed="' + (n.mode === m[0]) + '">' + m[1] + '</button>').join('') + '</div></div>' +
          '<div id="manual" style="display:' + (n.mode === 'manual' ? 'block' : 'none') + '"><div class="small muted" style="margin-bottom:4px">Give green to (safe transition enforced: amber then all-red)</div><div class="seg">' + ARM.map((a, i) => '<button type="button" data-g="' + i + '" aria-pressed="' + (n.manualArm === i) + '">' + a + '</button>').join('') + '</div></div>' +
          '<div id="emer" style="display:' + (n.mode === 'emergency' || true ? 'block' : 'none') + '"><div class="row"><select id="em-arm" aria-label="Emergency approach">' + ARM.map((a, i) => '<option value="' + i + '"' + (i === emArm ? ' selected' : '') + '>' + a + ' approach</option>').join('') + '</select><button class="btn" id="em-go">' + F.icon('ambulance', 'sm') + '<span>Emergency priority</span></button></div></div>' +
          '<div class="grid g4" id="arms"></div><div id="reason"></div><dl class="kv" id="kvs"></dl></div></div>' +
          '<div class="card"><div class="card-h"><h2>Decision rules</h2></div><div class="card-b small"><ul style="margin:0;padding-left:16px;display:grid;gap:3px"><li>Minimum green <b class="num">' + C.minGreen + ' s</b>, maximum green <b class="num">' + C.maxGreen + ' s</b></li><li>Amber <b class="num">' + C.amber + ' s</b>, all-red clearance <b class="num">' + C.allRed + ' s</b> between every change</li><li>Recommended green = start-up ' + C.startup + ' s + ' + C.perVeh + ' s per queued vehicle, limited to min and max</li><li>Next approach = highest priority score; anything waiting over <b class="num">' + C.starve + ' s</b> is served first (anti-starvation)</li><li>Emergency priority ends the current green safely after ' + C.emergMinGreen + ' s, then holds green until the vehicle has crossed</li></ul></div></div>';
        F.$('#modes').onclick = (e) => { const b = e.target.closest('[data-m]'); if (!b) return; if (b.dataset.m === 'emergency') F.setNodeMode(sel, 'emergency', +F.$('#em-arm').value); else F.setNodeMode(sel, b.dataset.m); detail(); };
        const mm = F.$('#manual'); mm.onclick = (e) => { const b = e.target.closest('[data-g]'); if (!b) return; F.setNodeMode(sel, 'manual', +b.dataset.g); detail(); };
        F.$('#em-arm').onchange = (e) => { emArm = +e.target.value; };
        F.$('#em-go').onclick = () => { F.setNodeMode(sel, 'emergency', +F.$('#em-arm').value); F.toast('Emergency priority simulated at ' + l.short + ' for the ' + ARM[+F.$('#em-arm').value] + ' approach.'); detail(); };
        upd(n);
      };
      function upd(n) {
        const arms = F.$('#arms'); if (!arms) return; const maxq = Math.max(10, ...n.q);
        arms.innerHTML = ARM.map((a, i) => { const g = n.kind === 'G' && n.arm === i, am = n.kind === 'A' && n.arm === i; return '<div class="kpi" style="padding:7px 9px"><div class="l"><span class="dot ' + (g ? 'ok' : am ? 'warn' : 'crit') + '"></span>' + a + '</div><div class="v" style="font-size:17px">' + Math.round(n.q[i]) + '<small>veh</small></div><div class="bar ' + F.levelColor((n.q[i] / maxq) * 100) + '" style="margin-top:4px"><i style="width:' + Math.round((n.q[i] / maxq) * 100) + '%"></i></div><div class="s tiny">' + (g ? 'green ' + n.remain + ' s' : am ? 'amber' : 'wait ' + Math.round(n.waits[i]) + ' s') + '</div></div>'; }).join('');
        F.$('#reason').innerHTML = '<div class="decision select"><b>Why this phase</b><div style="margin-top:3px">' + F.esc(n.reason || 'Controller starting.') + '</div></div>';
        F.$('#kvs').innerHTML = '<dt>Current phase</dt><dd>' + (n.kind === 'G' ? 'Green, ' + ARM[n.arm] : n.kind === 'A' ? 'Amber, ' + ARM[n.arm] : 'All red') + '</dd><dt>Countdown</dt><dd>' + n.remain + ' s</dd><dt>Recommended green</dt><dd>' + F.esc(n.rec) + '</dd><dt>Vehicle density index</dt><dd>' + Math.round(n.ci) + '/100</dd><dt>Estimated waiting time</dt><dd>' + Math.round(n.wait) + ' s</dd><dt>Signal equipment</dt><dd>' + (n.fault ? 'Fault, fixed timer fallback' : 'Operational') + '</dd>';
      }
      F.$('#tb').addEventListener('click', (e) => { const r = e.target.closest('tr[data-id]'); if (r) { sel = r.dataset.id; self.sel = sel; rows(); detail(); } });
      F.$('#tb').addEventListener('keydown', (e) => { if (e.key === 'Enter') { const r = e.target.closest('tr[data-id]'); if (r) { sel = r.dataset.id; self.sel = sel; rows(); detail(); } } });
      rows(); detail();
      this.off = F.bus.on('net', () => { rows(); const n = F.net.nodes[sel]; const act = document.activeElement; if (act && F.$('#det').contains(act) && /SELECT/.test(act.tagName)) { upd(n); } else { upd(n); } if (F.$('#modes')) { F.$$('#modes button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.m === n.mode))); const mm = F.$('#manual'); if (mm) mm.style.display = n.mode === 'manual' ? 'block' : 'none'; } });
    },
    unmount() { if (this.off) this.off(); },
  };
})();
