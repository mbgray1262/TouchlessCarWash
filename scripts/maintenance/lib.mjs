// Shared helpers for the six-monthly maintenance jobs. Keys come from .env.local only.
import fs from 'node:fs';
import net from 'node:net';
net.setDefaultAutoSelectFamilyAttemptTimeout?.(6000); // the VPN is slow to connect

export const env = Object.fromEntries(fs.readFileSync('.env.local', 'utf8').split('\n').filter(l => /^[A-Z_]+=/.test(l))
  .map(l => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')]; }));
const BASE = env.NEXT_PUBLIC_SUPABASE_URL + '/rest/v1/';
const HEAD = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, 'Content-Type': 'application/json' };
export const SITE = 'https://touchlesscarwashfinder.com';
export const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function retry(url, opts) {
  for (let n = 0; ; n++) try { return await fetch(url, opts); } catch (e) { if (n > 4) throw e; await sleep(1500 * (n + 1)); }
}
export async function db(path, method = 'GET', body, prefer = 'return=representation') {
  const r = await retry(BASE + path, { method, headers: { ...HEAD, ...(method === 'GET' ? {} : { Prefer: prefer }) }, body: body && JSON.stringify(body) });
  const t = await r.text(); const j = t ? JSON.parse(t) : null;
  if (!r.ok) throw Error(`${method} ${path.slice(0, 80)}: ${t.slice(0, 200)}`);
  return j;
}
/** Every row, past the silent 1,000-row cap. */
export async function all(table, cols, filter = '') {
  const out = [];
  for (let last = ''; ;) {
    const r = await db(`${table}?select=${cols}${filter && '&' + filter}&order=id&limit=1000${last && '&id=gt.' + last}`);
    out.push(...r); if (r.length < 1000) return out; last = r.at(-1).id;
  }
}
export async function pool(list, n, f) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < list.length) { const x = list[i++]; await f(x); } })); }

const src = fs.readFileSync('lib/constants.ts', 'utf8');
export const STATES = Object.fromEntries([...src.matchAll(/name: '([^']+)', code: '(\w\w)'|code: '(\w\w)', name: '([^']+)'/g)].map(m => [m[2] || m[3], (m[1] || m[4]).toLowerCase().replace(/ /g, '-')]));
export const cityPath = r => `/state/${STATES[r.state]}/${r.city.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
export const refresh = path => retry(SITE + '/api/revalidate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path }) }).then(r => r.status);

// ── hours ────────────────────────────────────────────────────────────────
export const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const clock = m => `${(Math.floor(m / 60) % 12) || 12}:${String(m % 60).padStart(2, '0')} ${m % 1440 < 720 ? 'AM' : 'PM'}`;
/** "7 AM–9 PM", "8–11 AM", "7:00AM - 9PM" → [[420,1260]]; '24' or 'closed'; null if unreadable. */
export function parseDay(v) {
  if (typeof v !== 'string') return null;
  const s = v.replace(/[\s\u202f\u00a0]+/g, ' ').trim();
  if (/24 ?hours/i.test(s)) return '24';
  if (/^closed/i.test(s)) return 'closed';
  const out = [];
  for (const m of s.matchAll(/(\d{1,2})(?::(\d\d))? ?([ap])?\.?m?\.? ?(?:[–—-]|to) ?(\d{1,2})(?::(\d\d))? ?([ap])\.?m/gi)) {
    const at = (h, mm, p) => (h % 12 + (/p/i.test(p) ? 12 : 0)) * 60 + (+mm || 0);
    out.push([at(+m[1], m[2], m[3] || m[6]), at(+m[4], m[5], m[6])]);
  }
  return out.length ? out : null;
}
const show = p => p === '24' ? 'Open 24 hours' : p === 'closed' ? 'Closed' : p.map(([a, b]) => `${clock(a)} – ${clock(b)}`).join(', ');
/** Our stored hours → { monday: parsed, … } with only the readable days. */
export function ourWeek(h) {
  if (!h || typeof h !== 'object' || Array.isArray(h)) return {};
  return Object.fromEntries(Object.entries(h).map(([k, v]) => [k.toLowerCase(), parseDay(v)]).filter(([k, v]) => DAYS.includes(k) && v));
}
/** Google's rows → week. Days showing special holiday hours are left out. */
export function mapsWeek(days) {
  const w = {};
  for (const row of days || []) {
    const m = row.match(/^(\w+day) ?(\([^)]*\))? ?(.*)$/); if (!m) continue;
    if (/holiday hours/i.test(row)) continue;
    const p = parseDay(m[3].replace(/hours might differ.*/i, '')); if (p) w[m[1].toLowerCase()] = p;
  }
  return w;
}
export const sameDay = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const storeWeek = w => Object.fromEntries(DAYS.map(d => [d, show(w[d])]));
export const digits = p => (p || '').replace(/\D/g, '').replace(/^1(?=\d{10})/, '').slice(0, 10);
export const showPhone = p => { const d = digits(p); return `+1 ${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`; };

/** Google place id from a maps address: "!19sChIJ…" if present, else built from the "0x…:0x…" pair. */
export function placeId(url) {
  const direct = (url || '').match(/!19s(ChIJ[\w-]{23})/)?.[1]; if (direct) return direct;
  const m = (url || '').match(/!1s0x([0-9a-f]+):0x([0-9a-f]+)/); if (!m) return null;
  const b = Buffer.alloc(20); b.set([0x0a, 0x12, 0x09], 0); b.writeBigUInt64LE(BigInt('0x' + m[1]), 3); b[11] = 0x11; b.writeBigUInt64LE(BigInt('0x' + m[2]), 12);
  return b.toString('base64url');
}
export const mapsPoint = url => { const m = (url || '').match(/!3d(-?[\d.]+)!4d(-?[\d.]+)/); return m && { lat: +m[1], lng: +m[2] }; };
