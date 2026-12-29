# Directory maintenance: two jobs, no paid services

Run both about every six months (next: June 2027). Avoid weeks with a US holiday, when Google shows special hours.
Both read public Google Maps pages in a visible, signed-out browser window. Leave the window alone and never sign in to it.
Pause them during `npm run build` / `verify:seo`: they starve the connection and cause false failures.

## 1. Update every live listing (about 3½ hours for ~6,900)
```
node scripts/maintenance/update-listings.mjs --run update-2027-06            # read + plan, changes nothing
node scripts/maintenance/update-listings.mjs --run update-2027-06 --apply    # apply, after looking over the plan
```
Try `--sample 50` first. Re-running the same command resumes it.

- Updates hours, phone, rating, review count and the 24-hour label; clears hijacked websites; hides closed washes.
- Never overwrites details an owner gave us, or a row edited since the plan was made.
- Hours on a gas station's page are the store's, not the wash's: ignored.
- "We say 24 hours, Google says less" and big drops in review count are held, not applied.
- "Permanently closed" is not proof: about a third are the same wash under a new name. A nearby search decides.
- Undo: `scripts/_backup_<run>.json` holds every row as it was.
- `rescore` in the plan lists washes whose rating or review count moved enough to re-read reviews. Signed-out Google
  shows only ~5 reviews, which gives biased scores, so read these through Michael's signed-in Chrome, up to ~100 a run.
  Match existing reviews by text + reviewer: Google's review ids have changed length.

## 2. Find new washes (about 30 minutes)
```
node scripts/maintenance/find-new-washes.mjs --run find-2027-06 --max 330
```
Writes `scripts/discovery-output/<run>/leads-checked.json` and changes nothing in the database.
Sources: Kwik Trip's official wash list, Johnny's Markets, Terrible's, OpenStreetMap.

- "promising" is a lead, not proof. Add it only with a chain list, or a customer or sign naming a touchless wash.
- A map tag alone is not enough: most turn out to be self-serve bays.
- Check "self-serve" leads for a touchless bay too: look at the photos (signs, price board), and search the reviews for
  "touch" in Michael's signed-in Chrome. 3 of 36 had one in December 2026.
- Photos: `scripts/maps_gallery.py <place ids>`; look at every one before using it.
- Read `crawl_notes` before restoring a hidden row. A person may have ruled it out, or it may be a merged duplicate.
- Publish only when complete: right address and position, place id, real photo, amenities, description.
- Chain pages with fewer than two touchless reviews are kept out of search results by `lib/listing-quality.ts`. Expected.
