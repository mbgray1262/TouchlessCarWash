import { supabase } from '@/lib/supabase';

/** Headers for calling an admin-only route: carries the signed-in admin's session token. */
export async function adminHeaders(): Promise<Record<string, string>> {
  const { data: { session } } = await supabase.auth.getSession();
  return {
    'Content-Type': 'application/json',
    ...(session ? { Authorization: `Bearer ${session.access_token}` } : {}),
  };
}
