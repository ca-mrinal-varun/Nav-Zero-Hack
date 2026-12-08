/* FLOW core utilities: namespace, seeded RNG, formatting, storage, event bus, theme. No dependencies. */
(function () {
  const F = (globalThis.FLOW = globalThis.FLOW || {});

  F.mulberry32 = function (seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  F.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  F.lerp = (a, b, t) => a + (b - a) * t;
  F.sum = (arr) => arr.reduce((s, v) => s + v, 0);
  F.mean = (arr) => (arr.length ? F.sum(arr) / arr.length : 0);

  F.haversine = function (a, b) {
    const R = 6371008.8, rad = Math.PI / 180;
    const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
    const s = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(s));
  };

  // distance in metres from point p to segment a-b (all {lat,lng}); local equirectangular approximation
  F.distToSegment = function (p, a, b) {
    const k = 111320, c = Math.cos(p.lat * Math.PI / 180);
    const px = p.lng * k * c, py = p.lat * k, ax = a.lng * k * c, ay = a.lat * k, bx = b.lng * k * c, by = b.lat * k;
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
    t = F.clamp(t, 0, 1);
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  };

  F.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  F.fmt = {
    n: (v, d = 0) => (isFinite(v) ? Number(v).toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d }) : '–'),
    mmss: (sec) => { sec = Math.max(0, Math.round(sec)); return String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0'); },
    clock: (min) => { min = ((Math.round(min) % 1440) + 1440) % 1440; return String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0'); },
    pct: (v, d = 0) => (isFinite(v) ? (v >= 0 ? '+' : '') + v.toFixed(d) + '%' : '–'),
    date: (ts) => new Date(ts).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }),
  };

  F.$ = (sel, root) => (root || document).querySelector(sel);
  F.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  F.storage = {
    get(key, def) { try { const v = localStorage.getItem(key); return v == null ? def : JSON.parse(v); } catch (e) { return def; } },
    set(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); return true; } catch (e) { return false; } },
    del(key) { try { localStorage.removeItem(key); } catch (e) { /* ignore */ } },
  };

  // tiny pub/sub
  const subs = {};
  F.bus = {
    on(evt, fn) { (subs[evt] = subs[evt] || new Set()).add(fn); return () => subs[evt].delete(fn); },
    emit(evt, data) { (subs[evt] || []).forEach((fn) => { try { fn(data); } catch (e) { console.error('[bus]', evt, e); } }); },
  };

  // settings (persisted)
  const DEFAULTS = { theme: 'system', tiles: true, clockSpeed: 30, weather: 'clear', event: 'none', sidebar: true, startMinute: 510, admin: false };
  F.settings = Object.assign({}, DEFAULTS, F.storage.get('flow.settings', {}));
  F.setSetting = function (k, v) { F.settings[k] = v; F.storage.set('flow.settings', F.settings); F.bus.emit('settings', k); };
  F.resetSettings = function () { F.settings = Object.assign({}, DEFAULTS); F.storage.set('flow.settings', F.settings); F.bus.emit('settings', '*'); };

  // theme
  const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
  F.resolvedTheme = () => (F.settings.theme === 'system' ? (mq && mq.matches ? 'dark' : 'light') : F.settings.theme);
  F.applyTheme = function () {
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-theme', F.resolvedTheme());
    F.bus.emit('theme', F.resolvedTheme());
  };
  if (mq && mq.addEventListener) mq.addEventListener('change', () => { if (F.settings.theme === 'system') F.applyTheme(); });

  F.cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  // toast
  F.toast = function (msg, kind) {
    const host = F.$('#toasts'); if (!host) return;
    const t = document.createElement('div');
    t.className = 'toast ' + (kind || '');
    t.setAttribute('role', 'status');
    t.textContent = msg;
    host.appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, 3600);
  };

  // modal
  F.modal = function (title, html, opts) {
    const host = F.$('#modal-host');
    host.innerHTML = '<div class="modal-backdrop"><div class="modal" role="dialog" aria-modal="true" aria-label="' + F.esc(title) + '"><div class="modal-h"><h3>' + F.esc(title) + '</h3><button class="btn icon" data-close aria-label="Close">' + F.icon('x') + '</button></div><div class="modal-b">' + html + '</div></div></div>';
    const close = () => { host.innerHTML = ''; if (opts && opts.onClose) opts.onClose(); };
    host.querySelector('[data-close]').onclick = close;
    host.querySelector('.modal-backdrop').addEventListener('mousedown', (e) => { if (e.target.classList.contains('modal-backdrop')) close(); });
    return { close, el: host.querySelector('.modal-b') };
  };
  if (typeof document !== 'undefined') document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { const h = document.getElementById('modal-host'); if (h && h.children.length) { h.innerHTML = ''; e.stopPropagation(); } } }, true);
  F.closeModal = () => { const h = F.$('#modal-host'); if (h) h.innerHTML = ''; };
})();
