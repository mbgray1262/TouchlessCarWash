/**
 * Groups copies of the SAME customer review within one listing.
 *
 * Two mining runs can save one Google review twice: with differently prefixed ids,
 * or once as a shortened preview ending in "…" and once in full. Rows are the same
 * review when they share the Google review id, or the same reviewer name plus the
 * same text (or one text starts with / contains the opening of the other).
 *
 * Identical text alone is NOT enough: different people really do write
 * "Great touchless car wash".
 */
export const normRid = (rid) =>
  (rid || '').replace(/^gsc-[0-9a-f-]{36}-/i, '').replace(/^g-/, '').trim();

const squash = (t) => (t || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

export function isSameReview(a, b) {
  const ra = normRid(a.review_id);
  if (ra && ra === normRid(b.review_id)) return true;
  const name = squash(a.reviewer_name);
  if (!name || name !== squash(b.reviewer_name)) return false;
  const ta = squash(a.review_text);
  const tb = squash(b.review_text);
  if (ta.length >= 8 && ta === tb) return true;
  const [short, long] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  return short.length >= 25 && long.includes(short.slice(0, 60));
}

/** Arrays of copies, best copy first: labelled for touchless, then earliest saved. */
export function groupSameReviews(rows) {
  const ordered = [...rows].sort(
    (a, b) =>
      Number(!!b.touchless_about) - Number(!!a.touchless_about) ||
      Date.parse(a.created_at) - Date.parse(b.created_at) ||
      (a.id < b.id ? -1 : 1),
  );
  const groups = [];
  for (const r of ordered) {
    const g = groups.find((grp) => grp.some((x) => isSameReview(x, r)));
    if (g) g.push(r);
    else groups.push([r]);
  }
  return groups;
}
