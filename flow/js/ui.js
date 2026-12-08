/* FLOW UI helpers: outline icon set (Lucide-style, inline SVG) and compact SVG charts. */
(function () {
  const F = globalThis.FLOW;
  const P = {
    'layout-dashboard': '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
    'activity': '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
    'signal': '<rect x="8" y="2" width="8" height="20" rx="3"/><circle cx="12" cy="7" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="17" r="1.4"/>',
    'alert': '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    'school': '<path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 2.5 9 2.5 12 0v-5"/>',
    'flame': '<path d="M12 22a7 7 0 0 0 7-7c0-3-2-5-3-7-1 2-2 3-3.5 3 0-4-1-7-3.5-9C8 6 5 10 5 15a7 7 0 0 0 7 7z"/>',
    'ambulance': '<path d="M10 10H6M8 8v4"/><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.6a1 1 0 0 0-.2-.6L18.7 9.2A1 1 0 0 0 18 9h-4"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
    'chart': '<path d="M3 3v18h18"/><path d="M7 15v3M12 9v9M17 12v6"/>',
    'users': '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
    'settings': '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    'sun': '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    'moon': '<path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z"/>',
    'monitor': '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
    'x': '<path d="M18 6 6 18M6 6l12 12"/>', 'check': '<path d="M20 6 9 17l-5-5"/>', 'plus': '<path d="M12 5v14M5 12h14"/>', 'minus': '<path d="M5 12h14"/>',
    'play': '<path d="M6 4l14 8-14 8V4z"/>', 'pause': '<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>', 'reset': '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    'prev': '<path d="M19 20 9 12l10-8v16zM5 19V5"/>', 'next': '<path d="M5 4l10 8-10 8V4zM19 5v14"/>',
    'menu': '<path d="M3 6h18M3 12h18M3 18h18"/>', 'panel': '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/>',
    'search': '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>', 'send': '<path d="m22 2-11 11M22 2l-7 20-4-9-9-4 20-7z"/>',
    'bot': '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M12 8V4M9 14h.01M15 14h.01M2 14h1M21 14h1"/>',
    'download': '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>', 'printer': '<path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    'copy': '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    'camera': '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
    'pin': '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
    'layers': '<path d="m12 2 10 5-10 5L2 7l10-5z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
    'route': '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
    'clock': '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>', 'fuel': '<path d="M3 22V4a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v18M3 22h12M14 10h2a2 2 0 0 1 2 2v3a2 2 0 0 0 4 0V8l-3-3M6 8h5"/>',
    'leaf': '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10z"/><path d="M2 21c0-3 1.9-5.4 5.7-7.2"/>',
    'gauge': '<path d="m12 14 4-4"/><path d="M3.3 19a10 10 0 1 1 17.4 0"/>', 'car': '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9L18 10l-2.7-4.6A2 2 0 0 0 13.6 4.4H7.8a2 2 0 0 0-1.6.8L3 10l-1.5 1.1C.7 11.3 0 12.1 0 13v3c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/><path d="M9 17h6"/>',
    'walk': '<circle cx="13" cy="4" r="2"/><path d="m8 22 3-7-2-3 2-4 3 3h3M11 15l3 2 1 5"/>',
    'camera-off': '<path d="M2 2l20 20M14.5 4h-5L8.7 5.2M20 20H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1M22 9v7.3"/>',
    'info': '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>', 'shield': '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    'wrench': '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9l-3.8 3.8z"/>',
    'trash': '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    'cone': '<path d="M12 3 7 19h10L12 3zM4 21h16M9 12h6"/>', 'zap': '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',
    'chevron-r': '<path d="m9 18 6-6-6-6"/>', 'chevron-l': '<path d="m15 18-6-6 6-6"/>', 'target': '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    'rocket': '<path d="M4.5 16.5c-1.5 1.3-2 5-2 5s3.7-.5 5-2c.7-.8.7-2.1-.1-2.9a2.2 2.2 0 0 0-2.9-.1zM12 15l-3-3a22 22 0 0 1 2-3.9A12.9 12.9 0 0 1 22 2c0 2.7-.8 7.5-6 11a22 22 0 0 1-4 2z"/><path d="M9 12H4s.6-3 2-4c1.6-1.1 5 0 5 0M12 15v5s3-.6 4-2c1.1-1.6 0-5 0-5"/>',
    'file': '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6z"/><path d="M14 2v6h6M8 13h8M8 17h8"/>',
  };
  F.icon = function (name, cls) { return '<svg class="i ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (P[name] || P.info) + '</svg>'; };

  // ---------- charts ----------
  const NS = 'http://www.w3.org/2000/svg';
  function tip() { let t = document.getElementById('chart-tip'); if (!t) { t = document.createElement('div'); t.id = 'chart-tip'; t.className = 'chart-tip'; t.style.display = 'none'; document.body.appendChild(t); } return t; }
  F.tipShow = (html, x, y) => { const t = tip(); t.innerHTML = html; t.style.display = 'block'; const w = t.offsetWidth; t.style.left = Math.min(innerWidth - w - 8, x + 12) + 'px'; t.style.top = (y + 14) + 'px'; };
  F.tipHide = () => { tip().style.display = 'none'; };
  const col = (k) => F.cssVar('--' + k);
  const nice = (max) => { if (max <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(max))); const m = max / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; };

  /** Line/area/bar chart. opts: {labels[], series:[{name,data[],color,type:'line'|'bar'|'area', dash}], h, unit, fmt, xEvery, yMax} */
  F.chart = function (el, o) {
    const W = Math.max(260, el.clientWidth || 520), H = o.h || 190, m = { l: 38, r: 10, t: 8, b: 24 };
    const n = o.labels.length; if (!n) { el.innerHTML = '<div class="empty">No data</div>'; return; }
    const all = o.series.flatMap((s) => s.data.filter((v) => v != null)); const max = o.yMax || nice(Math.max(...all, 1) * 1.08);
    m.l = Math.max(38, 12 + 6.4 * String(F.fmt.n(max, 0)).length); const pw = W - m.l - m.r, ph = H - m.t - m.b;
    const barSeries = o.series.filter((s) => s.type === 'bar'); const bw = pw / n;
    const x = (i) => (barSeries.length ? m.l + bw * (i + 0.5) : m.l + (n === 1 ? pw / 2 : (pw * i) / (n - 1)));
    const y = (v) => m.t + ph - (v / max) * ph;
    let g = '';
    for (let k = 0; k <= 4; k++) { const v = (max * k) / 4, yy = y(v); g += '<line class="gl" x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + yy + '" y2="' + yy + '"/><text x="' + (m.l - 5) + '" y="' + (yy + 3) + '" text-anchor="end">' + (o.fmt ? o.fmt(v) : F.fmt.n(v, max < 10 ? 1 : 0)) + '</text>'; }
    const every = o.xEvery || Math.ceil(n / Math.floor(pw / 46));
    o.labels.forEach((l, i) => { if (i % every === 0) g += '<text x="' + x(i) + '" y="' + (H - 7) + '" text-anchor="middle">' + F.esc(l) + '</text>'; });
    const bi = {}; barSeries.forEach((s, k) => (bi[s.name] = k));
    o.series.forEach((s) => {
      const c = s.color || 'neutral'; const cc = col(c) || c;
      if (s.type === 'bar') {
        const k = bi[s.name], bwd = Math.max(2, (bw * 0.72) / barSeries.length);
        s.data.forEach((v, i) => { if (v == null) return; const bx = m.l + bw * i + bw * 0.14 + k * bwd; g += '<rect x="' + bx + '" y="' + y(v) + '" width="' + bwd + '" height="' + Math.max(0, m.t + ph - y(v)) + '" rx="2" fill="' + cc + '"/>'; });
      } else {
        const pts = s.data.map((v, i) => (v == null ? null : [x(i), y(v)])).filter(Boolean);
        if (!pts.length) return;
        const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
        if (s.type === 'area') g += '<path d="' + d + 'L' + pts[pts.length - 1][0] + ' ' + (m.t + ph) + 'L' + pts[0][0] + ' ' + (m.t + ph) + 'Z" fill="' + cc + '" opacity=".12"/>';
        g += '<path d="' + d + '" fill="none" stroke="' + cc + '" stroke-width="2" stroke-linejoin="round"' + (s.dash ? ' stroke-dasharray="5 4"' : '') + '/>';
        const lp = pts[pts.length - 1]; g += '<circle cx="' + lp[0] + '" cy="' + lp[1] + '" r="3" fill="' + cc + '"/>';
      }
    });
    g += '<line id="cx" class="ax" y1="' + m.t + '" y2="' + (m.t + ph) + '" style="display:none"/><rect x="' + m.l + '" y="' + m.t + '" width="' + pw + '" height="' + ph + '" fill="transparent" class="hit"/>';
    el.innerHTML = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="' + F.esc(o.title || 'Chart') + '">' + g + '</svg>' +
      (o.series.length > 1 || o.legend ? '<div class="chart-legend">' + o.series.map((s) => '<span><i style="background:' + (col(s.color || 'neutral') || s.color) + (s.dash ? ';opacity:.6' : '') + '"></i>' + F.esc(s.name) + '</span>').join('') + '</div>' : '');
    const svg = el.querySelector('svg'), hit = svg.querySelector('.hit'), cx = svg.querySelector('#cx');
    hit.addEventListener('mousemove', (e) => {
      const r = svg.getBoundingClientRect(); const px = ((e.clientX - r.left) / r.width) * W;
      let i = barSeries.length ? Math.floor((px - m.l) / bw) : Math.round(((px - m.l) / pw) * (n - 1)); i = F.clamp(i, 0, n - 1);
      cx.style.display = barSeries.length ? 'none' : ''; cx.setAttribute('x1', x(i)); cx.setAttribute('x2', x(i));
      F.tipShow('<b>' + F.esc(o.labels[i]) + '</b>' + o.series.map((s) => '<div>' + F.esc(s.name) + ': <span class="num">' + (s.data[i] == null ? '–' : (o.fmt ? o.fmt(s.data[i]) : F.fmt.n(s.data[i], 1))) + (o.unit || '') + '</span></div>').join(''), e.clientX, e.clientY);
    });
    hit.addEventListener('mouseleave', () => { cx.style.display = 'none'; F.tipHide(); });
  };

  F.donut = function (el, items, o) {
    o = o || {}; const S = 150, r = 54, sw = 20, tot = F.sum(items.map((i) => i.v));
    if (!tot) { el.innerHTML = '<div class="empty">No data</div>'; return; }
    let a0 = -Math.PI / 2, g = '';
    items.forEach((it) => { if (!it.v) return; const a1 = a0 + (it.v / tot) * Math.PI * 2; const large = a1 - a0 > Math.PI ? 1 : 0; const p = (a) => [S / 2 + r * Math.cos(a), S / 2 + r * Math.sin(a)]; const [x0, y0] = p(a0), [x1, y1] = p(Math.min(a1, a0 + Math.PI * 2 - 0.001));
      g += '<path d="M' + x0 + ' ' + y0 + 'A' + r + ' ' + r + ' 0 ' + large + ' 1 ' + x1 + ' ' + y1 + '" fill="none" stroke="' + (col(it.color) || it.color) + '" stroke-width="' + sw + '" data-n="' + F.esc(it.name) + '" data-v="' + it.v + '"/>'; a0 = a1; });
    el.innerHTML = '<div class="row" style="gap:14px;align-items:center;flex-wrap:wrap"><svg viewBox="0 0 ' + S + ' ' + S + '" width="' + S + '" height="' + S + '" role="img" aria-label="' + F.esc(o.title || 'Distribution') + '">' + g + '<text x="' + S / 2 + '" y="' + (S / 2 + 5) + '" text-anchor="middle" style="font:600 18px var(--mono);fill:var(--text)">' + tot + '</text></svg><div class="col" style="gap:4px;font-size:12px">' +
      items.map((i) => '<span class="row" style="gap:6px"><i style="width:10px;height:10px;border-radius:2px;background:' + (col(i.color) || i.color) + ';display:inline-block"></i>' + F.esc(i.name) + ' <b class="num">' + i.v + '</b></span>').join('') + '</div></div>';
  };

  F.spark = function (data, w, h, color) {
    w = w || 90; h = h || 24; if (!data.length) return ''; const mx = Math.max(...data, 1), mn = Math.min(...data, 0);
    const pts = data.map((v, i) => [(w * i) / Math.max(1, data.length - 1), h - 2 - ((v - mn) / Math.max(1e-6, mx - mn)) * (h - 4)]);
    return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true"><path d="' + pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('') + '" fill="none" stroke="' + (col(color || 'neutral') || color) + '" stroke-width="1.6"/></svg>';
  };

  // reusable bits
  F.kpi = (label, value, unit, sub, o) => '<div class="kpi"' + (o && o.id ? ' id="' + o.id + '"' : '') + '><div class="l">' + (o && o.icon ? F.icon(o.icon, 'sm') : '') + F.esc(label) + '</div><div class="v">' + value + (unit ? '<small>' + unit + '</small>' : '') + '</div><div class="s">' + (sub || '') + '</div></div>';
  F.badge = (txt, cls) => '<span class="badge ' + (cls || '') + '">' + F.esc(txt) + '</span>';
  F.levelBadge = (ci) => { const l = F.ciLevel(ci); return F.badge(l.label, l.cls); };
  F.levelColor = (ci) => ({ smooth: 'ok', moderate: 'warn', heavy: 'heavy', critical: 'crit' })[F.ciLevel(ci).k];
  F.demoTag = '<span class="tag-demo" title="Simulated demonstration data, not live municipal data">Demo data</span>';
  F.seg = (items, cur, attr) => '<div class="seg" role="group">' + items.map((i) => '<button type="button" ' + attr + '="' + i[0] + '" aria-pressed="' + (i[0] === cur) + '">' + F.esc(i[1]) + '</button>').join('') + '</div>';
  F.sevCls = { low: 'ok', medium: 'warn', high: 'crit' };
})();
