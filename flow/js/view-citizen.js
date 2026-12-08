/* Citizen Portal: report a hazard, track a complaint. Complaints are stored in this browser only. */
(function () {
  const F = globalThis.FLOW;

  function resizePhoto(file, cb) {
    const fr = new FileReader();
    fr.onload = () => { const img = new Image(); img.onload = () => { const s = Math.min(1, 360 / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); cb(c.toDataURL('image/jpeg', 0.6)); }; img.onerror = () => cb(''); img.src = fr.result; };
    fr.onerror = () => cb(''); fr.readAsDataURL(file);
  }
  const statusFlow = (r) => { const i = F.STATUSES.indexOf(r.status); return '<div class="status-flow" aria-hidden="true">' + F.STATUSES.map((s, k) => '<i class="' + (k <= i ? 'on' : '') + '"></i>').join('') + '</div><div class="row small" style="justify-content:space-between;margin-top:3px">' + F.STATUSES.map((s, k) => '<span style="' + (k === i ? 'font-weight:600' : 'color:var(--text2)') + '">' + s + '</span>').join('') + '</div>'; };
  F.complaintCard = function (r) {
    return '<div class="card"><div class="card-h"><h3 style="flex:1">' + F.esc(r.id) + '</h3>' + F.badge(r.status, r.status === 'Resolved' ? 'ok' : 'warn') + '</div><div class="card-b col">' + statusFlow(r) +
      '<dl class="kv"><dt>Category</dt><dd>' + F.esc(F.HAZ[r.type].label) + '</dd><dt>Severity</dt><dd>' + F.SEVERITY[r.severity].label + '</dd><dt>Reported</dt><dd>' + F.fmt.date(r.created) + '</dd><dt>Nearest junction</dt><dd>' + F.esc(F.nearestNode(r, (n) => n.signal).node.name) + '</dd></dl><div class="small">' + F.esc(r.desc) + '</div>' +
      '<div class="timeline">' + r.history.map((h) => '<div class="tl"><span class="dot ok"></span><span>' + F.esc(h.s) + '</span><span class="muted num small" style="margin-left:auto">' + F.fmt.date(h.t) + '</span></div>').join('') + '</div></div></div>';
  };

  F.views.citizen = {
    mount(el) {
      const self = this; self.tab = self.tab || 'report'; let pin = null, photo = '';
      el.innerHTML = '<div class="page-h"><h1>Citizen Portal</h1>' + F.demoTag + '</div><div class="tabs" role="tablist"><button role="tab" data-t="report">Report a hazard</button><button role="tab" data-t="track">Track a complaint</button></div><div id="tab"></div>';
      const tabs = F.$$('.tabs button');
      const setTab = (t) => { self.tab = t; tabs.forEach((b) => b.setAttribute('aria-selected', String(b.dataset.t === t))); t === 'report' ? report() : track(); };
      tabs.forEach((b) => (b.onclick = () => setTab(b.dataset.t)));

      function report() {
        if (self.map) { self.map.destroy(); self.map = null; }
        F.$('#tab').innerHTML =
          '<div class="notice" style="margin-bottom:12px">' + F.icon('info', 'sm') + '<span>Reports are stored in this browser and shown on the demonstration map and dashboard. They are not transmitted to any municipal authority.</span></div>' +
          '<div class="grid g2" style="align-items:start"><form class="card" id="rf" novalidate><div class="card-h"><h2>New report</h2></div><div class="card-b col" style="gap:12px">' +
          '<label class="f"><span>Hazard category</span><select id="r-type" required>' + F.HAZARD_TYPES.map((t) => '<option value="' + t.id + '">' + t.label + '</option>').join('') + '</select></label>' +
          '<div class="f"><span style="color:var(--text);font-size:12px;font-weight:500">Severity</span><div id="r-sev"></div></div>' +
          '<label class="f"><span>Description</span><textarea id="r-desc" placeholder="What is the problem and where exactly?" maxlength="300"></textarea><small id="r-desc-e" class="small" style="color:var(--crit-t)"></small></label>' +
          '<label class="f"><span>Nearest junction (optional shortcut)</span><select id="r-node"><option value="">Choose on the map instead</option>' + F.LOCATIONS.map((l) => '<option value="' + l.id + '">' + l.name + '</option>').join('') + '</select></label>' +
          '<label class="f"><span>Photo (optional)</span><input type="file" id="r-photo" accept="image/*"><img id="r-prev" class="photo-prev" alt="" style="display:none"></label>' +
          '<label class="f"><span>Contact details (optional)</span><input type="text" id="r-contact" placeholder="Phone or email" autocomplete="off"></label>' +
          '<div class="row"><button class="btn primary" type="submit" id="r-submit">' + F.icon('send', 'sm') + '<span>Submit report</span></button><span class="small muted" id="r-loc">No location selected</span></div></div></form>' +
          '<div class="card"><div class="card-h"><h2>Location</h2><span class="small muted">click the map to place the pin</span></div><div id="pm" style="height:440px"></div></div></div><div id="done" style="margin-top:12px"></div>';
        let sev = 'medium'; const drawSev = () => (F.$('#r-sev').innerHTML = F.seg(Object.entries(F.SEVERITY).map(([k, v]) => [k, v.label]), sev, 'data-sev')); drawSev();
        F.$('#r-sev').onclick = (e) => { const b = e.target.closest('[data-sev]'); if (b) { sev = b.dataset.sev; drawSev(); } };
        const setPin = (g) => { pin = { lat: g.lat, lng: g.lng }; F.$('#r-loc').textContent = 'Pin at ' + g.lat.toFixed(4) + ', ' + g.lng.toFixed(4); map.render(); };
        const map = new F.MapView(F.$('#pm'), { layers: [F.L.roads({ neutral: true, toggle: false }), F.L.nodes({ labels: true }), F.L.hazards(), F.L.pins(() => (pin ? [{ lat: pin.lat, lng: pin.lng, color: 'crit', t: '+' }] : []))], layerPanel: false, onClick: setPin, onMarker(type, id) { if (type === 'node') { const l = F.LOC[id]; setPin(l); F.$('#r-node').value = id; } } });
        self.map = map;
        F.$('#r-node').onchange = (e) => { if (e.target.value) { const l = F.LOC[e.target.value]; setPin({ lat: l.lat + 0.0003, lng: l.lng + 0.0003 }); map.center = { lat: l.lat, lng: l.lng }; map.render(); } };
        F.$('#r-photo').onchange = (e) => { const f = e.target.files[0]; if (!f) { photo = ''; F.$('#r-prev').style.display = 'none'; return; } resizePhoto(f, (d) => { photo = d; const p = F.$('#r-prev'); if (d) { p.src = d; p.alt = 'Selected photo preview'; p.style.display = 'block'; } else F.toast('That file could not be read as an image.', 'err'); }); };
        F.$('#rf').onsubmit = (e) => {
          e.preventDefault(); const desc = F.$('#r-desc').value.trim(); const err = F.$('#r-desc-e');
          if (desc.length < 8) { err.textContent = 'Please describe the hazard in at least 8 characters.'; F.$('#r-desc').focus(); return; } err.textContent = '';
          if (!pin) { F.toast('Choose a location: click the map or pick a junction.', 'err'); return; }
          const { rec, saved } = F.addReport({ type: F.$('#r-type').value, severity: sev, desc, lat: pin.lat, lng: pin.lng, contact: F.$('#r-contact').value.trim(), photo, mine: true });
          if (!saved) F.toast('Browser storage is full or blocked. The report is kept for this session only.', 'err');
          F.$('#done').innerHTML = '<div class="card"><div class="card-h"><h2>Report submitted</h2>' + F.badge('Reported', 'ok') + '</div><div class="card-b col"><div>Your complaint ID is <b class="mono" id="cid">' + F.esc(rec.id) + '</b>. It now appears on the hazard map and in dashboard statistics. Use the ID under "Track a complaint".</div><div class="row"><button class="btn" id="cp">' + F.icon('copy', 'sm') + '<span>Copy ID</span></button><button class="btn" id="tr">Track it</button><button class="btn" id="vm">View on hazard map</button></div></div></div>';
          F.$('#cp').onclick = () => { try { navigator.clipboard.writeText(rec.id).then(() => F.toast('Complaint ID copied.'), () => F.toast('Copy was blocked. Select the ID and copy it manually.', 'err')); } catch (x) { F.toast('Copy was blocked. Select the ID and copy it manually.', 'err'); } };
          F.$('#tr').onclick = () => { self.track = rec.id; setTab('track'); }; F.$('#vm').onclick = () => F.go('hazards');
          F.toast('Report ' + rec.id + ' submitted.'); F.$('#rf').reset(); photo = ''; F.$('#r-prev').style.display = 'none'; pin = null; F.$('#r-loc').textContent = 'No location selected'; drawSev(); map.render();
        };
      }
      function track() {
        if (self.map) { self.map.destroy(); self.map = null; }
        const mine = F.reports().filter((r) => r.mine);
        F.$('#tab').innerHTML = '<div class="grid g2" style="align-items:start"><div class="col"><form class="card" id="tf"><div class="card-h"><h2>Find a complaint</h2></div><div class="card-b row"><input type="text" id="tid" placeholder="e.g. FLW-2026-12345" value="' + F.esc(self.track || '') + '" aria-label="Complaint ID" autocomplete="off"><button class="btn primary" type="submit">' + F.icon('search', 'sm') + '<span>Track</span></button></div></form><div id="tres"></div></div>' +
          '<div class="card"><div class="card-h"><h2>Reports from this device</h2></div>' + (mine.length ? '<div class="list">' + mine.map((r) => '<div class="row" style="justify-content:space-between"><div><div class="mono small">' + F.esc(r.id) + '</div><div class="small muted">' + F.esc(F.HAZ[r.type].label) + '</div></div><div class="row">' + F.badge(r.status, r.status === 'Resolved' ? 'ok' : 'warn') + '<button class="btn sm" data-open="' + F.esc(r.id) + '">Open</button></div></div>').join('') + '</div>' : '<div class="empty">You have not submitted a report on this device yet.</div>') +
          '<div class="card-b small muted" style="border-top:1px solid var(--border)">Seeded demonstration complaints can also be tracked, for example <button class="chip" data-open="FLW-DEMO-1001">FLW-DEMO-1001</button></div></div></div>';
        const show = (id) => { const r = F.reports().find((q) => q.id.toLowerCase() === id.trim().toLowerCase()); F.$('#tres').innerHTML = r ? F.complaintCard(r) : '<div class="card"><div class="empty">No complaint found for that ID in this browser. Check the ID and try again.</div></div>'; };
        F.$('#tf').onsubmit = (e) => { e.preventDefault(); show(F.$('#tid').value); };
        F.$('#tab').addEventListener('click', (e) => { const b = e.target.closest('[data-open]'); if (b) { F.$('#tid').value = b.dataset.open; show(b.dataset.open); } });
        if (self.track) show(self.track);
      }
      setTab(self.tab);
      this.off = F.bus.on('reports', () => { if (self.tab === 'track') { const v = F.$('#tid') && F.$('#tid').value; track(); if (v) { F.$('#tid').value = v; F.$('#tf').requestSubmit(); } } });
    },
    unmount() { if (this.off) this.off(); if (this.map) { this.map.destroy(); this.map = null; } },
  };
})();
