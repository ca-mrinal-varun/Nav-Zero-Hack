/* FLOW city model: complaint store, equipment status, mesoscopic multi-intersection queue model, congestion estimator and predictor. All values are SIMULATED. */
(function () {
  const F = globalThis.FLOW;
  const C = F.SignalCfg;

  // ---------------- complaints store ----------------
  let reports = F.storage.get('flow.reports', null);
  if (!reports || !Array.isArray(reports)) { reports = F.seedReports(); F.storage.set('flow.reports', reports); }
  F.reports = () => reports;
  let hazVersion = 1;
  F.hazVersion = () => hazVersion;
  function saveReports() { hazVersion++; const ok = F.storage.set('flow.reports', reports); F.bus.emit('reports'); return ok; }
  F.addReport = function (r) {
    const id = 'FLW-' + new Date().getFullYear() + '-' + String(Math.floor(10000 + Math.random() * 89999));
    const rec = Object.assign({ id, status: 'Reported', created: Date.now(), updated: Date.now(), history: [{ s: 'Reported', t: Date.now() }], demo: false }, r);
    reports.unshift(rec); const ok = saveReports(); return { rec, saved: ok };
  };
  F.setReportStatus = function (id, status) {
    const r = reports.find((x) => x.id === id); if (!r || r.status === status) return;
    r.status = status; r.updated = Date.now(); r.history.push({ s: status, t: Date.now() }); saveReports();
  };
  F.resetReports = function () { reports = F.seedReports(); saveReports(); };
  F.activeHazards = () => reports.filter((r) => r.status !== 'Resolved');

  F.nearestNode = function (p, filter) {
    let best = null, bd = 1e12;
    for (const id in F.NODES) { const n = F.NODES[id]; if (filter && !filter(n)) continue; const d = F.haversine(p, n); if (d < bd) { bd = d; best = n; } }
    return { node: best, dist: bd };
  };

  // equipment status derived from seeded faults and open complaints
  F.equipment = function () {
    const sigFault = Object.assign({}, F.SIGNAL_FAULTS), cctvOff = {};
    F.CCTV.forEach((c) => { if (!c.ok) cctvOff[c.node] = true; });
    for (const r of F.activeHazards()) {
      if (r.type === 'signal') { const n = F.nearestNode(r, (x) => x.signal); if (n.node && n.dist < 500) sigFault[n.node.id] = true; }
      if (r.type === 'cctv') { const n = F.nearestNode(r, (x) => x.signal); if (n.node && n.dist < 500) cctvOff[n.node.id] = true; }
    }
    return { sigFault, cctvOff };
  };

  // hazard load near a point (sum of weight * severity), within radius metres
  F.hazardNear = function (p, radius) {
    let s = 0, n = 0;
    for (const r of F.activeHazards()) { if (F.haversine(p, r) <= radius) { s += F.HAZ[r.type].w * F.SEVERITY[r.severity].f; n++; } }
    return { score: s, count: n };
  };

  // ---------------- incident-derived risk (seeded) ----------------
  F.nodeIncidentStats = function () {
    const st = {}; F.LOCATIONS.forEach((l) => (st[l.id] = { n: 0, w: 0, fatal: 0, serious: 0, minor: 0 }));
    for (const i of F.INCIDENTS) { const s = st[i.node]; s.n++; s.w += i.sev === 'fatal' ? 5 : i.sev === 'serious' ? 3 : 1; s[i.sev]++; }
    return st;
  };

  // ---------------- congestion estimator (transparent formula) ----------------
  const armFactor = {};
  (function () { const r = F.mulberry32(5150); F.LOCATIONS.forEach((l) => (armFactor[l.id] = [0, 1, 2, 3].map(() => 0.65 + r() * 0.6))); })();
  const nearSchool = {};
  F.LOCATIONS.forEach((l) => { nearSchool[l.id] = F.SCHOOLS.some((s) => F.haversine(s, l) < 1300); });
  const BASE_RATE = 0.15; // veh/s per approach at profile 1 and node weight 1 (demonstration assumption)
  const SAT_CAP = 0.62;    // veh/s junction capacity under adaptive 4-phase control (from simulation)

  F.demandFactors = function (id, min, ctx) {
    ctx = ctx || {};
    const w = F.WEATHER[ctx.weather || F.settings.weather].f;
    const ev = F.EVENTS[ctx.event || F.settings.event];
    const evf = ev.node === id ? 1 + ev.f : ev.node ? 1 + ev.f * 0.25 : 1;
    const sch = nearSchool[id] ? 1 + 0.28 * F.schoolFactor(min) : 1;
    return { weather: w, event: evf, school: sch };
  };
  F.armRates = function (id, min, ctx) {
    const loc = F.LOC[id], d = F.demandFactors(id, min, ctx), prof = F.profile(min);
    return armFactor[id].map((a) => BASE_RATE * loc.w * a * prof * d.weather * d.event * d.school);
  };
  F.capacityFactor = function (id, ctx) {
    const loc = F.LOC[id]; const hz = F.hazardNear(loc, 350);
    const eq = (ctx && ctx.eq) || F.equipment();
    let f = 1 / (1 + 0.07 * hz.score);
    if (eq.sigFault[id]) f *= 0.65;
    return F.clamp(f, 0.35, 1);
  };
  F.estimateCI = function (id, min, ctx) {
    const lam = F.sum(F.armRates(id, min, ctx));
    const rho = lam / (SAT_CAP * F.capacityFactor(id, ctx));
    return F.clamp(100 * Math.pow(rho, 2.2), 0, 100);
  };
  F.ciLevel = function (ci) { return ci < 25 ? { k: 'smooth', label: 'Smooth', cls: 'ok' } : ci < 50 ? { k: 'moderate', label: 'Moderate', cls: 'warn' } : ci < 75 ? { k: 'heavy', label: 'Heavy', cls: 'heavy' } : { k: 'critical', label: 'Critical', cls: 'crit' }; };

  /** Transparent prediction: expected pattern at t+dt plus current deviation decaying with a 25 min time constant. */
  F.predictCI = function (id, dt, live) {
    const now = F.net.clock;
    const exp0 = F.estimateCI(id, now), exp1 = F.estimateCI(id, now + dt);
    const dev = (live != null ? live : F.net.nodes[id].ci) - exp0;
    const p = exp1 + dev * Math.exp(-dt / 25);
    const parts = { expected: exp1, deviation: dev * Math.exp(-dt / 25) };
    return { value: F.clamp(p, 0, 100), parts };
  };
  F.predictionAdvice = function (id, dt, value) {
    const lvl = F.ciLevel(value); const out = [];
    const l = F.LOC[id], d = F.demandFactors(id, F.net.clock + dt);
    if (lvl.k === 'critical') out.push('Run adaptive control with emergency-lane watch at ' + l.short + '; pre-position traffic marshals.');
    if (lvl.k === 'heavy' || lvl.k === 'critical') out.push('Extend adaptive maximum green on the dominant approach and brief diversion via link roads.');
    if (d.school > 1.05) out.push('School window: keep pedestrian phase frequency high and clear stray hazards near the school gate.');
    if (d.weather > 1.1) out.push('Weather adds ' + Math.round((d.weather - 1) * 100) + '% demand: warn drivers and check waterlogging reports.');
    if (d.event > 1.05) out.push('Event demand uplift ' + Math.round((d.event - 1) * 100) + '%: plan diversion and parking enforcement.');
    if (F.hazardNear(l, 350).count) out.push('Open hazards within 350 m reduce capacity: prioritise their resolution.');
    if (!out.length) out.push('No action needed; continue monitoring.');
    return out;
  };

  // ---------------- mesoscopic network model ----------------
  F.net = { clock: F.settings.startMinute, day: 0, nodes: {}, hist: [], accum: { fuel: 0, vehMin: 0 }, evts: [], seq: 0, paused: false };
  const net = F.net;
  function newNode(id) {
    return { id, q: [3, 3, 3, 3], mode: 'auto', kind: 'G', arm: 0, t: 0, target: 20, waits: [0, 0, 0, 0], ci: 0, wait: 0, lam: [0, 0, 0, 0], rec: 'Initialising', reason: '', emerg: null, manualArm: 0, fault: false, lastEnd: [0, 0, 0, 0] };
  }
  F.LOCATIONS.forEach((l) => (net.nodes[l.id] = newNode(l.id)));
  net.rng = F.mulberry32(9090);

  F.netEvent = function (text, kind, node) { net.evts.unshift({ id: ++net.seq, t: net.clock, text, kind: kind || 'info', node }); if (net.evts.length > 60) net.evts.pop(); F.bus.emit('events'); };

  F.setNodeMode = function (id, mode, arm) {
    const n = net.nodes[id]; n.mode = mode;
    if (mode === 'manual') n.manualArm = arm == null ? n.arm : arm;
    if (mode === 'emergency') { n.emerg = { arm: arm == null ? 0 : arm, until: net.clock + 6 }; }
    F.netEvent(F.LOC[id].short + ': control mode set to ' + ({ auto: 'automatic adaptive', fixed: 'conventional fixed timer', manual: 'manual (simulation)', emergency: 'emergency priority' })[mode] + '.', 'mode', id);
  };
  F.nodeEmergencyAt = function (id, arm) { F.setNodeMode(id, 'emergency', arm); };

  function stepNode(n, dt, eq) {
    const loc = F.LOC[n.id];
    n.lam = F.armRates(n.id, net.clock);
    const cap = F.capacityFactor(n.id, { eq });
    const sat = 0.75 * cap;
    n.fault = !!eq.sigFault[n.id];
    // arrivals (deterministic fluid plus seeded noise)
    for (let a = 0; a < 4; a++) n.q[a] = Math.max(0, n.q[a] + n.lam[a] * dt * (0.85 + net.rng() * 0.3));
    const queues = n.q.map((x) => Math.round(x)), apps = n.lam.map((l) => Math.round(l * 6));
    n.t += dt;
    const fixed = n.mode === 'fixed' || n.fault;
    if (n.kind === 'G') {
      n.q[n.arm] = Math.max(0, n.q[n.arm] - sat * dt * (n.t < 3 ? 0.4 : 1));
      let end = false;
      if (n.mode === 'emergency') { if (n.arm === n.emerg.arm && net.clock < n.emerg.until) end = false; else end = n.t >= C.emergMinGreen; if (n.arm !== n.emerg.arm && n.t >= C.emergMinGreen) end = true; if (net.clock >= n.emerg.until) { n.mode = 'auto'; n.emerg = null; F.netEvent(loc.short + ': emergency priority released; adaptive control restored.', 'restore', n.id); } }
      else if (n.mode === 'manual') end = n.arm !== n.manualArm && n.t >= C.emergMinGreen;
      else if (fixed) end = n.t >= C.fixedGreen;
      else {
        const others = [0, 1, 2, 3].some((a) => a !== n.arm && queues[a] + apps[a] > 0);
        const pi = F.pressure(queues[n.arm], apps[n.arm], 0);
        const pk = F.pickNext({ current: n.arm, queues, approaching: apps, waits: n.waits });
        if (n.t >= C.maxGreen) end = true;
        else if (n.t >= C.minGreen && others && (queues[n.arm] < 1 || (n.t >= n.target && pk.scores[pk.next].score > pi.score * 1.1))) end = true;
      }
      if (end) { n.kind = 'A'; n.t = 0; n.lastEnd[n.arm] = net.clock * 60; }
    } else if (n.kind === 'A') { if (n.t >= C.amber) { n.kind = 'AR'; n.t = 0; } }
    else {
      if (n.t >= C.allRed) {
        let next;
        if (n.mode === 'emergency') next = n.emerg.arm;
        else if (n.mode === 'manual') next = n.manualArm;
        else if (fixed) next = (n.arm + 1) % 4;
        else {
          const pk = F.pickNext({ current: n.arm, queues, approaching: apps, waits: n.waits });
          next = pk.next;
          n.reason = pk.reason;
        }
        n.arm = next; n.kind = 'G'; n.t = 0;
        n.target = fixed ? C.fixedGreen : F.recommendGreen(queues[next], apps[next]);
        const nm = F.ARMS[next];
        if (n.mode === 'emergency') n.reason = 'Emergency priority: ' + nm + ' approach receives green after conflicting movements have cleared.';
        else if (n.mode === 'manual') n.reason = 'Manual simulation mode: operator selected ' + nm + '.';
        else if (fixed) n.reason = (n.fault ? 'Signal fault: controller reverted to fixed timer. ' : 'Conventional mode: ') + nm + ' receives a fixed ' + C.fixedGreen + ' s green regardless of queue.';
        else n.reason = n.reason + ' Green set to ' + n.target + ' s (limits ' + C.minGreen + ' to ' + C.maxGreen + ' s).';
      }
    }
    const sec = net.clock * 60;
    n.waits = n.waits.map((_, a) => (queues[a] + apps[a] > 0 ? Math.max(0, sec - n.lastEnd[a]) : 0));
    n.waits = n.waits.map((w) => Math.min(w, 400));
    const qsum = F.sum(n.q), lamsum = F.sum(n.lam);
    const QI = Math.min(1, qsum / 48) * 100, RI = F.estimateCI(n.id, net.clock);
    n.ci = 0.6 * QI + 0.4 * RI;
    n.wait = lamsum > 0 ? Math.min(240, qsum / lamsum) : 0;
    n.qsum = qsum;
    const rem = n.kind === 'G' ? Math.max(0, Math.round(n.target - n.t)) : n.kind === 'A' ? Math.max(0, Math.round(C.amber - n.t)) : Math.max(0, Math.round(C.allRed - n.t));
    n.remain = rem;
    n.rec = fixed ? 'Fixed ' + C.fixedGreen + ' s' : F.recommendGreen(queues[n.arm], apps[n.arm]) + ' s on ' + F.ARMS[n.arm];
  }

  let lastAlertCI = {};
  F.netTick = function (realDt) {
    if (net.paused) return;
    const modelSec = realDt * F.settings.clockSpeed;
    const eq = F.equipment();
    let rem = modelSec;
    while (rem > 0) {
      const dt = Math.min(1, rem); rem -= dt;
      net.clock += dt / 60;
      for (const id in net.nodes) stepNode(net.nodes[id], dt, eq);
    }
    if (net.clock >= 1440) net.clock -= 1440;
    // aggregates and history
    const ns = Object.values(net.nodes);
    net.agg = {
      ci: F.mean(ns.map((n) => n.ci)), vehicles: Math.round(F.sum(ns.map((n) => n.qsum + F.sum(n.lam) * 30))),
      wait: F.mean(ns.map((n) => n.wait)), fuelLph: F.sum(ns.map((n) => n.qsum)) * 0.85,
      signalsOk: ns.filter((n) => !n.fault).length, signalsTotal: ns.length,
      camsOk: F.CCTV.filter((c) => !eq.cctvOff[c.node]).length, camsTotal: F.CCTV.length,
    };
    net.eq = eq;
    const slot = Math.floor(net.clock / 10);
    if (net.hist.length === 0 || net.hist[net.hist.length - 1].slot !== slot) net.hist.push({ slot, min: slot * 10, ci: net.agg.ci, veh: net.agg.vehicles, wait: net.agg.wait });
    // alerts on threshold crossings
    for (const n of ns) {
      const prev = lastAlertCI[n.id] || 'smooth'; const lv = F.ciLevel(n.ci).k;
      if (lv !== prev) { if (lv === 'critical' || lv === 'heavy') F.netEvent(F.LOC[n.id].short + ': congestion ' + F.ciLevel(n.ci).label.toLowerCase() + ' (index ' + Math.round(n.ci) + ').', lv === 'critical' ? 'crit' : 'warn', n.id); lastAlertCI[n.id] = lv; }
    }
  };
  // warm start: run the model so the first screen has meaningful queues
  (function () { F.netTick(0.01); for (let i = 0; i < 40; i++) F.netTick(1); net.hist = []; net.evts = []; lastAlertCI = {}; })();
  F.netSeedHistory = function () {
    net.hist = [];
    const cur = net.clock;
    for (let m = 0; m < cur; m += 10) { const ci = F.mean(F.LOCATIONS.map((l) => F.estimateCI(l.id, m))); net.hist.push({ slot: Math.floor(m / 10), min: m, ci, veh: Math.round(ci * 18 + 120), wait: 8 + ci * 0.9 }); }
  };
  F.netSeedHistory();
  F.nodeCI = function (id) {
    const n = net.nodes[id]; if (n) return n.ci;
    const nb = [];
    for (const e of F.EDGES) { const o = e.a === id ? e.b : e.b === id ? e.a : null; if (o && net.nodes[o]) nb.push(net.nodes[o].ci); }
    return nb.length ? F.mean(nb) : 0;
  };
  F.resetNet = function () { F.LOCATIONS.forEach((l) => (net.nodes[l.id] = newNode(l.id))); net.clock = F.settings.startMinute; F.netTick(0.01); for (let i = 0; i < 40; i++) F.netTick(1); net.evts = []; lastAlertCI = {}; F.netSeedHistory(); };
})();
