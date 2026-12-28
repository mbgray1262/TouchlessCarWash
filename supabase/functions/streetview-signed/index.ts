/**
 * RETIRED. This returned a Google URL with our API key inside it, to anyone.
 * The admin now uses /api/admin/streetview-capture on the site. Kept as a stub so
 * the old address answers "gone"; do not bring the old version back.
 */
Deno.serve(() =>
  Response.json(
    { error: 'This tool has been retired.' },
    { status: 410, headers: { 'Access-Control-Allow-Origin': '*' } },
  ));
