/* Traffic Simulation view: two synchronised canvases (conventional vs adaptive), live metrics, decision explanation. */
(function () {
  const F = globalThis.FLOW;
  const G = F.SIM_GEO, DIRS = F.SIM_DIRS, STOP_S = F.SIM_STOP_S;
  const ARM = ['North', 'East', 'South', 'West'];

  // ---------- canvas renderer ----------
  function bgKey(w, h) { return w + 'x' + h + F.resolvedTheme(); }
  function drawStatic(c, S) {
    const css = (n) => F.cssVar('--' + n);
    c.fillStyle = css('ground'); c.fillRect(-100, -100, 200, 200);
    // sidewalks
    c.fillStyle = css('asphalt-2'); c.globalAlpha = 0.35;
    DIRS.forEach((d) => { const l = { x: d.y, y: -d.x }; const side = (k0, k1) => { c.beginPath(); c.moveTo(-G.ext * d.x + k0 * l.x, -G.ext * d.y + k0 * l.y); c.lineTo(-G.ext * d.x + k1 * l.x, -G.ext * d.y + k1 * l.y); c.lineTo(-G.boxHalf * d.x + k1 * l.x, -G.boxHalf * d.y + k1 * l.y); c.lineTo(-G.boxHalf * d.x + k0 * l.x, -G.boxHalf * d.y + k0 * l.y); c.fill(); }; side(G.roadHalf, G.roadHalf + 3); side(-G.roadHalf, -G.roadHalf - 3); });
    c.globalAlpha = 1;
    c.fillStyle = css('asphalt');
    c.fillRect(-G.roadHalf, -G.ext - 5, 2 * G.roadHalf, 2 * G.ext + 10); c.fillRect(-G.ext - 5, -G.roadHalf, 2 * G.ext + 10, 2 * G.roadHalf);
    // pavement texture (deterministic speckle)
    const r = F.mulberry32(11); c.fillStyle = css('asphalt-2'); c.globalAlpha = 0.28;
    for (let i = 0; i < 700; i++) { const a = r() * 2 * G.ext - G.ext, b = (r() - 0.5) * 2 * G.roadHalf; if (r() < 0.5) c.fillRect(a, b, 0.35, 0.35); else c.fillRect(b, a, 0.35, 0.35); }
    c.globalAlpha = 1;
    c.strokeStyle = css('lane'); c.lineCap = 'butt';
    DIRS.forEach((d) => {
      const l = { x: d.y, y: -d.x };
      const line = (a0, a1, k, w, dash) => { c.beginPath(); c.setLineDash(dash || []); c.lineWidth = w; c.moveTo(a0 * d.x + k * l.x, a0 * d.y + k * l.y); c.lineTo(a1 * d.x + k * l.x, a1 * d.y + k * l.y); c.stroke(); };
      // medians (double solid), lane dividers (dashed), edge lines (solid), on the inbound arm axis (a from -ext to -boxHalf)
      line(-G.ext, -G.boxHalf, 0.45, 0.3); line(-G.ext, -G.boxHalf, -0.45, 0.3);
      line(-G.ext, -G.stopDist, 4.3, 0.25, [3, 4]); line(-G.ext, -G.stopDist, -4.3, 0.25, [3, 4]);
      line(-G.ext, -G.boxHalf, 8.2, 0.3); line(-G.ext, -G.boxHalf, -8.2, 0.3);
      // stop line (inbound half only)
      c.setLineDash([]); c.lineWidth = 0.7; c.beginPath(); c.moveTo(-G.stopDist * d.x + 0.9 * l.x, -G.stopDist * d.y + 0.9 * l.y); c.lineTo(-G.stopDist * d.x + 8.0 * l.x, -G.stopDist * d.y + 8.0 * l.y); c.stroke();
      // zebra
      c.lineWidth = 0.6; for (let k = -7.8; k <= 7.8; k += 1.3) { c.beginPath(); c.moveTo(-12 * d.x + k * l.x, -12 * d.y + k * l.y); c.lineTo(-9.4 * d.x + k * l.x, -9.4 * d.y + k * l.y); c.stroke(); }
      // lane arrows
      const arrow = (k, type) => { c.save(); c.translate(-28 * d.x + k * l.x, -28 * d.y + k * l.y); c.rotate(Math.atan2(d.y, d.x) - Math.PI / 2 + Math.PI); c.fillStyle = css('lane'); c.globalAlpha = 0.85;
        // arrow pointing +y in local (after rotate: travel direction); draw stem and head toward travel
        c.rotate(Math.PI); c.beginPath(); c.rect(-0.18, -1.2, 0.36, 2.4); c.fill();
        if (type !== 'R') { c.beginPath(); c.moveTo(0, -2.6); c.lineTo(-0.9, -1.2); c.lineTo(0.9, -1.2); c.fill(); }
        if (type === 'L') { c.beginPath(); c.moveTo(-1.6, 0); c.lineTo(-0.2, -0.6); c.lineTo(-0.2, 0.6); c.fill(); c.fillRect(-1.4, -0.12, 1.3, 0.24); }
        if (type === 'R' || type === 'TR') { c.beginPath(); c.moveTo(1.7, 0); c.lineTo(0.2, -0.6); c.lineTo(0.2, 0.6); c.fill(); c.fillRect(0.1, -0.12, 1.3, 0.24); }
        c.restore(); };
      arrow(G.laneK[0], 'L'); arrow(G.laneK[1], 'TR');
    });
    c.setLineDash([]);
    // box centre lines (faint) so the junction reads as shared space
    c.fillStyle = css('asphalt'); c.fillRect(-G.boxHalf, -G.boxHalf, 2 * G.boxHalf, 2 * G.boxHalf);
    // arm labels
    c.fillStyle = css('text2'); c.font = '600 5px ' + css('font'); c.textAlign = 'center';
    c.fillText('N', 0, -G.ext + 6); c.fillText('S', 0, G.ext - 3); c.fillText('E', G.ext - 5, 2); c.fillText('W', -G.ext + 5, 2);
  }

  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function drawVehicle(c, v, t) {
    const L = v.spec.len, W = v.spec.wid; c.save(); c.translate(v.x, v.y); c.rotate(Math.atan2(v.hy, v.hx));
    c.fillStyle = 'rgba(0,0,0,.22)'; rr(c, -L / 2 + 0.25, -W / 2 + 0.3, L, W, 0.6); c.fill();
    if (v.type === 'moto') {
      c.fillStyle = v.color; rr(c, -L / 2, -0.28, L, 0.56, 0.25); c.fill(); c.fillStyle = '#E2E8F0'; c.beginPath(); c.arc(-0.1, 0, 0.5, 0, 7); c.fill(); c.fillStyle = '#334155'; c.beginPath(); c.arc(0.1, 0, 0.36, 0, 7); c.fill();
    } else if (v.type === 'bus') {
      c.fillStyle = v.color; rr(c, -L / 2, -W / 2, L, W, 0.5); c.fill(); c.fillStyle = 'rgba(255,255,255,.55)'; for (let i = -4; i <= 3; i++) c.fillRect(i * 1.15, -W / 2 + 0.3, 0.8, W - 0.6); c.fillStyle = '#0F172A'; c.fillRect(L / 2 - 0.9, -W / 2 + 0.25, 0.7, W - 0.5);
    } else if (v.type === 'truck') {
      c.fillStyle = v.color; rr(c, -L / 2, -W / 2, L * 0.72, W, 0.3); c.fill(); c.fillStyle = '#44403C'; rr(c, L / 2 - L * 0.26, -W / 2 + 0.1, L * 0.26, W - 0.2, 0.4); c.fill(); c.fillStyle = '#0F172A'; c.fillRect(L / 2 - 0.9, -W / 2 + 0.3, 0.5, W - 0.6);
      if (v.obstacle) { c.fillStyle = '#F59E0B'; for (let i = -3; i <= 1; i++) c.fillRect(i * 1.3, -W / 2, 0.55, W); }
    } else if (v.type === 'ambulance') {
      c.fillStyle = '#F8FAFC'; rr(c, -L / 2, -W / 2, L, W, 0.5); c.fill(); c.fillStyle = '#DC2626'; c.fillRect(-L / 2, -0.25, L, 0.5); c.fillRect(-0.3, -0.9, 0.6, 1.8); c.fillRect(-0.9, -0.3, 1.8, 0.6);
      c.fillStyle = (Math.floor(t * 4) % 2) ? '#DC2626' : '#2563EB'; c.fillRect(L / 2 - 1.5, -0.7, 0.7, 1.4);
    } else {
      c.fillStyle = v.color; rr(c, -L / 2, -W / 2, L, W, 0.6); c.fill(); c.fillStyle = 'rgba(15,23,42,.65)'; rr(c, L / 2 - 1.7, -W / 2 + 0.2, 0.9, W - 0.4, 0.2); c.fill(); rr(c, -L / 2 + 0.5, -W / 2 + 0.25, 0.7, W - 0.5, 0.2); c.fill();
    }
    if (v.brake && !v.static) { c.fillStyle = '#EF4444'; c.fillRect(-L / 2 - 0.05, -W / 2 + 0.1, 0.35, 0.45); c.fillRect(-L / 2 - 0.05, W / 2 - 0.55, 0.35, 0.45); }
    c.restore();
  }
  function drawSignals(c, sim, t) {
    DIRS.forEach((d, a) => {
      const l = { x: d.y, y: -d.x }; const px = -14.5 * d.x + 10.4 * l.x, py = -14.5 * d.y + 10.4 * l.y;
      c.save(); c.translate(px, py); c.rotate(Math.atan2(d.y, d.x)); c.fillStyle = '#111827'; rr(c, -1.1, -2.4, 2.2, 4.8, 0.5); c.fill();
      // rotate so lamps are laid along width
      const s = sim.sig[a]; const on = (col) => (s === 'F' ? (col === 'A' && Math.floor(t * 1.6) % 2 === 0) : s === col);
      [['R', '#EF4444', -1.4], ['A', '#F59E0B', 0], ['G', '#22C55E', 1.4]].forEach(([k, colr, y]) => { c.fillStyle = on(k) ? colr : '#374151'; c.beginPath(); c.arc(0, y, 0.6, 0, 7); c.fill(); });
      c.restore();
    });
  }
  function drawPeds(c, sim) {
    DIRS.forEach((d, a) => {
      const u = { x: -d.x, y: -d.y }, pp = { x: d.y, y: -d.x };
      c.fillStyle = '#E5E7EB'; sim.pedWait[a].slice(0, 7).forEach((_, i) => { const lat = (i % 2 ? -1 : 1) * (9.6 + Math.floor(i / 2) * 0.9); c.beginPath(); c.arc(u.x * 10.6 + pp.x * lat, u.y * 10.6 + pp.y * lat, 0.42, 0, 7); c.fill(); });
    });
    c.fillStyle = '#FDE047';
    sim.peds.forEach((p) => { const d = DIRS[p.leg], u = { x: -d.x, y: -d.y }, pp = { x: d.y, y: -d.x }; const lat = (p.dir > 0 ? -1 : 1) * (-8.8 + 17.6 * p.p) * -1; const o = 10.6 + p.off * 1.0; c.beginPath(); c.arc(u.x * o + pp.x * lat, u.y * o + pp.y * lat, 0.45, 0, 7); c.fill(); });
  }
  function drawSim(cv, sim, cache) {
    const dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cache.key = null; }
    const k = bgKey(w, h); const S = Math.min(w, h) / (2 * 94);
    if (cache.key !== k) { const off = document.createElement('canvas'); off.width = cv.width; off.height = cv.height; const o = off.getContext('2d'); o.setTransform(dpr * S, 0, 0, dpr * S, (dpr * w) / 2, (dpr * h) / 2); drawStatic(o, S); cache.bg = off; cache.key = k; }
    const c = cv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = F.cssVar('--ground'); c.fillRect(0, 0, cv.width, cv.height); c.drawImage(cache.bg, 0, 0);
    c.setTransform(dpr * S, 0, 0, dpr * S, (dpr * w) / 2, (dpr * h) / 2);
    drawPeds(c, sim); for (const v of sim.vehicles) drawVehicle(c, v, sim.t); drawSignals(c, sim, sim.t);
    // queue tags
    c.font = '600 4.4px ' + F.cssVar('--mono'); c.textAlign = 'center';
    const tagPos = [[7, -80], [80, 8], [-7, 80], [-80, -8]];
    sim.stats.queueNow.forEach((q, a) => { const [x, y] = tagPos[a]; c.fillStyle = 'rgba(15,17,21,.78)'; rr(c, x - 7, y - 3.8, 14, 5.6, 1.2); c.fill(); c.fillStyle = q > 14 ? '#F87171' : q > 7 ? '#FBBF24' : '#E5E7EB'; c.fillText('Q ' + q, x, y + 0.5); });
    if (sim.malfunction) { c.fillStyle = 'rgba(220,38,38,.92)'; rr(c, -36, -4, 72, 8, 1.5); c.fill(); c.fillStyle = '#fff'; c.font = '600 4.2px ' + F.cssVar('--font'); c.fillText('SIGNAL FAULT: ALL-WAY STOP', 0, 1.2); }
  }

  F.views.simulation = {
    mount(el) {
      const P = F.pair, p = P.params; this.mode = this.mode || 'split'; const self = this;
      el.innerHTML =
        '<div class="page-h"><h1>Traffic Simulation</h1>' + F.demoTag + '<span class="sp"></span><div id="viewseg"></div></div>' +
        '<div class="sim-wrap"><div class="col" id="ctl"></div><div class="col" style="min-width:0"><div class="sim-canvases" id="cvs"></div><div id="cmp"></div><div class="grid g2" id="why"></div></div></div>';
      F.$('#viewseg').innerHTML = F.seg([['split', 'Side by side'], ['conv', 'Conventional'], ['adapt', 'Adaptive']], this.mode, 'data-vm');
      F.$('#viewseg').onclick = (e) => { const b = e.target.closest('[data-vm]'); if (!b) return; self.mode = b.dataset.vm; F.$('#viewseg').innerHTML = F.seg([['split', 'Side by side'], ['conv', 'Conventional'], ['adapt', 'Adaptive']], self.mode, 'data-vm'); layout(); };
      const slider = (id, label, min, max, val, unit) => '<label class="f"><div class="rng"><span>' + label + '</span><span class="num" id="' + id + '-v">' + val + (unit || '') + '</span><input type="range" id="' + id + '" min="' + min + '" max="' + max + '" value="' + val + '"></div></label>';
      F.$('#ctl').innerHTML =
        '<div class="card"><div class="card-h"><h2>Run</h2></div><div class="card-b col"><div class="row wrap"><button class="btn primary" id="play">' + F.icon(P.running ? 'pause' : 'play', 'sm') + '<span>' + (P.running ? 'Pause' : 'Start') + '</span></button><button class="btn" id="reset">' + F.icon('reset', 'sm') + '<span>Reset</span></button></div>' +
        '<div><div class="small muted" style="margin-bottom:4px">Simulation speed</div><div id="spd"></div></div>' +
        '<div><div class="small muted" style="margin-bottom:4px">Scenario</div><div id="pre"></div></div></div></div>' +
        '<div class="card"><div class="card-h"><h2>Traffic demand</h2></div><div class="card-b ctl-grp">' + ARM.map((a, i) => slider('d' + i, a + ' density', 0, 100, p.density[i], '%')).join('') + slider('rate', 'Vehicle arrival rate', 50, 200, Math.round(p.rate * 100), '%') + slider('ped', 'Pedestrian crossing demand', 0, 100, p.ped, '%') + '<div class="tiny muted">Both systems receive identical vehicle and pedestrian arrivals and identical events.</div></div></div>' +
        '<div class="card"><div class="card-h"><h2>Events</h2></div><div class="card-b col"><div class="row"><select id="amb-arm" aria-label="Ambulance approach">' + ARM.map((a, i) => '<option value="' + i + '">' + a + ' approach</option>').join('') + '</select><button class="btn" id="amb">' + F.icon('ambulance', 'sm') + '<span>Ambulance</span></button></div>' +
        '<div class="row"><select id="obs-arm" aria-label="Obstruction approach">' + ARM.map((a, i) => '<option value="' + i + '">' + a + ' approach</option>').join('') + '</select><button class="btn" id="obs">' + F.icon('cone', 'sm') + '<span>Road obstruction</span></button></div>' +
        '<button class="btn" id="mal">' + F.icon('alert', 'sm') + '<span>Simulate signal malfunction</span></button><button class="btn sm" id="assump">' + F.icon('info', 'sm') + '<span>Fuel and emission assumptions</span></button></div></div>';
      F.$('#spd').innerHTML = F.seg([[1, '1×'], [2, '2×'], [4, '4×'], [8, '8×']], P.speed, 'data-s');
      F.$('#pre').innerHTML = F.seg([['normal', 'Normal'], ['peak', 'Peak hour'], ['school', 'School dispersal']], P.preset || 'normal', 'data-p');
      const refreshSeg = () => { F.$('#spd').innerHTML = F.seg([[1, '1×'], [2, '2×'], [4, '4×'], [8, '8×']], P.speed, 'data-s'); F.$('#pre').innerHTML = F.seg([['normal', 'Normal'], ['peak', 'Peak hour'], ['school', 'School dispersal']], P.preset || 'normal', 'data-p'); };
      const syncSliders = () => { ARM.forEach((a, i) => { F.$('#d' + i).value = p.density[i]; F.$('#d' + i + '-v').textContent = p.density[i] + '%'; }); F.$('#rate').value = Math.round(p.rate * 100); F.$('#rate-v').textContent = Math.round(p.rate * 100) + '%'; F.$('#ped').value = p.ped; F.$('#ped-v').textContent = p.ped + '%'; };
      F.$('#ctl').addEventListener('click', (e) => {
        const s = e.target.closest('[data-s]'); if (s) { P.speed = +s.dataset.s; refreshSeg(); }
        const pr = e.target.closest('[data-p]'); if (pr) { P.applyPreset(pr.dataset.p); P.reset(); P.prewarm(0.1); syncSliders(); refreshSeg(); F.toast('Scenario set to ' + pr.textContent + '. Simulation restarted.'); }
      });
      ARM.forEach((a, i) => (F.$('#d' + i).oninput = (e) => { p.density[i] = +e.target.value; F.$('#d' + i + '-v').textContent = e.target.value + '%'; }));
      F.$('#rate').oninput = (e) => { p.rate = +e.target.value / 100; F.$('#rate-v').textContent = e.target.value + '%'; };
      F.$('#ped').oninput = (e) => { p.ped = +e.target.value; F.$('#ped-v').textContent = e.target.value + '%'; };
      F.$('#play').onclick = () => { P.running = !P.running; F.$('#play').innerHTML = F.icon(P.running ? 'pause' : 'play', 'sm') + '<span>' + (P.running ? 'Pause' : 'Start') + '</span>'; };
      F.$('#reset').onclick = () => { P.reset(); P.obstructed = null; P.malfunctioning = false; updBtns(); };
      F.$('#amb').onclick = () => { P.spawnAmbulance(+F.$('#amb-arm').value); F.toast('Ambulance introduced on the ' + ARM[+F.$('#amb-arm').value] + ' approach in both simulations.'); };
      F.$('#obs').onclick = () => { const on = P.obstructed == null; P.setObstruction(+F.$('#obs-arm').value, on); updBtns(); };
      F.$('#mal').onclick = () => { P.setMalfunction(!P.malfunctioning); updBtns(); };
      F.$('#assump').onclick = () => F.modal('Fuel and emission assumptions', '<p class="muted" style="margin-bottom:10px">' + F.esc(F.FUEL_ASSUMPTIONS.note) + '</p><table class="t"><thead><tr><th>Vehicle</th><th class="r">Idle L/h</th><th class="r">Moving L/km</th><th>Fuel</th></tr></thead><tbody>' + Object.entries(F.SIM_TYPES).map(([k, s]) => '<tr><td>' + k + '</td><td class="r num">' + s.idle + '</td><td class="r num">' + s.km + '</td><td>' + s.fuel + ' (' + F.FUEL_ASSUMPTIONS.co2PerLitre[s.fuel] + ' kg CO2/L)</td></tr>').join('') + '</tbody></table><p class="small muted" style="margin-top:10px">Fuel wastage is the idle share only (vehicles below 0.5 m/s, including vehicles waiting to enter the modelled area). Emissions are fuel multiplied by the CO2 factor. All improvement percentages are computed from the two simulation runs, never fixed.</p>');
      function updBtns() { const o = F.$('#obs'), m = F.$('#mal'); if (!o) return; o.classList.toggle('on', P.obstructed != null); o.querySelector('span').textContent = P.obstructed != null ? 'Clear obstruction' : 'Road obstruction'; m.classList.toggle('on', !!P.malfunctioning); m.querySelector('span').textContent = P.malfunctioning ? 'Restore signals' : 'Simulate signal malfunction'; }
      updBtns();

      // canvases
      const cards = {};
      const mk = (key, title, sub) => '<div class="card cv-card" id="card-' + key + '"><div class="card-h"><h2>' + title + '</h2><span class="small muted" id="ph-' + key + '"></span></div><canvas id="cv-' + key + '" aria-label="' + title + ' intersection simulation"></canvas><div class="card-b row wrap small" id="mini-' + key + '"></div></div>';
      function layout() {
        const host = F.$('#cvs'); host.className = 'sim-canvases' + (self.mode === 'split' ? '' : ' single');
        host.innerHTML = (self.mode !== 'adapt' ? mk('conv', 'Mode A: Fixed-time signals') : '') + (self.mode !== 'conv' ? mk('adapt', 'Mode B: Adaptive signals') : '');
        cards.conv = { cv: F.$('#cv-conv'), cache: {} }; cards.adapt = { cv: F.$('#cv-adapt'), cache: {} };
        applyFocus();
      }
      function applyFocus() { ['conv', 'adapt'].forEach((k) => { const c = F.$('#card-' + k); if (c) c.classList.toggle('dim', !!self.focus && self.focus !== k); }); }
      F.simFocus = (k) => { self.focus = k; applyFocus(); };
      layout();

      // panels
      const whyHtml = () => '<div class="card"><div class="card-h"><h2>Why the adaptive system changes a signal</h2></div><div class="card-b col" id="why-a"></div></div><div class="card"><div class="card-h"><h2>Phase history</h2><span class="small muted">last 3 minutes</span></div><div class="card-b col" id="why-b"></div></div>';
      F.$('#why').innerHTML = whyHtml();

      function panels() {
        const cmp = F.comparePair(P), c = cmp.c, a = cmp.a;
        const row = (label, cv, av, fmt, lower, pct) => { const better = pct != null && cmp.ready && Math.abs(pct) > 0.5 ? (pct > 0 ? 'better' : 'worse') : ''; return '<tr><td>' + label + '</td><td class="r num">' + fmt(cv) + '</td><td class="r num">' + fmt(av) + '</td><td class="r num ' + better + '">' + (cmp.ready && pct != null ? F.fmt.pct(pct, 1) : 'collecting') + '</td></tr>'; };
        F.$('#cmp').innerHTML = '<div class="card" style="margin-top:12px"><div class="card-h"><h2>Live comparison under identical traffic</h2><span class="small muted">sim time <span class="num">' + F.fmt.mmss(P.conv.t) + '</span></span></div><div class="tbl-wrap"><table class="t cmp-table"><thead><tr><th>Metric</th><th class="r">Conventional</th><th class="r">Adaptive</th><th class="r">Improvement</th></tr></thead><tbody>' +
          row('Average waiting time (s)', c.avgWait, a.avgWait, (v) => F.fmt.n(v, 1), true, cmp.pct.avgWait) + row('Maximum queue length (vehicles)', c.maxQueue, a.maxQueue, (v) => v, true, cmp.pct.maxQueue) +
          row('Vehicles crossed', c.crossed, a.crossed, (v) => v, false, cmp.pct.crossed) + row('Throughput (veh/h, last 2 min)', c.throughput, a.throughput, (v) => F.fmt.n(v), false, cmp.pct.throughput) +
          row('Idle fuel wasted (L)', c.fuelIdle, a.fuelIdle, (v) => F.fmt.n(v, 2), true, cmp.pct.fuelIdle) + row('Estimated CO2 (kg)', c.co2, a.co2, (v) => F.fmt.n(v, 1), true, cmp.pct.co2) +
          '<tr><td>Pedestrian average wait (s)</td><td class="r num">' + F.fmt.n(c.pedAvg, 1) + '</td><td class="r num">' + F.fmt.n(a.pedAvg, 1) + '</td><td class="r num">' + (cmp.ready && c.pedAvg ? F.fmt.pct(((c.pedAvg - a.pedAvg) / c.pedAvg) * 100, 1) : '–') + '</td></tr>' +
          (c.ambSpawned ? '<tr><td>Ambulance delay at stop line (s)</td><td class="r num">' + F.fmt.n(c.ambDelay, 1) + '</td><td class="r num">' + F.fmt.n(a.ambDelay, 1) + '</td><td class="r num">' + (c.ambCrossed && a.ambCrossed ? F.fmt.pct(((c.ambDelay - a.ambDelay) / Math.max(0.1, c.ambDelay)) * 100, 0) : 'running') + '</td></tr>' : '') +
          '</tbody></table></div><div class="card-b small muted">' + (cmp.ready ? 'Improvements are computed from these two live runs. Negative values mean the adaptive system performed worse in the current conditions.' : 'Collecting data: percentages appear after one minute of simulated time and 20 crossed vehicles per system.') + '</div></div>';
        [['conv', P.conv], ['adapt', P.adapt]].forEach(([k, s]) => {
          const ph = F.$('#ph-' + k), mi = F.$('#mini-' + k); if (!ph) return; const cc = s.ctrl, m = s.metrics();
          ph.textContent = s.malfunction ? 'Signal fault' : cc.kind === 'PED' ? 'Pedestrian phase ' + Math.max(0, Math.round(cc.dur - cc.t)) + ' s' : (cc.kind === 'G' ? 'Green ' : cc.kind === 'A' ? 'Amber ' : 'All red, next ') + (cc.arm >= 0 ? ARM[cc.arm] : '') + (cc.kind === 'G' ? ' ' + Math.max(0, Math.round((k === 'conv' ? C.fixedGreen : cc.target) - cc.t)) + ' s' : '');
          mi.innerHTML = '<span>Wait <b class="num">' + F.fmt.n(m.avgWait, 1) + ' s</b></span><span>Queues <b class="num">' + m.queueNow.join(' / ') + '</b></span><span>Crossed <b class="num">' + m.crossed + '</b></span>';
        });
        // why panel
        const s = P.adapt, queues = [0, 1, 2, 3].map((i) => s.queueOf(i)), apps = [0, 1, 2, 3].map((i) => s.approachOf(i)), waits = s.waitsFor();
        const sc = [0, 1, 2, 3].map((i) => F.pressure(queues[i], apps[i], waits[i])); const mxs = Math.max(10, ...sc.map((x) => Math.min(x.score, 60)));
        const last = s.log.slice(0, 5);
        F.$('#why-a').innerHTML = '<div class="small muted">Priority score = queued vehicles + 0.5 × approaching + 0.35 × seconds waiting. An approach waiting over ' + C.starve + ' s gets an anti-starvation boost.</div>' +
          sc.map((x, i) => '<div class="score-row"><span>' + ARM[i] + (s.ctrl.arm === i && s.ctrl.kind === 'G' ? ' <span class="dot ok"></span>' : '') + '</span><div class="bar ' + (x.starving ? 'crit' : x.score > 20 ? 'heavy' : x.score > 8 ? 'warn' : 'ok') + '"><i style="width:' + Math.round((Math.min(x.score, 60) / mxs) * 100) + '%"></i></div><span class="num small">' + queues[i] + 'q ' + Math.round(waits[i]) + 's</span></div>').join('') +
          '<div class="col" style="gap:5px;margin-top:4px">' + (last.length ? last.map((l) => '<div class="decision ' + l.kind + '"><span class="num muted">' + F.fmt.mmss(l.t) + '</span> ' + F.esc(l.text) + '</div>').join('') : '<div class="empty">Decisions appear as the controller runs.</div>') + '</div>';
        const strip = (sim, name) => { const h = sim.history.slice(-14); const now = sim.t, span = 180; return '<div class="small" style="font-weight:600">' + name + '</div><div class="phase-strip">' + h.map((seg, i) => { const end = i + 1 < h.length ? h[i + 1].start : now; const s0 = Math.max(seg.start, now - span), w = Math.max(0, end - s0); if (w <= 0) return ''; return '<i class="' + (seg.kind === 'G' ? 'G' : seg.kind) + '" style="width:' + (w / span) * 100 + '%" title="' + seg.kind + ' ' + (seg.arm >= 0 ? ARM[seg.arm] : '') + ' ' + Math.round(w) + ' s">' + (seg.kind === 'G' ? ARM[seg.arm][0] : seg.kind === 'PED' ? 'P' : '') + '</i>'; }).join('') + '</div>'; };
        F.$('#why-b').innerHTML = strip(P.conv, 'Conventional (fixed 25 s greens)') + strip(P.adapt, 'Adaptive (variable greens, skips empty approaches)') + '<div class="legend small muted"><span><i class="dot ok"></i>Green (letter = approach)</span><span><i class="dot warn"></i>Amber</span><span><i class="dot"></i>All red</span><span><i class="dot" style="background:var(--text2)"></i>P pedestrian phase</span></div>';
      }
      const C = F.SignalCfg;
      let last = performance.now(), acc = 0, pacc = 0, raf;
      const loop = (now) => {
        const dt = Math.min(0.1, (now - last) / 1000); last = now;
        if (P.running) { acc += dt * P.speed / F.SIM_DT; let n = Math.floor(acc); acc -= n; n = Math.min(n, 80); if (n) P.step(n); }
        ['conv', 'adapt'].forEach((k) => { const c = cards[k]; if (c.cv && c.cv.isConnected) drawSim(c.cv, P[k], c.cache); });
        pacc += dt; if (pacc > 0.3) { pacc = 0; panels(); }
        raf = requestAnimationFrame(loop);
      };
      panels(); raf = requestAnimationFrame(loop);
      this.stop = () => cancelAnimationFrame(raf);
      this.api = { updBtns, syncSliders, refreshSeg };
      F.simUI = { sync() { updBtns(); syncSliders(); refreshSeg(); const pl = F.$('#play'); if (pl) pl.innerHTML = F.icon(P.running ? 'pause' : 'play', 'sm') + '<span>' + (P.running ? 'Pause' : 'Start') + '</span>'; } };
    },
    unmount() { if (this.stop) this.stop(); F.simUI = null; F.simFocus = () => {}; },
  };
})();
