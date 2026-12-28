import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/require-admin';

export const dynamic = 'force-dynamic';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const SERPAPI_KEY = process.env.SERPAPI_KEY!;
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;

/**
 * Server-side proxy for the review-mine edge function.
 * Injects API keys from environment variables so they never touch the browser.
 */
export async function POST(req: NextRequest) {
  const denied = await requireAdmin(req);
  if (denied) return denied;

  const body = await req.json();

  const res = await fetch(`${SUPABASE_URL}/functions/v1/review-mine`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_ANON_KEY,
      // The edge function runs its own admin check on this token.
      Authorization: req.headers.get('authorization')!,
    },
    body: JSON.stringify({
      ...body,
      serpApiKey: SERPAPI_KEY,
      ...(ANTHROPIC_API_KEY ? { anthropicApiKey: ANTHROPIC_API_KEY } : {}),
    }),
  });

  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
