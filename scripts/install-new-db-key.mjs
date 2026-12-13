#!/usr/bin/env node
/**
 * Installs the replacement database keys everywhere the old ones are used:
 * this computer (.env.local), Netlify and GitHub. The secret key is read from
 * the clipboard, is never printed, and the clipboard is cleared afterwards.
 *
 *   1. Supabase > Settings > API Keys > copy the "default" SECRET key
 *   2. node scripts/install-new-db-key.mjs
 *
 * This does NOT switch the old keys off. Netlify only picks up the new values
 * on its next deploy.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENV_FILE = path.join(ROOT, '.env.local');
const CHECK_ONLY = process.argv.includes('--check');

const stop = (msg) => { console.error(`\n❌ ${msg}\n   Nothing else was changed.`); process.exit(1); };
const run = (cmd, args, input) => {
  try {
    return execFileSync(cmd, args, { cwd: ROOT, input, stdio: ['pipe', 'pipe', 'pipe'] }).toString();
  } catch {
    // Deliberately generic: the raw error would include the command line.
    return stop(`"${cmd} ${args[0]}" failed.`);
  }
};

const secret = run('pbpaste', []).trim();
if (!/^sb_secret_[A-Za-z0-9_-]{20,}$/.test(secret)) {
  stop('The clipboard does not hold the new secret key. In Supabase, click the copy button next to the key that starts with "sb_secret_", then run this again.');
}

let env = fs.readFileSync(ENV_FILE, 'utf8');
const url = env.match(/^NEXT_PUBLIC_SUPABASE_URL=(.*)$/m)?.[1].trim().replace(/^["']|["']$/g, '');
if (!url) stop('Could not find the database address in .env.local.');

const ref = new URL(url).hostname.split('.')[0];
const keys = JSON.parse(run('supabase', ['projects', 'api-keys', '--project-ref', ref, '-o', 'json']));
const publishable = keys.find((k) => k.type === 'publishable')?.api_key;
if (!publishable?.startsWith('sb_publishable_')) stop('Could not read the new public key from Supabase.');

// Prove both keys work before storing them. Vault names are master-key only.
const test = async (key) => (await fetch(`${url}/rest/v1/listings?select=id&limit=1`, {
  headers: { apikey: key, Authorization: `Bearer ${key}` },
})).ok;
if (!(await test(publishable))) stop('The new public key was refused by the database.');
if (!(await test(secret))) stop('The new secret key was refused by the database. Copy it again and retry.');
const master = await fetch(`${url}/rest/v1/rpc/get_secret`, {
  method: 'POST',
  headers: { apikey: secret, Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ secret_name: 'no-such-name' }),
});
if (!master.ok) stop('That key works, but does not have master access.');
console.log('✅ Both new keys work.');
if (CHECK_ONLY) process.exit(0);

const setEnv = (name, value) => {
  const line = new RegExp(`^${name}=.*$`, 'm');
  env = line.test(env) ? env.replace(line, () => `${name}=${value}`) : `${env.replace(/\n?$/, '\n')}${name}=${value}\n`;
};

run('netlify', ['env:set', 'SUPABASE_SERVICE_ROLE_KEY', secret, '--force']);
run('netlify', ['env:set', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', publishable, '--force']);
console.log('✅ Netlify updated (takes effect on the next deploy).');

run('gh', ['secret', 'set', 'SUPABASE_SERVICE_ROLE_KEY'], secret);
console.log('✅ GitHub updated.');

setEnv('SUPABASE_SERVICE_ROLE_KEY', secret);
setEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', publishable);
fs.writeFileSync(ENV_FILE, env);
fs.chmodSync(ENV_FILE, 0o600); // readable by this user only
console.log('✅ This computer updated.');

run('pbcopy', [], '');
console.log('✅ Clipboard cleared.\n\nDone. Tell Claude it finished. The old keys still work until you switch them off.');
