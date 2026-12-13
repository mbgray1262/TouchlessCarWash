-- Hiding a wash must PAUSE its 2026 Best-Of award, not erase it.
--
-- remove_demoted_trophy (20260608180000) DELETED a wash's best_of_rankings rows when
-- it was unapproved or marked not touchless. Right while it is hidden, but nothing put
-- the award back when the wash returned: 43 of 463 frozen awards were lost this way
-- between 2026-06-30 and 2026-12-13, 41 of them for washes that are public again.
--
-- Rows now move to best_of_rankings_paused and move back when the wash is
-- approved + touchless again. Every reader of best_of_rankings stays unchanged, and
-- the freeze trigger still blocks all other writes.

CREATE TABLE IF NOT EXISTS best_of_rankings_paused (
  id uuid PRIMARY KEY,
  listing_id uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  metro_slug text NOT NULL,
  metro_name text NOT NULL,
  rank smallint NOT NULL,
  score numeric(5,1) NOT NULL,
  computed_at timestamptz NOT NULL,
  paused_at timestamptz NOT NULL DEFAULT now(),
  -- 'hidden' comes back automatically; any other reason is a manual hold.
  reason text NOT NULL DEFAULT 'hidden',
  UNIQUE (listing_id, metro_slug)
);

-- Service role only: no policies for anon/authenticated.
ALTER TABLE best_of_rankings_paused ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION cascade_remove_demoted_trophy()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM set_config('app.allow_best_of_write', 'on', true);
  INSERT INTO best_of_rankings_paused (id, listing_id, metro_slug, metro_name, rank, score, computed_at)
    SELECT id, listing_id, metro_slug, metro_name, rank, score, computed_at
    FROM best_of_rankings WHERE listing_id = NEW.id
    ON CONFLICT (listing_id, metro_slug) DO NOTHING;
  DELETE FROM best_of_rankings WHERE listing_id = NEW.id;
  PERFORM set_config('app.allow_best_of_write', 'off', true);
  RETURN NEW;
END
$$;

-- Put 'hidden' awards back for one public wash. Skips a place someone else now holds.
CREATE OR REPLACE FUNCTION restore_paused_trophies()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM set_config('app.allow_best_of_write', 'on', true);
  WITH restored AS (
    INSERT INTO best_of_rankings (id, listing_id, metro_slug, metro_name, rank, score, computed_at)
      SELECT p.id, p.listing_id, p.metro_slug, p.metro_name, p.rank, p.score, p.computed_at
      FROM best_of_rankings_paused p
      WHERE p.listing_id = NEW.id
        AND p.reason = 'hidden'
        AND NOT EXISTS (
          SELECT 1 FROM best_of_rankings b
          WHERE b.metro_slug = p.metro_slug AND b.rank = p.rank)
      ON CONFLICT (listing_id, metro_slug) DO NOTHING
      RETURNING id
  )
  DELETE FROM best_of_rankings_paused WHERE id IN (SELECT id FROM restored);
  PERFORM set_config('app.allow_best_of_write', 'off', true);
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS restore_trophy_on_return ON listings;
CREATE TRIGGER restore_trophy_on_return
  AFTER UPDATE OF is_touchless, is_approved ON listings
  FOR EACH ROW
  WHEN (NEW.is_touchless IS TRUE AND NEW.is_approved IS TRUE
        AND (OLD.is_touchless IS DISTINCT FROM TRUE OR OLD.is_approved IS DISTINCT FROM TRUE))
  EXECUTE FUNCTION restore_paused_trophies();

-- One-time restore of the lost awards, from the 2026-06-30 copy of the table.
-- Left out: Kansas City #3, the second listing of the same OTTO wash that holds #1.
INSERT INTO best_of_rankings_paused (id, listing_id, metro_slug, metro_name, rank, score, computed_at)
SELECT v.id::uuid, v.listing_id::uuid, v.metro_slug, v.metro_name, v.rank, v.score, v.computed_at::timestamptz
FROM (VALUES
  ('ab72c838-9459-4920-8be2-e377c31e966b', '8f900298-9dad-428d-96c4-3c9afd464919', 'adrian', 'Adrian, MI', 2, 74.7, '2026-06-25T16:44:35.987+00:00'),
  ('bb399055-da14-4a7e-8a12-89110c486ff9', 'ced15ef5-0401-43e6-a7c4-1c9122b8e4fe', 'albany', 'Albany, NY', 2, 75.4, '2026-06-25T16:44:35.987+00:00'),
  ('8e6f074e-18aa-4062-9627-b2223c8cb8b3', '31fb6f17-63b1-4b92-b942-b8fcfa414340', 'albuquerque', 'Albuquerque, NM', 2, 88.4, '2026-06-25T16:44:35.987+00:00'),
  ('2640394e-742b-4fd6-9ea7-ac6b010a21fe', '97138196-a7b2-4d40-a43e-619dbc8b62e2', 'asheville', 'Asheville, NC', 3, 71.4, '2026-06-25T16:44:35.987+00:00'),
  ('4ee2ddc6-ea9e-4bfa-a35b-9504052bfcd4', 'be83f2a0-8c4a-4dd0-950a-80f10a93e914', 'columbia-sc', 'Columbia, SC', 2, 70.6, '2026-06-25T16:44:35.987+00:00'),
  ('e3452c39-4005-48f6-a854-de084befa66e', 'f23152df-8ab4-4652-8ee0-59cbb9d51bfd', 'duluth', 'Duluth, MN', 1, 78.3, '2026-06-25T16:44:35.987+00:00'),
  ('a61b21cb-d992-4f07-9fd3-31f478bb224b', '97a2e036-6ab6-4162-a1b6-dcde69e8290f', 'eau-claire', 'Eau Claire, WI', 3, 64.9, '2026-06-25T16:44:35.987+00:00'),
  ('0ad8c118-f5b1-4f65-924f-087c5b141b5e', '6c150c10-85eb-46e3-b52e-c45c3b4828a0', 'elkhart', 'Elkhart, IN', 2, 92.2, '2026-06-25T16:44:35.987+00:00'),
  ('367710fa-da78-4cf6-b54f-02ddc26d57da', 'b20dd337-da2d-4cb4-ae1f-06dacc3fb34d', 'evansville', 'Evansville, IN', 3, 80.5, '2026-06-25T16:44:35.987+00:00'),
  ('8e8ed248-b5b7-4ec9-a372-27c88e9cb1d6', '63d08726-ec9e-4f4f-a07a-2a571538daa6', 'fitchburg', 'Fitchburg, MA', 1, 85.4, '2026-06-25T16:44:35.987+00:00'),
  ('fb235944-c9a5-4512-a966-20dc00f4dbf7', 'd817efa6-c925-4b80-bb50-514a118690fd', 'fitchburg', 'Fitchburg, MA', 2, 82.8, '2026-06-25T16:44:35.987+00:00'),
  ('226437b1-7033-4c7b-a595-d4b4ed3e1729', 'e04d0063-9f2b-42b5-b1ab-6cf128a25b8c', 'grand-forks', 'Grand Forks, ND', 3, 70.9, '2026-06-25T16:44:35.987+00:00'),
  ('6ab1c9f7-f1d8-4bef-bd86-c328b73345e9', 'd817efa6-c925-4b80-bb50-514a118690fd', 'haverhill', 'Haverhill-Salem, MA-NH', 3, 82.8, '2026-06-25T16:44:35.987+00:00'),
  ('bb7a9d68-dfcd-46aa-b1e5-63906723eb6e', '45f65c59-1f9e-4d5a-af01-8bfa610318bf', 'idaho-falls', 'Idaho Falls, ID', 2, 71.8, '2026-06-25T16:44:35.987+00:00'),
  ('f6c6d1db-70a1-4844-97b6-5232036fa083', 'b734a3f8-f82c-4c69-8702-6350a1b922bb', 'jacksonville-nc', 'Jacksonville, NC', 1, 63.9, '2026-06-25T16:44:35.987+00:00'),
  ('cd74b178-9c9f-439c-996d-c3f4f5e71dbc', 'f5677630-cdf1-4e9e-be31-75f0247e5214', 'janesville', 'Janesville, WI', 1, 81.8, '2026-06-25T16:44:35.987+00:00'),
  ('75776b82-aa89-4abd-9163-12467416c365', 'c2b94416-acb4-4998-ab38-632f27dc4ad5', 'janesville', 'Janesville, WI', 2, 75.5, '2026-06-25T16:44:35.987+00:00'),
  ('73080433-bce4-4a32-ba91-eb315ceb56fc', '8d729890-fcf3-450f-be0c-74b6e0fe3ae7', 'joplin', 'Joplin, MO', 1, 69.1, '2026-06-25T16:44:35.987+00:00'),
  ('9b85dc1e-1834-44ac-a657-fd8ac7c032e8', 'ba3699ac-7745-4f12-a156-6ec54b74ee11', 'kansas-city', 'Kansas City, MO', 1, 94.1, '2026-06-25T16:44:35.987+00:00'),
  ('d825ec68-01e1-40cc-bdee-4fdb03e2560e', '4ac8a7d4-c32c-4a2f-aae9-82de38a268b0', 'las-vegas', 'Las Vegas, NV', 2, 80.3, '2026-06-25T16:44:35.987+00:00'),
  ('8719d382-7487-4b12-aa50-9a7b4f089ad6', '6d014be7-d764-4735-8323-4d7e59e00e30', 'lexington', 'Lexington, KY', 3, 79.9, '2026-06-25T16:44:35.987+00:00'),
  ('2b96ab92-944d-415a-b2c4-1b024b04158d', 'eda79e01-c4f0-475c-ab84-16d0def547b2', 'louisville', 'Louisville, KY', 3, 84.3, '2026-06-25T16:44:35.987+00:00'),
  ('102cb7fa-6ab6-4743-9228-acb70e3086cb', 'dffeb4be-ecf9-4010-82ae-c23272012b75', 'madison', 'Madison, WI', 2, 65.2, '2026-06-25T16:44:35.987+00:00'),
  ('373c9f9b-c7ad-4e78-90c3-8c35a74b4f5b', '93ae0dfd-b53d-4c5f-b49f-0394bac7306c', 'minneapolis', 'Minneapolis-St. Paul, MN', 1, 84.9, '2026-06-25T16:44:35.987+00:00'),
  ('f4f7ec4e-6c73-4136-b02a-cb21dbd200a7', '9009c9b9-8d60-4278-a6b2-108f937b1385', 'minneapolis', 'Minneapolis-St. Paul, MN', 3, 79.1, '2026-06-25T16:44:35.987+00:00'),
  ('016531f2-a7cb-4b28-b688-77dcbd6e9385', '20a7829b-21f5-4bbd-a177-ebc712e86e55', 'oklahoma-city', 'Oklahoma City, OK', 1, 91.9, '2026-06-25T16:44:35.987+00:00'),
  ('c22161cc-137f-4d8d-a569-6cec2e90aa3d', '4c057975-1f18-47cf-8a62-2d75bfb1904e', 'oklahoma-city', 'Oklahoma City, OK', 3, 86.3, '2026-06-25T16:44:35.987+00:00'),
  ('4525641d-f1d0-4e3a-bab6-bda710b7ce6d', 'a7947e01-6f2b-412c-91f2-d8ea86d8de86', 'rapid-city', 'Rapid City, SD', 1, 89.4, '2026-06-25T16:44:35.987+00:00'),
  ('0c0eaa6f-b2e2-46aa-9d46-b70dafda5e8c', 'ced15ef5-0401-43e6-a7c4-1c9122b8e4fe', 'saratoga-springs', 'Saratoga Springs, NY', 1, 75.4, '2026-06-25T16:44:35.987+00:00'),
  ('99c54e56-38fd-41b4-9c08-663865b7a926', 'b658be1b-6af4-48b2-87c8-76f526586b16', 'seattle', 'Seattle, WA', 2, 87.6, '2026-06-25T16:44:35.987+00:00'),
  ('539188da-8cb4-4645-aa95-d806fa1915ee', '9e6786b6-0ffd-4125-9782-9b6b685e26d8', 'sioux-city', 'Sioux City, IA', 1, 85.7, '2026-06-25T16:44:35.987+00:00'),
  ('a7570251-d40c-4206-bd82-0f42019fdaca', '6c150c10-85eb-46e3-b52e-c45c3b4828a0', 'south-bend', 'South Bend, IN', 2, 92.2, '2026-06-25T16:44:35.987+00:00'),
  ('4ce19ed7-e2c7-4e94-8f8b-d13a2954cfb5', 'e362619f-9342-4180-b927-9d0af0f938cf', 'statesville', 'Statesville, NC', 2, 68.1, '2026-06-25T16:44:35.987+00:00'),
  ('c4fad76d-3b7a-4991-ace2-f192dd7ab0e6', '6fa89e43-2aed-4dc6-a26f-78e738e4aaa6', 'statesville', 'Statesville, NC', 3, 66.7, '2026-06-25T16:44:35.987+00:00'),
  ('a26011e0-b6cf-4763-9329-6e29314c4c8a', 'b658be1b-6af4-48b2-87c8-76f526586b16', 'tacoma', 'Tacoma, WA', 1, 87.6, '2026-06-25T16:44:35.987+00:00'),
  ('9d4bf138-5430-4e1c-9314-f6174e838f42', 'fc5e8b22-ba8c-49e6-88ba-6eec8522e74a', 'tri-cities', 'Tri-Cities, WA', 1, 82.9, '2026-06-25T16:44:35.987+00:00'),
  ('8563a7a8-6bd5-483d-9476-d5c82337efec', '4425f775-c6dd-466d-8feb-0ab6311f73cf', 'warsaw', 'Warsaw, IN', 1, 80, '2026-06-25T16:44:35.987+00:00'),
  ('4bd7a7af-6013-48d8-96d5-e98ac1cd5c15', 'fc22ba47-7481-4453-951a-0356f4ebc281', 'wichita', 'Wichita, KS', 3, 82.1, '2026-06-25T16:44:35.987+00:00'),
  ('c496d7f0-ba90-4bcf-b955-2270ddd29362', 'd726a30c-57e1-453e-bc80-3877ffb0259c', 'wilmington', 'Wilmington, NC', 1, 79.6, '2026-06-25T16:44:35.987+00:00'),
  ('d58b829b-e607-4bf3-b9e8-d8c7a178c5fd', 'ad1a4248-7814-4f78-a8c1-755750d09c4e', 'winston-salem', 'Winston-Salem, NC', 1, 81.5, '2026-06-25T16:44:35.987+00:00'),
  ('7019f46d-1509-4457-ab4b-f39c84351677', '63d08726-ec9e-4f4f-a07a-2a571538daa6', 'worcester', 'Worcester, MA', 2, 85.4, '2026-06-25T16:44:35.987+00:00'),
  ('3a754178-0b84-4df3-bca3-530b9445b560', 'ae40c8ce-0e85-4f81-b6a2-ba52b880af44', 'worcester', 'Worcester, MA', 3, 82.9, '2026-06-25T16:44:35.987+00:00')
) AS v (id, listing_id, metro_slug, metro_name, rank, score, computed_at)
JOIN listings l ON l.id = v.listing_id::uuid
ON CONFLICT (listing_id, metro_slug) DO NOTHING;

-- Ernie's, West Boylston looks closed (the address appears to be Prestige Car Wash now, no Google
-- page for Ernie's, website suspended): hold its awards until someone confirms it is open.
UPDATE best_of_rankings_paused SET reason = 'possibly closed'
  WHERE listing_id = '63d08726-ec9e-4f4f-a07a-2a571538daa6';

DO $$
BEGIN
  PERFORM set_config('app.allow_best_of_write', 'on', true);

  -- Sioux City: Hamilton Touchless is listed twice and held both #1 and #2. Keep #1.
  INSERT INTO best_of_rankings_paused (id, listing_id, metro_slug, metro_name, rank, score, computed_at, reason)
    SELECT id, listing_id, metro_slug, metro_name, rank, score, computed_at, 'duplicate listing'
    FROM best_of_rankings
    WHERE metro_slug = 'sioux-city' AND listing_id = '79f55450-e353-4e15-8c61-ae552ca11e42'
    ON CONFLICT (listing_id, metro_slug) DO NOTHING;
  DELETE FROM best_of_rankings
    WHERE metro_slug = 'sioux-city' AND listing_id = '79f55450-e353-4e15-8c61-ae552ca11e42';

  INSERT INTO best_of_rankings (id, listing_id, metro_slug, metro_name, rank, score, computed_at)
    SELECT p.id, p.listing_id, p.metro_slug, p.metro_name, p.rank, p.score, p.computed_at
    FROM best_of_rankings_paused p
    JOIN listings l ON l.id = p.listing_id AND l.is_approved AND l.is_touchless
    WHERE p.reason = 'hidden'
      AND NOT EXISTS (SELECT 1 FROM best_of_rankings b WHERE b.metro_slug = p.metro_slug AND b.rank = p.rank);
  DELETE FROM best_of_rankings_paused p USING best_of_rankings b WHERE b.id = p.id;

  PERFORM set_config('app.allow_best_of_write', 'off', true);
END
$$;

-- Self-test: hide and unhide a winner, then roll that back. Any failure aborts the migration.
DO $$
DECLARE
  wash uuid;
  before_count int;
  hidden_count int;
  after_count int;
BEGIN
  SELECT b.listing_id INTO wash FROM best_of_rankings b WHERE b.metro_slug = 'minneapolis' AND b.rank = 1;
  IF wash IS NULL THEN RAISE EXCEPTION 'restore failed: Minneapolis #1 missing'; END IF;
  BEGIN
    SELECT count(*) INTO before_count FROM best_of_rankings WHERE listing_id = wash;
    UPDATE listings SET is_approved = false WHERE id = wash;
    SELECT count(*) INTO hidden_count FROM best_of_rankings WHERE listing_id = wash;
    UPDATE listings SET is_approved = true WHERE id = wash;
    SELECT count(*) INTO after_count FROM best_of_rankings WHERE listing_id = wash;
    RAISE EXCEPTION USING ERRCODE = 'P0099', MESSAGE = 'roll back self-test';
  EXCEPTION WHEN SQLSTATE 'P0099' THEN
    NULL;
  END;
  IF before_count = 0 OR hidden_count <> 0 OR after_count <> before_count THEN
    RAISE EXCEPTION 'award self-test failed: % / % / %', before_count, hidden_count, after_count;
  END IF;
  RAISE NOTICE 'award self-test passed: % / % / %', before_count, hidden_count, after_count;
END
$$;
