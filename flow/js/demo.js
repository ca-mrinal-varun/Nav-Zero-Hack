/* Launch Live Demo: 10 guided stages (~12 s each, ~2 min), with pause, restart, previous and next. */
(function () {
  const F = globalThis.FLOW;
  const D = (F.demo = { idx: 0, el: 0, paused: false, open_: false, iv: null });
  const STEP = 12;
  const safe = (fn) => { try { fn(); } catch (e) { console.warn('demo step action failed', e); } };
  const STEPS = [
    { go: 'command', title: 'The problem: a city of 13 busy junctions', text: 'Jabalpur\'s congestion, faulty signals, road hazards and slow emergency movement are normally handled separately. FLOW puts them on one command centre. All data here is simulated.', act() { F.setSetting('weather', 'clear'); F.setSetting('event', 'none'); } },
    { go: 'command', title: 'Congestion builds at the morning peak', text: 'Layers show congestion, CCTV, hazards and schools. Watch the index rise at the busiest junctions as the simulated clock moves.', act() { F.net.clock = 495; } },
    { go: 'simulation', title: 'Same traffic, two signal strategies', text: 'Left: fixed timing. Right: adaptive control. Both receive an identical, seeded stream of vehicles, so the comparison is fair.', act() { safe(() => { F.pair.applyPreset('peak'); F.pair.running = true; F.pair.speed = 4; }); } },
    { go: 'simulation', title: 'Why the adaptive signal chose that phase', text: 'The decision panel shows each approach\'s queue and waiting time, the pressure score, the green time given, and any anti-starvation override.', act() { safe(() => { F.pair.speed = 4; }); } },
    { go: 'simulation', title: 'An ambulance arrives', text: 'An ambulance joins on the north approach. The adaptive controller pre-empts: it clears conflicting traffic safely (amber, all-red) and gives the ambulance green.', act() { safe(() => F.pair.spawnAmbulance(0)); } },
    { go: 'signals', title: 'Smart signal management', text: 'Each junction can run adaptive, fixed, manual or emergency mode. Malfunctioning signals and CCTV are flagged for maintenance.', act() { safe(() => F.setNodeMode('MM', 'auto')); } },
    { go: 'citizen', title: 'A citizen reports a hazard', text: 'Residents report potholes, stray cattle and more from the Citizen Portal. Each report gets an ID that can be tracked. Here a demo report is filed.', act() { safe(() => { const l = F.LOC.RJ; F.addReport({ type: 'pothole', severity: 'medium', desc: 'Deep pothole near the junction (guided demo report).', lat: l.lat + 0.0006, lng: l.lng + 0.0005, mine: true }); }); } },
    { go: 'school', title: 'Safer routes to school', text: 'A* search finds the fastest, safest and least-congested route. The safety score weighs accident history, hazards, crossings and congestion. New hazards trigger a recalculation.', act() {} },
    { go: 'emergency', title: 'Green corridor for emergency vehicles', text: 'The ambulance route is planned, conflicting traffic is cleared ahead of it, and signals return to normal afterwards. The time saved is simulated.', act() { safe(() => F.emergStart('VN', 'H1', 50)); } },
    { go: 'analytics', title: 'Impact summary', text: 'Waiting time, fuel and CO2 change are measured from the live simulation and shown with their assumptions. Export a CSV or print a summary.', act() { safe(() => F.emergReset(true)); } },
  ];
  D.steps = STEPS;
  function render() {
    const bar = F.$('#demo-bar'); if (!bar.classList.contains('open')) return; const s = STEPS[D.idx];
    bar.innerHTML = '<div class="prog"><i style="width:' + Math.min(100, ((D.idx + D.el / STEP) / STEPS.length) * 100) + '%"></i></div><div class="db-b"><div class="row"><b class="small">Stage ' + (D.idx + 1) + ' of ' + STEPS.length + '</b><span class="sp"></span>' + F.demoTag + '</div><div><div style="font-weight:600">' + F.esc(s.title) + '</div><div class="small muted" style="margin-top:2px">' + F.esc(s.text) + '</div></div><div class="demo-steps">' + STEPS.map((_, i) => '<button data-i="' + i + '" class="' + (i < D.idx ? 'done' : i === D.idx ? 'cur' : '') + '" aria-label="Go to stage ' + (i + 1) + '"></button>').join('') + '</div><div class="row"><button class="btn sm" data-a="prev">' + F.icon('chevron-l', 'sm') + '<span>Previous</span></button><button class="btn sm" data-a="pause">' + F.icon(D.paused ? 'play' : 'pause', 'sm') + '<span>' + (D.paused ? 'Resume' : 'Pause') + '</span></button><button class="btn sm" data-a="next"><span>Next</span>' + F.icon('chevron-r', 'sm') + '</button><button class="btn sm" data-a="restart">' + F.icon('reset', 'sm') + '<span>Restart</span></button><span class="sp"></span><button class="btn sm" data-a="exit">' + F.icon('x', 'sm') + '<span>Exit demo</span></button></div></div>';
  }
  function show(i) { D.idx = F.clamp(i, 0, STEPS.length - 1); D.el = 0; const s = STEPS[D.idx]; F.go(s.go); setTimeout(() => safe(s.act), 150); render(); }
  D.open = function () { F.assistant && F.assistant.toggle(false); D.open_ = true; D.paused = false; F.$('#demo-bar').classList.add('open'); document.body.classList.add('demo-on'); show(0); clearInterval(D.iv); D.iv = setInterval(() => { if (D.paused) return; D.el += 0.25; if (D.el >= STEP) { if (D.idx >= STEPS.length - 1) { D.paused = true; D.el = STEP; } else show(D.idx + 1); } if (Math.round(D.el * 4) % 4 === 0) render(); }, 250); };
  D.close = function () { clearInterval(D.iv); D.open_ = false; F.$('#demo-bar').classList.remove('open'); document.body.classList.remove('demo-on'); safe(() => F.emergReset(true)); };
  D.init = function () {
    const bar = F.$('#demo-bar');
    bar.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.i != null) return show(+b.dataset.i); const a = b.dataset.a; if (a === 'prev') show(D.idx - 1); else if (a === 'next') show(D.idx + 1); else if (a === 'pause') { D.paused = !D.paused; render(); } else if (a === 'restart') { D.paused = false; show(0); } else if (a === 'exit') D.close(); };
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && D.open_ && !F.$('#assistant').classList.contains('open') && !F.$('#modal-host').children.length) D.close(); });
  };
})();
