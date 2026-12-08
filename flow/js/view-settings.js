/* Settings: theme, map, simulated clock, data management. Persisted in localStorage. */
(function () {
  const F = globalThis.FLOW;
  F.views.settings = {
    mount(el) {
      const s = F.settings;
      el.innerHTML = '<div class="page-h"><h1>Settings</h1></div><div class="grid g2" style="align-items:start">' +
        '<div class="card"><div class="card-h"><h2>Appearance</h2></div><div class="card-b col"><div><div class="small muted" style="margin-bottom:4px">Theme</div><div id="th"></div></div><label class="switch"><input type="checkbox" id="tiles"' + (s.tiles ? ' checked' : '') + '><span>Show street basemap tiles when online (schematic network always works offline)</span></label><label class="switch"><input type="checkbox" id="sbr"' + (s.sidebar ? ' checked' : '') + '><span>Keep the sidebar expanded</span></label></div></div>' +
        '<div class="card"><div class="card-h"><h2>Simulated time</h2></div><div class="card-b col"><label class="f"><span>Clock speed: <b class="num" id="csv">' + s.clockSpeed + '</b> simulated seconds per real second</span><input type="range" id="cs" min="5" max="120" step="5" value="' + s.clockSpeed + '"></label><label class="f"><span>Start the simulated day at</span><select id="st">' + [[420, '07:00'], [510, '08:30 (morning peak)'], [780, '13:00'], [1050, '17:30 (evening peak)'], [1380, '23:00']].map((o) => '<option value="' + o[0] + '"' + (s.startMinute === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select></label><button class="btn" id="rc">' + F.icon('reset', 'sm') + '<span>Restart the simulated day</span></button></div></div>' +
        '<div class="card"><div class="card-h"><h2>Demonstration data</h2></div><div class="card-b col"><div class="small muted">Complaints, emergency runs and settings are stored in this browser only. Traffic, incidents and complaint seeds are simulated demonstration data.</div><div class="row wrap"><button class="btn" id="rr">' + F.icon('reset', 'sm') + '<span>Reset complaints to demo set</span></button><button class="btn danger" id="ra">' + F.icon('trash', 'sm') + '<span>Reset everything</span></button></div></div></div>' +
        '<div class="card"><div class="card-h"><h2>About this prototype</h2></div><div class="card-b col small"><div>FLOW is a proof of concept. Map positions use Jabalpur geography; most junction positions are approximate and should be verified before any official use. No integration with police, municipal or emergency systems exists, and no real signals are controlled.</div><div class="muted">Algorithms: IDM car-following, actuated adaptive signals with anti-starvation, A* and Dijkstra routing, transparent congestion forecast. See README for details.</div></div></div></div>';
      const th = () => (F.$('#th').innerHTML = F.seg([['light', 'Light'], ['dark', 'Dark'], ['system', 'System default']], F.settings.theme, 'data-th')); th();
      F.$('#th').onclick = (e) => { const b = e.target.closest('[data-th]'); if (b) { F.setSetting('theme', b.dataset.th); F.applyTheme(); th(); } };
      F.$('#tiles').onchange = (e) => F.setSetting('tiles', e.target.checked); F.$('#sbr').onchange = (e) => { F.setSetting('sidebar', e.target.checked); F.$('#app').classList.toggle('collapsed', !e.target.checked); };
      F.$('#cs').oninput = (e) => { F.setSetting('clockSpeed', +e.target.value); F.$('#csv').textContent = e.target.value; };
      F.$('#st').onchange = (e) => F.setSetting('startMinute', +e.target.value);
      F.$('#rc').onclick = () => { F.resetNet(); F.toast('Simulated day restarted at ' + F.fmt.clock(F.net.clock) + '.'); };
      F.$('#rr').onclick = () => { F.resetReports(); F.toast('Complaints reset to the seeded demonstration set.'); };
      F.$('#ra').onclick = () => { if (!confirmed) { confirmed = true; F.$('#ra span').textContent = 'Click again to confirm'; setTimeout(() => { confirmed = false; const x = F.$('#ra span'); if (x) x.textContent = 'Reset everything'; }, 4000); return; } ['flow.reports', 'flow.settings', 'flow.emerg'].forEach(F.storage.del); location.reload(); };
      let confirmed = false;
    },
    unmount() {},
  };
})();
