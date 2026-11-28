// Shared helpers for the design mockups: icons, app shell, deterministic data, tiny SVG charts.

const P = (d) => `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const I = {
  overview: P('<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>'),
  monitors: P('<path d="M3 12h4l3-8 4 16 3-8h4"/>'),
  incidents: P('<path d="M12 3 2.5 20h19L12 3Z"/><path d="M12 10v4"/><path d="M12 17.5v.01"/>'),
  logs: P('<path d="M4 6h16M4 12h10M4 18h13"/>'),
  alerts: P('<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16Z"/><path d="M10 21h4"/>'),
  settings: P('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1Z"/>'),
  test: P('<path d="M9 3h6M10 3v6L4.5 18.5A1.6 1.6 0 0 0 5.9 21h12.2a1.6 1.6 0 0 0 1.4-2.5L14 9V3"/><path d="M7 15h10"/>'),
  search: P('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  plus: P('<path d="M12 5v14M5 12h14"/>'),
  chev: P('<path d="m8 10 4 4 4-4"/>'),
  chevr: P('<path d="m10 8 4 4-4 4"/>'),
  play: P('<path d="M7 5v14l11-7L7 5Z"/>'),
  pause: P('<path d="M8 5v14M16 5v14"/>'),
  bolt: P('<path d="M13 3 5 14h6l-1 7 8-11h-6l1-7Z"/>'),
  filter: P('<path d="M4 5h16M7 12h10M10 19h4"/>'),
  more: P('<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>'),
  ext: P('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'),
  mail: P('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'),
  hash: P('<path d="M5 9h14M5 15h14M10 3 8 21M16 3l-2 18"/>'),
  check: P('<path d="m5 12 4.5 4.5L19 7"/>'),
  clock: P('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  globe: P('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>'),
  x: P('<path d="M6 6l12 12M18 6 6 18"/>'),
  copy: P('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>'),
  folder: P('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/>'),
  refresh: P('<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>'),
  arrowUp: P('<path d="M12 19V5M6 11l6-6 6 6"/>'),
  key: P('<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3"/>'),
};
const mark = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#0A0B0D" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12h5l2.5-6 5 12 2.5-6h5"/></svg>`;

function shell(active, crumbs, rightHtml = '') {
  const nav = [
    ['overview', 'Overview'], ['monitors', 'Monitors', '10'], ['incidents', 'Incidents', '2', 'alert'],
    ['logs', 'Logs'], ['test', 'API tester'],
  ];
  const nav2 = [['alerts', 'Alert channels', '3'], ['settings', 'Project settings']];
  const link = ([k, l, c, cls]) => `<a class="${k === active ? 'on' : ''}">${I[k]}${l}${c ? `<span class="count ${cls || ''}">${c}</span>` : ''}</a>`;
  return `
  <aside class="side">
    <div class="brand"><div class="brand-mark">${mark}</div>API Monitor</div>
    <div class="proj"><div class="proj-av">PP</div><div><div class="proj-name">Payments Platform</div><div class="proj-sub">3 projects</div></div><span style="margin-left:auto;color:var(--faint)">${I.chev}</span></div>
    <nav class="nav">${nav.map(link).join('')}</nav>
    <div class="nav-label">Project</div>
    <nav class="nav">${nav2.map(link).join('')}</nav>
    <div class="side-foot"><div class="avatar">JD</div><div><div style="font-size:12.5px">jordan@acme.dev</div><div style="font-size:11px;color:var(--faint)">Owner</div></div></div>
  </aside>
  <div class="top">
    <div class="crumbs">${crumbs}</div>
    <div class="top-right">
      <div class="search">${I.search}<span>Search monitors, URLs…</span><span class="kbd">Ctrl K</span></div>
      ${rightHtml}
    </div>
  </div>`;
}

// deterministic RNG
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// uptime bars: n bars; pattern = {w: [...indices], d: [...indices], n: count of leading empty}
function bars(n, { w = [], d = [], empty = 0 } = {}, h) {
  let out = '';
  for (let i = 0; i < n; i++) {
    const c = i < empty ? 'n' : d.includes(i) ? 'd' : w.includes(i) ? 'w' : '';
    out += `<i class="${c}"></i>`;
  }
  return `<div class="bars" ${h ? `style="height:${h}px"` : ''}>${out}</div>`;
}

function series(n, seed, base, jitter, spikes = []) {
  const r = rng(seed); const a = []; let v = base;
  for (let i = 0; i < n; i++) {
    v += (base - v) * 0.25 + (r() - 0.5) * jitter;
    let x = Math.max(base * 0.45, v + (r() - 0.5) * jitter * 0.6);
    for (const [at, amp, w = 2] of spikes) { const dd = Math.abs(i - at); if (dd < w) x += amp * (1 - dd / w); }
    a.push(x);
  }
  return a;
}

function spark(data, w = 120, h = 28, color = 'var(--text-2)') {
  const max = Math.max(...data), min = Math.min(...data);
  const pts = data.map((v, i) => [(i / (data.length - 1)) * w, h - 2 - ((v - min) / (max - min || 1)) * (h - 4)]);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><path d="${d}" fill="none" stroke="${color}" stroke-width="1.3" stroke-linejoin="round"/></svg>`;
}

// line/area chart with gridlines & labels. lines: [{data, color, fill, dash}]
function lineChart({ w, h, lines, yMax, yTicks = 4, xLabels = [], unit = 'ms', bands = [], markers = [] }) {
  const pl = 54, pr = 22, pt = 10, pb = 24; const iw = w - pl - pr, ih = h - pt - pb;
  const n = lines[0].data.length;
  const X = (i) => pl + (i / (n - 1)) * iw, Y = (v) => pt + ih - (Math.min(v, yMax) / yMax) * ih;
  let g = '';
  for (const [a, b] of bands) g += `<rect x="${X(a)}" y="${pt}" width="${X(b) - X(a)}" height="${ih}" fill="rgba(244,86,91,.08)"/><line x1="${X(a)}" x2="${X(a)}" y1="${pt}" y2="${pt + ih}" stroke="rgba(244,86,91,.35)" stroke-dasharray="2 3"/><line x1="${X(b)}" x2="${X(b)}" y1="${pt}" y2="${pt + ih}" stroke="rgba(244,86,91,.35)" stroke-dasharray="2 3"/>`;
  for (let t = 0; t <= yTicks; t++) {
    const v = (yMax / yTicks) * t, y = Y(v);
    g += `<line x1="${pl}" x2="${w - pr}" y1="${y}" y2="${y}" stroke="var(--line)" ${t ? 'stroke-dasharray="2 4"' : ''}/>`;
    g += `<text x="${pl - 10}" y="${y + 3.5}" text-anchor="end" fill="var(--faint)" font-size="10.5" font-family="var(--mono)">${Math.round(v)}${t === yTicks ? unit : ''}</text>`;
  }
  xLabels.forEach(([i, l]) => { g += `<text x="${X(i)}" y="${h - 6}" text-anchor="middle" fill="var(--faint)" font-size="10.5" font-family="var(--mono)">${l}</text>`; });
  lines.forEach((L, k) => {
    const d = L.data.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1)).join('');
    if (L.fill) g += `<defs><linearGradient id="gf${k}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${L.fill}" stop-opacity=".18"/><stop offset="1" stop-color="${L.fill}" stop-opacity="0"/></linearGradient></defs><path d="${d}L${X(n - 1)} ${pt + ih}L${X(0)} ${pt + ih}Z" fill="url(#gf${k})"/>`;
    g += `<path d="${d}" fill="none" stroke="${L.color}" stroke-width="${L.width || 1.5}" stroke-linejoin="round" ${L.dash ? `stroke-dasharray="${L.dash}"` : ''}/>`;
  });
  markers.forEach(({ i, v, label }) => {
    const x = X(i), y = Y(v);
    g += `<line x1="${x}" x2="${x}" y1="${pt}" y2="${pt + ih}" stroke="var(--line-2)"/><circle cx="${x}" cy="${y}" r="3.5" fill="var(--bg)" stroke="var(--text)" stroke-width="1.5"/>`;
    if (label) g += `<g transform="translate(${x + 10},${y - 34})"><rect width="128" height="44" rx="6" fill="var(--panel-2)" stroke="var(--line-2)"/>${label}</g>`;
  });
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${g}</svg>`;
}

function url(u) { const m = u.match(/^([^/]+)(.*)$/); return `<span class="url"><span class="host">${m[1]}</span>${m[2]}</span>`; }

const MONITORS = [
  { m: 'GET', u: 'api.acme.dev/v1/health', iv: '30s', st: 'up', up: '99.99', p50: 112, p95: 186, last: '8s ago', code: 200, seed: 3, bars: {} },
  { m: 'POST', u: 'api.acme.dev/v1/checkout/session', iv: '1m', st: 'up', up: '99.94', p50: 284, p95: 512, last: '21s ago', code: 201, seed: 7, bars: { w: [61, 62] } },
  { m: 'GET', u: 'api.acme.dev/v1/orders?limit=20', iv: '1m', st: 'down', up: '97.42', p50: 1840, p95: 10000, last: '12s ago', code: 503, seed: 11, bars: { w: [40, 79], d: [80, 81, 82, 83, 84, 85, 86, 87, 88, 89] } },
  { m: 'GET', u: 'auth.acme.dev/.well-known/openid-configuration', iv: '1m', st: 'up', up: '100.0', p50: 64, p95: 91, last: '33s ago', code: 200, seed: 15, bars: {} },
  { m: 'PUT', u: 'inventory.acme.dev/items/sync', iv: '5m', st: 'up', slow: true, up: '99.61', p50: 642, p95: 1410, last: '2m ago', code: 200, seed: 21, bars: { w: [12, 13, 55, 70, 71, 86, 87, 88], d: [56] } },
  { m: 'GET', u: 'cdn.acme.dev/assets/manifest.json', iv: '30s', st: 'up', up: '100.0', p50: 38, p95: 52, last: '4s ago', code: 200, seed: 25, bars: {} },
  { m: 'POST', u: 'hooks.acme.dev/stripe/webhook', iv: '2m', st: 'idle', label: 'PAUSED', up: '99.80', p50: 210, p95: 388, last: '3d ago', code: 200, seed: 31, bars: { w: [30] } },
  { m: 'GET', u: 'search.acme.dev/v2/query?q=ping', iv: '1m', st: 'idle', label: 'PENDING', up: '—', p50: null, p95: null, last: 'never', code: null, seed: 35, bars: { empty: 90 } },
  { m: 'DELETE', u: 'api.acme.dev/v1/sessions/stale', iv: '10m', st: 'up', up: '99.97', p50: 156, p95: 240, last: '6m ago', code: 204, seed: 41, bars: { w: [22] } },
  { m: 'HEAD', u: 'status.acme.dev', iv: '30s', st: 'up', up: '100.0', p50: 47, p95: 70, last: '11s ago', code: 200, seed: 45, bars: {} },
];
const pillFor = (x) => `<span class="pill ${x.st}"><span class="dot ${x.st}" style="box-shadow:none;width:6px;height:6px"></span>${x.label || ({ up: 'UP', down: 'DOWN', warn: 'DEGRADED' })[x.st]}</span>`;

function mount(active, crumbs, right, body) {
  const s = shell(active, crumbs, right); const [a, t] = s.split('</aside>');
  document.getElementById('app').innerHTML = a + '</aside><main class="main">' + t + body + '</main>';
}
