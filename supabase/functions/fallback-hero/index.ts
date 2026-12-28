/**
 * RETIRED. This saved Google Street View URLs containing our API key into public
 * listings, and needed no login. Kept as a stub so the old address answers "gone";
 * do not bring the old version back.
 */
Deno.serve(() =>
  Response.json(
    { error: 'This tool has been retired.' },
    { status: 410, headers: { 'Access-Control-Allow-Origin': '*' } },
  ));
