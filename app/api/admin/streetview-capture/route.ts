import { createHmac } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { requireAdmin } from '@/lib/require-admin';

export const dynamic = 'force-dynamic';

/**
 * Fetch one Street View picture and save it to our storage.
 *
 * Replaces the `streetview-signed` edge function, which returned a Google URL
 * with our API key inside it. The key must never leave the server: respond with
 * the stored picture's address only, and never echo Google's URL or error text.
 */
export async function POST(req: NextRequest) {
  const denied = await requireAdmin(req);
  if (denied) return denied;

  const body = await req.json().catch(() => ({}));
  const pano = String(body.pano ?? '');
  const heading = Number(body.heading ?? 0);
  if (!/^[A-Za-z0-9_-]{10,100}$/.test(pano) || !Number.isFinite(heading)) {
    return NextResponse.json({ error: 'A valid Street View link is required.' }, { status: 400 });
  }

  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) return NextResponse.json({ error: 'Street View is not configured.' }, { status: 500 });

  // Google caps unsigned requests at 640x640; signing unlocks 2048x2048.
  let path = `/maps/api/streetview?size=2048x2048&pano=${pano}&heading=${heading}&pitch=0&fov=90`
    + `&return_error_code=true&key=${encodeURIComponent(key)}`;
  const secret = process.env.GOOGLE_URL_SIGNING_SECRET;
  if (secret) {
    // Google expects URL-safe base64 WITH its trailing "=", which 'base64url' would drop.
    const signature = createHmac('sha1', Buffer.from(secret, 'base64url')).update(path).digest('base64')
      .replace(/\+/g, '-').replace(/\//g, '_');
    path += `&signature=${signature}`;
  }

  try {
    const img = await fetch(`https://maps.googleapis.com${path}`, { cache: 'no-store' });
    if (!img.ok || !img.headers.get('content-type')?.startsWith('image/')) {
      return NextResponse.json({ error: `Google did not return a picture (${img.status}).` }, { status: 502 });
    }

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { autoRefreshToken: false, persistSession: false } },
    );
    const file = `street-view/${pano}-${Math.round(heading)}.jpg`;
    const { error } = await supabase.storage
      .from('listing-photos')
      .upload(file, await img.arrayBuffer(), { contentType: 'image/jpeg', upsert: true });
    if (error) return NextResponse.json({ error: 'Could not save the picture.' }, { status: 500 });

    return NextResponse.json({ url: supabase.storage.from('listing-photos').getPublicUrl(file).data.publicUrl });
  } catch {
    return NextResponse.json({ error: 'Could not fetch the picture.' }, { status: 502 });
  }
}
