/**
 * Admin check for edge functions that spend money. The public site key is not a
 * login: anyone can read it from the page source, so it must never be enough.
 *
 * Needs the signed-in admin's session token (see lib/admin-fetch.ts on the site).
 * Uses the caller's own token throughout, so it holds no secret. Fails closed.
 */
export async function isAdminRequest(req: Request): Promise<boolean> {
  const token = req.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  const apikey = req.headers.get('apikey') || Deno.env.get('SUPABASE_ANON_KEY');
  const url = Deno.env.get('SUPABASE_URL');
  if (!token || !apikey || !url) return false;

  try {
    const headers = { apikey, Authorization: `Bearer ${token}` };
    const userRes = await fetch(`${url}/auth/v1/user`, { headers });
    if (!userRes.ok) return false;
    const user = await userRes.json();
    if (!user?.email || !user.email_confirmed_at) return false;

    const adminRes = await fetch(
      `${url}/rest/v1/admin_users?select=email&email=eq.${encodeURIComponent(user.email)}`,
      { headers },
    );
    if (!adminRes.ok) return false;
    const rows = await adminRes.json();
    return Array.isArray(rows) && rows.length === 1 && rows[0].email === user.email;
  } catch {
    return false;
  }
}
