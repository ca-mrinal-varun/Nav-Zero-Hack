/* FLOW map engine: dependency-free SVG map using the real Web Mercator projection, optional OSM-derived tiles (CARTO), schematic road network always available as fallback. */
(function () {
  const F = globalThis.FLOW;
  const ws = (z) => 256 * Math.pow(2, z);
  const mx = (lng, z) => ((lng + 180) / 360) * ws(z);
  const my = (lat, z) => { const r = (lat * Math.PI) / 180; return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * ws(z); };
  const ilng = (x, z) => (x / ws(z)) * 360 - 180;
  const ilat = (y, z) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / ws(z)))) * 180) / Math.PI;
  F.tilesFailed = 0;
  F.tileFail = function () { F.tilesFailed++; };

  class MapView {
    constructor(el, o) {
      this.el = el; this.o = o || {}; this.layers = (o.layers || []).map((l) => Object.assign({ visible: true }, l));
      this.center = o.center || F.MAP_CENTER; this.zoom = o.zoom || 13.2; this.W = 600; this.H = 400; this.pop = null;
      el.classList.add('mapbox');
      el.innerHTML = '<svg class="map" role="application" aria-label="' + F.esc(o.label || 'Map of Jabalpur') + '" tabindex="0"><g class="grid"></g><g class="tiles"></g><g class="lyr"></g></svg><div class="map-hud tr"></div><div class="map-hud tl"></div><div class="map-hud bl"></div><div class="map-hud br"></div>';
      this.svg = el.querySelector('svg'); this.gGrid = el.querySelector('.grid'); this.gTiles = el.querySelector('.tiles'); this.gLyr = el.querySelector('.lyr');
      this.hud = (k) => el.querySelector('.map-hud.' + k);
      const zb = document.createElement('div'); zb.className = 'zoom-btns';
      zb.innerHTML = '<button type="button" aria-label="Zoom in" data-z="1">' + F.icon('plus') + '</button><button type="button" aria-label="Zoom out" data-z="-1">' + F.icon('minus') + '</button><button type="button" aria-label="Fit all" data-z="0">' + F.icon('target') + '</button>';
      this.hud('tr').appendChild(zb);
      zb.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const z = +b.dataset.z; if (z === 0) this.fit(); else this.zoomAt(this.W / 2, this.H / 2, this.zoom + z * 0.6); });
      if (o.layerPanel !== false && this.layers.some((l) => l.toggle !== false)) this.buildPanel();
      if (o.legend) { const d = document.createElement('div'); d.className = 'hud-card legend'; d.innerHTML = o.legend; this.hud('bl').appendChild(d); }
      this.noteEl = document.createElement('div'); this.noteEl.className = 'map-note'; this.hud('br').appendChild(this.noteEl);
      this.bind();
      this.ro = new ResizeObserver(() => { this.resize(); }); this.ro.observe(el);
      this.unTheme = F.bus.on('theme', () => this.render());
      this.resize();
      if (!o.center) this.fit(o.fitPoints);
    }
    destroy() { this.ro.disconnect(); this.unTheme(); }
    buildPanel() {
      const d = document.createElement('div'); d.className = 'hud-card layers';
      d.innerHTML = '<div class="small muted" style="margin-bottom:3px;font-weight:600">Layers</div>' + this.layers.filter((l) => l.toggle !== false).map((l) => '<label><input type="checkbox" data-l="' + l.id + '"' + (l.visible ? ' checked' : '') + '>' + F.esc(l.label) + '</label>').join('');
      d.addEventListener('change', (e) => { const l = this.layers.find((x) => x.id === e.target.dataset.l); if (l) { l.visible = e.target.checked; this.render(); if (this.o.onLayers) this.o.onLayers(this.layers); } });
      this.hud('tl').appendChild(d); this.panel = d;
    }
    layer(id) { return this.layers.find((l) => l.id === id); }
    setVisible(id, v) { const l = this.layer(id); if (l) { l.visible = v; const cb = this.panel && this.panel.querySelector('[data-l="' + id + '"]'); if (cb) cb.checked = v; this.render(); } }
    resize() { const r = this.el.getBoundingClientRect(); if (!r.width) return; this.W = r.width; this.H = r.height; this.svg.setAttribute('viewBox', '0 0 ' + this.W + ' ' + this.H); this.render(); }
    p(lat, lng) { const cx = mx(this.center.lng, this.zoom), cy = my(this.center.lat, this.zoom); return { x: mx(lng, this.zoom) - cx + this.W / 2, y: my(lat, this.zoom) - cy + this.H / 2 }; }
    geo(x, y) { const cx = mx(this.center.lng, this.zoom), cy = my(this.center.lat, this.zoom); return { lat: ilat(cy + y - this.H / 2, this.zoom), lng: ilng(cx + x - this.W / 2, this.zoom) }; }
    fit(pts) {
      pts = pts || Object.values(F.LOC);
      const la = pts.map((p) => p.lat), ln = pts.map((p) => p.lng);
      const b = { n: Math.max(...la), s: Math.min(...la), e: Math.max(...ln), w: Math.min(...ln) };
      this.center = { lat: (b.n + b.s) / 2, lng: (b.e + b.w) / 2 };
      const z = 14; const dx = mx(b.e, z) - mx(b.w, z), dy = my(b.s, z) - my(b.n, z);
      this.zoom = F.clamp(z + Math.log2(Math.min((this.W - 90) / Math.max(dx, 1), (this.H - 90) / Math.max(dy, 1))), 11.5, 16.5);
      this.render();
    }
    zoomAt(x, y, z) { z = F.clamp(z, 11.5, 17); const g = this.geo(x, y); this.zoom = z; const g2 = this.geo(x, y); this.center = { lat: this.center.lat + (g.lat - g2.lat), lng: this.center.lng + (g.lng - g2.lng) }; this.render(); }
    bind() {
      let drag = null;
      this.svg.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, cx: mx(this.center.lng, this.zoom), cy: my(this.center.lat, this.zoom), moved: false }; this.svg.setPointerCapture(e.pointerId); });
      this.svg.addEventListener('pointermove', (e) => {
        if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (!drag.moved && Math.hypot(dx, dy) > 4) { drag.moved = true; this.closePopup(); }
        if (drag.moved) { this.center = { lat: ilat(drag.cy - dy, this.zoom), lng: ilng(drag.cx - dx, this.zoom) }; this.sched(); }
      });
      const up = (e) => {
        if (!drag) return; const was = drag; drag = null;
        if (!was.moved) {
          const t = e.target.closest('[data-mk]'); const r = this.svg.getBoundingClientRect(); const x = e.clientX - r.left, y = e.clientY - r.top;
          if (t) { const [type, id] = t.dataset.mk.split(':'); if (this.o.onMarker) this.o.onMarker(type, id, x, y, t.dataset); }
          else { this.closePopup(); if (this.o.onClick) this.o.onClick(this.geo(x, y), x, y); }
        }
      };
      this.svg.addEventListener('pointerup', up); this.svg.addEventListener('pointercancel', () => { drag = null; });
      this.svg.addEventListener('wheel', (e) => { e.preventDefault(); const r = this.svg.getBoundingClientRect(); this.zoomAt(e.clientX - r.left, e.clientY - r.top, this.zoom - Math.sign(e.deltaY) * 0.35); }, { passive: false });
      this.svg.addEventListener('keydown', (e) => { const k = e.key; if (k === '+' || k === '=') this.zoomAt(this.W / 2, this.H / 2, this.zoom + 0.5); else if (k === '-') this.zoomAt(this.W / 2, this.H / 2, this.zoom - 0.5); });
    }
    sched() { if (this._raf) return; this._raf = requestAnimationFrame(() => { this._raf = 0; this.render(); }); }
    popup(html, lat, lng) {
      this.closePopup(); const pt = this.p(lat, lng);
      const d = document.createElement('div'); d.className = 'map-pop'; d.innerHTML = html;
      this.el.appendChild(d); const w = 270, h = d.offsetHeight;
      d.style.left = F.clamp(pt.x - w / 2, 8, this.W - w - 8) + 'px'; d.style.top = (pt.y - h - 14 < 8 ? Math.min(pt.y + 16, this.H - h - 8) : pt.y - h - 14) + 'px';
      d.addEventListener('pointerdown', (e) => e.stopPropagation());
      this.pop = d; this.popLL = { lat, lng };
      const c = d.querySelector('[data-pop-close]'); if (c) c.onclick = () => this.closePopup();
      return d;
    }
    closePopup() { if (this.pop) { this.pop.remove(); this.pop = null; } }
    note(txt) { this.noteEl.textContent = txt || ''; }
    render() {
      const W = this.W, H = this.H, dark = F.resolvedTheme() === 'dark';
      // faint metric grid so the schematic still reads without tiles
      let g = ''; const step = 500, mpp = 156543.03 * Math.cos((this.center.lat * Math.PI) / 180) / Math.pow(2, this.zoom);
      const spx = step / mpp; if (spx > 24) { const org = this.p(this.center.lat, this.center.lng); const ox = ((org.x % spx) + spx) % spx, oy = ((org.y % spx) + spx) % spx; for (let x = ox; x < W; x += spx) g += '<line x1="' + x + '" y1="0" x2="' + x + '" y2="' + H + '" stroke="' + F.cssVar('--grid') + '"/>'; for (let y = oy; y < H; y += spx) g += '<line x1="0" y1="' + y + '" x2="' + W + '" y2="' + y + '" stroke="' + F.cssVar('--grid') + '"/>'; }
      this.gGrid.innerHTML = g;
      // tiles
      let t = '';
      if (F.settings.tiles && this.o.tiles !== false && F.tilesFailed < 4) {
        const tz = F.clamp(Math.round(this.zoom), 11, 17), sc = Math.pow(2, this.zoom - tz), cx = mx(this.center.lng, tz), cy = my(this.center.lat, tz);
        const x0 = Math.floor((cx - W / 2 / sc) / 256), x1 = Math.floor((cx + W / 2 / sc) / 256), y0 = Math.floor((cy - H / 2 / sc) / 256), y1 = Math.floor((cy + H / 2 / sc) / 256);
        if ((x1 - x0 + 1) * (y1 - y0 + 1) <= 60) for (let tx = x0; tx <= x1; tx++) for (let ty = y0; ty <= y1; ty++) {
          const sx = (tx * 256 - cx) * sc + W / 2, sy = (ty * 256 - cy) * sc + H / 2, sub = 'abc'[(tx + ty) % 3];
          t += '<image href="https://' + sub + '.basemaps.cartocdn.com/' + (dark ? 'dark_all' : 'light_all') + '/' + tz + '/' + tx + '/' + ty + '.png" x="' + sx.toFixed(1) + '" y="' + sy.toFixed(1) + '" width="' + (256 * sc + 0.6).toFixed(1) + '" height="' + (256 * sc + 0.6).toFixed(1) + '" onerror="this.setAttribute(\'display\',\'none\');FLOW.tileFail()"/>';
        }
      }
      if (t !== this._tk) { this._tk = t; this.gTiles.innerHTML = t; }
      const ctx = { W, H, zoom: this.zoom, dark, map: this, p: (a, b) => this.p(a, b), c: (n) => F.cssVar('--' + n), tiles: !!t, k: Math.pow(2, this.zoom - 13.2) };
      this.gLyr.innerHTML = this.layers.filter((l) => l.visible).map((l) => '<g data-layer="' + l.id + '">' + (l.draw ? l.draw(ctx) : '') + '</g>').join('');
      this.note(F.settings.tiles ? 'Schematic network (simplified). Basemap tiles when online.' : 'Schematic network (simplified), tiles off');
      if (this.pop && this.popLL) { /* keep popup anchored */ const pt = this.p(this.popLL.lat, this.popLL.lng); this.pop.style.left = F.clamp(pt.x - 135, 8, W - 278) + 'px'; }
    }
  }
  F.MapView = MapView;

  // ---------- reusable layer drawers ----------
  const T = (s) => F.esc(s);
  F.edgeColor = (cong, c) => c(cong < 0.25 ? 'ok' : cong < 0.5 ? 'warn' : cong < 0.75 ? 'heavy' : 'crit');
  F.L = {};
  F.L.roads = (opts) => ({
    id: 'roads', label: 'Road network', toggle: opts && opts.toggle, draw(ctx) {
      let s = '';
      const width = (cls) => (cls === 'arterial' ? 6 : cls === 'collector' ? 4 : 2.6) * Math.max(0.7, ctx.k);
      F.EDGES.forEach((e) => {
        const A = F.NODES[e.a], B = F.NODES[e.b], a = ctx.p(A.lat, A.lng), b = ctx.p(B.lat, B.lng);
        const cong = F.clamp((F.nodeCI(e.a) + F.nodeCI(e.b)) / 200, 0, 1);
        const hl = opts && opts.highlight && opts.highlight(e);
        const stroke = opts && opts.neutral ? ctx.c('neutral') : F.edgeColor(cong, ctx.c);
        const extra = F.NODES[e.a].school || F.NODES[e.b].school || F.NODES[e.a].hospital || F.NODES[e.b].hospital;
        s += '<line x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y + '" stroke="' + ctx.c('mapbg') + '" stroke-width="' + (width(e.cls) + 3) + '" stroke-linecap="round" opacity="' + (ctx.tiles ? 0.55 : 1) + '"/>' +
          '<line x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y + '" stroke="' + stroke + '" stroke-width="' + width(e.cls) + '" stroke-linecap="round"' + (extra ? ' stroke-dasharray="3 4"' : '') + ' opacity="' + (hl === false ? 0.25 : ctx.tiles ? 0.9 : 0.95) + '"/>';
      });
      return s;
    },
  });
  F.L.nodes = (opts) => ({
    id: 'signals', label: 'Traffic signals', draw(ctx) {
      let s = ''; const eq = F.net.eq || F.equipment();
      F.LOCATIONS.forEach((l) => {
        const n = F.net.nodes[l.id], p = ctx.p(l.lat, l.lng), lvl = F.levelColor(n.ci), fault = eq.sigFault[l.id];
        const r = 7.5 + n.ci / 28;
        s += '<g class="mk" data-mk="node:' + l.id + '"><circle cx="' + p.x + '" cy="' + p.y + '" r="' + (r + 4) + '" fill="' + ctx.c('card') + '" opacity=".9"/><circle cx="' + p.x + '" cy="' + p.y + '" r="' + r + '" fill="' + ctx.c(lvl) + '" stroke="' + ctx.c('card') + '" stroke-width="2"/>' +
          (fault ? '<path d="M' + (p.x + r) + ' ' + (p.y - r - 8) + 'l7 12h-14z" fill="' + ctx.c('crit') + '" stroke="' + ctx.c('card') + '" stroke-width="1.5"/><text x="' + (p.x + r) + '" y="' + (p.y - r + 1) + '" text-anchor="middle" style="font-size:8px;stroke:none;fill:#fff;font-weight:700">!</text>' : '') +
          (opts && opts.labels === false ? '' : '<text x="' + p.x + '" y="' + (p.y + r + 13) + '" text-anchor="middle">' + T(l.short) + '</text>') + '</g>';
      });
      return s;
    },
  });
  F.L.cctv = () => ({
    id: 'cctv', label: 'CCTV status', draw(ctx) {
      const eq = F.net.eq || F.equipment(); let s = '';
      F.LOCATIONS.forEach((l) => { const p = ctx.p(l.lat, l.lng), off = eq.cctvOff[l.id]; s += '<g class="mk" data-mk="cctv:' + l.id + '"><rect x="' + (p.x - 19) + '" y="' + (p.y - 19) + '" width="11" height="11" rx="2" fill="' + ctx.c(off ? 'crit' : 'card') + '" stroke="' + ctx.c(off ? 'crit' : 'neutral') + '" stroke-width="1.5"/><circle cx="' + (p.x - 13.5) + '" cy="' + (p.y - 13.5) + '" r="2" fill="' + (off ? '#fff' : ctx.c('ok')) + '"/></g>'; });
      return s;
    },
  });
  F.L.hazards = () => ({
    id: 'hazards', label: 'Reported hazards', draw(ctx) {
      let s = '';
      F.activeHazards().forEach((r) => { const p = ctx.p(r.lat, r.lng), col = r.severity === 'high' ? 'crit' : r.severity === 'medium' ? 'heavy' : 'warn';
        s += '<g class="mk" data-mk="haz:' + T(r.id) + '"><path d="M' + p.x + ' ' + (p.y - 10) + 'l9 17h-18z" fill="' + ctx.c(col) + '" stroke="' + ctx.c('card') + '" stroke-width="1.6" stroke-linejoin="round"/><text x="' + p.x + '" y="' + (p.y + 4.5) + '" text-anchor="middle" style="font-size:9px;stroke:none;fill:#fff;font-weight:700">!</text></g>'; });
      return s;
    },
  });
  F.L.places = () => ({
    id: 'places', label: 'Schools and hospitals', draw(ctx) {
      let s = '';
      F.SCHOOLS.forEach((x) => { const p = ctx.p(x.lat, x.lng); s += '<g class="mk" data-mk="school:' + x.id + '"><rect x="' + (p.x - 7) + '" y="' + (p.y - 7) + '" width="14" height="14" rx="3" fill="' + ctx.c('card') + '" stroke="' + ctx.c('text') + '" stroke-width="1.5"/><text x="' + p.x + '" y="' + (p.y + 3.5) + '" text-anchor="middle" style="font-size:9px;stroke:none;font-weight:700">S</text></g>'; });
      F.HOSPITALS.forEach((x) => { const p = ctx.p(x.lat, x.lng); s += '<g class="mk" data-mk="hosp:' + x.id + '"><rect x="' + (p.x - 8) + '" y="' + (p.y - 8) + '" width="16" height="16" rx="3" fill="' + ctx.c('crit') + '" stroke="' + ctx.c('card') + '" stroke-width="1.5"/><path d="M' + p.x + ' ' + (p.y - 4) + 'v8M' + (p.x - 4) + ' ' + p.y + 'h8" stroke="#fff" stroke-width="2"/></g>'; });
      return s;
    },
  });
  F.L.route = (getRoutes) => ({
    id: 'routes', label: 'Routes', toggle: false, draw(ctx) {
      let s = ''; const rs = getRoutes() || [];
      rs.forEach((r) => { if (!r.route) return; const pts = F.routeCoords(r.route).map((q) => ctx.p(q.lat, q.lng)); const d = pts.map((q, i) => (i ? 'L' : 'M') + q.x.toFixed(1) + ' ' + q.y.toFixed(1)).join('');
        s += '<path d="' + d + '" fill="none" stroke="' + ctx.c('mapbg') + '" stroke-width="' + ((r.w || 6) + 4) + '" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/><path d="' + d + '" fill="none" stroke="' + r.color(ctx) + '" stroke-width="' + (r.w || 6) + '" stroke-linecap="round" stroke-linejoin="round"' + (r.dash ? ' stroke-dasharray="' + r.dash + '"' : '') + '/>'; });
      return s;
    },
  });
  F.L.pins = (getPins) => ({
    id: 'pins', label: 'Pins', toggle: false, draw(ctx) {
      return (getPins() || []).map((p) => { const q = ctx.p(p.lat, p.lng); return '<g><circle cx="' + q.x + '" cy="' + q.y + '" r="9" fill="' + ctx.c(p.color || 'text') + '" stroke="' + ctx.c('card') + '" stroke-width="2.5"/><text x="' + q.x + '" y="' + (q.y + 3.5) + '" text-anchor="middle" style="font-size:10px;stroke:none;fill:' + (p.fg || '#fff') + ';font-weight:700">' + T(p.t || '') + '</text></g>'; }).join('');
    },
  });
  F.mapLegendCong = '<span><i class="dot ok"></i>Smooth</span><span><i class="dot warn"></i>Moderate</span><span><i class="dot heavy"></i>Heavy</span><span><i class="dot crit"></i>Critical</span>';
})();
