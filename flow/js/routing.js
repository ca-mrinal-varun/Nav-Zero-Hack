/* FLOW routing: A* and Dijkstra over the local demonstration road graph, route safety scoring, emergency green corridor model. */
(function () {
  const F = globalThis.FLOW;

  const adj = {};
  for (const id in F.NODES) adj[id] = [];
  F.EDGES.forEach((e) => { adj[e.a].push({ to: e.b, e }); adj[e.b].push({ to: e.a, e }); });
  F.adj = adj;

  // historical accident exposure per edge (0..1) from the seeded incident set
  const accRisk = {};
  (function () {
    let max = 0; const raw = {};
    for (const e of F.EDGES) {
      const A = F.NODES[e.a], B = F.NODES[e.b]; let s = 0;
      for (const i of F.INCIDENTS) if (F.distToSegment(i, A, B) < 180) s += i.sev === 'fatal' ? 5 : i.sev === 'serious' ? 3 : 1;
      raw[e.id] = s / Math.max(1, e.len / 1000); max = Math.max(max, raw[e.id]);
    }
    for (const e of F.EDGES) accRisk[e.id] = max ? raw[e.id] / max : 0;
  })();
  F.accRisk = accRisk;

  const OBSTR = ['obstruction', 'accident', 'waterlog'];
  F.edgeMetrics = function (e, eq) {
    const A = F.NODES[e.a], B = F.NODES[e.b];
    const cong = F.clamp((F.nodeCI(e.a) + F.nodeCI(e.b)) / 200, 0, 1);
    let hz = 0; const list = []; let obstr = 0;
    for (const r of F.activeHazards()) {
      if (F.distToSegment(r, A, B) <= 150) { const sc = F.HAZ[r.type].w * F.SEVERITY[r.severity].f; hz += sc; list.push(r); if (OBSTR.includes(r.type) && r.severity !== 'low') obstr++; }
    }
    let sigBad = 0, sigN = 0;
    [A, B].forEach((n) => { if (n.signal) { sigN++; if (eq.sigFault[n.id]) sigBad++; } });
    const sigPenalty = sigN ? sigBad / sigN : 0.3; // unsignalised link junction counts as partially unprotected
    return { cong, hz, list, obstr, acc: accRisk[e.id] || 0, cross: e.cross, sigPenalty, sigN };
  };

  const COST = {
    fastest: (e, m) => {
      const v = (e.vff / 3.6) * (1 - 0.65 * m.cong);
      const nodeDelay = (n) => (n.signal ? 6 + 28 * m.cong : 0);
      return e.len / Math.max(1.2, v) + (nodeDelay(F.NODES[e.a]) + nodeDelay(F.NODES[e.b])) / 2 + m.obstr * 25;
    },
    safest: (e, m) => {
      const risk = 0.25 * m.cong + 0.25 * Math.min(1, m.hz / 1.5) + 0.20 * m.acc + 0.10 * (1 - m.cross) + 0.10 * m.sigPenalty + 0.10 * Math.min(1, m.obstr);
      return e.len * (1 + 3.2 * risk);
    },
    least: (e, m) => e.len * (1 + 3.2 * m.cong) + m.hz * 40,
  };
  F.ROUTE_CRIT = { fastest: 'Fastest', safest: 'Safest', least: 'Least congested' };

  class Heap {
    constructor() { this.a = []; }
    push(k, v) { const a = this.a; a.push([k, v]); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
    pop() { const a = this.a; const top = a[0]; const last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { let l = 2 * i + 1, r = l + 1, m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top; }
    get size() { return this.a.length; }
  }

  F.findRoute = function (from, to, crit, algo) {
    algo = algo || 'astar';
    const eq = F.equipment(); const metrics = {}; const cost = {};
    let minRatio = Infinity;
    for (const e of F.EDGES) { const m = F.edgeMetrics(e, eq); metrics[e.id] = m; cost[e.id] = COST[crit](e, m); minRatio = Math.min(minRatio, cost[e.id] / Math.max(1, F.haversine(F.NODES[e.a], F.NODES[e.b]))); }
    const goal = F.NODES[to];
    const h = algo === 'astar' ? (id) => F.haversine(F.NODES[id], goal) * minRatio * 0.999 : () => 0;
    const g = { [from]: 0 }, prev = {}, closed = new Set(); const heap = new Heap(); heap.push(h(from), from); let expanded = 0;
    while (heap.size) {
      const [, u] = heap.pop(); if (closed.has(u)) continue; closed.add(u); expanded++;
      if (u === to) break;
      for (const { to: v, e } of adj[u]) { const ng = g[u] + cost[e.id]; if (g[v] === undefined || ng < g[v] - 1e-9) { g[v] = ng; prev[v] = { u, e }; heap.push(ng + h(v), v); } }
    }
    if (g[to] === undefined) return null;
    const nodes = [to], edges = []; let c = to;
    while (c !== from) { const p = prev[c]; edges.unshift(p.e); nodes.unshift(p.u); c = p.u; }
    return summarise(nodes, edges, metrics, eq, crit, algo, g[to], expanded);
  };

  function summarise(nodes, edges, metrics, eq, crit, algo, cost, expanded) {
    let dist = 0, time = 0, cong = 0, hz = 0, acc = 0, crossBad = 0, obstr = 0; const hazards = new Map();
    for (const e of edges) {
      const m = metrics[e.id]; dist += e.len; time += COST.fastest(e, m);
      cong += m.cong * e.len; hz += m.hz; acc += m.acc * e.len; crossBad += (1 - m.cross) * e.len; obstr += m.obstr; m.list.forEach((r) => hazards.set(r.id, r));
    }
    const L = Math.max(1, dist);
    const sigNodes = nodes.filter((id) => F.NODES[id].signal);
    const sigBad = sigNodes.filter((id) => eq.sigFault[id]).length;
    const linkN = nodes.filter((id) => F.NODES[id].link).length;
    const comps = {
      congestion: cong / L, hazards: Math.min(1, hz / (1 + dist / 1000 * 1.2)), accident: acc / L, crossing: crossBad / L,
      signals: nodes.length ? Math.min(1, (sigBad + linkN * 0.3) / Math.max(1, nodes.length - 1)) : 0, obstruction: Math.min(1, obstr / 2),
    };
    const W = { congestion: 0.25, hazards: 0.25, accident: 0.2, crossing: 0.1, signals: 0.1, obstruction: 0.1 };
    let pen = 0; for (const k in W) pen += W[k] * comps[k];
    return { crit, algo, nodes, edges, dist, time, cost, expanded, comps, safety: Math.round(100 * (1 - F.clamp(pen * 1.35, 0, 1))), hazards: Array.from(hazards.values()), cong: cong / L, signalsOk: sigNodes.length - sigBad, signalsTotal: sigNodes.length };
  }

  F.routeSet = function (from, to) {
    const r = { fastest: F.findRoute(from, to, 'fastest'), safest: F.findRoute(from, to, 'safest'), least: F.findRoute(from, to, 'least') };
    if (r.fastest && r.safest) { // the recommended safe route is the best safety score among the computed alternatives
      const cands = [r.safest, r.fastest, r.least].filter(Boolean);
      let best = cands[0]; for (const c of cands) if (c.safety > best.safety || (c.safety === best.safety && c.dist < best.dist && c !== best)) best = c;
      if (best !== r.safest) r.safest = Object.assign({}, best, { crit: 'safest' });
    }
    r.explain = explainRoutes(r);
    return r;
  };
  const same = (a, b) => a.nodes.join() === b.nodes.join();
  function explainRoutes(r) {
    const out = []; if (!r.fastest || !r.safest) return ['No route found between these points.'];
    const f = r.fastest, s = r.safest, l = r.least;
    if (same(f, s)) out.push('The safest route is also the fastest: no alternative offers a better safety score under current conditions.');
    else {
      const dt = Math.round((s.time - f.time) / 60 * 10) / 10, dd = ((s.dist - f.dist) / 1000).toFixed(1);
      out.push('Safest route scores ' + s.safety + ' against ' + f.safety + ' for the fastest. It is ' + (dt >= 0 ? dt + ' min slower' : Math.abs(dt) + ' min faster') + ' and ' + (dd >= 0 ? dd + ' km longer' : Math.abs(dd) + ' km shorter') + '.');
      const dh = f.hazards.length - s.hazards.length;
      if (dh > 0) out.push('It passes ' + dh + ' fewer reported hazard' + (dh > 1 ? 's' : '') + ' (' + s.hazards.length + ' against ' + f.hazards.length + ').');
      if (s.comps.accident < f.comps.accident - 0.03) out.push('Its illustrative accident-risk exposure is lower.');
      if (s.cong < f.cong - 0.03) out.push('Average congestion along it is ' + Math.round(s.cong * 100) + '% against ' + Math.round(f.cong * 100) + '%.');
      if (s.comps.crossing < f.comps.crossing - 0.03) out.push('More of its length has pedestrian crossing provision.');
    }
    if (l && !same(l, f) && !same(l, s)) out.push('The least congested route avoids the busiest junctions, at ' + Math.round(l.cong * 100) + '% average congestion.');
    return out;
  };
  F.routeCoords = (route) => route.nodes.map((id) => ({ lat: F.NODES[id].lat, lng: F.NODES[id].lng }));

  // ---------------- emergency green corridor ----------------
  const ASSUME = { ambMaxKmh: 60, ambBoost: 1.25, redShare: 107, adaptiveRed: 60, yield: 0.4, h: 1.3, clearBuffer: 3 };
  F.EMERGENCY_ASSUMPTIONS = ASSUME;
  F.emergencyPlan = function (fromId, hospital) {
    const to = hospital.node;
    const route = F.findRoute(fromId, to, 'fastest');
    if (!route) return null;
    const eq = F.equipment();
    const legs = []; let tB = 0, tC = 0, dist = 0; const xs = [];
    route.edges.forEach((e, i) => {
      const m = F.edgeMetrics(e, eq);
      const vB = Math.min(ASSUME.ambMaxKmh, e.vff * (1 - 0.45 * m.cong) * ASSUME.ambBoost) / 3.6;
      const vC = Math.min(ASSUME.ambMaxKmh, e.vff * ASSUME.ambBoost * (1 - 0.1 * m.cong)) / 3.6;
      const from = route.nodes[i], to2 = route.nodes[i + 1];
      const tBs = e.len / Math.max(2, vB), tCs = e.len / Math.max(2, vC);
      legs.push({ edge: e, from, to: to2, len: e.len, tB: tBs, tC: tCs, startB: tB, startC: tC });
      tB += tBs; tC += tCs; dist += e.len;
      const n = F.NODES[to2];
      const isInterior = i < route.edges.length - 1;
      if (n.signal && isInterior) {
        const nd = F.net.nodes[to2];
        const R = nd && nd.mode === 'fixed' ? ASSUME.redShare : ASSUME.adaptiveRed;
        const q = nd ? nd.qsum / 4 : 4;
        const dB = ASSUME.yield * 0.5 * R + 0.5 * q * ASSUME.h;
        xs.push({ node: to2, name: n.name, arriveB: tB, delayB: dB, arriveC: tC, delayC: 0, idx: i });
        tB += dB; // baseline: delayed at the junction; corridor: no delay
      }
    });
    return { route, legs, intersections: xs, baselineTotal: tB, corridorTotal: tC, saved: tB - tC, dist, hospital, from: fromId };
  };
  // position along the route at time t for a mode ('B' baseline or 'C' corridor)
  F.emergencyPos = function (plan, t, mode) {
    const legs = plan.legs; let clock = 0;
    for (let i = 0; i < legs.length; i++) {
      const lg = legs[i]; const dur = mode === 'B' ? lg.tB : lg.tC;
      if (t <= clock + dur) { const f = (t - clock) / dur; const A = F.NODES[lg.from], B = F.NODES[lg.to]; return { lat: A.lat + (B.lat - A.lat) * f, lng: A.lng + (B.lng - A.lng) * f, leg: i, waiting: false, done: false }; }
      clock += dur;
      if (mode === 'B') { const x = plan.intersections.find((q) => q.idx === i); if (x) { if (t <= clock + x.delayB) { const B = F.NODES[lg.to]; return { lat: B.lat, lng: B.lng, leg: i, waiting: true, done: false }; } clock += x.delayB; } }
    }
    const last = F.NODES[legs[legs.length - 1].to]; return { lat: last.lat, lng: last.lng, leg: legs.length - 1, waiting: false, done: true };
  };
})();
