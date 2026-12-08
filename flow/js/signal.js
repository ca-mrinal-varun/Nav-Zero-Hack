/* Shared, pure signal-decision logic. Used by the micro simulation (sim.js) and the multi-intersection network model (network.js). */
(function () {
  const F = globalThis.FLOW;
  F.ARMS = ['North', 'East', 'South', 'West'];
  F.SignalCfg = {
    minGreen: 8, maxGreen: 45, amber: 3, allRed: 2, fixedGreen: 25,
    startup: 4, perVeh: 1.3,      // seconds of green per queued vehicle on a two-lane approach (assumption, tuned in simulation)
    starve: 75,                    // seconds an approach with demand may wait before it is force-served
    waitWeight: 0.35, approachWeight: 0.5,
    pedFixed: 20, pedMin: 14, pedMax: 24, pedWaitLimit: 120, pedBatch: 30, pedMinGap: 90,
    gapOut: 2.5, emergMinGreen: 5, emergMaxHold: 40,
  };

  F.recommendGreen = function (queue, approaching, cfg) {
    cfg = cfg || F.SignalCfg;
    const need = cfg.startup + (queue + (approaching || 0) * 0.5) * cfg.perVeh;
    return F.clamp(Math.round(need), cfg.minGreen, cfg.maxGreen);
  };

  F.pressure = function (q, app, wait, cfg) {
    cfg = cfg || F.SignalCfg;
    const demand = q + app * cfg.approachWeight;
    if (demand <= 0) return { score: 0, demand, starving: false };
    const starving = wait > cfg.starve;
    return { score: demand + wait * cfg.waitWeight + (starving ? 100 + wait : 0), demand, starving };
  };

  /** info: {current, queues[4], approaching[4], waits[4]} -> {next, scores[], reason} */
  F.pickNext = function (info, cfg) {
    cfg = cfg || F.SignalCfg;
    const sc = [0, 1, 2, 3].map((i) => F.pressure(info.queues[i], info.approaching[i], info.waits[i], cfg));
    let best = -1, bestScore = 0;
    for (let i = 0; i < 4; i++) {
      if (i === info.current) continue;
      if (sc[i].score > bestScore) { bestScore = sc[i].score; best = i; }
    }
    let reason;
    if (best < 0) {
      best = info.current >= 0 && sc[info.current].score > 0 ? info.current : (info.current + 1 + 4) % 4;
      reason = 'No competing demand. ' + F.ARMS[best] + ' keeps or receives the next green.';
    } else {
      const a = F.ARMS[best];
      if (sc[best].starving) {
        reason = a + ' approach has waited ' + Math.round(info.waits[best]) + ' s, above the ' + cfg.starve + ' s anti-starvation limit, so it is served next.';
      } else {
        let other = -1, oq = -1;
        for (let i = 0; i < 4; i++) if (i !== best && info.queues[i] > oq) { oq = info.queues[i]; other = i; }
        reason = a + ' traffic has ' + info.queues[best] + ' queued vehicle' + (info.queues[best] === 1 ? '' : 's') + ' (waiting ' + Math.round(info.waits[best]) + ' s)' +
          (other >= 0 ? ' compared with ' + oq + ' on the ' + F.ARMS[other] + ' approach' : '') + '. ' + a + ' is served next.';
      }
    }
    return { next: best, scores: sc, reason };
  };
})();
