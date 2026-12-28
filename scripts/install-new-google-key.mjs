#!/usr/bin/env node
/**
 * Installs the replacement Google Maps key everywhere the old one is used:
 * Netlify, the Supabase edge functions and this computer (.env.local). The key is
 * read from the clipboard, is never printed, and the clipboard is cleared afterwards.
 *
 *   1. Google Cloud > APIs & Services > Credentials > copy the new key
 *   2. node scripts/install-new-google-key.mjs
 *
 * The old key keeps working until it is deleted in Google Cloud. Netlify only
 * picks up the new value on its next deploy.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENV_FILE = path.join(ROOT, '.env.local');
const NAME = 'GOOGLE_PLACES_API_KEY';
const CHECK_ONLY = process.argv.includes('--check');

let changed = 'Nothing was changed.';
const stop = (msg) => { console.error(`\n❌ ${msg}\n   ${changed}`); process.exit(1); };
const run = (cmd, args, input) => {
  try {
    return execFileSync(cmd, args, { cwd: ROOT, input, stdio: ['pipe', 'pipe', 'pipe'] }).toString();
  } catch {
    // Deliberately generic: the raw error would include the command line.
    return stop(`"${cmd} ${args[0]}" failed.`);
  }
};

const key = run('pbpaste', []).trim();
if (!/^AIza[0-9A-Za-z_-]{35}$/.test(key)) {
  stop('The clipboard does not hold a Google key. Click the copy button next to the new key, then run this again.');
}
let env = fs.readFileSync(ENV_FILE, 'utf8');
const read = (name) => env.match(new RegExp(`^${name}=(.*)$`, 'm'))?.[1].trim().replace(/^["']|["']$/g, '');
if (key === read(NAME) && !CHECK_ONLY) stop('That is the OLD key, which we are replacing. Copy the new one and run this again.');
const dbUrl = read('NEXT_PUBLIC_SUPABASE_URL');
if (!dbUrl) stop('Could not find the database address in .env.local.');

// Free lookups only: a place's own ID, and Street View metadata.
const PLACE = 'ChIJN1t_tDeuEmsRUsoyG83frY4';
const get = async (url, headers) => {
  try { return await (await fetch(url, { headers, signal: AbortSignal.timeout(20000) })).json(); } catch { return {}; }
};
const maps = 'https://maps.googleapis.com/maps/api';
const [placesNew, placesOld, streetView, geocode] = await Promise.all([
  get(`https://places.googleapis.com/v1/places/${PLACE}`, { 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'id' }),
  get(`${maps}/place/details/json?place_id=${PLACE}&fields=place_id&key=${key}`),
  get(`${maps}/streetview/metadata?location=40.758,-73.9855&key=${key}`),
  get(`${maps}/geocode/json?place_id=${PLACE}&key=${key}`),
]);
const missing = [
  !(placesNew.id) && 'Places API (New)',
  !['OK', 'NOT_FOUND'].includes(placesOld.status) && 'Places API',
  !['OK', 'ZERO_RESULTS'].includes(streetView.status) && 'Street View Static API',
].filter(Boolean);
if (missing.length) stop(`The key cannot use: ${missing.join(', ')}. New limits can take 5 minutes to start working. Wait, then run this again; if it repeats, tell Claude.`);
console.log('✅ The new key works with the three services we use.');
if (geocode.status !== 'REQUEST_DENIED') stop('The key is not limited to those three services yet. Tick only those three under "API restrictions", save, wait 5 minutes and run this again.');
console.log('✅ It is refused by a service we do not use, as it should be.');
if (CHECK_ONLY) process.exit(0);

run('netlify', ['env:set', NAME, key, '--force']);
changed = 'Netlify already has the new key; the rest still has the old one. Tell Claude.';
console.log('✅ Netlify updated (takes effect on the next deploy).');

const ref = new URL(dbUrl).hostname.split('.')[0];
run('supabase', ['secrets', 'set', '--env-file', '/dev/stdin', '--project-ref', ref, '--yes'], `${NAME}=${key}\n`);
changed = 'Netlify and Supabase already have the new key; this computer still has the old one. Tell Claude.';
console.log('✅ Supabase updated.');

const line = new RegExp(`^${NAME}=.*$`, 'm');
env = line.test(env) ? env.replace(line, () => `${NAME}=${key}`) : `${env.replace(/\n?$/, '\n')}${NAME}=${key}\n`;
fs.writeFileSync(ENV_FILE, env);
fs.chmodSync(ENV_FILE, 0o600); // readable by this user only
console.log('✅ This computer updated.');

run('pbcopy', [], '');
console.log('✅ Clipboard cleared.\n\nDone. Tell Claude it finished. Do not delete the old key yet.');
