// JOB 2: find washes we don't have, from free public sources. Changes nothing in the database.
//   node scripts/maintenance/find-new-washes.mjs [--run NAME] [--max 150]
// 1. gather: OpenStreetMap + chain lists that state the wash type   2. drop what we already have
// 3. read each lead on Google Maps   4. sort by strength of evidence → leads-checked.json
import fs from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { all, retry, sleep, digits, placeId, mapsPoint } from './lib.mjs';

const arg = (f, d) => { const i = process.argv.indexOf(f); return i < 0 ? d : process.argv[i + 1]; };
const RUN = arg('--run', `find-${new Date().toISOString().slice(0, 10)}`), MAX = +arg('--max', 150);
const DIR = `scripts/discovery-output/${RUN}`; fs.mkdirSync(DIR, { recursive: true });
const file = n => `${DIR}/${n}`, save = (n, v) => fs.writeFileSync(file(n), JSON.stringify(v, null, 1));
const UA = { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36' };
const get = (u, o = {}) => retry(u, { ...o, headers: { ...UA, ...o.headers } });
const TOUCHLESS = /touch[- ]?(less|free)|laser ?wash|brushless|no[- ]touch/i;
// Tunnel and brush chains: never touchless, not worth reading.
const TUNNEL = /tidal wave|whistle express|mister car|quick quack|tommy'?s express|take 5|\bzips\b|modwash|club car wash|crew car|autobell|go car wash|express car wash|tunnel|caliber|super ?star car|el car wash|big dan|rocket|flagship|detail|hand (car )?wash|truck wash|blue beacon|dog wash/i;

// ── sources: each returns { src, ref, name, address, city, state, zip, lat, lng, phone, type } ──
async function kwikTrip() {
  const page = await (await get('https://www.kwiktrip.com/maps-downloads')).text();
  const pdf = page.match(/href="([^"]*Car-?Wash[^"]*\.pdf)"/i)?.[1]; if (!pdf) throw Error('wash list not found');
  fs.writeFileSync(file('kwiktrip.pdf'), Buffer.from(await (await get(new URL(pdf, 'https://www.kwiktrip.com'))).arrayBuffer()));
  const xml = execFileSync('pdftotext', ['-bbox', file('kwiktrip.pdf'), '-'], { maxBuffer: 1e8 }).toString();
  const AB = { Wisconsin: 'WI', Minnesota: 'MN', Iowa: 'IA', Illinois: 'IL', Michigan: 'MI', 'South Dakota': 'SD', 'North Dakota': 'ND', Missouri: 'MO', Nebraska: 'NE' };
  const COL = [21.6, 137.8, 254.1, 370.3, 486.5], list = []; let state = null, city = null; // the PDF has five columns
  xml.split('<page ').slice(1).forEach((pg, pn) => {
    const W = [...pg.matchAll(/xMin="([\d.]+)" yMin="([\d.]+)"[^>]*>([^<]*)</g)].map(m => ({ x: +m[1], y: +m[2], t: m[3].replace(/&amp;/g, '&').replace(/&apos;|’/g, "'") }));
    COL.forEach((sx, ci) => {
      const C = W.filter(w => w.x >= sx - 3 && w.x < (COL[ci + 1] ?? 999) - 3 && (pn || w.y > 88)).sort((a, b) => a.y - b.y || a.x - b.x);
      const marks = C.filter(w => /^(SW|TF)$/.test(w.t) && w.x > sx + 45), used = new Set(), rows = [];
      for (const w of C.filter(w => !marks.includes(w))) { const l = rows.at(-1); l && Math.abs(l.y - w.y) < 1.8 ? l.w.push(w) : rows.push({ y: w.y, w: [w] }); }
      for (const r of rows) {
        const t = r.w.sort((a, b) => a.x - b.x).map(w => w.t).join(' '); if (AB[t]) { state = AB[t]; continue; }
        const near = marks.filter(k => Math.abs(k.y - r.y) < 2.6 && !used.has(k)); near.forEach(k => used.add(k));
        near.length ? list.push({ state, city, addr: t, tf: near.some(k => k.t === 'TF') }) : city = t;
      }
    });
  });
  if (list.length < 400) throw Error(`only ${list.length} rows read, layout has changed`);
  const geo = (await (await get('https://data.alltheplaces.xyz/runs/latest/output/kwik_trip.geojson')).json()).features;
  const stores = geo.map(f => ({ ref: String(f.properties.ref), a: f.properties['addr:street_address'] || '', city: f.properties['addr:city'] || '', state: f.properties['addr:state'], zip: f.properties['addr:postcode'], phone: f.properties.phone, wash: f.properties.car_wash === 'yes', lat: f.geometry?.coordinates[1], lng: f.geometry?.coordinates[0] }));
  const type = new Map();
  for (const x of list) {
    const t = new Set(words(x.addr).slice(1)), best = stores.filter(s => s.state === x.state && words(s.a)[0] === words(x.addr)[0])
      .map(s => [words(s.a).slice(1).filter(w => t.has(w)).length + (same(s.city, x.city) ? 2 : 0), s]).sort((a, b) => b[0] - a[0])[0];
    if (best?.[0] >= 2) type.set(best[1].ref, x.tf ? 'touchless' : 'soft');
  }
  return stores.filter(s => s.wash || type.get(s.ref) === 'touchless').map(s => ({ src: 'Kwik Trip official list', ref: s.ref, name: s.state === 'IA' || s.state === 'IL' ? 'Kwik Star' : 'Kwik Trip', address: s.a, city: s.city, state: s.state, zip: s.zip, lat: s.lat, lng: s.lng, phone: s.phone, type: type.get(s.ref) || 'unknown', chain: /kwik/i }));
}
async function johnnys() {
  const j = await (await get('https://johnnysmarkets.com/wp-admin/admin-ajax.php', { method: 'POST', body: new URLSearchParams({ action: 'get_all_stores' }) })).json();
  return Object.values(j).filter(s => /car wash/i.test(s.de)).map(s => ({ src: "Johnny's Markets list", ref: s.ID, name: "Johnny's Markets", address: s.st, city: s.ct.trim(), state: s.rg, zip: s.zp, lat: +s.lat, lng: +s.lng, phone: s.te, type: /touchless/i.test(s.de) ? 'touchless' : /car wash - touch\b/i.test(s.de) ? 'soft' : 'unknown', chain: /johnny|shell/i }));
}
async function terribles() {
  const j = await (await get('https://www.terribles.com/wp-admin/admin-ajax.php?action=asl_load_stores&load_all=1&layout=1')).json();
  return j.filter(s => String(s.categories).split(',').includes('38')).map(s => ({ src: "Terrible's list", ref: s.id, name: "Terrible's Car Wash", address: s.street, city: s.city, state: s.state, zip: s.postal_code, lat: +s.lat, lng: +s.lng, phone: s.phone, type: 'touchless', chain: /terrible/i })); // 38 = Touch Free
}
async function osm() {
  const q = '[out:json][timeout:150];area["ISO3166-1"="US"][admin_level=2]->.a;nwr["amenity"="car_wash"](area.a);out tags center;';
  const j = await (await get('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: q }), headers: { 'User-Agent': 'carwash-directory-check/1.0' } })).json();
  if (j.elements.length < 15000) throw Error(`only ${j.elements.length} washes returned`);
  return j.elements.filter(e => e.tags.name).map(e => {
    const t = e.tags, says = TOUCHLESS.test([t.name, t.description, t.operator, t.brand].join(' ')) || /yes|only/.test(t.touchless + ' ' + t.touchless_wash);
    return { src: 'OpenStreetMap', ref: `${e.type}/${e.id}`, name: t.name, address: [t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' '), city: t['addr:city'] || '', state: t['addr:state'] || '', zip: t['addr:postcode'], lat: e.lat ?? e.center?.lat, lng: e.lon ?? e.center?.lon, phone: t.phone || t['contact:phone'], type: says ? 'says touchless' : /yes|only/.test(t.self_service || '') ? 'says self-serve' : 'unknown' };
  }).filter(x => x.type !== 'unknown' && !TUNNEL.test(x.name));
}

const SHORT = { street: 'st', avenue: 'ave', road: 'rd', drive: 'dr', lane: 'ln', boulevard: 'blvd', north: 'n', south: 's', east: 'e', west: 'w', parkway: 'pkwy', court: 'ct', circle: 'cir', place: 'pl', trail: 'trl', saint: 'st', cty: 'county', cth: 'county', co: 'county', us: '', state: '', hwy: '', highway: '' };
function words(a) { return (a || '').split(',')[0].toLowerCase().replace(/([nsew]\d+) ?([nsew]\d+)/, '$1$2').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).map(w => w in SHORT ? SHORT[w] : w).filter(Boolean); }
function same(a, b) { const f = c => (c || '').toLowerCase().replace(/^(st\.?|saint) /, 'st').replace(/[^a-z]/g, ''); return f(a) === f(b); }
const metres = (a, b) => Math.hypot((a.lat - b.latitude) * 111000, (a.lng - b.longitude) * 111000 * Math.cos(a.lat * Math.PI / 180));

const SOURCES = { 'Kwik Trip': kwikTrip, "Johnny's": johnnys, "Terrible's": terribles, OpenStreetMap: osm }, leads = [];
for (const [n, f] of Object.entries(SOURCES)) {
  const cache = file(`source-${n.replace(/\W/g, '')}.json`); // a resumed run reuses the same lists
  if (!fs.existsSync(cache)) for (let t = 1; t <= 3; t++) try { fs.writeFileSync(cache, JSON.stringify((await f()).map(l => ({ ...l, chain: l.chain?.source })))); break; } catch (e) { if (t === 3) console.log(`!! ${n} FAILED: ${e.message}. Its washes are missing from this run.`); else await sleep(4000 * t); }
  if (!fs.existsSync(cache)) continue;
  const got = JSON.parse(fs.readFileSync(cache, 'utf8')).map(l => ({ ...l, chain: l.chain && new RegExp(l.chain, 'i') })); console.log(`${n}: ${got.length}`); leads.push(...got);
}
const ours = await all('listings', 'id,name,slug,address,city,state,latitude,longitude,phone,website,google_place_id,is_approved,is_touchless,is_self_service,is_hand_wash,business_status,parent_chain,crawl_notes');
const grid = new Map(), key = (a, b) => `${Math.floor(a * 100)},${Math.floor(b * 100)}`;
for (const x of ours) if (x.latitude) { const k = key(x.latitude, x.longitude); (grid.get(k) || grid.set(k, []).get(k)).push(x); }
const live = x => x.is_approved && (x.is_touchless || x.is_self_service || x.is_hand_wash);
const near = l => { const o = []; for (const dy of [-.01, 0, .01]) for (const dx of [-.01, 0, .01]) o.push(...(grid.get(key(l.lat + dy, l.lng + dx)) || [])); return o; };

const out = { restore: [], fresh: [], wrongType: [], have: 0, knownNo: 0 };
for (const l of leads) {
  if (!l.lat) continue;
  // Chains: our map position is sometimes wrong, so also match on store number and on street number + town.
  const m = l.chain ? ours.filter(x => l.chain.test(x.name + (x.parent_chain || '')) && ((x.latitude && metres(l, x) < 250)
      || (l.src.startsWith('Kwik') && (x.website || '').match(/store\?id=(\d+)/)?.[1] === l.ref)
      || (x.state === l.state && same(x.city, l.city) && words(x.address)[0] === words(l.address)[0] && words(l.address)[0])))
    : near(l).filter(x => metres(l, x) < 180), up = m.find(live);
  if (up) { if (l.type === 'soft' && up.is_touchless && words(up.address)[0] === words(l.address)[0]) out.wrongType.push({ ...l, listing: up.id }); else out.have++; continue; }
  if (l.type === 'soft') continue;
  // A person, a visitor report or a merge already ruled it out: don't bring it back.
  const ruled = x => /confirmed correctly demoted|confirmed it is not touchless|\[REMOVED|Reported as not a touchless|Duplicate of canonical/i.test(x.crawl_notes || '');
  if (m.some(x => x.business_status === 'CLOSED_PERMANENTLY' || ruled(x)) || (!l.chain && m.length)) { out.knownNo++; continue; } // already judged
  (m.length && l.type === 'touchless' ? out.restore : out.fresh).push({ ...l, rows: m.map(x => x.id) });
}
const rank = { touchless: 0, 'says touchless': 1, unknown: 2, 'says self-serve': 3 };
out.fresh.sort((a, b) => rank[a.type] - rank[b.type]);
console.log(`already live ${out.have}, already judged ${out.knownNo}\nhidden but confirmed by the chain: ${out.restore.length}\nnot in our database: ${out.fresh.length}\nlive as touchless but the chain says soft-touch only: ${out.wrongType.length}`);
save('leads.json', out);

// Read each lead on Google Maps. A search can return a list; then pick the entry at the right spot and read that.
const id = l => l.src + l.ref, check = [...out.restore, ...out.fresh].slice(0, MAX);
const readJson = n => Object.fromEntries((fs.existsSync(file(n)) ? fs.readFileSync(file(n), 'utf8') : '').split('\n').filter(Boolean).map(l => JSON.parse(l)).map(r => [r.id, r]));
const read = (list, o) => { save('todo.json', list); if (spawnSync('python3', ['scripts/maintenance/read_maps.py', file('todo.json'), file(o), '3'], { stdio: 'inherit' }).status) { console.log('Reading stopped early. Run the same command again to continue.'); process.exit(1); } return readJson(o); };
const first = read(check.map(l => ({ id: id(l), lat: l.lat, lng: l.lng, q: l.chain ? `${l.name}, ${l.address}, ${l.city}, ${l.state}` : l.name })), 'search.jsonl');
for (const l of check) {
  const r = first[id(l)] || {}, spot = u => { const p = mapsPoint(u); return p ? metres(l, { latitude: p.lat, longitude: p.lng }) : 1e9; }, limit = l.chain ? 400 : 200;
  if (r.g) { const d = spot(r.url); l.pid = d < limit || (l.chain && words(r.addr)[0] === words(l.address)[0]) ? placeId(r.url) : null; }
  else { const hit = (r.list || []).map(e => ({ ...e, d: spot(e.u) })).filter(e => e.d < limit && (l.chain ? l.chain.test(e.n) : /wash|laser/i.test(e.n + e.t))).sort((a, b) => a.d - b.d)[0]; l.pid = hit ? placeId(hit.u) : null; }
}
const maps = read(check.filter(l => l.pid).map(l => ({ id: id(l), pid: l.pid })), 'place.jsonl');
const phones = new Map(ours.filter(x => x.phone).map(x => [digits(x.phone), x])), pids = new Map(ours.filter(x => x.google_place_id).map(x => [x.google_place_id, x]));
for (const l of check) {
  const m = l.maps = (l.pid && maps[id(l)]) || {}, topics = (m.topics || []).filter(t => TOUCHLESS.test(t));
  const twin = l.rows.includes(pids.get(l.pid)?.id) ? null : pids.get(l.pid) || (l.chain ? null : phones.get(digits(m.phone)));
  l.evidence = [l.type === 'touchless' && 'chain list', TOUCHLESS.test(m.g || '') && 'Google name', topics.length && 'reviews: ' + topics.join('; '), l.type === 'says touchless' && 'map tag or name', /self.?serv/i.test(m.cat || '') && 'Google: self service'].filter(Boolean);
  l.verdict = !m.g ? 'not found on Google' : m.closed ? m.closed : twin ? `we have it: ${twin.id} ${live(twin) ? 'live' : 'hidden'}` : TUNNEL.test(m.g) ? 'not our type' : l.evidence.length ? 'promising' : 'no proof';
}
save('leads-checked.json', check);
const c = {}; check.forEach(l => { const k = l.verdict.replace(/: .*/, ''); c[k] = (c[k] || 0) + 1; }); console.log('checked on Google Maps:', c);
