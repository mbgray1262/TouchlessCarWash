import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

/**
 * Server-side admin check for API routes that spend money or hold secret keys.
 * The /admin pages only hide their screens in the browser, so every such route
 * must call this itself.
 *
 * Returns null when the caller is a signed-in admin, otherwise the response to send.
 * Callers send the Supabase session token — see adminHeaders() in lib/admin-fetch.ts.
 * Fails closed: a missing setting or a failed lookup refuses the request.
 */
export async function requireAdmin(req: NextRequest): Promise<NextResponse | null> {
  const token = req.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) return NextResponse.json({ error: 'Please sign in to the admin.' }, { status: 401 });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    return NextResponse.json({ error: 'Admin check is not configured.' }, { status: 500 });
  }

  const supabase = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    // Next can cache GETs; a login check must always be fresh.
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
  });

  const { data: { user }, error } = await supabase.auth.getUser(token);
  if (error || !user?.email || !user.email_confirmed_at) {
    return NextResponse.json({ error: 'Please sign in to the admin again.' }, { status: 401 });
  }

  const { data: admin, error: adminErr } = await supabase
    .from('admin_users')
    .select('email')
    .eq('email', user.email)
    .maybeSingle();
  if (adminErr || !admin) {
    return NextResponse.json({ error: 'This account is not an admin.' }, { status: 403 });
  }
  return null;
}
