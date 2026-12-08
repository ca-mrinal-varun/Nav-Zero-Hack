/* FLOW micro traffic simulation engine (headless, deterministic). Left-hand traffic, four-arm intersection,
   car-following by the Intelligent Driver Model (IDM), conventional fixed-time and adaptive actuated controllers. */
(function () {
  const F = globalThis.FLOW;
  const C = F.SignalCfg;
  const DT = 0.1;
  const DIRS = [{ x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }, { x: 1, y: 0 }]; // heading of traffic arriving from arm N,E,S,W
  const G = { boxHalf: 9, stopDist: 13, ext: 90, laneK: [6.05, 2.55], roadHalf: 8.8 };
  F.SIM_GEO = G; F.SIM_DIRS = DIRS;
  const STOP_S = G.ext - G.stopDist;

  const TYPES = {
    car: { len: 4.2, wid: 1.8, v0: 12, A: 1.8, idle: 0.9, km: 0.08, fuel: 'petrol' },
    moto: { len: 2.0, wid: 0.8, v0: 12.5, A: 2.6, idle: 0.35, km: 0.03, fuel: 'petrol' },
    bus: { len: 10.5, wid: 2.5, v0: 10, A: 1.0, idle: 3.2, km: 0.32, fuel: 'diesel' },
    truck: { len: 7.5, wid: 2.4, v0: 10, A: 0.9, idle: 2.8, km: 0.30, fuel: 'diesel' },
    ambulance: { len: 5.5, wid: 2.1, v0: 15, A: 2.5, idle: 1.2, km: 0.12, fuel: 'diesel' },
  };
  F.SIM_TYPES = TYPES;
  // documented assumptions (L/h idling, L/km moving, kg CO2 per litre)
  F.FUEL_ASSUMPTIONS = {
    co2PerLitre: { petrol: 2.31, diesel: 2.68 },
    note: 'Idle and per-km fuel rates are illustrative round figures per vehicle class (car 0.9 L/h idle, motorcycle 0.35, bus 3.2, truck 2.8). CO2 factors are the commonly used 2.31 kg/L (petrol) and 2.68 kg/L (diesel). Not measured data.',
  };

  // ---------- paths ----------
  function buildPath(arm, lane, mov) {
    const d = DIRS[arm], lv = { x: d.y, y: -d.x }, k = G.laneK[lane];
    const d2 = mov === 'T' ? d : mov === 'L' ? lv : { x: -lv.x, y: -lv.y };
    const lv2 = { x: d2.y, y: -d2.x };
    const P0 = { x: -G.boxHalf * d.x + k * lv.x, y: -G.boxHalf * d.y + k * lv.y };
    const P1 = { x: G.boxHalf * d2.x + k * lv2.x, y: G.boxHalf * d2.y + k * lv2.y };
    const pts = [];
    const step = 1;
    for (let a = -G.ext; a < -G.boxHalf; a += step) pts.push({ x: a * d.x + k * lv.x, y: a * d.y + k * lv.y });
    if (mov === 'T') {
      for (let a = -G.boxHalf; a <= G.boxHalf; a += step) pts.push({ x: a * d.x + k * lv.x, y: a * d.y + k * lv.y });
    } else {
      const dot = (P1.x - P0.x) * d.x + (P1.y - P0.y) * d.y;
      const Cc = { x: P0.x + d.x * dot, y: P0.y + d.y * dot };
      for (let i = 0; i <= 16; i++) {
        const t = i / 16, u = 1 - t;
        pts.push({ x: u * u * P0.x + 2 * u * t * Cc.x + t * t * P1.x, y: u * u * P0.y + 2 * u * t * Cc.y + t * t * P1.y });
      }
    }
    for (let a = G.boxHalf + step; a <= G.ext; a += step) pts.push({ x: a * d2.x + (mov === 'T' ? k : k) * lv2.x, y: a * d2.y + k * lv2.y });
    // resample uniformly at 1 m
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    const total = cum[cum.length - 1];
    const X = [], Y = [];
    let j = 0;
    for (let s = 0; s <= total; s += 1) {
      while (j < cum.length - 2 && cum[j + 1] < s) j++;
      const f = (s - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]);
      X.push(pts[j].x + (pts[j + 1].x - pts[j].x) * f); Y.push(pts[j].y + (pts[j + 1].y - pts[j].y) * f);
    }
    const boxEnter = G.ext - G.boxHalf;
    let boxEnd = boxEnter;
    for (let i = boxEnter; i < X.length; i++) { if (Math.max(Math.abs(X[i]), Math.abs(Y[i])) > G.boxHalf + 0.5) { boxEnd = i; break; } boxEnd = i; }
    return { X, Y, total: X.length - 1, boxEnter, boxEnd };
  }
  const PATHS = [];
  for (let a = 0; a < 4; a++) { PATHS[a] = []; for (let l = 0; l < 2; l++) { PATHS[a][l] = {}; ['L', 'T', 'R'].forEach((m) => (PATHS[a][l][m] = buildPath(a, l, m))); } }
  F.SIM_PATHS = PATHS;
  function pathAt(p, s) {
    s = F.clamp(s, 0, p.total - 0.001);
    const i = Math.floor(s), f = s - i;
    return { x: p.X[i] + (p.X[i + 1] - p.X[i]) * f, y: p.Y[i] + (p.Y[i + 1] - p.Y[i]) * f };
  }
  function headingAt(p, s) {
    s = F.clamp(s, 0.5, p.total - 1.5);
    const a = pathAt(p, s - 0.5), b = pathAt(p, s + 0.5);
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
  }

  // ---------- shared parameters ----------
  F.defaultSimParams = function () {
    return { density: [60, 40, 55, 30], rate: 1, ped: 30, mix: { car: 0.52, moto: 0.30, bus: 0.06, truck: 0.12 }, peak: false, school: false };
  };
  const MAX_RATE = 0.22; // veh/s per approach at density 100 and rate 1

  class Sim {
    constructor(kind, params, seed) { this.kind = kind; this.params = params; this.seed = seed || 4242; this.reset(); }
    reset() {
      this.t = 0; this.vehicles = []; this.pending = [[], [], [], []];
      this.rng = [0, 1, 2, 3].map((a) => F.mulberry32(this.seed + a * 1013));
      this.pedRng = [0, 1, 2, 3].map((a) => F.mulberry32(this.seed + 77 + a * 311));
      this.nextArr = [0, 1, 2, 3].map((a) => this.expo(a));
      this.nextPed = [0, 1, 2, 3].map((a) => this.pedExpo(a));
      this.pedWait = [[], [], [], []]; this.peds = [];
      this.nid = 1; this.sig = ['R', 'R', 'R', 'R']; this.pedWalk = false;
      this.obstruction = null; this.malfunction = false; this.grant = null; this.grantCheck = 0;
      this.crossTimes = [];
      this.stats = { arrived: 0, crossed: 0, exited: 0, sumStopCrossed: 0, fuelIdle: 0, fuelTotal: 0, co2: 0, maxQueue: 0, maxQueueArm: -1, queueNow: [0, 0, 0, 0], pedWaits: [], pedCrossed: 0, amb: { spawned: 0, crossed: 0, delays: [], exitTimes: [] }, maxWaitSeen: 0 };
      this.history = []; this.log = []; this.lastDecision = null; this.lastGreenEnd = [0, 0, 0, 0];
      this.ctrl = { kind: 'G', arm: 0, t: 0, dur: C.fixedGreen, next: 1, target: C.fixedGreen, lastDetect: 0, emergency: false, afterPed: false, toPed: false };
      this.setPhase('G', this.kind === 'fixed' ? 0 : 0, C.fixedGreen);
      if (this.kind === 'adaptive') { this.ctrl.target = F.recommendGreen(0, 0); }
    }
    expo(a) { const lam = this.lambda(a); return lam <= 0 ? this.t + 2 : this.t - Math.log(1 - this.rng[a]()) / lam; }
    lambda(a) { return (this.params.density[a] / 100) * MAX_RATE * this.params.rate; }
    pedLambda() { return (this.params.ped / 100) * (12 / 60); }
    pedExpo(a) { const l = this.pedLambda(); return l <= 0 ? this.t + 3 : this.t - Math.log(1 - this.pedRng[a]()) / l; }

    // ----- external events -----
    spawnAmbulance(arm) {
      this.pending[arm].unshift({ arrT: this.t, type: 'ambulance', mov: 'T', lr: 0.9, id: this.nid++, prio: true });
      this.stats.arrived++; this.stats.amb.spawned++;
    }
    setObstruction(arm, on) {
      this.vehicles = this.vehicles.filter((v) => !v.obstacle);
      this.obstruction = null;
      if (!on) return;
      const p = PATHS[arm][0].T; const sp = TYPES.truck;
      this.obstruction = { arm, lane: 0 };
      this.vehicles.push({ id: -1, obstacle: true, static: true, type: 'truck', spec: sp, arm, lane: 0, mov: 'T', path: PATHS[arm][0].T, s: 48, v: 0, arrT: this.t, stopT: 0, crossed: false, color: '#78716C', brake: true });
    }
    setMalfunction(on) { this.malfunction = !!on; this.grant = null; if (!on) { /* controller resumes */ } this.log.unshift({ t: this.t, kind: 'alert', text: on ? 'Signal malfunction: heads dark, intersection operating as all-way stop.' : 'Signal restored: normal control resumed.' }); }

    // ----- controller -----
    setPhase(kind, arm, dur) {
      const c = this.ctrl; c.kind = kind; c.arm = arm; c.t = 0; c.dur = dur;
      this.history.push({ kind, arm, start: this.t, label: kind === 'G' ? 'GREEN' : kind });
      if (this.history.length > 60) this.history.shift();
      if (kind === 'G') {
        c.lastDetect = this.t; c.emergency = false;
        if (this.kind === 'adaptive') {
          const q = this.queueOf(arm), ap = this.approachOf(arm);
          c.target = F.recommendGreen(q, ap);
          c.dur = c.target;
          this.pushDecision('Green ' + F.ARMS[arm] + ': ' + c.target + ' s recommended for ' + q + ' queued and ' + ap + ' approaching (min ' + C.minGreen + ' s, max ' + C.maxGreen + ' s).', 'green');
        }
      }
    }
    pushDecision(text, kind) { const d = { t: this.t, text, kind: kind || 'info' }; this.lastDecision = d; this.log.unshift(d); if (this.log.length > 40) this.log.pop(); }
    queueOf(arm) { let n = 0; for (const v of this.vehicles) if (v.arm === arm && !v.static && v.s < STOP_S + 0.5 && v.s > STOP_S - 130 && v.v < 2) n++; return n + this.pending[arm].length; }
    approachOf(arm) { let n = 0; for (const v of this.vehicles) if (v.arm === arm && !v.static && v.s < STOP_S && v.s > STOP_S - 80 && v.v >= 2) n++; return n; }
    detectorBusy(arm) { for (const v of this.vehicles) if (v.arm === arm && !v.static && v.s > STOP_S - 32 && v.s < STOP_S + 1) return true; return false; }
    emergencyArm() {
      let best = -1, bd = 1e9;
      for (const v of this.vehicles) if (v.type === 'ambulance' && !v.crossed && v.s > STOP_S - 140) { const d = STOP_S - v.s; if (d < bd) { bd = d; best = v.arm; } }
      for (let a = 0; a < 4; a++) if (this.pending[a].some((p) => p.type === 'ambulance')) { if (best < 0) best = a; }
      return best;
    }
    pedWaitInfo() { let n = 0, oldest = 0; for (let a = 0; a < 4; a++) { n += this.pedWait[a].length; for (const w of this.pedWait[a]) oldest = Math.max(oldest, this.t - w); } return { n, oldest }; }
    waitsFor() { return [0, 1, 2, 3].map((a) => (this.queueOf(a) + this.approachOf(a) > 0 ? this.t - this.lastGreenEnd[a] : 0)); }

    stepController(dt) {
      if (this.malfunction) { this.sig = ['F', 'F', 'F', 'F']; this.pedWalk = false; return; }
      const c = this.ctrl; c.t += dt;
      const adaptive = this.kind === 'adaptive';
      const pedOn = this.params.ped > 0;
      if (c.kind === 'G') {
        let end = false;
        if (!adaptive) { end = c.t >= C.fixedGreen; }
        else {
          if (this.detectorBusy(c.arm)) c.lastDetect = this.t;
          const q = this.queueOf(c.arm), ap = this.approachOf(c.arm);
          const waits = this.waitsFor(); const queues = [0, 1, 2, 3].map((a) => this.queueOf(a)); const apps = [0, 1, 2, 3].map((a) => this.approachOf(a));
          const em = this.emergencyArm();
          const others = [0, 1, 2, 3].filter((a) => a !== c.arm).some((a) => queues[a] + apps[a] > 0);
          const ped = this.pedWaitInfo();
          const pedDue = pedOn && ped.n > 0 && (ped.oldest > C.pedWaitLimit || (ped.n >= C.pedBatch && this.t - (this.lastPed || 0) >= C.pedMinGap));
          if (em >= 0 && em !== c.arm && c.t >= C.emergMinGreen) { end = true; c.emergNext = em; this.pushDecision('Emergency vehicle detected on ' + F.ARMS[em] + ' approach. Ending ' + F.ARMS[c.arm] + ' green safely (amber then all-red) to give priority.', 'emergency'); }
          else if (c.emergency && em !== c.arm && c.t >= 4 && !this.emergencyHold()) { end = true; this.pushDecision('Emergency vehicle has cleared. Restoring normal adaptive control.', 'restore'); }
          else if (c.emergency) { end = false; }
          else if (c.t >= C.maxGreen) { end = true; this.pushDecision(F.ARMS[c.arm] + ' reached the ' + C.maxGreen + ' s maximum green. Handing over to the next approach.', 'max'); }
          else if (c.t >= C.minGreen && (others || pedDue)) {
            const gap = this.t - c.lastDetect;
            const pi = F.pressure(q, ap, 0), best = F.pickNext({ current: c.arm, queues, approaching: apps, waits });
            const bestScore = best.next >= 0 ? best.scores[best.next].score : 0;
            if (gap >= C.gapOut) { end = true; this.pushDecision(F.ARMS[c.arm] + ' green ended after ' + Math.round(c.t) + ' s: no vehicle detected for ' + C.gapOut + ' s (gap-out), other approaches are waiting.', 'gapout'); }
            else if (c.t >= c.target && bestScore > pi.score * 1.1) { end = true; this.pushDecision(F.ARMS[c.arm] + ' green ended at ' + Math.round(c.t) + ' s (target ' + c.target + ' s). ' + best.reason, 'switch'); }
            else if (pedDue && c.t >= c.target) { end = true; this.pushDecision('Pedestrian demand (' + ped.n + ' waiting, oldest ' + Math.round(ped.oldest) + ' s) triggers a pedestrian phase after this green.', 'ped'); }
          }
          if (!end && c.t === c.t && c.t >= c.target && c.t < C.maxGreen && !c.extended && queues[c.arm] > 0 && others) { c.extended = true; this.pushDecision(F.ARMS[c.arm] + ' green extended beyond ' + c.target + ' s: ' + queues[c.arm] + ' vehicles still queued. Limit is ' + C.maxGreen + ' s.', 'extend'); }
        }
        if (end) { this.lastGreenEnd[c.arm] = this.t; c.extended = false; this.setPhase('A', c.arm, C.amber); }
      } else if (c.kind === 'A') {
        if (c.t >= C.amber) { const arm = c.arm; this.setPhase('AR', arm, C.allRed); }
      } else if (c.kind === 'AR') {
        if (c.t >= C.allRed) {
          const prev = c.arm; let next;
          if (!adaptive) {
            if (prev === 3 && pedOn) { this.setPhase('PED', -1, C.pedFixed); this.stepPedStart(); return; }
            next = (prev + 1) % 4; this.setPhase('G', next, C.fixedGreen);
          } else {
            const queues = [0, 1, 2, 3].map((a) => this.queueOf(a)), apps = [0, 1, 2, 3].map((a) => this.approachOf(a)), waits = this.waitsFor();
            const ped = this.pedWaitInfo();
            const pedDue = pedOn && ped.n > 0 && (ped.oldest > C.pedWaitLimit || (ped.n >= C.pedBatch && this.t - (this.lastPed || 0) >= C.pedMinGap)) && !c.afterPed;
            const em = this.emergencyArm();
            if (em >= 0) { c.afterPed = false; this.setPhase('G', em, C.maxGreen); c.emergency = true; c.target = C.emergMaxHold; this.pushDecision('Emergency priority: ' + F.ARMS[em] + ' receives green until the vehicle has crossed (hold limit ' + C.emergMaxHold + ' s).', 'emergency'); c.emergStart = this.t; return; }
            if (pedDue) {
              const maxLeg = Math.max(...this.pedWait.map((w) => w.length));
              const dur = F.clamp(C.pedMin + Math.ceil(maxLeg / 2), C.pedMin + 2, C.pedMax);
              this.setPhase('PED', -1, dur); this.lastPed = this.t; this.stepPedStart();
              this.pushDecision('Pedestrian phase for ' + dur + ' s: ' + ped.n + ' pedestrians waiting (oldest ' + Math.round(ped.oldest) + ' s). All vehicle signals red.', 'ped'); return;
            }
            c.afterPed = false;
            const pick = F.pickNext({ current: prev, queues, approaching: apps, waits });
            next = pick.next;
            this.setPhase('G', next, 0);
            this.pushDecision(pick.reason + ' Planned green ' + this.ctrl.target + ' s.', 'select');
          }
        }
      } else if (c.kind === 'PED') {
        let done = c.t >= c.dur;
        if (adaptive && !done && c.t >= 8 && this.emergencyArm() >= 0 && this.peds.length === 0) done = true;
        if (done) { c.afterPed = this.kind === 'adaptive'; const next = this.kind === 'fixed' ? 0 : -1; if (this.kind === 'fixed') { this.setPhase('G', 0, C.fixedGreen); } else { this.setPhase('AR', -1 + 1, 0); c.arm = 3; c.t = C.allRed; c.afterPed = true; } }
      }
      // signal outputs
      const s = ['R', 'R', 'R', 'R'];
      if (c.kind === 'G') s[c.arm] = 'G'; else if (c.kind === 'A') s[c.arm] = 'A';
      this.sig = s; this.pedWalk = c.kind === 'PED';
    }
    emergencyHold() {
      const c = this.ctrl;
      if (this.t - c.emergStart > C.emergMaxHold) return false;
      for (const v of this.vehicles) if (v.type === 'ambulance' && v.arm === c.arm && v.s < STOP_S + 10) return true;
      return this.pending[c.arm].some((p) => p.type === 'ambulance');
    }
    stepPedStart() { /* pedestrians are released inside stepPeds while c.kind === 'PED' */ }

    // ----- pedestrians -----
    stepPeds(dt) {
      for (let a = 0; a < 4; a++) {
        while (this.t >= this.nextPed[a]) { if (this.pedLambda() > 0) this.pedWait[a].push(this.nextPed[a]); this.nextPed[a] = this.pedExpo(a); }
      }
      const c = this.ctrl;
      if (this.pedWalk) {
        if (c.t <= c.dur - 15) {
          for (let a = 0; a < 4; a++) while (this.pedWait[a].length) { const w = this.pedWait[a].shift(); this.stats.pedWaits.push(this.t - w); this.peds.push({ leg: a, p: 0, dir: this.pedRng[a]() < 0.5 ? 1 : -1, sp: 0.062 + this.pedRng[a]() * 0.012, off: (this.pedRng[a]() - 0.5) * 2 }); }
        }
      } else if (this.malfunction) {
        for (let a = 0; a < 4; a++) {
          if (this.pedWait[a].length && !this.vehNearZebra(a) && this.t - this.pedWait[a][0] > 2) { const w = this.pedWait[a].shift(); this.stats.pedWaits.push(this.t - w); this.peds.push({ leg: a, p: 0, dir: 1, sp: 0.062, off: (this.pedRng[a]() - 0.5) * 2 }); }
        }
      }
      for (const p of this.peds) p.p += p.sp * dt;
      const before = this.peds.length; this.peds = this.peds.filter((p) => p.p < 1); this.stats.pedCrossed += before - this.peds.length;
    }
    vehNearZebra(a) {
      const u = DIRS[a], zx = -u.x * 10.5, zy = -u.y * 10.5;
      for (const v of this.vehicles) if (!v.static && v.x !== undefined && Math.hypot(v.x - zx, v.y - zy) < 12 && v.v > 0.3) return true;
      return false;
    }

    // ----- vehicles -----
    pickType(a) {
      const m = this.params.mix, r = this.rng[a]();
      let acc = 0; for (const k of ['car', 'moto', 'bus', 'truck']) { acc += m[k]; if (r <= acc) return k; } return 'car';
    }
    makePending(a) {
      const r = this.rng[a];
      const type = this.pickType(a), rm = r(), lr = r();
      const mov = rm < 0.6 ? 'T' : rm < 0.8 ? 'L' : 'R';
      this.pending[a].push({ arrT: this.nextArr[a], type, mov, lr, id: this.nid++ });
      this.stats.arrived++;
    }
    laneLoad(a, l) { let n = 0; for (const v of this.vehicles) if (v.arm === a && v.lane === l && v.s < STOP_S + 1 && !v.static) n++; return n; }
    trySpawn(a) {
      const q = this.pending[a]; if (!q.length) return;
      const p = q[0], sp = TYPES[p.type];
      let lanes = [0, 1];
      if (this.obstruction && this.obstruction.arm === a) lanes = [1];
      let lane;
      if (p.mov === 'L' && lanes.includes(0)) lane = 0; else if (p.mov === 'R' && lanes.includes(1)) lane = 1;
      else if (p.type === 'ambulance') lane = lanes.includes(1) ? 1 : lanes[0];
      else if (lanes.length === 1) lane = lanes[0];
      else { const l0 = this.laneLoad(a, 0), l1 = this.laneLoad(a, 1); lane = l0 < l1 ? 0 : l1 < l0 ? 1 : (p.lr < 0.5 ? 0 : 1); }
      for (const v of this.vehicles) if (v.arm === a && v.lane === lane && v.s < sp.len + 9 + (v.spec ? v.spec.len : 0) * 0.5) return; // no room
      q.shift();
      const colors = ['#CBD5E1', '#94A3B8', '#E2E8F0', '#475569', '#9F1239', '#1D4ED8', '#334155', '#A8A29E', '#FDE68A'];
      const color = p.type === 'bus' ? '#0F766E' : p.type === 'truck' ? '#B45309' : p.type === 'ambulance' ? '#F8FAFC' : p.type === 'moto' ? '#1F2937' : colors[Math.floor(p.lr * 997) % colors.length];
      const v0 = p.type === 'ambulance' ? 13 : Math.min(sp.v0, sp.v0 * (0.9 + (p.lr * 7 % 1) * 0.2));
      this.vehicles.push({ id: p.id, type: p.type, spec: sp, arm: a, lane, mov: p.mov, path: PATHS[a][lane][p.mov], s: sp.len + 0.5, v: v0 * 0.7, v0, arrT: p.arrT, stopT: this.t - p.arrT, crossed: false, color, brake: false, off: null });
    }

    stepVehicles(dt) {
      const vs = this.vehicles, N = vs.length;
      for (const v of vs) {
        const mid = v.s - v.spec.len / 2;
        const pos = pathAt(v.path, mid), h = headingAt(v.path, mid);
        v.x = pos.x; v.y = pos.y; v.hx = h.x; v.hy = h.y;
        if (v.off) { v.off.k = Math.max(0, v.off.k - dt / 1.4); v.x += v.off.x * v.off.k; v.y += v.off.y * v.off.k; if (v.off.k <= 0) v.off = null; }
      }
      // all-way stop grant (malfunction)
      if (this.malfunction) this.updateGrant();
      for (let i = 0; i < N; i++) {
        const v = vs[i]; if (v.static) continue;
        const sp = v.spec;
        let gap = 1e9, vl = 0, lead = null;
        for (let j = 0; j < N; j++) {
          if (i === j) continue; const o = vs[j];
          const rx = o.x - v.x, ry = o.y - v.y;
          const fwd = rx * v.hx + ry * v.hy; if (fwd <= 0 || fwd > 60) continue;
          const dot = o.static ? 1 : o.hx * v.hx + o.hy * v.hy; if (dot < 0.25) continue;
          const lat = Math.abs(rx * -v.hy + ry * v.hx);
          if (lat > sp.wid / 2 + o.spec.wid / 2 + 0.45) continue;
          const g = fwd - sp.len / 2 - o.spec.len / 2;
          if (g < gap) { gap = g; vl = o.v; lead = o; }
        }
        // lane change away from a stopped obstruction
        if (lead && lead.obstacle && gap < 30 && v.s < lead.s - 5 && !v.off && v.path.boxEnter > v.s) {
          const ol = 1 - v.lane;
          let free = true;
          for (const o of vs) if (o !== v && o.arm === v.arm && o.lane === ol && o.s > v.s - 10 - o.spec.len && o.s < v.s + sp.len + 12) { free = false; break; }
          if (free) { const np = PATHS[v.arm][ol][v.mov]; const a0 = pathAt(v.path, v.s - sp.len / 2), a1 = pathAt(np, v.s - sp.len / 2); v.off = { x: a0.x - a1.x, y: a0.y - a1.y, k: 1 }; v.lane = ol; v.path = np; }
        }
        // signal as virtual stationary leader
        if (!v.crossed && v.s < STOP_S + 0.2) {
          const dist = STOP_S - v.s; let stop = false;
          const s = this.sig[v.arm];
          if (s === 'R') stop = true;
          else if (s === 'A') stop = dist > (v.v * v.v) / (2 * 3.0);
          else if (s === 'F') stop = !this.mayEnter(v, dist);
          if (stop) { const g = dist + 1.2; if (g < gap) { gap = g; vl = 0; } }
        }
        let v0 = v.v0;
        if (v.mov !== 'T' && v.s > STOP_S - 8 && v.s < v.path.boxEnd + 6) v0 = Math.min(v0, v.mov === 'R' ? 6.2 : 5.2);
        const A = sp.A, B = 2.6, T = 1.2, s0 = 2.0;
        let a = A * (1 - Math.pow(v.v / v0, 4));
        if (gap < 1e8) {
          const sStar = s0 + Math.max(0, v.v * T + (v.v * (v.v - vl)) / (2 * Math.sqrt(A * B)));
          a = A * (1 - Math.pow(v.v / v0, 4) - Math.pow(sStar / Math.max(0.1, gap), 2));
        }
        a = F.clamp(a, -9, A);
        v.brake = a < -0.6 || (v.v < 0.3 && gap < 5);
        const nv = Math.max(0, v.v + a * dt);
        const ds = (v.v + nv) * 0.5 * dt;
        v.v = nv;
        const prevS = v.s; v.s += ds;
        if (!v.crossed && prevS < STOP_S && v.s >= STOP_S) {
          v.crossed = true; this.stats.crossed++; this.stats.sumStopCrossed += v.stopT; this.crossTimes.push(this.t);
          if (v.type === 'ambulance') { this.stats.amb.crossed++; this.stats.amb.delays.push(v.stopT); }
          if (this.malfunction && this.grant && this.grant.arm === v.arm) this.grant.left--;
        }
        if (v.v < 0.5) v.stopT += dt;
        // fuel
        const sp2 = v.spec; const idle = v.v < 0.5;
        const fuel = idle ? (sp2.idle * dt) / 3600 : (sp2.km * v.v * dt) / 1000;
        this.stats.fuelTotal += fuel; if (idle) this.stats.fuelIdle += fuel;
        this.stats.co2 += fuel * F.FUEL_ASSUMPTIONS.co2PerLitre[sp2.fuel];
        if (v.s >= v.path.total - 1) { v.done = true; this.stats.exited++; if (v.type === 'ambulance') this.stats.amb.exitTimes.push(this.t - v.arrT); }
      }
      this.vehicles = this.vehicles.filter((v) => !v.done);
      // pending vehicles idle (off-screen backlog)
      for (let a = 0; a < 4; a++) for (const p of this.pending[a]) { const sp = TYPES[p.type]; const f = (sp.idle * dt) / 3600; this.stats.fuelTotal += f; this.stats.fuelIdle += f; this.stats.co2 += f * F.FUEL_ASSUMPTIONS.co2PerLitre[sp.fuel]; }
    }
    mayEnter(v, dist) {
      // all-way stop: must be nearly stopped at the line and holding the grant
      if (!this.grant || this.grant.arm !== v.arm || this.grant.left <= 0) return false;
      return true;
    }
    updateGrant() {
      if (this.grant && this.grant.left > 0 && this.t - this.grant.t < 8) return;
      // box occupied?
      for (const v of this.vehicles) if (!v.static && v.s > STOP_S + 0.5 && v.s < v.path.boxEnd + 2 && v.v > 0.1) { return; }
      let best = -1, bt = 1e9;
      for (let a = 0; a < 4; a++) {
        let head = null; for (const v of this.vehicles) if (v.arm === a && !v.static && !v.crossed && (head === null || v.s > head.s)) head = v;
        if (head && STOP_S - head.s < 3.5 && head.v < 0.6) { if (head.stopT < bt || best < 0) { bt = head.stopT; best = a; } if (head.type === 'ambulance') { best = a; bt = -1; } }
      }
      if (best >= 0 && (!this.grant || this.grant.arm !== best || this.grant.left <= 0)) this.grant = { arm: best, left: 2, t: this.t };
      else if (best >= 0) this.grant = { arm: best, left: 2, t: this.t };
    }

    step(dt) {
      dt = dt || DT;
      for (let a = 0; a < 4; a++) while (this.t >= this.nextArr[a]) { if (this.lambda(a) > 0) this.makePending(a); this.nextArr[a] = this.expo(a); }
      for (let a = 0; a < 4; a++) this.trySpawn(a);
      this.stepController(dt);
      this.stepPeds(dt);
      this.stepVehicles(dt);
      this.t += dt;
      // queue stats
      const qn = [0, 1, 2, 3].map((a) => this.queueOf(a));
      this.stats.queueNow = qn;
      for (let a = 0; a < 4; a++) if (qn[a] > this.stats.maxQueue) { this.stats.maxQueue = qn[a]; this.stats.maxQueueArm = a; }
      while (this.crossTimes.length && this.crossTimes[0] < this.t - 120) this.crossTimes.shift();
    }

    // ----- metrics derived from the actual state -----
    metrics() {
      const st = this.stats;
      let waitSum = st.sumStopCrossed, n = st.crossed;
      for (const v of this.vehicles) if (!v.crossed && !v.static) { waitSum += v.stopT; n++; }
      for (let a = 0; a < 4; a++) for (const p of this.pending[a]) { waitSum += this.t - p.arrT; n++; }
      const win = Math.min(120, Math.max(1, this.t));
      return {
        t: this.t, avgWait: n ? waitSum / n : 0, maxQueue: st.maxQueue, maxQueueM: st.maxQueue * 7, queueNow: st.queueNow.slice(),
        crossed: st.crossed, throughput: (this.crossTimes.length / win) * 3600, fuelIdle: st.fuelIdle, fuelTotal: st.fuelTotal, co2: st.co2,
        pedAvg: F.mean(st.pedWaits), pedCrossed: st.pedCrossed, ambDelay: F.mean(st.amb.delays), ambSpawned: st.amb.spawned, ambCrossed: st.amb.crossed, arrived: st.arrived,
      };
    }
  }
  F.Sim = Sim;

  // ---------- paired simulation (identical demand, identical events) ----------
  class SimPair {
    constructor(seed) { this.params = F.defaultSimParams(); this.seed = seed || 4242; this.conv = new Sim('fixed', this.params, this.seed); this.adapt = new Sim('adaptive', this.params, this.seed); this.speed = 1; this.running = true; }
    reset() { this.conv.reset(); this.adapt.reset(); }
    step(n) { for (let i = 0; i < (n || 1); i++) { this.conv.step(DT); this.adapt.step(DT); } }
    prewarm(sec) { this.step(Math.round(sec / DT)); }
    each(fn) { fn(this.conv); fn(this.adapt); }
    spawnAmbulance(arm) { this.each((s) => s.spawnAmbulance(arm)); }
    setObstruction(arm, on) { this.each((s) => s.setObstruction(arm, on)); this.obstructed = on ? arm : null; }
    setMalfunction(on) { this.each((s) => s.setMalfunction(on)); this.malfunctioning = !!on; }
    applyPreset(name) {
      const p = this.params;
      const set = (d, rate, ped, mix) => { p.density = d.slice(); p.rate = rate; p.ped = ped; p.mix = mix; };
      p.peak = name === 'peak'; p.school = name === 'school';
      if (name === 'peak') set([78, 52, 72, 38], 1, 35, { car: 0.50, moto: 0.30, bus: 0.07, truck: 0.13 });
      else if (name === 'school') set([40, 70, 45, 68], 1, 85, { car: 0.30, moto: 0.36, bus: 0.28, truck: 0.06 });
      else set([60, 40, 55, 30], 1, 30, { car: 0.52, moto: 0.30, bus: 0.06, truck: 0.12 });
      this.preset = name;
    }
  }
  F.SimPair = SimPair;

  F.comparePair = function (pair) {
    const c = pair.conv.metrics(), a = pair.adapt.metrics();
    const ready = pair.conv.t >= 60 && c.crossed >= 20 && a.crossed >= 20;
    const imp = (cv, av, lowerBetter) => (cv === 0 ? 0 : ((lowerBetter ? cv - av : av - cv) / cv) * 100);
    return {
      c, a, ready,
      pct: { avgWait: imp(c.avgWait, a.avgWait, true), maxQueue: imp(c.maxQueue, a.maxQueue, true), throughput: imp(c.throughput, a.throughput, false), fuelIdle: imp(c.fuelIdle, a.fuelIdle, true), co2: imp(c.co2, a.co2, true), crossed: imp(c.crossed, a.crossed, false) },
    };
  };
  F.SIM_STOP_S = STOP_S; F.SIM_DT = DT;
})();
