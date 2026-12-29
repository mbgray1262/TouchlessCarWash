// JOB 1: refresh every live listing from public Google Maps pages, at no cost.
//   node scripts/maintenance/update-listings.mjs [--sample 50] [--run NAME]           read + plan, changes nothing
//   node scripts/maintenance/update-listings.mjs --run NAME --apply                   apply that plan
// Resumable: the same --run picks up where it stopped. See README.md for the rules.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { db, all, pool, retry, refresh, cityPath, STATES, DAYS, ourWeek, mapsWeek, sameDay, storeWeek, digits, showPhone, SITE, sleep } from './lib.mjs';

const arg = (f, d) => { const i = process.argv.indexOf(f); return i < 0 ? d : process.argv[i + 1]; };
const SAMPLE = +arg('--sample', 0), APPLY = process.argv.includes('--apply');
const today = new Date().toISOString().slice(0, 10), RUN = arg('--run', `update-${today}`);
const DIR = `scripts/discovery-output/${RUN}`; fs.mkdirSync(DIR, { recursive: true });
const file = n => `${DIR}/${n}`, load = n => JSON.parse(fs.readFileSync(file(n), 'utf8')), save = (n, v) => fs.writeFileSync(file(n), JSON.stringify(v));
const lines = n => fs.existsSync(file(n)) ? fs.readFileSync(file(n), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];
const COLS = 'id,name,slug,address,city,state,zip,latitude,longitude,phone,website,hours,rating,review_count,google_place_id,business_status,is_approved,is_touchless,is_self_service,is_hand_wash,parent_chain,touchless_satisfaction_score,crawl_notes,updated_at';
const LIVE = 'is_approved=eq.true&or=(is_touchless.eq.true,is_self_service.eq.true,is_hand_wash.eq.true)';
const OWNER = /owner (edit|request|submission|confirm)|suggested edit|owner wrote|keep visible/i; // owner told us: never overwrite
const SPAM = /\b(slot (gacor|online|88)|situs|togel|judi|toto ?(slot|macau)|bandar|gacor|casino online|sbobet|slot\b.{0,30}\b(deposit|scatter|maxwin))/i;

if (APPLY) await apply(); else await plan();

async function plan() {
  if (!fs.existsSync(file('before.json'))) {
    let rows = await all('listings', COLS, LIVE);
    if (SAMPLE) { const step = Math.floor(rows.length / SAMPLE); rows = rows.filter((_, i) => i % step === 0).slice(0, SAMPLE); }
    save('before.json', rows); save('todo.json', rows.filter(r => r.google_place_id).map(r => ({ id: r.id, pid: r.google_place_id })));
  }
  const rows = load('before.json');
  const [read] = [spawnSync('python3', ['scripts/maintenance/read_maps.py', file('todo.json'), file('maps.jsonl'), '4'], { stdio: 'inherit' })];
  if (read.status) { console.log('Reading stopped early. Wait an hour, then run the same command to continue.'); process.exit(1); }
  const maps = {}; for (const r of lines('maps.jsonl')) if (r.g || !maps[r.id]) maps[r.id] = r;

  // Is this Google page really our wash?
  const num = s => (String(s || '').match(/^\s*([NSEW]?\d+[NSEW]?\d*)/i) || [])[1]?.toUpperCase();
  const matches = (x, m) => {
    if (!m?.g || !m.addr) return false;
    const a = num(x.address), b = num(m.addr);
    if (a && b) return a === b;
    return (x.zip && m.addr.includes(String(x.zip).slice(0, 5))) || m.addr.toLowerCase().includes((x.city || '~').toLowerCase());
  };
  const out = { set: [], closed: [], temp: [], unread: [], mismatch: [], held: [], rescore: [], same: 0 };
  for (const x of rows) {
    const m = maps[x.id]; const label = { id: x.id, name: x.name, city: x.city, state: x.state };
    if (!x.google_place_id || !m?.g) { out.unread.push(label); continue; }
    if (m.closed === 'Permanently closed') { out.closed.push({ ...x, pid: x.google_place_id, lat: x.latitude, lng: x.longitude, g: m.g, gaddr: m.addr }); continue; }
    if (!matches(x, m)) { out.mismatch.push({ ...label, ours: x.address, google: m.addr, g: m.g }); continue; }
    const set = {}, owner = OWNER.test(x.crawl_notes || '');
    // status
    if (m.closed === 'Temporarily closed') { if (x.business_status !== 'CLOSED_TEMPORARILY') set.business_status = 'CLOSED_TEMPORARILY'; out.temp.push(label); }
    else if (/^CLOSED/.test(x.business_status || '')) set.business_status = 'OPERATIONAL';
    // rating and review count (a big drop means a different page, so hold it)
    if (m.rating && m.count) {
      if (x.review_count > 20 && m.count < x.review_count * 0.6) out.held.push({ ...label, why: `reviews ${x.review_count} → ${m.count}` });
      else {
        if (Number(x.rating) !== m.rating) set.rating = m.rating;
        if (x.review_count !== m.count) set.review_count = m.count;
        const grew = m.count - (x.review_count || 0), moved = Math.abs(m.rating - (x.rating || m.rating));
        if (x.is_touchless && x.touchless_satisfaction_score != null && m.count >= 20 && (moved >= 0.2 || (grew >= 20 && grew >= x.review_count * 0.25)))
          out.rescore.push({ ...label, slug: x.slug, score: x.touchless_satisfaction_score, rating: [x.rating, m.rating], reviews: [x.review_count, m.count] });
      }
    }
    // phone
    const p = digits(m.phone), q = digits(x.phone);
    if (p.length === 10 && p !== q) owner && q ? out.held.push({ ...label, why: `owner phone kept, Google says ${p}` }) : (set.phone = showPhone(p));
    // hours: a gas station's page shows the shop's hours, not the wash's
    const g = mapsWeek(m.days), o = ourWeek(x.hours), washPage = /car wash|auto spa|detail/i.test(m.cat || '');
    const full = DAYS.every(d => g[d]), known = DAYS.filter(d => g[d]);
    if (known.length && washPage) {
      const diff = known.filter(d => !o[d] || !sameDay(o[d], g[d]));
      const merged = { ...o, ...g }, complete = DAYS.every(d => merged[d]);
      const our24 = DAYS.every(d => o[d] === '24');
      if (diff.length) {
        if (owner && Object.keys(o).length) out.held.push({ ...label, why: 'owner hours kept' });
        else if (our24 && !known.some(d => g[d] === '24')) out.held.push({ ...label, why: `we say 24 hours, Google says ${JSON.stringify(m.days[0])}` });
        else if (complete) set.hours = storeWeek(merged);
      }
    }
    if (Object.keys(set).length) out.set.push({ ...label, slug: x.slug, set, was: Object.fromEntries(Object.keys(set).map(k => [k, x[k]])), hoursFull: full }); else out.same++;
  }

  // Google's "permanently closed" is wrong about a third of the time: look for another wash there first.
  out.hide = []; out.keep = [];
  if (out.closed.length) {
    save('closed.json', out.closed);
    if (!fs.existsSync(file('nearby.json'))) spawnSync('python3', ['scripts/maintenance/read_nearby.py', file('closed.json'), file('nearby.json')], { stdio: 'inherit' });
    spawnSync('python3', ['scripts/maintenance/sort_closures.py', file('closed.json'), file('nearby.json'), file('closures.json')], { stdio: 'inherit' });
    const c = load('closures.json');
    for (const x of c.hide) (OWNER.test(x.crawl_notes || '') ? out.keep : out.hide).push(x);
    out.keep.push(...c.hold);
  }

  // websites
  if (!fs.existsSync(file('sites.json'))) {
    const by = {}; for (const x of rows) if (/^http/.test(x.website || '')) (by[x.website] ??= []).push(x.id);
    const res = {};
    await pool(Object.keys(by), 6, async u => { res[u] = await site(u); });
    for (const u of Object.keys(res)) if (res[u] === 'dead') { await sleep(400); res[u] = await site(u); } // second, gentle try
    save('sites.json', res);
  }
  const sites = load('sites.json'); out.sites = { spam: [], dead: [] };
  for (const x of rows) {
    const s = sites[x.website]; if (s !== 'spam' && s !== 'dead') continue;
    const g = maps[x.id]?.web, usable = g && g !== x.website && !/google\.|facebook\.|instagram\./.test(g) && matches(x, maps[x.id]) && await site(g) === 'ok';
    const e = { id: x.id, name: x.name, city: x.city, state: x.state, was: x.website, now: usable ? g : s === 'spam' ? null : undefined };
    out.sites[s].push(e);
    if (e.now !== undefined && !out.hide.some(h => h.id === x.id)) {
      let r = out.set.find(r => r.id === x.id); if (!r) out.set.push(r = { id: x.id, name: x.name, city: x.city, state: x.state, slug: x.slug, set: {}, was: {} });
      r.set.website = e.now; r.was.website = x.website;
    }
  }
  out.rescore.sort((a, b) => b.reviews[1] - a.reviews[1]); delete out.closed; save('plan.json', out);
  const n = k => out.set.filter(r => k in r.set).length;
  console.log(`\nPLAN (nothing changed yet), ${rows.length} listings
  still correct ............ ${out.same}
  hours .................... ${n('hours')}
  phone .................... ${n('phone')}
  star rating / reviews .... ${n('rating')} / ${n('review_count')}
  temporarily closed ....... ${out.temp.length}
  closed, to hide .......... ${out.hide.length}   (flagged but kept: ${out.keep.length})
  hijacked websites ........ ${out.sites.spam.length}   dead: ${out.sites.dead.length}, replaced: ${n('website')}
  held back ................ ${out.held.length}   page is another place: ${out.mismatch.length}   unread: ${out.unread.length}
  scores worth re-reading .. ${out.rescore.length}
Apply with: node scripts/maintenance/update-listings.mjs --run ${RUN} --apply`);
}

async function site(u) {
  try {
    const r = await fetch(u, { redirect: 'follow', signal: AbortSignal.timeout(15000), headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36' } });
    const t = (await r.text()).slice(0, 200000), text = (t.match(/<title[^>]*>([^<]*)/i)?.[1] || '') + ' ' + t.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<[^>]+>/g, ' ').slice(0, 6000);
    if (SPAM.test(text)) return 'spam';
    return r.status === 404 || r.status === 410 ? 'dead' : 'ok'; // 403/5xx usually means "no robots"
  } catch (e) { return /ENOTFOUND/.test(String(e.cause?.code || e.cause)) ? 'dead' : 'ok'; }
}

async function apply() {
  const p = load('plan.json'), before = Object.fromEntries(load('before.json').map(x => [x.id, x]));
  if (Date.now() - fs.statSync(file('plan.json')).mtimeMs > 3 * 864e5) throw Error('This plan is more than 3 days old. Make a new one.');
  if (p.hide.length > 150 || p.set.filter(r => 'hours' in r.set).length > 2500) throw Error('Far more changes than expected. Check the plan before applying.');
  const bk = `scripts/_backup_${RUN}.json`;
  if (!fs.existsSync(bk)) {
    const ids = p.hide.map(x => x.id), awards = [];
    for (let i = 0; i < ids.length; i += 60) awards.push(...await db(`best_of_rankings?select=*&listing_id=in.(${ids.slice(i, i + 60)})`));
    fs.writeFileSync(bk, JSON.stringify({ rows: [...p.set, ...p.hide].map(r => before[r.id]), awards }));
  }
  const ok = new Set(lines('applied.jsonl').map(r => r.id)), log = fs.createWriteStream(file('applied.jsonl'), { flags: 'a' }), skipped = [];
  const patch = async (id, set) => {
    // skip anything edited since it was read
    const r = await db(`listings?id=eq.${id}&is_approved=eq.true&updated_at=eq.${encodeURIComponent(before[id].updated_at)}`, 'PATCH', set);
    if (r.length === 1) { log.write(JSON.stringify({ id, set }) + '\n'); return true; } skipped.push(before[id].name); return false;
  };
  let changed = 0; const touched = [];
  await pool(p.set.filter(r => !ok.has(r.id)), 4, async r => { if (await patch(r.id, r.set)) { changed++; if (Object.keys(r.set).some(k => !['rating', 'review_count'].includes(k))) touched.push(before[r.id]); } });
  // the "Open 24 hours" label (filter 2) follows the hours
  for (const r of p.set.filter(r => r.set.hours && !skipped.includes(r.name))) {
    const v = Object.values(r.set.hours).every(h => h === 'Open 24 hours'), has = await db(`listing_filters?select=listing_id&filter_id=eq.2&listing_id=eq.${r.id}`);
    if (v && !has.length) await db('listing_filters', 'POST', { listing_id: r.id, filter_id: 2 });
    if (!v && has.length) await db(`listing_filters?filter_id=eq.2&listing_id=eq.${r.id}`, 'DELETE');
  }
  const hidden = [];
  for (const x of p.hide.filter(x => !ok.has(x.id))) if (await patch(x.id, { is_approved: false, business_status: 'CLOSED_PERMANENTLY', crawl_notes: [before[x.id].crawl_notes, `[${today}] Hidden: Google Maps shows permanently closed; no wash found operating at the address.`].filter(Boolean).join(' | ') })) hidden.push(before[x.id]);
  // Listing pages renew themselves hourly; only push the ones people would notice.
  const paths = new Set([...hidden, ...touched.slice(0, 60)].flatMap(r => STATES[r.state] && r.city ? [`${cityPath(r)}/${r.slug}`] : [])); hidden.slice(0, 1).forEach(r => { paths.add(cityPath(r)); paths.add('/state/' + STATES[r.state]); });
  const st = {}; await pool([...paths], 3, async x => { const s = await refresh(x); st[s] = (st[s] || 0) + 1; });
  const check = {}; await pool([...hidden.slice(0, 20), ...touched.slice(0, 20)].filter(r => STATES[r.state] && r.city), 4, async r => { const s = (await retry(SITE + `${cityPath(r)}/${r.slug}`, { redirect: 'manual' })).status, k = (hidden.includes(r) ? 'hidden page ' : 'live page ') + s; check[k] = (check[k] || 0) + 1; });
  console.log(`changed ${changed}, hidden ${hidden.length}, skipped because edited meanwhile ${skipped.length}\nrefresh`, st, 'pages', check, `\nundo file: ${bk}`);
}
