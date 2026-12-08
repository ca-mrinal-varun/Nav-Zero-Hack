/* FLOW application shell: navigation, routing, theme toggle, global clock tick. */
(function () {
  const F = globalThis.FLOW;
  F.views = {};
  F.pair = new F.SimPair(4242);
  F.pair.prewarm(70); // silent warm start so comparison data exists on first load

  const NAV = [
    ['command', 'Command Centre', 'layout-dashboard'], ['simulation', 'Traffic Simulation', 'activity'], ['signals', 'Smart Signal Management', 'signal'],
    ['hazards', 'Road Hazard Reporting', 'alert'], ['school', 'Safe School Routes', 'school'], ['hotspots', 'Accident Hotspots', 'flame'],
    ['emergency', 'Emergency Corridor', 'ambulance'], ['analytics', 'Analytics and Reports', 'chart'], ['citizen', 'Citizen Portal', 'users'], ['settings', 'Settings', 'settings'],
  ];
  F.NAV = NAV;
  let cur = null, curId = null;

  F.go = function (id) { if (location.hash !== '#' + id) location.hash = '#' + id; else route(); };
  function route() {
    let id = (location.hash || '').replace('#', ''); if (!F.views[id]) id = 'command';
    if (cur && cur.unmount) { try { cur.unmount(); } catch (e) { console.error(e); } }
    const v = F.$('#view'); v.innerHTML = ''; v.classList.toggle('flush', false);
    F.tipHide && F.tipHide(); F.closeModal();
    curId = id; cur = F.views[id];
    F.$$('.nav a').forEach((a) => (a.getAttribute('data-id') === id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    F.$('#page-title').textContent = NAV.find((n) => n[0] === id)[1];
    F.$('#app').classList.remove('navopen');
    try { cur.mount(v); } catch (e) { console.error(e); v.innerHTML = '<div class="card"><div class="card-b"><h2>This view could not load</h2><p class="muted" style="margin-top:6px">' + F.esc(e.message) + '</p><button class="btn" id="retry" style="margin-top:10px">Reload view</button></div></div>'; const r = F.$('#retry'); if (r) r.onclick = route; }
    document.title = NAV.find((n) => n[0] === id)[1] + ' · FLOW Smart Mobility Jabalpur';
  }
  F.currentView = () => curId;

  function buildShell() {
    F.$('#app').innerHTML =
      '<aside id="sidebar" aria-label="Primary"><div class="brand"><div class="logo">F</div><div><b>FLOW</b><small>Smart Mobility Jabalpur</small></div></div>' +
      '<nav class="nav" aria-label="Main navigation">' + NAV.map((n) => '<a data-id="' + n[0] + '" href="#' + n[0] + '" title="' + F.esc(n[1]) + '">' + F.icon(n[2]) + '<span>' + F.esc(n[1]) + '</span>' + (n[0] === 'hazards' ? '<em class="count" id="haz-count" style="font-style:normal"></em>' : '') + '</a>').join('') + '</nav>' +
      '<div class="sb-foot"><button id="collapse" aria-label="Collapse sidebar">' + F.icon('panel') + '<span>Collapse</span></button></div></aside>' +
      '<div id="main"><header id="topbar"><button class="btn icon menu-btn" id="menu" aria-label="Open navigation">' + F.icon('menu') + '</button><span class="title" id="page-title"></span><span class="spacer"></span>' +
      '<div class="clock hide-m" title="Simulated time of day for the demonstration model">' + F.icon('clock', 'sm') + '<span id="clk">--:--</span><span class="muted">simulated</span></div>' +
      '<button class="btn primary" id="demo-btn">' + F.icon('rocket', 'sm') + '<span>Launch Live Demo</span></button>' +
      '<button class="btn" id="ai-btn" aria-label="Open FLOW assistant">' + F.icon('bot', 'sm') + '<span class="hide-m">Assistant</span></button>' +
      '<button class="btn icon" id="theme-btn" aria-label="Theme" aria-haspopup="menu" aria-expanded="false"></button></header>' +
      '<main id="view" tabindex="-1"></main></div>';
    F.$('#app').classList.toggle('collapsed', !F.settings.sidebar);
    F.$('#collapse').onclick = () => { F.setSetting('sidebar', !F.settings.sidebar); F.$('#app').classList.toggle('collapsed', !F.settings.sidebar); setTimeout(() => window.dispatchEvent(new Event('resize')), 200); };
    F.$('#menu').onclick = () => F.$('#app').classList.toggle('navopen');
    F.$('#demo-btn').onclick = () => F.demo.open();
    F.$('#ai-btn').onclick = () => F.assistant.toggle();
    F.$('#theme-btn').onclick = themeMenu;
    F.$('.nav').addEventListener('click', (e) => { const a = e.target.closest('a'); if (a) { e.preventDefault(); F.go(a.dataset.id); } });
    updateThemeBtn();
  }
  function updateThemeBtn() { const b = F.$('#theme-btn'); if (b) b.innerHTML = F.icon(F.resolvedTheme() === 'dark' ? 'moon' : 'sun'); }
  function themeMenu() {
    const old = F.$('.theme-menu'); if (old) { old.remove(); return; }
    const m = document.createElement('div'); m.className = 'theme-menu'; m.setAttribute('role', 'menu');
    m.innerHTML = [['light', 'Light', 'sun'], ['dark', 'Dark', 'moon'], ['system', 'System default', 'monitor']].map((t) => '<button role="menuitemradio" aria-checked="' + (F.settings.theme === t[0]) + '" data-t="' + t[0] + '">' + F.icon(t[2], 'sm') + t[1] + '</button>').join('');
    document.body.appendChild(m);
    const close = (e) => { if (!m.contains(e.target) && e.target.id !== 'theme-btn') { m.remove(); document.removeEventListener('mousedown', close); } };
    m.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; F.setSetting('theme', b.dataset.t); F.applyTheme(); m.remove(); document.removeEventListener('mousedown', close); });
    setTimeout(() => document.addEventListener('mousedown', close), 0);
  }
  F.bus.on('theme', updateThemeBtn);

  F.init = function () {
    F.applyTheme();
    buildShell();
    window.addEventListener('hashchange', route);
    route();
    let last = performance.now(), acc = 0;
    setInterval(() => {
      const now = performance.now(), dt = Math.min(2, (now - last) / 1000); last = now; acc += dt;
      F.netTick(dt);
      const clk = F.$('#clk'); if (clk) clk.textContent = F.fmt.clock(F.net.clock);
      const hc = F.$('#haz-count'); if (hc) { const n = F.activeHazards().length; hc.textContent = n; hc.style.display = n ? '' : 'none'; }
      if (acc >= 1) { acc = 0; F.bus.emit('net'); }
    }, 250);
    F.bus.on('reports', () => { const hc = F.$('#haz-count'); if (hc) { const n = F.activeHazards().length; hc.textContent = n; hc.style.display = n ? '' : 'none'; } });
    F.assistant && F.assistant.init();
    F.demo && F.demo.init();
  };
  document.addEventListener('DOMContentLoaded', () => { try { F.init(); } catch (e) { console.error(e); document.body.insertAdjacentHTML('afterbegin', '<div style="padding:16px">FLOW failed to start: ' + F.esc(e.message) + '</div>'); } });
})();
