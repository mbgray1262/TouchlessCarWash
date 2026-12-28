/**
 * Google photo addresses we may store or send to a browser.
 *
 * A Places "media" URL carries our API key in it, so it must never be saved to a
 * listing or returned. Ask Google for the picture's own keyless address instead.
 */
export async function keylessPhotoUrl(photoName: string, apiKey: string, w = 1200, h = 800): Promise<string | null> {
  try {
    const res = await fetch(
      `https://places.googleapis.com/v1/${photoName}/media?maxHeightPx=${h}&maxWidthPx=${w}&skipHttpRedirect=true`,
      { headers: { 'X-Goog-Api-Key': apiKey } },
    );
    if (!res.ok) return null;
    const { photoUri } = await res.json();
    return typeof photoUri === 'string' && !photoUri.includes(apiKey) ? photoUri : null;
  } catch {
    return null;
  }
}

export async function keylessPhotoUrls(
  photos: Array<{ name: string }> | undefined,
  apiKey: string,
): Promise<string[]> {
  const urls = await Promise.all((photos ?? []).slice(0, 10).map((p) => keylessPhotoUrl(p.name, apiKey)));
  return urls.filter((u): u is string => u !== null);
}
