#!/usr/bin/env node
// Black-hole GitHub profile generator. Zero dependencies, Node 18+.
//   node scripts/generate.mjs               -> real data (needs GITHUB_TOKEN)
//   node scripts/generate.mjs --placeholder -> offline preview, no API calls
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = path.join(ROOT, 'assets');
const PLACEHOLDER = process.argv.includes('--placeholder');
const cfg = JSON.parse(await fs.readFile(path.join(ROOT, 'config.json'), 'utf8'));
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
const USER = process.env.GITHUB_USER || cfg.username;

const T = {
  bg: '#08060F', panel: '#100B19', violet: '#8B5CF6', neon: '#C084FC',
  lav: '#DDD6FE', mute: '#8E85A8', pink: '#F472B6', orange: '#FB923C', ...(cfg.theme || {}),
};
const FONT = "'Segoe UI','Helvetica Neue',Arial,sans-serif";

// ---------- helpers ----------
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const f = (n) => +Number(n).toFixed(2);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function wrap(text, max, maxLines) {
  const words = String(text || '').split(/\s+/).filter(Boolean); const lines = []; let cur = '';
  for (const w of words) { if ((cur + ' ' + w).trim().length > max && cur) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) { const k = lines.slice(0, maxLines); k[maxLines - 1] = k[maxLines - 1].replace(/[\s.,;:]*$/, '').slice(0, max - 1) + '…'; return k; }
  return lines;
}
const fmt = (n) => (n == null ? '—' : n >= 10000 ? (n / 1000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, '') + 'k' : n.toLocaleString('en-US'));
const svg = (w, h, body, defs = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img"><defs>${defs}` +
  `<filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>` +
  `<filter id="blur6" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter>` +
  `<filter id="blur2" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2"/></filter>` +
  `</defs>${body}</svg>`;
const panel = (w, h, r = 18, extra = '') =>
  `<rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="${r}" fill="url(#pbg)" stroke="${T.violet}" stroke-opacity=".38"/>${extra}`;
const panelGrad = `<linearGradient id="pbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${T.panel}"/><stop offset="1" stop-color="${T.bg}"/></linearGradient>`;

// orbit sampling: depth d=sin(theta) (+1 = nearest the viewer)
function orbitSamples(a, b, tiltDeg, phase, n = 48) {
  const t = (tiltDeg * Math.PI) / 180; const out = [];
  for (let k = 0; k <= n; k++) {
    const th = phase + (2 * Math.PI * k) / n; const x = a * Math.cos(th); const y = b * Math.sin(th);
    out.push({ x: x * Math.cos(t) - y * Math.sin(t), y: x * Math.sin(t) + y * Math.cos(t), d: Math.sin(th) });
  }
  return out;
}
function orbiter(inner, { cx, cy, a, b, tilt = 0, phase = 0, dur, scaleAmp = 0.22, opAmp = 0.45 }) {
  const p = orbitSamples(a, b, tilt, phase);
  const tr = p.map((q) => `${f(cx + q.x)} ${f(cy + q.y)}`).join(';');
  const sc = p.map((q) => f(1 + scaleAmp * q.d)).join(';');
  const op = p.map((q) => f(1 - (opAmp * (1 - q.d)) / 2)).join(';');
  const rep = `dur="${dur}s" repeatCount="indefinite"`;
  return `<g><animateTransform attributeName="transform" type="translate" values="${tr}" ${rep}/>` +
    `<g><animateTransform attributeName="transform" type="scale" values="${sc}" ${rep}/>` +
    `<g><animate attributeName="opacity" values="${op}" ${rep}/>${inner}</g></g></g>`;
}
const ellipsePath = (cx, cy, a, b) => `M${f(cx + a)} ${f(cy)} A${a} ${b} 0 1 1 ${f(cx - a)} ${f(cy)} A${a} ${b} 0 1 1 ${f(cx + a)} ${f(cy)}`;
function spiralPath(r0, r1, th0, sweep, n = 36) {
  let d = '';
  for (let i = 0; i <= n; i++) { const u = i / n; const r = r0 + (r1 - r0) * Math.pow(u, 0.8); const th = th0 + sweep * u; d += `${i ? 'L' : 'M'}${f(r * Math.cos(th))} ${f(r * Math.sin(th))}`; }
  return d;
}

// ---------- tech logos ----------
const LANG_ICONS = {
  JavaScript: ['javascript'], TypeScript: ['typescript'], Python: ['python'], Java: ['openjdk', 'java'], C: ['c'], 'C++': ['cplusplus'],
  'C#': ['csharp'], HTML: ['html5'], CSS: ['css3', 'css'], Go: ['go'], Rust: ['rust'], PHP: ['php'], Ruby: ['ruby'], Kotlin: ['kotlin'],
  Swift: ['swift'], Shell: ['gnubash'], 'Jupyter Notebook': ['jupyter'], Dart: ['dart'], Vue: ['vuedotjs'], SCSS: ['sass'],
  Dockerfile: ['docker'], TeX: ['latex'], R: ['r'], Lua: ['lua'], Scala: ['scala'],
};
const ICON_CACHE_FILE = path.join(ROOT, 'data', 'icons-cache.json');
let iconCache = {};
try { iconCache = JSON.parse(await fs.readFile(ICON_CACHE_FILE, 'utf8')); } catch { /* first run */ }
async function iconPath(slugs) {
  for (const s of slugs) {
    if (iconCache[s]) return iconCache[s];
    if (PLACEHOLDER) continue;
    try {
      const res = await fetch(`https://cdn.jsdelivr.net/npm/simple-icons@13/icons/${s}.svg`);
      if (!res.ok) continue;
      const txt = await res.text();
      const d = [...txt.matchAll(/<path[^>]*\sd="([^"]+)"/g)].map((m) => m[1]).join(' ');
      if (d) { iconCache[s] = d; return d; }
    } catch { /* try next slug */ }
  }
  return null;
}
const normTech = (t) => (typeof t === 'string' ? { name: t, slugs: [t.toLowerCase()] } : { name: t.name, slugs: t.slugs || [String(t.slug || t.name).toLowerCase()] });

// ---------- GitHub API ----------
async function api(url, opts = {}) {
  const res = await fetch(url, { ...opts, headers: { 'User-Agent': 'black-hole-profile', Accept: 'application/vnd.github+json', ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}), ...(opts.headers || {}) } });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
  return res.json();
}
async function gql(query, variables) {
  const r = await api('https://api.github.com/graphql', { method: 'POST', body: JSON.stringify({ query, variables }), headers: { 'Content-Type': 'application/json' } });
  if (r.errors) throw new Error(JSON.stringify(r.errors));
  return r.data;
}
const warn = (m) => console.warn('warning:', m);

async function collect() {
  const d = { placeholder: false, name: null, stats: {}, calendar: null, projects: [], techRaw: [] };
  const u = await api(`https://api.github.com/users/${USER}`);
  d.name = u.name || u.login; d.stats.repos = u.public_repos;

  // repos (owned, public)
  let repos = [];
  for (let p = 1; p <= 5; p++) {
    const page = await api(`https://api.github.com/users/${USER}/repos?per_page=100&type=owner&sort=pushed&page=${p}`);
    repos = repos.concat(page); if (page.length < 100) break;
  }
  const own = repos.filter((r) => !r.fork);
  d.stats.stars = own.reduce((s, r) => s + r.stargazers_count, 0);

  // languages across the 30 most recently pushed repos
  const langBytes = {};
  for (const r of own.slice(0, 30)) {
    try { const l = await api(`https://api.github.com/repos/${USER}/${r.name}/languages`); for (const [k, v] of Object.entries(l)) langBytes[k] = (langBytes[k] || 0) + v; } catch (e) { warn(e.message); }
  }
  d.techRaw = Object.entries(langBytes).sort((a, b) => b[1] - a[1]).map(([k]) => k);

  // collaborators = distinct other people who contributed to the owner's repos
  const collab = new Set();
  for (const r of own.slice(0, 30)) {
    try { const c = await api(`https://api.github.com/repos/${USER}/${r.name}/contributors?per_page=100`); for (const x of c || []) if (x.login && x.login.toLowerCase() !== USER.toLowerCase() && x.type !== 'Bot') collab.add(x.login); } catch (e) { warn(e.message); }
  }
  d.stats.collaborators = collab.size;

  // GraphQL: calendar, lifetime commits, pinned repos
  try {
    const year0 = new Date(u.created_at).getUTCFullYear(); const now = new Date(); const years = [];
    for (let y = year0; y <= now.getUTCFullYear(); y++) years.push(y);
    const yq = years.map((y) => `y${y}: contributionsCollection(from:"${y}-01-01T00:00:00Z", to:"${y === now.getUTCFullYear() ? now.toISOString() : y + '-12-31T23:59:59Z'}"){ totalCommitContributions }`).join(' ');
    const g = await gql(`query($login:String!){ user(login:$login){
      contributionsCollection{ contributionCalendar{ totalContributions weeks{ contributionDays{ date weekday contributionCount contributionLevel } } } }
      pinnedItems(first:6, types:REPOSITORY){ nodes{ ... on Repository{ name description url homepageUrl primaryLanguage{ name } } } }
      ${yq} } }`, { login: USER });
    const cal = g.user.contributionsCollection.contributionCalendar;
    const lv = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
    d.calendar = { total: cal.totalContributions, weeks: cal.weeks.map((w) => w.contributionDays.map((x) => ({ date: x.date, wd: x.weekday, n: x.contributionCount, l: lv[x.contributionLevel] ?? 0 }))) };
    d.stats.commits = years.reduce((s, y) => s + (g.user['y' + y]?.totalCommitContributions || 0), 0);
    d.pinned = (g.user.pinnedItems.nodes || []).filter(Boolean).map((n) => ({ name: n.name, desc: n.description, url: n.homepageUrl || n.url, lang: n.primaryLanguage?.name }));
  } catch (e) { warn('GraphQL unavailable (' + e.message.slice(0, 120) + ')'); d.stats.commits = null; }

  // projects
  const pick = [...(cfg.projects.manual?.length ? cfg.projects.manual.map((m) => ({ name: m.name, desc: m.description, url: m.url, lang: m.language })) : (d.pinned || []))];
  if (pick.length < 3) {
    const have = new Set(pick.map((p) => p.name));
    const extra = own.filter((r) => !have.has(r.name) && r.name.toLowerCase() !== USER.toLowerCase())
      .sort((a, b) => b.stargazers_count - a.stargazers_count || new Date(b.pushed_at) - new Date(a.pushed_at));
    for (const r of extra) { if (pick.length >= 3) break; pick.push({ name: r.name, desc: r.description, url: r.html_url, lang: r.language }); }
  }
  d.projects = pick.slice(0, 3);
  return d;
}

function placeholderData() {
  const profile = `https://github.com/${USER}?tab=repositories`;
  const r = rng(29); const weeks = []; const start = new Date(Date.UTC(2025, 11, 7));
  for (let w = 0; w < 53; w++) {
    const days = [];
    for (let k = 0; k < 7; k++) { const dt = new Date(start.getTime() + (w * 7 + k) * 864e5); const v = r(); const l = v < 0.5 ? 0 : v < 0.7 ? 1 : v < 0.85 ? 2 : v < 0.95 ? 3 : 4; days.push({ date: dt.toISOString().slice(0, 10), wd: k, n: l, l }); }
    weeks.push(days);
  }
  return {
    placeholder: true, name: cfg.nameFallback || USER, stats: { commits: null, repos: null, stars: null, collaborators: null },
    calendar: { total: null, weeks },
    projects: [1, 2, 3].map((i) => ({ name: `Pinned repo ${i}`, desc: 'Your pinned repositories appear here after the first workflow run.', url: profile, lang: ['JavaScript', 'Python', null][i - 1] })),
    techRaw: [], pinned: [],
  };
}

// ---------- asset builders ----------
function starfield(w, h, count, seed) {
  const r = rng(seed); let s = '';
  for (let i = 0; i < count; i++) {
    const x = f(r() * w), y = f(r() * h), rad = f(0.5 + r() * 0.9), lo = f(0.15 + r() * 0.25), dur = f(2 + r() * 4), beg = f(-r() * 6);
    s += `<circle cx="${x}" cy="${y}" r="${rad}" fill="${r() > 0.7 ? T.lav : '#fff'}" opacity="${lo}"><animate attributeName="opacity" values="${lo};1;${lo}" dur="${dur}s" begin="${beg}s" repeatCount="indefinite"/></circle>`;
  }
  return s;
}

function heroRight(d, techNames) {
  const W = 590, H = 330, cx = 295, cy = 165, tilt = -14, R = 48;
  const r = rng(7);
  const defs = panelGrad +
    `<clipPath id="pclip"><rect width="${W}" height="${H}" rx="18"/></clipPath>` +
    `<radialGradient id="halo" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${T.orange}" stop-opacity=".5"/><stop offset=".22" stop-color="${T.pink}" stop-opacity=".28"/><stop offset=".5" stop-color="${T.violet}" stop-opacity=".14"/><stop offset="1" stop-color="${T.violet}" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="disk" cx=".5" cy=".5" r=".5"><stop offset=".2" stop-color="#fff7e6"/><stop offset=".28" stop-color="#fdba74"/><stop offset=".4" stop-color="${T.pink}"/><stop offset=".6" stop-color="${T.neon}" stop-opacity=".85"/><stop offset=".85" stop-color="#5b21b6" stop-opacity=".45"/><stop offset="1" stop-color="#5b21b6" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="arch" x1="0" x2="1"><stop offset="0" stop-color="${T.pink}"/><stop offset=".5" stop-color="#fff2d9"/><stop offset="1" stop-color="${T.orange}"/></linearGradient>` +
    `<radialGradient id="void" cx=".5" cy=".5" r=".5"><stop offset=".8" stop-color="#000"/><stop offset="1" stop-color="#0b0614"/></radialGradient>` +
    `<clipPath id="back"><rect x="0" y="0" width="${W}" height="${cy}"/></clipPath><clipPath id="front"><rect x="0" y="${cy}" width="${W}" height="${H}"/></clipPath>`;
  // streak rings that "rotate" through animated dash offsets
  const ring = (rx, color, dash, dur, sw, op) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${f(rx * 0.17)}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-opacity="${op}" stroke-dasharray="${dash}" stroke-linecap="round"><animate attributeName="stroke-dashoffset" from="0" to="-${dash.split(' ').reduce((s, x) => s + +x, 0)}" dur="${dur}s" repeatCount="indefinite"/></ellipse>`;
  const diskInner = `<ellipse cx="${cx}" cy="${cy}" rx="205" ry="35" fill="url(#disk)"/>` +
    ring(80, '#fff1d6', '40 26 12 30', 14, 1.6, 0.8) + ring(105, T.orange, '60 20 8 40', 20, 2, 0.6) + ring(135, T.pink, '90 30 14 50', 28, 2, 0.5) +
    ring(165, T.neon, '120 40 10 60', 36, 1.6, 0.45) + ring(190, T.violet, '70 90 20 70', 46, 1.4, 0.4);
  const disk = (id) => `<g transform="rotate(${tilt} ${cx} ${cy})"><g clip-path="url(#${id})">${diskInner}</g></g>`;

  let dust = '';
  for (let i = 0; i < 90; i++) {
    const a = r() * Math.PI * 2, rad = 70 + (r() + r()) * 120; const x = cx + Math.cos(a) * rad * 1.5, y = cy + Math.sin(a) * rad * 0.28 + (r() - 0.5) * 60;
    dust += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(0.4 + r() * 0.9)}" fill="${[T.pink, T.neon, T.orange][i % 3]}" opacity="${f(0.12 + r() * 0.25)}"/>`;
  }
  let warp = '';
  for (let dy = -150; dy <= 150; dy += 50) {
    if (dy === 0) continue; const y = cy + dy, off = Math.sign(dy) * 55 * Math.exp(-Math.abs(dy) / 70);
    warp += `<path d="M0 ${y} C 190 ${y} 235 ${y + off} ${cx} ${y + off} S 400 ${y} ${W} ${y}" fill="none" stroke="${T.violet}" stroke-opacity=".13"/>`;
  }
  // orbits + badges
  const orbits = [{ a: 262, b: 66, tilt, dur: 44 }, { a: 222, b: 128, tilt: 24, dur: 60 }];
  const labels = [...(cfg.interests || []).slice(0, 3), ...techNames.slice(0, 4)].slice(0, 7);
  const orbitDraw = orbits.map((o) => `<ellipse cx="${cx}" cy="${cy}" rx="${o.a}" ry="${o.b}" transform="rotate(${o.tilt} ${cx} ${cy})" fill="none" stroke="${T.neon}" stroke-opacity=".28" stroke-dasharray="2 6"/>`).join('');
  const split = Math.ceil(labels.length / 2); let badges = '';
  labels.forEach((t, i) => {
    const o = orbits[i < split ? 0 : 1]; const group = i < split ? split : labels.length - split; const idx = i < split ? i : i - split;
    const w = Math.round(t.length * 6.4 + 30);
    const pill = `<rect x="${-w / 2}" y="-12" width="${w}" height="24" rx="12" fill="#120C1F" stroke="${T.violet}" stroke-opacity=".85"/><circle cx="${-w / 2 + 12}" cy="0" r="3" fill="${T.neon}" filter="url(#glow)"/><text x="${f(-w / 2 + 21)}" y="4" font-family="${FONT}" font-size="11" fill="${T.lav}">${esc(t)}</text>`;
    badges += orbiter(pill, { cx, cy, a: o.a, b: o.b, tilt: o.tilt, phase: (2 * Math.PI * idx) / group + (i < split ? 0.4 : 1.2), dur: o.dur });
  });
  // particles drifting in towards the hole
  let parts = '';
  for (let i = 0; i < 14; i++) {
    const th0 = r() * Math.PI * 2, r0 = 190 + r() * 90, dur = f(7 + r() * 6), beg = f(-r() * 10);
    parts += `<circle r="${f(0.9 + r() * 1.2)}" fill="${i % 2 ? '#fff' : T.neon}"><animateMotion dur="${dur}s" begin="${beg}s" repeatCount="indefinite" path="${spiralPath(r0, R + 6, th0, 2.2)}"/><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.15;.8;1" dur="${dur}s" begin="${beg}s" repeatCount="indefinite"/></circle>`;
  }
  const body =
    `<g clip-path="url(#pclip)"><rect width="${W}" height="${H}" fill="${T.bg}"/>` +
    `<ellipse cx="80" cy="40" rx="190" ry="110" fill="${T.violet}" opacity=".07" filter="url(#blur6)"/><ellipse cx="520" cy="300" rx="190" ry="90" fill="${T.pink}" opacity=".06" filter="url(#blur6)"/>` +
    starfield(W, H, 85, 11) + warp + dust +
    `<circle cx="${cx}" cy="${cy}" r="180" fill="url(#halo)"><animate attributeName="r" values="170;195;170" dur="7s" repeatCount="indefinite"/><animate attributeName="opacity" values=".8;1;.8" dur="7s" repeatCount="indefinite"/></circle>` +
    orbitDraw + disk('back') +
    `<g transform="rotate(${tilt} ${cx} ${cy})"><path d="M${cx - 62} ${cy} A62 60 0 0 1 ${cx + 62} ${cy}" fill="none" stroke="url(#arch)" stroke-width="9" stroke-linecap="round" opacity=".9" filter="url(#glow)"/></g>` +
    `<circle cx="${cx}" cy="${cy}" r="${R + 3}" fill="none" stroke="#fff2d9" stroke-opacity=".75" stroke-width="1.6" filter="url(#glow)"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#void)"/>` +
    disk('front') +
    `<g transform="rotate(${tilt} ${cx} ${cy})"><path d="M${cx - 56} ${cy + 3} A56 54 0 0 0 ${cx + 56} ${cy + 3}" fill="none" stroke="url(#arch)" stroke-width="3" stroke-linecap="round" opacity=".55"/></g>` +
    `<g transform="translate(${cx} ${cy})">${parts}</g>` + badges + `</g>` +
    `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="18" fill="none" stroke="${T.violet}" stroke-opacity=".38"/>`;
  return svg(W, H, body, defs);
}

function heroLeft(d) {
  const W = 400, H = 300; const name = d.name;
  const size = clamp(Math.floor(340 / (Math.max(name.length, 1) * 0.6)), 26, 52);
  const nameY = Math.round(50 + size * 0.95 + 6); const desc = wrap(cfg.description, 40, 5); const tag = wrap(cfg.tagline, 34, 2);
  const dy0 = nameY + 30; const tagY = dy0 + desc.length * 19 + 14;
  const defs = panelGrad + `<clipPath id="hl"><rect width="${W}" height="${H}" rx="18"/></clipPath>` +
    `<linearGradient id="ng" x1="0" x2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="${T.lav}"/><stop offset="1" stop-color="${T.neon}"/></linearGradient>` +
    `<linearGradient id="bar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.neon}"/><stop offset="1" stop-color="${T.violet}"/></linearGradient>`;
  const body = panel(W, H) + `<g clip-path="url(#hl)">` +
    `<ellipse cx="40" cy="30" rx="150" ry="70" fill="${T.violet}" opacity=".10" filter="url(#blur6)"/></g>` +
    `<text x="28" y="48" font-family="${FONT}" font-size="15" fill="${T.mute}">${esc(cfg.greeting || "Hi, I'm")}</text>` +
    `<text x="26" y="${nameY}" font-family="${FONT}" font-size="${size}" font-weight="800" fill="url(#ng)" filter="url(#glow)">${esc(name)}</text>` +
    desc.map((l, i) => `<text x="28" y="${dy0 + i * 19}" font-family="${FONT}" font-size="13" fill="${T.lav}" fill-opacity=".88">${esc(l)}</text>`).join('') +
    `<rect x="28" y="${tagY - 13}" width="3" height="${tag.length * 18 + 2}" rx="1.5" fill="url(#bar)"><animate attributeName="opacity" values=".6;1;.6" dur="4s" repeatCount="indefinite"/></rect>` +
    tag.map((l, i) => `<text x="42" y="${tagY + i * 18}" font-family="${FONT}" font-size="13" font-style="italic" fill="${T.neon}">${esc(l)}</text>`).join('');
  return svg(W, H, body, defs);
}

function button(label, primary) {
  const W = 112, H = 38; const id = primary ? 'bp' : 'bs';
  const defs = `<linearGradient id="${id}" x1="0" x2="1"><stop offset="0" stop-color="${T.violet}"/><stop offset="1" stop-color="${T.neon}"/></linearGradient>`;
  const body = primary
    ? `<rect x="3" y="3" width="${W - 6}" height="${H - 6}" rx="${(H - 6) / 2}" fill="url(#${id})" filter="url(#glow)"/><text x="${W / 2}" y="24" text-anchor="middle" font-family="${FONT}" font-size="11" font-weight="700" fill="#fff">${esc(label)}</text>`
    : `<rect x="3.5" y="3.5" width="${W - 7}" height="${H - 7}" rx="${(H - 7) / 2}" fill="#0d0916" fill-opacity=".85" stroke="${T.violet}" stroke-opacity=".8"/><text x="${W / 2}" y="24" text-anchor="middle" font-family="${FONT}" font-size="11" font-weight="600" fill="${T.lav}">${esc(label)}</text>`;
  return svg(W, H, body, defs);
}

function statsBar(d) {
  const W = 1000, H = 100;
  const items = [
    ['Total commits', d.stats.commits, '<circle cx="12" cy="12" r="4"/><path d="M1 12h7M16 12h7"/>'],
    ['Public repositories', d.stats.repos, '<path d="M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2z"/><path d="M5 18a2 2 0 0 1 2-2h12"/>'],
    ['Repository stars', d.stats.stars, '<polygon points="12,3 14.7,9 21,9.6 16.2,13.8 17.7,20 12,16.7 6.3,20 7.8,13.8 3,9.6 9.3,9"/>'],
    ['Collaborators', d.stats.collaborators, '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><circle cx="17.5" cy="9" r="2.8"/><path d="M16.5 14.2c3 .2 5 2 5 5"/>'],
  ];
  const defs = panelGrad + `<clipPath id="sc"><rect width="${W}" height="${H}" rx="18"/></clipPath><linearGradient id="sw" x1="0" x2="1"><stop offset="0" stop-color="${T.neon}" stop-opacity="0"/><stop offset=".5" stop-color="${T.neon}"/><stop offset="1" stop-color="${T.neon}" stop-opacity="0"/></linearGradient>`;
  let body = panel(W, H) + `<g clip-path="url(#sc)"><rect x="-240" y="0" width="240" height="2" fill="url(#sw)"><animateTransform attributeName="transform" type="translate" from="0 0" to="1240 0" dur="9s" repeatCount="indefinite"/></rect></g>`;
  items.forEach(([label, val, icon], i) => {
    const x0 = i * 250;
    body += `<g transform="translate(${x0 + 46} 30) scale(1.5)" fill="none" stroke="${T.lav}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" opacity=".9">${icon}</g>` +
      `<text x="${x0 + 94}" y="52" font-family="${FONT}" font-size="30" font-weight="800" fill="#fff">${fmt(val)}</text>` +
      `<text x="${x0 + 95}" y="72" font-family="${FONT}" font-size="12" fill="${T.mute}">${esc(label)}</text>`;
    if (i) body += `<line x1="${x0}" y1="26" x2="${x0}" y2="74" stroke="${T.violet}" stroke-opacity=".28"/>`;
  });
  return svg(W, H, body, defs);
}

async function techStack(d) {
  const W = 440, H = 276, cx = 220, cy = 166, a = 182, b = 64;
  const list = [];
  const seen = new Set();
  const add = (t) => { const k = t.name.toLowerCase(); if (!seen.has(k) && !(cfg.tech.exclude || []).map((x) => x.toLowerCase()).includes(k)) { seen.add(k); list.push(t); } };
  (cfg.tech.include || []).map(normTech).forEach(add);
  if (d.placeholder) ['JavaScript', 'Python', 'HTML', 'CSS', 'Git'].forEach((n) => add({ name: n, slugs: LANG_ICONS[n] || [n.toLowerCase()] }));
  else if (cfg.tech.autoDetect) d.techRaw.forEach((n) => add({ name: n, slugs: LANG_ICONS[n] || [n.toLowerCase().replace(/[^a-z0-9]/g, '')] }));
  const items = list.slice(0, cfg.tech.max || 9);
  const withIcons = []; for (const t of items) withIcons.push({ ...t, d: await iconPath(t.slugs) });
  d.techNames = withIcons.map((t) => t.name);
  const defs = panelGrad + `<clipPath id="tc"><rect width="${W}" height="${H}" rx="18"/></clipPath><radialGradient id="core" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="${T.neon}"/><stop offset=".6" stop-color="${T.violet}"/><stop offset="1" stop-color="#2a1260"/></radialGradient>`;
  const phTxt = d.placeholder ? `<text x="${W / 2}" y="${H - 10}" text-anchor="middle" font-family="${FONT}" font-size="9.5" fill="${T.pink}" fill-opacity=".85">Sample icons — replaced by your real stack on the first workflow run</text>` : '';
  const n = Math.max(withIcons.length, 1);
  let orbit = '';
  withIcons.forEach((t, i) => {
    const glyph = t.d ? `<g transform="translate(-11 -11) scale(.92)"><path d="${t.d}" fill="#EDE9FE"/></g>` : `<text y="4" text-anchor="middle" font-family="${FONT}" font-size="11" font-weight="700" fill="#EDE9FE">${esc(t.name.slice(0, 2))}</text>`;
    const inner = `<circle r="25" fill="none" stroke="${T.neon}" stroke-opacity=".35" filter="url(#blur2)"/><circle r="21" fill="#0d0916" stroke="${T.violet}" stroke-width="1.4"/><title>${esc(t.name)}</title>${glyph}`;
    orbit += orbiter(inner, { cx, cy, a, b, phase: (2 * Math.PI * i) / n + 0.5, dur: 40, scaleAmp: 0.22, opAmp: 0.5 });
  });
  let dots = '';
  for (let i = 0; i < 7; i++) dots += `<circle r="1.8" fill="${i % 2 ? '#fff' : T.neon}" filter="url(#glow)"><animateMotion dur="16s" begin="${f(-i * 2.3)}s" repeatCount="indefinite" path="${ellipsePath(cx, cy, a, b)}"/></circle>`;
  const body = panel(W, H) +
    `<g clip-path="url(#tc)"><ellipse cx="${cx}" cy="${cy + 78}" rx="165" ry="22" fill="${T.violet}" opacity=".35" filter="url(#blur6)"/>` +
    `<ellipse cx="${cx}" cy="${cy}" rx="${a}" ry="${b}" fill="none" stroke="${T.neon}" stroke-opacity=".38" stroke-dasharray="3 7"/>` +
    `<ellipse cx="${cx}" cy="${cy}" rx="${a - 62}" ry="${b - 24}" fill="none" stroke="${T.violet}" stroke-opacity=".18"/>` +
    `<circle cx="${cx}" cy="${cy}" r="21" fill="url(#core)" filter="url(#glow)"><animate attributeName="r" values="20;23;20" dur="5s" repeatCount="indefinite"/></circle>` +
    dots + orbit + `</g>` +
    `<g transform="translate(22 20)" fill="none" stroke="${T.neon}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 2 8l10 5 10-5z"/><path d="M2 13l10 5 10-5"/></g>` +
    `<text x="54" y="38" font-family="${FONT}" font-size="17" font-weight="700" fill="#fff">Tech Stack</text>` + phTxt;
  return svg(W, H, body, defs);
}

function projectsHeading() {
  const W = 534, H = 48;
  return svg(W, H, panel(W, H, 14) +
    `<g transform="translate(20 12)" fill="none" stroke="${T.neon}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2c3 2 5 6 5 10l-2 3H9l-2-3c0-4 2-8 5-10z"/><circle cx="12" cy="10" r="1.6"/><path d="M9 15l-3 4M15 15l3 4M12 17v4"/></g>` +
    `<text x="52" y="31" font-family="${FONT}" font-size="17" font-weight="700" fill="#fff">Featured Projects</text>`, panelGrad);
}

const PROJ_ICONS = {
  web: '<path d="M8 7 3 12l5 5M16 7l5 5-5 5M14 4l-4 16"/>',
  flask: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3"/><path d="M7.5 15h9"/>',
  term: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l3 3-3 3M12 16h5"/>',
  cube: '<path d="M12 2l9 5v10l-9 5-9-5V7z"/><path d="M12 12l9-5M12 12v10M12 12 3 7"/>',
};
const iconKey = (l) => (['JavaScript', 'TypeScript', 'HTML', 'CSS', 'SCSS', 'Vue'].includes(l) ? 'web' : ['Python', 'Jupyter Notebook', 'R'].includes(l) ? 'flask' : ['C', 'C++', 'Shell', 'Rust', 'Go', 'PureBasic', 'Java'].includes(l) ? 'term' : 'cube');

function projectCard(p, i) {
  const W = 175, H = 215; const name = wrap(p.name, 15, 2); const desc = wrap(p.desc || 'No description yet.', 24, 4);
  const defs = `<linearGradient id="cg${i}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1d1033"/><stop offset="1" stop-color="${T.bg}"/></linearGradient>` +
    `<linearGradient id="tr${i}" x1="0" x2="1"><stop offset="0" stop-color="${T.neon}" stop-opacity="0"/><stop offset=".5" stop-color="#fff"/><stop offset="1" stop-color="${T.neon}" stop-opacity="0"/></linearGradient>`;
  const body = `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="16" fill="url(#cg${i})" stroke="${T.violet}" stroke-opacity=".5"/>` +
    `<rect x="3" y="3" width="${W - 6}" height="${H - 6}" rx="14" fill="none" stroke="${T.violet}" stroke-opacity=".12" stroke-width="3" filter="url(#blur2)"/>` +
    `<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="16" fill="none" stroke="url(#tr${i})" stroke-width="1.6" pathLength="100" stroke-dasharray="14 86"><animate attributeName="stroke-dashoffset" from="0" to="-100" dur="${7 + i}s" repeatCount="indefinite"/></rect>` +
    `<circle cx="${W / 2}" cy="52" r="29" fill="${T.violet}" fill-opacity=".14" stroke="${T.violet}" stroke-opacity=".6"/>` +
    `<g transform="translate(${W / 2 - 19} 33) scale(1.58)" fill="none" stroke="${T.neon}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" filter="url(#glow)">${PROJ_ICONS[iconKey(p.lang)]}</g>` +
    name.map((l, k) => `<text x="14" y="${104 + k * 18}" font-family="${FONT}" font-size="14.5" font-weight="700" fill="#fff">${esc(l)}</text>`).join('') +
    desc.map((l, k) => `<text x="14" y="${104 + name.length * 18 + 4 + k * 14}" font-family="${FONT}" font-size="10.5" fill="${T.mute}">${esc(l)}</text>`).join('') +
    `<g transform="translate(${W - 34} ${H - 34})" fill="none" stroke="${T.neon}" stroke-width="1.8" stroke-linecap="round"><path d="M5 15 15 5M7 5h8v8"/></g>`;
  return svg(W, H, body, defs);
}

function contribution(d) {
  const W = 590, H = 190; const weeks = d.calendar.weeks; const nW = weeks.length;
  const gx = 46, gy = 68, pitch = (W - gx - 20) / 53, cell = pitch - 1.9; const gh = pitch * 7;
  const COL = ['#150f22', '#3a2480', '#6d3fd6', '#9d6bff', '#e0c6ff'];
  const DUR = 26, T0 = 0.06, T1 = 0.9; const xs = gx - 14, xe = gx + nW * pitch + 14;
  const yc = gy + gh / 2, amp = pitch * 2.1;
  const hy = (u) => yc + amp * Math.sin(u * Math.PI * 2 * 2.5);
  // hole path samples
  const keyTimes = [0], vals = [`${f(xs)},${f(yc)}`]; const N = 70;
  for (let k = 0; k <= N; k++) { const u = k / N; keyTimes.push(f(T0 + (T1 - T0) * u)); vals.push(`${f(xs + (xe - xs) * u)},${f(hy(u))}`); }
  keyTimes.push(1); vals.push(`${f(xe)},${f(hy(1))}`);
  const kt = keyTimes.map((x) => +Number(x).toFixed(4)).join(';');
  const r = rng(5); let cells = '';
  weeks.forEach((days, wi) => days.forEach((c) => {
    const cx = gx + wi * pitch + cell / 2, cy = gy + c.wd * pitch + cell / 2;
    if (!c.l) { cells += `<rect x="${f(cx - cell / 2)}" y="${f(cy - cell / 2)}" width="${f(cell)}" height="${f(cell)}" rx="2" fill="${COL[0]}"/>`; return; }
    const u = clamp((cx - xs) / (xe - xs), 0, 1); const tc = T0 + (T1 - T0) * u; const delta = 0.05 + r() * 0.012; const ta = Math.max(0.002, tc - delta);
    const tx = xs + (xe - xs) * u - cx, ty = hy(u) - cy; const col = COL[c.l]; const rep = `dur="${DUR}s" repeatCount="indefinite"`;
    const k5 = [0, ta, tc, 0.95, 1].map((v) => +v.toFixed(4)).join(';');
    cells += `<g transform="translate(${f(cx)} ${f(cy)})"><rect x="${f(-cell / 2)}" y="${f(-cell / 2)}" width="${f(cell)}" height="${f(cell)}" rx="2" fill="${col}">` +
      `<animateTransform attributeName="transform" type="translate" keyTimes="${k5}" values="0 0;0 0;${f(tx)} ${f(ty)};0 0;0 0" ${rep}/>` +
      `<animateTransform attributeName="transform" type="scale" additive="sum" keyTimes="${k5}" values="1;1;0;0;1" ${rep}/>` +
      `<animate attributeName="opacity" keyTimes="${k5}" values="1;1;0;0;1" ${rep}/>` +
      `<animate attributeName="fill" keyTimes="${k5}" values="${col};${col};#fff;#fff;${col}" ${rep}/></rect></g>`;
  }));
  // month + weekday labels
  let labels = ''; let lastM = -1, lastX = -99;
  weeks.forEach((days, wi) => { const m = new Date(days[0].date + 'T00:00:00Z').getUTCMonth(); if (m !== lastM) { const x = gx + wi * pitch; if (x - lastX >= 28) { labels += `<text x="${f(x)}" y="${gy - 8}" font-family="${FONT}" font-size="9.5" fill="${T.mute}">${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m]}</text>`; lastX = x; } lastM = m; } });
  [['Mon', 1], ['Wed', 3], ['Fri', 5]].forEach(([t, k]) => { labels += `<text x="${gx - 8}" y="${f(gy + k * pitch + cell - 1)}" text-anchor="end" font-family="${FONT}" font-size="8.5" fill="${T.mute}">${t}</text>`; });
  // hole + spiralling particles
  let parts = '';
  for (let i = 0; i < 9; i++) { const dur = f(1.6 + r() * 1.2); const th = r() * 6.28; parts += `<circle r="1.1" fill="${T.neon}"><animateMotion dur="${dur}s" begin="${f(-r() * 3)}s" repeatCount="indefinite" path="${spiralPath(30, 9, th, 3.4, 20)}"/><animate attributeName="opacity" values="0;1;0" dur="${dur}s" repeatCount="indefinite"/></circle>`; }
  const hole = `<g><animateMotion dur="${DUR}s" repeatCount="indefinite" calcMode="linear" keyTimes="${kt}" values="${vals.join(';')}"/>` +
    `<g><animate attributeName="opacity" keyTimes="0;.04;.06;.9;.93;1" values="0;0;1;1;0;0" dur="${DUR}s" repeatCount="indefinite"/>` +
    `<circle r="24" fill="url(#hg)"/><g><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="3.5s" repeatCount="indefinite"/><ellipse rx="15" ry="5" fill="none" stroke="url(#hd)" stroke-width="2.2" transform="rotate(-18)"/></g>` +
    `<circle r="7.5" fill="#000" stroke="${T.neon}" stroke-width="1"/>${parts}</g></g>`;
  const defs = panelGrad + `<clipPath id="cc"><rect width="${W}" height="${H}" rx="18"/></clipPath>` +
    `<radialGradient id="hg"><stop offset="0" stop-color="${T.pink}" stop-opacity=".55"/><stop offset=".5" stop-color="${T.violet}" stop-opacity=".25"/><stop offset="1" stop-color="${T.violet}" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="hd" x1="0" x2="1"><stop offset="0" stop-color="${T.orange}"/><stop offset=".5" stop-color="#fff"/><stop offset="1" stop-color="${T.pink}"/></linearGradient>`;
  const sub = d.placeholder ? `<text x="${gx}" y="${H - 14}" font-family="${FONT}" font-size="10" fill="${T.pink}" fill-opacity=".9">Sample pattern — replaced by your real contributions on the first workflow run</text>`
    : `<text x="${gx}" y="${H - 14}" font-family="${FONT}" font-size="11" fill="${T.lav}" fill-opacity=".85">${fmt(d.calendar.total)} contributions in the last year</text>`;
  let legend = `<text x="${W - 20 - 5 * 12 - 28}" y="${H - 14}" text-anchor="end" font-family="${FONT}" font-size="9.5" fill="${T.mute}">Less</text>`;
  COL.forEach((c, k) => { legend += `<rect x="${W - 20 - 5 * 12 - 22 + k * 12}" y="${H - 23}" width="9" height="9" rx="2" fill="${c}"/>`; });
  legend += `<text x="${W - 20 - 4}" y="${H - 14}" text-anchor="end" font-family="${FONT}" font-size="9.5" fill="${T.mute}" dx="0"></text><text x="${W - 20}" y="${H - 14}" text-anchor="end" font-family="${FONT}" font-size="9.5" fill="${T.mute}">More</text>`;
  const body = panel(W, H) + `<g clip-path="url(#cc)">` +
    `<g transform="translate(22 18)" fill="none" stroke="${T.neon}" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(-20 12 12)"/></g>` +
    `<text x="54" y="36" font-family="${FONT}" font-size="17" font-weight="700" fill="#fff">Contribution Black Hole</text>` + labels + cells + hole + `</g>` + sub + legend;
  return svg(W, H, body, defs);
}

function exploring() {
  const W = 390, H = 190; const rows = (cfg.exploring || []).slice(0, 5); const DUR = 14, x0 = 20, TW = 350;
  const defs = panelGrad + `<linearGradient id="pf" x1="0" x2="1"><stop offset="0" stop-color="${T.violet}"/><stop offset="1" stop-color="${T.lav}"/></linearGradient>` +
    `<linearGradient id="sh" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`;
  let body = panel(W, H) +
    `<g transform="translate(22 18)" fill="none" stroke="${T.neon}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12h3l2-6 4 12 3-9 2 3h6"/></g>` +
    `<text x="54" y="36" font-family="${FONT}" font-size="17" font-weight="700" fill="#fff">Currently Exploring</text>`;
  rows.forEach((row, i) => {
    const y = 66 + i * 25; const pct = clamp(Math.round(row.percent), 0, 100); const w = f((TW * pct) / 100);
    const rep = `dur="${DUR}s" repeatCount="indefinite"`; const kw = 'keyTimes="0;.14;.96;1"';
    const s0 = f(0.3 + i * 0.05), s1 = f(s0 + 0.15);
    body += `<text x="${x0}" y="${y}" font-family="${FONT}" font-size="12" fill="${T.lav}">${esc(row.name)}</text>` +
      `<text x="${x0 + TW}" y="${y}" text-anchor="end" font-family="${FONT}" font-size="12" font-weight="700" fill="${T.neon}">${pct}%</text>` +
      `<rect x="${x0}" y="${y + 7}" width="${TW}" height="5" rx="2.5" fill="#1d1430"/>` +
      `<clipPath id="bc${i}"><rect x="${x0}" y="${y + 4}" width="0" height="11"><animate attributeName="width" ${kw} values="0;${w};${w};${w}" ${rep}/></rect></clipPath>` +
      `<g><animate attributeName="opacity" keyTimes="0;.96;1" values="1;1;0" ${rep}/>` +
      `<rect x="${x0}" y="${y + 7}" width="0" height="5" rx="2.5" fill="url(#pf)"><animate attributeName="width" ${kw} values="0;${w};${w};${w}" ${rep}/></rect>` +
      `<circle cx="${x0}" cy="${y + 9.5}" r="3.2" fill="${T.lav}" filter="url(#glow)"><animate attributeName="cx" ${kw} values="${x0};${f(x0 + +w)};${f(x0 + +w)};${f(x0 + +w)}" ${rep}/></circle>` +
      `<g clip-path="url(#bc${i})"><rect x="-60" y="${y + 7}" width="60" height="5" fill="url(#sh)"><animate attributeName="x" keyTimes="0;${s0};${s1};1" values="-60;-60;${f(TW)};${f(TW)}" ${rep}/></rect></g></g>`;
  });
  return svg(W, H, body, defs);
}

// ---------- README ----------
function readme(d) {
  const L = cfg.links; const nm = esc(d.name);
  const cards = d.projects.map((p, i) => `<a href="${esc(p.url)}"><img src="assets/project-${i + 1}.svg" width="17.5%" alt="${esc(p.name)}"></a>`).join('\n');
  return `<!-- Generated by scripts/generate.mjs from config.json. Edit config.json, not this file. -->
<div>
<img src="assets/hero-right.svg" align="right" width="59%" alt="A black hole with technology badges orbiting its accretion disk">
<img src="assets/hero-left.svg" width="40%" alt="Hi, I'm ${nm}">
<br>
<a href="${esc(L.explore)}"><img src="assets/btn-explore.svg" width="104" alt="Explore Projects"></a>
<a href="${esc(L.github)}"><img src="assets/btn-github.svg" width="104" alt="My GitHub"></a>
<a href="${esc(L.portfolio)}"><img src="assets/btn-portfolio.svg" width="104" alt="Portfolio"></a>
<br clear="all">
</div>

<img src="assets/stats.svg" width="100%" alt="GitHub statistics: commits, repositories, stars and collaborators">

<a name="featured-projects"></a>
<div>
<img src="assets/techstack.svg" align="left" width="43.5%" alt="Tech stack icons orbiting a core">
&nbsp;&nbsp;<img src="assets/projects-heading.svg" width="53.4%" alt="Featured Projects">
<br>
&nbsp;&nbsp;${cards.replace(/\n/g, '\n')}
<br clear="all">
</div>

<div>
<img src="assets/contrib.svg" width="59%" alt="Contribution graph where a miniature black hole consumes active cells">
<img src="assets/exploring.svg" width="39%" alt="Topics currently being explored">
</div>
`;
}

// ---------- main ----------
await fs.mkdir(ASSETS, { recursive: true });
await fs.mkdir(path.join(ROOT, 'data'), { recursive: true });
let data;
if (PLACEHOLDER) data = placeholderData();
else { try { data = await collect(); } catch (e) { console.error('Could not collect GitHub data:', e.message); console.error('Existing assets were left untouched.'); process.exit(1); } }
if (cfg.name && cfg.name !== 'auto') data.name = cfg.name;

const out = {};
out['techstack.svg'] = await techStack(data);
out['hero-right.svg'] = heroRight(data, data.techNames || []);
out['hero-left.svg'] = heroLeft(data);
out['btn-explore.svg'] = button('Explore Projects', true);
out['btn-github.svg'] = button('My GitHub', false);
out['btn-portfolio.svg'] = button('Portfolio', false);
out['stats.svg'] = statsBar(data);
out['projects-heading.svg'] = projectsHeading();
data.projects.forEach((p, i) => { out[`project-${i + 1}.svg`] = projectCard(p, i + 1); });
out['contrib.svg'] = data.calendar ? contribution(data) : null;
if (!out['contrib.svg']) { warn('No contribution data; keeping previous contrib.svg'); delete out['contrib.svg']; }
out['exploring.svg'] = exploring();
for (const [k, v] of Object.entries(out)) await fs.writeFile(path.join(ASSETS, k), v);
await fs.writeFile(ICON_CACHE_FILE, JSON.stringify(iconCache, null, 1));
if (cfg.manageReadme !== false) await fs.writeFile(path.join(ROOT, 'README.md'), readme(data));
const sizes = await Promise.all(Object.keys(out).map(async (k) => `${k} ${(Buffer.byteLength(out[k]) / 1024).toFixed(1)}kB`));
console.log(`${PLACEHOLDER ? 'placeholder' : 'live'} build for ${USER}:`, sizes.join(', '));
