import { supabase, type Listing } from '@/lib/supabase';
import { publicListings } from '@/lib/public-listings';
import { SELF_SERVE_LIVE, publicSelfServeListings, selfServeStateTally, qualifyingSelfServeCities } from '@/lib/self-serve';
import { HAND_WASH_LIVE, publicHandWashListings, handWashStateTally, qualifyingHandWashCities } from '@/lib/hand-wash';
import { getQualifyingHandWashMetros } from '@/lib/hand-wash-metro';
import { DETAILING_LIVE, publicDetailingListings, detailingStateTally, qualifyingDetailingCities } from '@/lib/detailing';
import { getQualifyingDetailingMetros } from '@/lib/detailing-metro';
import { ADVISOR_LIVE } from '@/lib/advisor';
import { US_STATES, getStateSlug, slugify } from '@/lib/constants';
import { getQualifyingMetros } from '@/lib/metro-queries';
import { getQualifyingSelfServeMetros } from '@/lib/self-serve-metro';
import { FEATURES } from '@/lib/features';
import { EQUIPMENT_BRAND_DATA } from '@/lib/equipment-data';
import { CHAINS } from '@/lib/chains';
import { CHAIN_REGIONS } from '@/lib/chain-rankings';
import { hasSubscription, is24h } from '@/lib/state-hub-filters';
import { FEATURE_FILTERS, MIN_LISTINGS_FOR_FEATURE_PAGE } from '@/lib/feature-filters';
import { isThinListing } from '@/lib/listing-quality';
import { bestNearby, INDEXABLE_MIN_EFFECTIVE } from '@/lib/nearby-augment';

const VALID_STATE_CODES = new Set(US_STATES.map(s => s.code));

// ISR — rebuild at most hourly. WITHOUT this line Next treats the handler as
// fully static and Netlify caches the result for a YEAR, so a newly approved
// listing stayed out of the sitemap until the next deploy. Admin edits also evict
// it on demand (lib/revalidate-listing.ts, /api/revalidate), and the 15-min
// health-check workflow requests it so the hourly rebuild happens without
// waiting for a crawler.
export const revalidate = 3600;

/**
 * Run a Supabase query that the sitemap cannot be correct without: retry brief
 * failures, then THROW. Never treat an error as "no rows" here — that would
 * publish a truncated sitemap. When a scheduled rebuild throws, Next keeps
 * serving the previous good copy and tries again shortly after.
 */
async function must<T>(
  label: string,
  run: () => PromiseLike<{ data: T | null; error: { message: string } | null }>,
): Promise<T> {
  let message = '';
  for (let attempt = 1; attempt <= 3; attempt++) {
    const { data, error } = await run();
    if (!error && data != null) return data;
    message = error?.message ?? 'no data returned';
    if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, attempt * 500));
  }
  throw new Error(`sitemap: ${label} failed: ${message}`);
}

/**
 * must() for a query that can match more than 1,000 rows. The database returns at
 * most 1,000 rows per request WHATEVER .limit() says, and gives no error — a plain
 * `.limit(10000)` here silently left ~900 self-serve listings out of the sitemap.
 * `query` must build a fresh query each call; it is ordered by id and read in pages.
 */
async function mustAll<T>(
  label: string,
  query: () => {
    order: (column: string) => {
      range: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>;
    };
  },
): Promise<T[]> {
  const all: T[] = [];
  for (let from = 0; ; from += 1000) {
    const rows = await must<T[]>(label, () => query().order('id').range(from, from + 999));
    all.push(...rows);
    if (rows.length < 1000) return all;
  }
}

/**
 * The shared page helpers (getQualifyingMetros() etc.) swallow query errors and
 * return []. Each live section always has entries, so an empty one means the
 * query failed — throw, for the same reason as must().
 */
function nonEmpty<T>(label: string, rows: T[]): T[] {
  if (rows.length === 0) throw new Error(`sitemap: ${label} came back empty`);
  return rows;
}

/** IDs of public listings whose (potentially huge) JSON `column` is null. */
async function publicListingIdsMissing(column: 'crawl_snapshot' | 'extracted_data'): Promise<Set<string>> {
  const ids = new Set<string>();
  for (let offset = 0; ; offset += 1000) {
    const rows = await must<{ id: string }[]>(`${column} presence`, () =>
      publicListings('id').is(column, null).order('id').range(offset, offset + 999),
    );
    for (const row of rows) ids.add(row.id);
    if (rows.length < 1000) return ids;
  }
}

export async function GET() {
  const baseUrl = 'https://touchlesscarwashfinder.com';
  const now = new Date().toISOString();

  // Paginate past Supabase's default 1000-row limit. We fetch the quality-check
  // fields (rating, review_count, is_claimed, is_featured, and boolean flags for
  // crawl_snapshot/extracted_data presence) so we can filter out thin listings
  // client-side using the same isThinListing() predicate used by the listing
  // detail page. This keeps the sitemap and per-page robots tags in lockstep.
  //
  // We don't fetch crawl_snapshot / extracted_data themselves: they are ~42 MB
  // across the table, far too much to pull on every hourly rebuild. Supabase-js
  // can't select "is null" computed columns, so we fetch the IDs where each is
  // null and mark the listings accordingly.
  type SitemapRow = {
    id: string;
    slug: string;
    city: string;
    state: string;
    created_at: string;
    updated_at: string | null;
    latitude: number | null;
    longitude: number | null;
    rating: number | null;
    review_count: number | null;
    is_claimed: boolean | null;
    is_featured: boolean | null;
    parent_chain: string | null;
    google_description: string | null;
    has_crawl_snapshot?: boolean;
    has_extracted_data?: boolean;
  };
  const allListings: SitemapRow[] = [];
  // State codes that have >=1 listing qualifying the unlimited / 24-hour state
  // hub pages. Those pages notFound() when their state has zero qualifying
  // listings (see app/unlimited-touchless-car-wash/[state] and
  // app/24-hour-touchless-car-wash/[state]), and are otherwise index +
  // self-canonical — so we emit a sitemap URL for exactly the qualifying states.
  // Computed from the raw rows here (which carry hours/amenities) using the same
  // shared predicates the pages use, keeping the sitemap in lockstep with them.
  const unlimitedStates = new Set<string>();
  const twentyFourHourStates = new Set<string>();
  // Per-city per-feature match counts for the /state/<state>/<city>/feature/<f>
  // pages. Those pages go live (200, index, self-canonical) only when >=
  // MIN_LISTINGS_FOR_FEATURE_PAGE listings in the city match the feature (see
  // app/state/[state]/[city]/feature/[feature]); below that they 404. We tally
  // the same population (is_touchless + is_approved, in-city) with the same
  // FEATURE_FILTERS predicate the page and the city-page chips use, so the
  // sitemap lists exactly the combinations that return 200. Keyed "STATE||City".
  const cityFeatureCounts = new Map<string, Map<string, number>>();
  const PAGE_SIZE = 1000;
  const missingSnapshot = await publicListingIdsMissing('crawl_snapshot');
  const missingExtracted = await publicListingIdsMissing('extracted_data');
  let offset = 0;
  while (true) {
    // Ordered: without it Postgres may repeat or skip rows between pages.
    const page = await must('listings', () =>
      publicListings('id, slug, city, state, created_at, updated_at, latitude, longitude, rating, review_count, is_claimed, is_featured, parent_chain, google_description, hours, amenities')
        .order('id')
        .range(offset, offset + PAGE_SIZE - 1),
    );
    if (page.length === 0) break;
    for (const row of page) {
      const typed = row as SitemapRow & {
        hours: Record<string, string> | null;
        amenities: string[] | null;
      };
      allListings.push({
        id: typed.id,
        slug: typed.slug,
        city: typed.city,
        state: typed.state,
        created_at: typed.created_at,
        updated_at: typed.updated_at,
        latitude: typed.latitude,
        longitude: typed.longitude,
        rating: typed.rating,
        review_count: typed.review_count,
        is_claimed: typed.is_claimed,
        is_featured: typed.is_featured,
        parent_chain: typed.parent_chain,
        google_description: typed.google_description,
        has_crawl_snapshot: !missingSnapshot.has(typed.id),
        has_extracted_data: !missingExtracted.has(typed.id),
      });
      // Accumulate qualifying states for the unlimited / 24-hour hub pages.
      if (VALID_STATE_CODES.has(typed.state)) {
        if (hasSubscription({ parent_chain: typed.parent_chain, amenities: typed.amenities })) {
          unlimitedStates.add(typed.state);
        }
        if (is24h(typed.hours)) twentyFourHourStates.add(typed.state);

        // Tally per-city feature matches (same predicate as the feature page).
        if (typed.city?.trim()) {
          const matchInput: Pick<Listing, 'amenities' | 'hours' | 'wash_packages'> = {
            amenities: typed.amenities ?? [],
            hours: typed.hours,
            wash_packages: [],
          };
          const cityKey = `${typed.state}||${typed.city}`;
          for (const f of FEATURE_FILTERS) {
            if (f.matches(matchInput)) {
              let fm = cityFeatureCounts.get(cityKey);
              if (!fm) { fm = new Map<string, number>(); cityFeatureCounts.set(cityKey, fm); }
              fm.set(f.slug, (fm.get(f.slug) ?? 0) + 1);
            }
          }
        }
      }
    }
    if (page.length < PAGE_SIZE) break;
    offset += PAGE_SIZE;
  }

  // Count touchless-evidence review_snippets per listing — only needed for
  // CHAIN listings since non-chain listings don't use the snippet-count
  // signal for indexing. Goal: any chain location with ≥1 customer
  // confirmation that the wash IS touchless escapes thin-status.
  const chainListingIds = allListings.filter(l => l.parent_chain).map(l => l.id);
  const snippetCountByListing = new Map<string, number>();
  const SNIPPET_PAGE = 1000;
  // CRITICAL: chunk size MUST stay small (50). PostgREST/Supabase silently
  // drops IDs from the .in() filter when the URL gets long. 500-ID chunks
  // produced ~18KB URLs and dropped ~543 listings with touchless evidence
  // out of the sitemap. Verified by comparing chunked-aggregate against
  // per-listing exact-count queries. Do not raise this number.
  const ID_CHUNK = 50;
  const countSnippets = async (idChunk: string[]) => {
    // Paginate rows within the chunk — some listings may have 50+ snippets.
    for (let rowOffset = 0; ; rowOffset += SNIPPET_PAGE) {
      const rows = await must('review evidence', () =>
        supabase
          .from('review_snippets')
          .select('listing_id')
          .in('listing_id', idChunk)
          .eq('is_touchless_evidence', true)
          .order('id')
          .range(rowOffset, rowOffset + SNIPPET_PAGE - 1),
      );
      for (const r of rows) {
        snippetCountByListing.set(r.listing_id, (snippetCountByListing.get(r.listing_id) ?? 0) + 1);
      }
      if (rows.length < SNIPPET_PAGE) return;
    }
  };
  // A few chunks at a time: ~40 one-by-one round trips made the rebuild slow
  // enough to risk the function time limit. Keep this low — the DB is a Micro.
  const CHUNKS_AT_ONCE = 4;
  for (let i = 0; i < chainListingIds.length; i += ID_CHUNK * CHUNKS_AT_ONCE) {
    const batch: Promise<void>[] = [];
    for (let c = 0; c < CHUNKS_AT_ONCE; c++) {
      const idChunk = chainListingIds.slice(i + c * ID_CHUNK, i + (c + 1) * ID_CHUNK);
      if (idChunk.length > 0) batch.push(countSnippets(idChunk));
    }
    await Promise.all(batch);
  }

  // Filter to only valid US states (prevents non-US listings from polluting
  // sitemap) AND filter out thin listings so Google isn't advertised pages we
  // would immediately noindex when it crawled them.
  const listings = allListings.filter(l => {
    if (!VALID_STATE_CODES.has(l.state)) return false;
    if (isThinListing({
      crawl_snapshot: l.has_crawl_snapshot ? {} : null,
      extracted_data: l.has_extracted_data ? {} : null,
      rating: l.rating,
      review_count: l.review_count,
      is_claimed: l.is_claimed,
      is_featured: l.is_featured,
      parent_chain: l.parent_chain,
      google_description: l.google_description,
      review_snippet_count: snippetCountByListing.get(l.id) ?? 0,
    })) return false;
    return true;
  });

  const blogPosts = await must('blog posts', () =>
    supabase.from('blog_posts').select('slug, published_at').lte('published_at', now),
  );

  // Derive unique states and cities from listings, tracking listing counts per city
  const stateSet = new Set<string>();
  const citySet = new Set<string>();
  const cityCount = new Map<string, number>();
  for (const l of listings || []) {
    stateSet.add(l.state);
    const cityKey = `${l.state}||${l.city}`;
    citySet.add(cityKey);
    cityCount.set(cityKey, (cityCount.get(cityKey) ?? 0) + 1);
  }

  // Calculate most recent listing date per state and per city (prefer updated_at)
  const stateLastmod = new Map<string, string>();
  const cityLastmod = new Map<string, string>();
  for (const l of listings) {
    const ts = l.updated_at ?? l.created_at;
    const existing = stateLastmod.get(l.state);
    if (!existing || ts > existing) stateLastmod.set(l.state, ts);
    const cityKey = `${l.state}||${l.city}`;
    const existingCity = cityLastmod.get(cityKey);
    if (!existingCity || ts > existingCity) cityLastmod.set(cityKey, ts);
  }

  // Per-state location counts — feeds both the directory page sitemap entry
  // (always included) and the per-state statistics page sitemap entry (only
  // included when the state has ≥10 approved touchless locations, matching
  // the page's redirect-to-master-stats threshold for sparse states).
  const stateLocationCount = new Map<string, number>();
  for (const l of listings) {
    stateLocationCount.set(l.state, (stateLocationCount.get(l.state) ?? 0) + 1);
  }

  // State hub pages (/state/<state>) are indexable for EVERY valid US state /
  // DC — the page never noindexes and augments with nearby listings, so even a
  // state with zero in-state listings (DC: served entirely by nearby MD/VA) is
  // a live, self-canonical page. Emit all of them; the thin-filtered listing
  // set would wrongly drop DC.
  const stateUrls = US_STATES.map((s) => s.code).map((code) => {
    const lastmod = stateLastmod.get(code) ?? now;
    return `  <url>
    <loc>${baseUrl}/state/${getStateSlug(code)}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`;
  });

  // /state/[state]/statistics — only for states with ≥10 approved touchless
  // listings. Sparse states (HI, DC) 308-redirect this URL to the master
  // /blog/touchless-car-wash-statistics post; advertising those redirects
  // in the sitemap would waste crawl budget.
  const STATE_STATS_MIN_LOCATIONS = 10;
  const stateStatsUrls = Array.from(stateSet)
    .filter((code) => (stateLocationCount.get(code) ?? 0) >= STATE_STATS_MIN_LOCATIONS)
    .map((code) => {
      const lastmod = stateLastmod.get(code) ?? now;
      return `  <url>
    <loc>${baseUrl}/state/${getStateSlug(code)}/statistics</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>`;
    });

  // Only include cities whose page will be indexable. The city page noindexes
  // when (in-city + nearby-within-radius) < INDEXABLE_MIN_EFFECTIVE, so the
  // sitemap must mirror that — otherwise we advertise URLs that immediately
  // tell Google not to index them, a contradiction that hurts crawl budget.
  // For cities with enough in-city listings on their own this is a cheap
  // length check; thinner cities require a nearby-count pass over the
  // already-loaded listings array (no extra DB calls).
  // City-hub indexability must mirror the city PAGE exactly, and the page
  // counts ALL approved-touchless listings — thin ones INCLUDED — toward both
  // its in-city set (getCityTouchlessListings) and its nearby augmentation
  // (getNearbyForCity → getStateListingsForAugment). Thin-filtering only hides
  // a listing's own DETAIL url; a thin listing still renders as a card on the
  // city hub and still adds real content there. So the hub's
  // in-sitemap⟺indexable decision is computed over the THIN-INCLUSIVE
  // population below, NOT the thin-filtered `listings` array used for the
  // per-listing urls. Using `listings` here dropped cities whose only in-city
  // listing is thin but which the page still indexes via nearby augmentation
  // (e.g. North Canaan, CT = 1 thin in-city + 2 nearby in Torrington) →
  // "indexable page missing from sitemap" drift. Mirrors
  // app/state/[state]/[city]/page.tsx + lib/nearby-augment.ts.
  const cityHubListings = allListings.filter((l) => VALID_STATE_CODES.has(l.state));
  const listingsByCity = new Map<string, typeof cityHubListings>();
  const hubByState = new Map<string, typeof cityHubListings>();
  for (const l of cityHubListings) {
    const k = `${l.state}||${l.city}`;
    const arr = listingsByCity.get(k) ?? [];
    arr.push(l);
    listingsByCity.set(k, arr);
    const st = hubByState.get(l.state) ?? [];
    st.push(l);
    hubByState.set(l.state, st);
  }

  // Effective "in or near" count for a city hub — mirrors the city page's
  // listings.length + getNearbyForCity(...).length. Uses the shared bestNearby()
  // helper over the same-state thin-inclusive pool, so a mis-geocoded in-city
  // listing can't suppress the count and the verdict matches the page regardless
  // of row order (the page orders in-city by rating; we don't). The nearby pool
  // is the SAME population the page's getStateListingsForAugment loads
  // (is_touchless + is_approved + same state); bestNearby skips coordless rows.
  function effectiveCityCount(stateCode: string, cityKey: string): number {
    const inCity = listingsByCity.get(cityKey) ?? [];
    if (inCity.length >= INDEXABLE_MIN_EFFECTIVE) return inCity.length;
    const cityName = inCity[0]?.city ?? '';
    const excludeIds = new Set(inCity.map((l) => l.id));
    const nearby = bestNearby(inCity, hubByState.get(stateCode) ?? [], cityName, excludeIds).length;
    return inCity.length + nearby;
  }

  // Candidate city set is the thin-inclusive one (listingsByCity.keys()), not
  // the thin-filtered `citySet`, so thin-only-but-augmented cities are eligible.
  const cityUrls = Array.from(listingsByCity.keys())
    .filter((key) => {
      const [stateCode] = key.split('||');
      return effectiveCityCount(stateCode, key) >= INDEXABLE_MIN_EFFECTIVE;
    })
    .map((key) => {
      const [stateCode, city] = key.split('||');
      const lastmod = cityLastmod.get(key) ?? now;
      return `  <url>
    <loc>${baseUrl}/state/${getStateSlug(stateCode)}/${slugify(city)}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`;
    });

  const listingUrls = (listings || []).filter((listing) => listing.city?.trim()).map((listing) => {
    const stateSlug = getStateSlug(listing.state);
    const citySlug = slugify(listing.city);
    return `  <url>
    <loc>${baseUrl}/state/${stateSlug}/${citySlug}/${listing.slug}</loc>
    <lastmod>${listing.updated_at ?? listing.created_at}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>`;
  });

  // ── Self-serve directory (only emitted when the category is live) ──
  // Landing + per-state hubs + self-serve-ONLY listing detail pages. Mixed
  // touchless+self-serve listings are already emitted above via listingUrls, so
  // we filter to !is_touchless here to avoid duplicate <loc> entries. Mirrors the
  // exact render/robots gate in lib/self-serve.ts, keeping sitemap ⟺ indexable.
  let selfServeUrls: string[] = [];
  if (SELF_SERVE_LIVE) {
    const [ssTally, ssCities, ssListingRows] = await Promise.all([
      selfServeStateTally().then((rows) => nonEmpty('self-serve states', rows)),
      qualifyingSelfServeCities().then((rows) => nonEmpty('self-serve cities', rows)),
      mustAll('self-serve listings', () => publicSelfServeListings('slug, state, city, is_touchless, updated_at, created_at')),
    ]);
    const ssListings = ssListingRows as {
      slug: string; state: string; city: string | null; is_touchless: boolean | null;
      updated_at: string | null; created_at: string | null;
    }[];
    selfServeUrls.push(`  <url>
    <loc>${baseUrl}/self-serve-car-wash</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`);
    // Self-serve Best-Of index (/best-self-serve). Per-metro pages are emitted separately below.
    selfServeUrls.push(`  <url>
    <loc>${baseUrl}/best-self-serve</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`);
    for (const { code } of ssTally) {
      selfServeUrls.push(`  <url>
    <loc>${baseUrl}/self-serve-car-wash/${getStateSlug(code)}</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>`);
    }
    // City hubs — only cities whose effective in-or-near count qualifies (shared
    // qualifyingSelfServeCities() drives BOTH this and the page's index/noindex,
    // the same effective-count model the touchless city hubs use).
    for (const c of ssCities) {
      selfServeUrls.push(`  <url>
    <loc>${baseUrl}/self-serve-car-wash/${getStateSlug(c.stateCode)}/${c.citySlug}</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>`);
    }
    for (const l of ssListings) {
      if (l.is_touchless || !l.city?.trim() || !VALID_STATE_CODES.has(l.state)) continue;
      selfServeUrls.push(`  <url>
    <loc>${baseUrl}/state/${getStateSlug(l.state)}/${slugify(l.city)}/${l.slug}</loc>
    <lastmod>${l.updated_at ?? l.created_at ?? now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>`);
    }
  }

  // ── Hand-wash directory (only emitted when the category is live) ──
  // Landing + Best-Of index + per-state/city hubs + hand-wash-ONLY listing detail pages.
  // A hand wash that's also touchless (listingUrls) or self-serve (selfServeUrls) is already
  // emitted there, so we filter to !is_touchless && !is_self_service to avoid duplicate <loc>.
  // Mirrors the exact render/robots gate in lib/hand-wash.ts, keeping sitemap ⟺ indexable.
  let handWashUrls: string[] = [];
  if (HAND_WASH_LIVE) {
    const [hwTally, hwCities, hwListingRows] = await Promise.all([
      handWashStateTally().then((rows) => nonEmpty('hand-wash states', rows)),
      qualifyingHandWashCities().then((rows) => nonEmpty('hand-wash cities', rows)),
      mustAll('hand-wash listings', () => publicHandWashListings('slug, state, city, is_touchless, is_self_service, updated_at, created_at')),
    ]);
    const hwListings = hwListingRows as {
      slug: string; state: string; city: string | null; is_touchless: boolean | null; is_self_service: boolean | null;
      updated_at: string | null; created_at: string | null;
    }[];
    handWashUrls.push(`  <url>
    <loc>${baseUrl}/hand-car-wash</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`);
    handWashUrls.push(`  <url>
    <loc>${baseUrl}/best-hand-wash</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`);
    for (const { code } of hwTally) {
      handWashUrls.push(`  <url>
    <loc>${baseUrl}/hand-car-wash/${getStateSlug(code)}</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>`);
    }
    // City hubs — only cities with >= MIN_HAND_WASH_CITY listings (shared
    // qualifyingHandWashCities() drives BOTH this and the page's 200-vs-404).
    for (const c of hwCities) {
      handWashUrls.push(`  <url>
    <loc>${baseUrl}/hand-car-wash/${getStateSlug(c.stateCode)}/${c.citySlug}</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>`);
    }
    for (const l of hwListings) {
      if (l.is_touchless || l.is_self_service || !l.city?.trim() || !VALID_STATE_CODES.has(l.state)) continue;
      handWashUrls.push(`  <url>
    <loc>${baseUrl}/state/${getStateSlug(l.state)}/${slugify(l.city)}/${l.slug}</loc>
    <lastmod>${l.updated_at ?? l.created_at ?? now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>`);
    }
  }

  // Hand-wash Best-Of metro pages — gated by getQualifyingHandWashMetros(), the SAME function the
  // page uses to decide 200-vs-redirect, so the sitemap lists exactly the /best-hand-wash/<slug>
  // pages that 200.
  const handWashBestOfUrls = HAND_WASH_LIVE
    ? nonEmpty('hand-wash metros', await getQualifyingHandWashMetros()).map((metro) => `  <url>
    <loc>${baseUrl}/best-hand-wash/${metro.slug}</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`)
    : [];

  // ── Detailing directory (only emitted when the category is live) ──
  // Landing + Best-Of index + per-state/city hubs + detailing-ONLY listing detail pages.
  // A detailer that's also touchless / self-serve / hand-wash is already emitted in those
  // sections, so we filter to !is_touchless && !is_self_service && !is_hand_wash to avoid a
  // duplicate <loc>. Mirrors the exact render/robots gate in lib/detailing.ts (sitemap ⟺ indexable).
  let detailingUrls: string[] = [];
  if (DETAILING_LIVE) {
    const [dTally, dCities, dListingRows] = await Promise.all([
      detailingStateTally().then((rows) => nonEmpty('detailing states', rows)),
      qualifyingDetailingCities().then((rows) => nonEmpty('detailing cities', rows)),
      mustAll('detailing listings', () => publicDetailingListings('slug, state, city, is_touchless, is_self_service, is_hand_wash, updated_at, created_at')),
    ]);
    const dListings = dListingRows as {
      slug: string; state: string; city: string | null; is_touchless: boolean | null; is_self_service: boolean | null;
      is_hand_wash: boolean | null; updated_at: string | null; created_at: string | null;
    }[];
    detailingUrls.push(`  <url>
    <loc>${baseUrl}/car-detailing</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`);
    detailingUrls.push(`  <url>
    <loc>${baseUrl}/best-detailing</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`);
    for (const { code } of dTally) {
      detailingUrls.push(`  <url>
    <loc>${baseUrl}/car-detailing/${getStateSlug(code)}</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>`);
    }
    // City hubs — only cities with >= MIN_DETAILING_CITY listings (shared
    // qualifyingDetailingCities() drives BOTH this and the page's 200-vs-404).
    for (const c of dCities) {
      detailingUrls.push(`  <url>
    <loc>${baseUrl}/car-detailing/${getStateSlug(c.stateCode)}/${c.citySlug}</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>`);
    }
    for (const l of dListings) {
      if (l.is_touchless || l.is_self_service || l.is_hand_wash || !l.city?.trim() || !VALID_STATE_CODES.has(l.state)) continue;
      detailingUrls.push(`  <url>
    <loc>${baseUrl}/state/${getStateSlug(l.state)}/${slugify(l.city)}/${l.slug}</loc>
    <lastmod>${l.updated_at ?? l.created_at ?? now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>`);
    }
  }

  // Detailing Best-Of metro pages — gated by getQualifyingDetailingMetros(), the SAME function the
  // page uses to decide 200-vs-redirect, so the sitemap lists exactly the /best-detailing/<slug>
  // pages that 200.
  const detailingBestOfUrls = DETAILING_LIVE
    ? nonEmpty('detailing metros', await getQualifyingDetailingMetros()).map((metro) => `  <url>
    <loc>${baseUrl}/best-detailing/${metro.slug}</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`)
    : [];

  // Retired blog slugs that 301-redirect elsewhere (see next.config.js
  // redirects) must not be advertised even though a published_at row lingers.
  const REDIRECTED_BLOG_SLUGS = new Set(['recommended-products']); // -> /shop
  const blogUrls = blogPosts
    .filter((post) => !REDIRECTED_BLOG_SLUGS.has(post.slug))
    .map((post) => {
      return `  <url>
    <loc>${baseUrl}/blog/${post.slug}</loc>
    <lastmod>${post.published_at}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>`;
    });

  // Best Of metro pages — use the canonical getQualifyingMetros() (>=5 verified
  // touchless within radius, predominantly-disliked removed) so the sitemap
  // lists exactly the metros whose /best/<slug> page renders 200 (index,
  // self-canonical). The page 308-redirects below 5; the old ad-hoc >=3
  // thin-filtered count here advertised metros the page redirected away.
  const qualifyingMetros = nonEmpty('metros', await getQualifyingMetros());
  const bestOfUrls = qualifyingMetros.map((metro) => `  <url>
    <loc>${baseUrl}/best/${metro.slug}</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>`);

  // Self-serve Best-Of metro pages — gated by getQualifyingSelfServeMetros() (>=5 public
  // self-serve within radius AND >=1 best-of-eligible winner), the SAME function the page uses to
  // decide 200-vs-redirect, so the sitemap lists exactly the /best-self-serve/<slug> pages that 200.
  const selfServeBestOfUrls = SELF_SERVE_LIVE
    ? nonEmpty('self-serve metros', await getQualifyingSelfServeMetros()).map((metro) => `  <url>
    <loc>${baseUrl}/best-self-serve/${metro.slug}</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`)
    : [];

  // Feature pages
  const featureIndexUrl = `  <url>
    <loc>${baseUrl}/features</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`;

  const featureHubUrls = FEATURES.map((f) => `  <url>
    <loc>${baseUrl}/features/${f.slug}</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`);

  // Feature × state pages (/features/<slug>/<state>). These are self-canonical
  // and indexable at/above 3 listings (see app/features/[slug]/[state]/page.tsx,
  // which noindexes below that), so we mirror that exact threshold here. Uses
  // the same feature_state_counts RPC the page uses for its noindex gate, so the
  // sitemap and the per-page robots tag stay in lockstep. Combinations under 3
  // listings noindex and are omitted.
  const FEATURE_STATE_MIN = 3;
  const featureStateData = await Promise.all(
    FEATURES.map(async (f) => ({
      slug: f.slug,
      rows: await must<{ state: string; count: number }[]>(`feature counts (${f.slug})`, () =>
        supabase.rpc('feature_state_counts', { p_filter_slug: f.slug }),
      ),
    })),
  );
  const featureStateUrls: string[] = [];
  for (const { slug, rows } of featureStateData) {
    for (const row of rows) {
      if (!VALID_STATE_CODES.has(row.state)) continue;
      if (Number(row.count) < FEATURE_STATE_MIN) continue;
      featureStateUrls.push(`  <url>
    <loc>${baseUrl}/features/${slug}/${getStateSlug(row.state)}</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>`);
    }
  }

  // Equipment pages — index, brand pages, and model pages
  const equipmentUrls: string[] = [];
  equipmentUrls.push(`  <url>
    <loc>${baseUrl}/equipment</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`);
  equipmentUrls.push(`  <url>
    <loc>${baseUrl}/videos</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.6</priority>
  </url>`);

  // Get equipment brand counts to only include brands with listings
  const brandCounts = await must('equipment brands', () =>
    publicListings('equipment_brand').not('equipment_brand', 'is', null),
  );

  const brandCountMap = new Map<string, number>();
  for (const row of brandCounts) {
    brandCountMap.set(row.equipment_brand, (brandCountMap.get(row.equipment_brand) ?? 0) + 1);
  }

  for (const brand of EQUIPMENT_BRAND_DATA) {
    if ((brandCountMap.get(brand.slug) ?? 0) >= 2) {
      equipmentUrls.push(`  <url>
    <loc>${baseUrl}/equipment/${brand.slug}</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>`);
    }
  }

  // Per-model URLs were retired: every /equipment/<brand>/<model> now
  // 301-redirects to the vendor page's #model-<slug> section, so we no longer
  // emit them in the sitemap (the brand URLs above carry the equipment SEO).

  // ── Chain pages ──────────────────────────────────────────────────────────────
  // The chain hub (/chain/<slug>) noindexes when it has < 5 approved touchless
  // locations (thinChain = total < 5 in app/chain/[slug]/page.tsx). Mirror that
  // exactly — count by parent_chain over the same approved-touchless population —
  // so the sitemap never lists a noindexed thin chain.
  const CHAIN_HUB_MIN = 5;
  const chainApprovedCount = new Map<string, number>();
  for (const l of allListings) {
    if (l.parent_chain) {
      chainApprovedCount.set(l.parent_chain, (chainApprovedCount.get(l.parent_chain) ?? 0) + 1);
    }
  }
  const chainUrls: string[] = [];
  chainUrls.push(`  <url>
    <loc>${baseUrl}/chains</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`);
  for (const chain of CHAINS) {
    if ((chainApprovedCount.get(chain.name) ?? 0) < CHAIN_HUB_MIN) continue;
    chainUrls.push(`  <url>
    <loc>${baseUrl}/chain/${chain.slug}</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>`);
  }

  // ── Chain ranking pages ──────────────────────────────────────────────────
  // /best/chains (national Top 10) + /best/chains/<region> (5 regions). Both are
  // always index + self-canonical (the region page only notFound()s on an
  // unknown region slug), so every CHAIN_REGIONS entry is advertised.
  const chainRankingUrls: string[] = [];
  chainRankingUrls.push(`  <url>
    <loc>${baseUrl}/best/chains</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`);
  for (const region of CHAIN_REGIONS) {
    chainRankingUrls.push(`  <url>
    <loc>${baseUrl}/best/chains/${region.slug}</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>`);
  }

  // ── Unlimited / 24-hour state hub pages ───────────────────────────────────
  // Emitted only for states with >=1 qualifying listing (matching each page's
  // notFound() guard), computed above into unlimitedStates / twentyFourHourStates.
  const unlimitedStateUrls = Array.from(unlimitedStates).map((code) => `  <url>
    <loc>${baseUrl}/unlimited-touchless-car-wash/${getStateSlug(code)}</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>`);
  const twentyFourHourStateUrls = Array.from(twentyFourHourStates).map((code) => `  <url>
    <loc>${baseUrl}/24-hour-touchless-car-wash/${getStateSlug(code)}</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>`);

  // ── Per-city feature pages ────────────────────────────────────────────────
  // /state/<state>/<city>/feature/<feature> for every combination that meets the
  // feature page's >= MIN_LISTINGS_FOR_FEATURE_PAGE gate (tallied above).
  const featureCityUrls: string[] = [];
  for (const [cityKey, fm] of Array.from(cityFeatureCounts)) {
    const [stateCode, city] = cityKey.split('||');
    if (!VALID_STATE_CODES.has(stateCode) || !city) continue;
    for (const [featureSlug, count] of Array.from(fm)) {
      if (count < MIN_LISTINGS_FOR_FEATURE_PAGE) continue;
      featureCityUrls.push(`  <url>
    <loc>${baseUrl}/state/${getStateSlug(stateCode)}/${slugify(city)}/feature/${featureSlug}</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.6</priority>
  </url>`);
    }
  }

  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${baseUrl}</loc>
    <lastmod>${now}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>${baseUrl}/states</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>
  <url>
    <loc>${baseUrl}/blog</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>
  <url>
    <loc>${baseUrl}/about</loc>
    <lastmod>${now}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>${baseUrl}/best</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>
  <url>
    <loc>${baseUrl}/dataset</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>${baseUrl}/unlimited-touchless-car-wash</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>
  <url>
    <loc>${baseUrl}/24-hour-touchless-car-wash</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>
  <url>
    <loc>${baseUrl}/laser-car-wash</loc>
    <lastmod>${now}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>${baseUrl}/touchless-satisfaction-score</loc>
    <lastmod>${now}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>${ADVISOR_LIVE ? `
  <url>
    <loc>${baseUrl}/car-wash-advisor</loc>
    <lastmod>${now}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>` : ''}
  <url>
    <loc>${baseUrl}/shop</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>${baseUrl}/shop/best-touchless-car-wash-soap</loc>
    <lastmod>${now}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>${baseUrl}/shop/best-foam-cannon</loc>
    <lastmod>${now}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>${baseUrl}/shop/touchless-car-wash-at-home</loc>
    <lastmod>${now}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>${baseUrl}/shop/best-pressure-washer-for-cars</loc>
    <lastmod>${now}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>${baseUrl}/shop/best-snow-foam</loc>
    <lastmod>${now}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>${baseUrl}/shop/best-car-drying-towel</loc>
    <lastmod>${now}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>${baseUrl}/shop/best-ceramic-coating-spray</loc>
    <lastmod>${now}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>${baseUrl}/privacy-policy</loc>
    <lastmod>${now}</lastmod>
    <changefreq>yearly</changefreq>
    <priority>0.3</priority>
  </url>
  <url>
    <loc>${baseUrl}/terms-of-service</loc>
    <lastmod>${now}</lastmod>
    <changefreq>yearly</changefreq>
    <priority>0.3</priority>
  </url>
  <url>
    <loc>${baseUrl}/contact</loc>
    <lastmod>${now}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>${baseUrl}/add-listing</loc>
    <lastmod>${now}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
${bestOfUrls.join('\n')}
${selfServeBestOfUrls.join('\n')}
${handWashBestOfUrls.join('\n')}
${detailingBestOfUrls.join('\n')}
${featureIndexUrl}
${featureHubUrls.join('\n')}
${featureStateUrls.join('\n')}
${equipmentUrls.join('\n')}
${chainUrls.join('\n')}
${chainRankingUrls.join('\n')}
${unlimitedStateUrls.join('\n')}
${twentyFourHourStateUrls.join('\n')}
${featureCityUrls.join('\n')}
${stateUrls.join('\n')}
${stateStatsUrls.join('\n')}
${cityUrls.join('\n')}
${listingUrls.join('\n')}
${blogUrls.join('\n')}
${selfServeUrls.join('\n')}
${handWashUrls.join('\n')}
${detailingUrls.join('\n')}
</urlset>`;

  return new Response(sitemap, {
    headers: {
      'Content-Type': 'application/xml',
    },
  });
}
