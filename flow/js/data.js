/* FLOW demonstration data. Geography: approximate Jabalpur coordinates. Traffic, incidents and complaints are SEEDED DEMO DATA. */
(function () {
  const F = globalThis.FLOW;

  // coordinate confidence: 'osm' = taken from an OpenStreetMap-derived listing, 'approx' = approximate, verify before presenting as surveyed
  F.LOCATIONS = [
    { id: 'RS', name: 'Jabalpur Railway Station', short: 'Railway Stn', lat: 23.1670, lng: 79.9500, w: 1.0, coord: 'approx' },
    { id: 'TP', name: 'Teen Patti Chowk', short: 'Teen Patti', lat: 23.1710, lng: 79.9400, w: 0.9, coord: 'approx' },
    { id: 'SD', name: 'Sadar', short: 'Sadar', lat: 23.1640, lng: 79.9630, w: 0.85, coord: 'approx' },
    { id: 'GK', name: 'Gorakhpur', short: 'Gorakhpur', lat: 23.1830, lng: 79.9560, w: 0.8, coord: 'approx' },
    { id: 'CC', name: 'Civic Centre', short: 'Civic Centre', lat: 23.1570, lng: 79.9330, w: 0.75, coord: 'approx' },
    { id: 'WT', name: 'Wright Town', short: 'Wright Town', lat: 23.1308, lng: 79.9054, w: 0.7, coord: 'osm' },
    { id: 'DN', name: 'Damoh Naka', short: 'Damoh Naka', lat: 23.1400, lng: 79.9150, w: 0.8, coord: 'approx' },
    { id: 'MM', name: 'Madan Mahal', short: 'Madan Mahal', lat: 23.1450, lng: 79.8880, w: 0.55, coord: 'approx' },
    { id: 'GW', name: 'Gwarighat', short: 'Gwarighat', lat: 23.1092, lng: 79.9253, w: 0.5, coord: 'osm' },
    { id: 'MC', name: 'Medical College', short: 'Med. College', lat: 23.1880, lng: 79.9420, w: 0.85, coord: 'approx' },
    { id: 'AD', name: 'Adhartal', short: 'Adhartal', lat: 23.1760, lng: 79.9760, w: 0.7, coord: 'approx' },
    { id: 'VN', name: 'Vijay Nagar', short: 'Vijay Nagar', lat: 23.1900, lng: 79.9980, w: 0.65, coord: 'approx' },
    { id: 'RJ', name: 'Ranjhi', short: 'Ranjhi', lat: 23.2000, lng: 79.9800, w: 0.6, coord: 'approx' },
  ];
  F.LOC = Object.fromEntries(F.LOCATIONS.map((l) => [l.id, l]));
  F.MAP_CENTER = { lat: 23.157, lng: 79.945 };

  // link junctions (no signals) so alternative routes exist
  const LINKS = [
    { id: 'J1', name: 'Link road J1', lat: 23.1555, lng: 79.9275, link: true },
    { id: 'J2', name: 'Link road J2', lat: 23.1610, lng: 79.9470, link: true },
    { id: 'J3', name: 'Link road J3', lat: 23.1925, lng: 79.9690, link: true },
    { id: 'J4', name: 'Link road J4', lat: 23.1830, lng: 79.9610, link: true },
    { id: 'J5', name: 'Link road J5', lat: 23.1390, lng: 79.8970, link: true },
  ];
  F.SCHOOLS = [
    { id: 'S1', name: 'Demo School, Wright Town', lat: 23.1330, lng: 79.9090, host: 'WT' },
    { id: 'S2', name: 'Demo School, Adhartal', lat: 23.1745, lng: 79.9795, host: 'AD' },
    { id: 'S3', name: 'Demo School, Gorakhpur', lat: 23.1850, lng: 79.9585, host: 'GK' },
    { id: 'S4', name: 'Demo School, Vijay Nagar', lat: 23.1920, lng: 80.0010, host: 'VN' },
    { id: 'S5', name: 'Demo School, Civic Centre', lat: 23.1590, lng: 79.9360, host: 'CC' },
  ];
  F.HOSPITALS = [
    { id: 'H1', name: 'Medical College Hospital', lat: 23.1880, lng: 79.9420, host: 'MC' },
    { id: 'H2', name: 'District Hospital (demo site)', lat: 23.1600, lng: 79.9570, host: 'SD' },
    { id: 'H3', name: 'City Hospital (demo site)', lat: 23.1745, lng: 79.9840, host: 'AD' },
  ];

  // nodes
  F.NODES = {};
  F.LOCATIONS.forEach((l) => (F.NODES[l.id] = { id: l.id, name: l.name, lat: l.lat, lng: l.lng, signal: true }));
  LINKS.forEach((l) => (F.NODES[l.id] = { id: l.id, name: l.name, lat: l.lat, lng: l.lng, signal: false, link: true }));
  F.SCHOOLS.forEach((s) => (F.NODES[s.id] = { id: s.id, name: s.name, lat: s.lat, lng: s.lng, signal: false, school: true }));
  F.HOSPITALS.forEach((h) => { h.node = h.id === 'H1' ? 'MC' : h.id; if (h.id !== 'H1') F.NODES[h.id] = { id: h.id, name: h.name, lat: h.lat, lng: h.lng, signal: false, hospital: true }; });

  // edges: [a, b, class, crossing quality 0..1]; class sets free-flow speed and lanes
  const CLASS = { arterial: { v: 36, lanes: 4 }, collector: { v: 28, lanes: 2 }, local: { v: 20, lanes: 2 } };
  const E = [
    ['RS', 'TP', 'arterial', 0.7], ['RS', 'SD', 'arterial', 0.6], ['RS', 'CC', 'arterial', 0.8], ['RS', 'GK', 'collector', 0.5],
    ['TP', 'GK', 'collector', 0.6], ['TP', 'MC', 'arterial', 0.5], ['GK', 'MC', 'collector', 0.4], ['GK', 'AD', 'arterial', 0.6],
    ['SD', 'AD', 'collector', 0.5], ['AD', 'VN', 'arterial', 0.4], ['VN', 'RJ', 'collector', 0.3], ['AD', 'RJ', 'collector', 0.3],
    ['TP', 'CC', 'collector', 0.7], ['CC', 'WT', 'arterial', 0.6], ['CC', 'DN', 'arterial', 0.7], ['DN', 'WT', 'collector', 0.5],
    ['DN', 'MM', 'arterial', 0.4], ['WT', 'GW', 'arterial', 0.3], ['MM', 'GW', 'local', 0.2],
    ['TP', 'J1', 'local', 0.3], ['J1', 'DN', 'local', 0.3], ['SD', 'J2', 'local', 0.4], ['J2', 'CC', 'local', 0.4],
    ['GK', 'J3', 'local', 0.2], ['J3', 'RJ', 'local', 0.2], ['MC', 'J4', 'local', 0.3], ['J4', 'AD', 'local', 0.3],
    ['WT', 'J5', 'local', 0.2], ['J5', 'MM', 'local', 0.2], ['J2', 'RS', 'local', 0.5], ['J4', 'GK', 'local', 0.3],
  ];
  F.EDGES = E.map((e, i) => {
    const a = F.NODES[e[0]], b = F.NODES[e[1]], c = CLASS[e[2]];
    return { id: 'E' + i, a: e[0], b: e[1], cls: e[2], len: Math.round(F.haversine(a, b) * 1.22), vff: c.v, lanes: c.lanes, cross: e[3] };
  });
  // attach schools and hospitals to their host node with a short local edge
  F.SCHOOLS.concat(F.HOSPITALS.filter((h) => h.id !== 'H1')).forEach((p, i) => {
    F.EDGES.push({ id: 'EX' + i, a: p.host, b: p.id, cls: 'local', len: Math.max(80, Math.round(F.haversine(F.NODES[p.host], F.NODES[p.id]) * 1.2)), vff: 20, lanes: 2, cross: 0.5 });
  });
  F.EDGE_BY_ID = Object.fromEntries(F.EDGES.map((e) => [e.id, e]));

  // time-of-day demand profile (0..1), minutes since midnight
  F.profile = function (min) {
    const g = (m, mu, s) => Math.exp(-0.5 * ((m - mu) / s) ** 2);
    min = ((min % 1440) + 1440) % 1440;
    const v = 0.10 + 0.88 * g(min, 540, 80) + 0.95 * g(min, 1110, 95) + 0.45 * g(min, 810, 120) + 0.25 * g(min + 1440, 540 + 1440, 80);
    return F.clamp(v, 0.08, 1);
  };
  // school windows (minutes): opening 07:15-08:15, dispersal 13:30-14:30 (demo assumption)
  F.schoolFactor = (min) => (min >= 435 && min <= 495 ? 1 : min >= 810 && min <= 870 ? 0.9 : 0);
  F.WEATHER = { clear: { label: 'Clear', f: 1.0 }, rain: { label: 'Rain', f: 1.22 }, fog: { label: 'Fog', f: 1.12 }, heat: { label: 'Extreme heat', f: 1.04 } };
  F.EVENTS = {
    none: { label: 'No special event', node: null, f: 0 },
    market: { label: 'Market day (Sadar)', node: 'SD', f: 0.35 },
    procession: { label: 'Festival procession (Teen Patti)', node: 'TP', f: 0.5 },
    match: { label: 'Cricket match (Adhartal)', node: 'AD', f: 0.4 },
  };

  // equipment status (seeded)
  (function () {
    const r = F.mulberry32(20261201);
    F.CCTV = F.LOCATIONS.map((l) => ({ id: 'CAM-' + l.id, node: l.id, ok: r() > 0.18 }));
    F.SIGNAL_FAULTS = {}; // node -> true if seeded as faulty
    ['MM'].forEach((id) => (F.SIGNAL_FAULTS[id] = true));
  })();

  F.HAZARD_TYPES = [
    { id: 'pothole', label: 'Pothole', icon: 'circle-dot', w: 0.6 },
    { id: 'cattle', label: 'Stray cattle', icon: 'beef', w: 0.8 },
    { id: 'accident', label: 'Road accident', icon: 'siren', w: 1.0 },
    { id: 'signal', label: 'Broken traffic signal', icon: 'traffic-cone', w: 0.9 },
    { id: 'cctv', label: 'Non-functional CCTV', icon: 'camera-off', w: 0.2 },
    { id: 'parking', label: 'Illegal parking', icon: 'parking-circle-off', w: 0.3 },
    { id: 'obstruction', label: 'Road obstruction', icon: 'construction', w: 0.8 },
    { id: 'streetlight', label: 'Damaged streetlight', icon: 'lightbulb-off', w: 0.35 },
    { id: 'waterlog', label: 'Waterlogging', icon: 'droplets', w: 0.6 },
    { id: 'crossing', label: 'Unsafe pedestrian crossing', icon: 'footprints', w: 0.7 },
  ];
  F.HAZ = Object.fromEntries(F.HAZARD_TYPES.map((h) => [h.id, h]));
  F.SEVERITY = { low: { label: 'Low', f: 0.5 }, medium: { label: 'Medium', f: 1 }, high: { label: 'High', f: 1.6 } };
  F.STATUSES = ['Reported', 'Under Review', 'Assigned', 'In Progress', 'Resolved'];

  // seeded demo complaints (clearly labelled demo)
  F.seedReports = function () {
    const base = Date.UTC(2026, 11, 1, 4, 0, 0);
    const mk = (i, type, sev, nodeId, dlat, dlng, status, desc, hoursAgo) => ({
      id: 'FLW-DEMO-' + String(1000 + i), type, severity: sev, desc, lat: F.LOC[nodeId].lat + dlat, lng: F.LOC[nodeId].lng + dlng,
      status, created: base - hoursAgo * 3600e3, updated: base - hoursAgo * 1800e3, contact: '', photo: '', demo: true,
      history: [{ s: 'Reported', t: base - hoursAgo * 3600e3 }],
    });
    return [
      mk(1, 'pothole', 'medium', 'WT', 0.0012, 0.0008, 'In Progress', 'Deep pothole near the carriageway edge.', 52),
      mk(2, 'cattle', 'high', 'SD', -0.0009, 0.0011, 'Assigned', 'Group of stray cattle resting on the road.', 20),
      mk(3, 'signal', 'high', 'MM', 0.0003, -0.0005, 'Under Review', 'Signal heads dark since morning.', 30),
      mk(4, 'waterlog', 'medium', 'GW', 0.0010, 0.0012, 'Reported', 'Water collects near the underpass after rain.', 8),
      mk(5, 'cctv', 'low', 'TP', 0.0004, 0.0009, 'Resolved', 'Camera not showing live feed.', 120),
      mk(6, 'crossing', 'medium', 'AD', -0.0006, -0.0009, 'Reported', 'Faded zebra crossing near school gate.', 14),
      mk(7, 'parking', 'low', 'RS', 0.0011, 0.0003, 'Resolved', 'Vehicles parked on the carriageway.', 90),
      mk(8, 'obstruction', 'medium', 'DN', -0.0010, 0.0006, 'Assigned', 'Construction material left on the road.', 26),
    ];
  };

  // seeded incident dataset (24 months), NOT official records
  F.buildIncidents = function () {
    const r = F.mulberry32(77031);
    const cats = [['two-wheeler', 0.52], ['car', 0.18], ['heavy', 0.14], ['pedestrian', 0.16]];
    const causes = ['Over-speeding', 'Signal violation', 'Poor visibility', 'Wrong-side driving', 'Pedestrian crossing conflict', 'Pothole / road surface', 'Stray animal', 'Illegal parking'];
    const out = [];
    const hot = { RS: 1.0, TP: 1.15, SD: 0.9, GK: 0.8, CC: 0.7, WT: 0.55, DN: 1.2, MM: 0.6, GW: 0.45, MC: 0.95, AD: 0.85, VN: 0.6, RJ: 0.7 };
    const ids = Object.keys(hot);
    const tot = F.sum(Object.values(hot));
    for (let i = 0; i < 430; i++) {
      let x = r() * tot, id = ids[0];
      for (const k of ids) { x -= hot[k]; if (x <= 0) { id = k; break; } }
      const n = F.LOC[id];
      const month = Math.floor(r() * 23), day = 1 + Math.floor(r() * 28);
      // hour: mixture peaks 9, 18-20 and night tail
      const u = r(); let hour;
      if (u < 0.30) hour = 8 + Math.floor(r() * 3); else if (u < 0.62) hour = 17 + Math.floor(r() * 4); else if (u < 0.82) hour = 11 + Math.floor(r() * 6); else hour = (21 + Math.floor(r() * 9)) % 24;
      const night = hour >= 21 || hour < 5;
      const sv = r(); const sev = sv < (night ? 0.12 : 0.05) ? 'fatal' : sv < (night ? 0.45 : 0.32) ? 'serious' : 'minor';
      let c = r(), cat = cats[0][0]; for (const [k, p] of cats) { c -= p; if (c <= 0) { cat = k; break; } }
      const ang = r() * Math.PI * 2, rad = 40 + r() * 220;
      out.push({
        id: 'D' + i, node: id, lat: n.lat + (Math.sin(ang) * rad) / 111320, lng: n.lng + (Math.cos(ang) * rad) / (111320 * Math.cos(n.lat * Math.PI / 180)),
        year: 2025 + Math.floor(month / 12), month: month % 12, day, hour, sev, cat, cause: causes[Math.floor(r() * causes.length)],
      });
    }
    return out;
  };
  F.INCIDENTS = F.buildIncidents();
})();
