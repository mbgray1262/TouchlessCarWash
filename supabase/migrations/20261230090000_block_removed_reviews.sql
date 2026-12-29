-- Reviews taken down at the reviewer's request must not come back when reviews are re-read.
-- Only one-way fingerprints are stored (reviewer name without any "(nickname)", or the first
-- 80 letters/digits of the text), never the name or the text.
create table if not exists public.removed_reviews (
  listing_id uuid not null,
  fingerprint text not null,
  removed_at timestamptz not null default now(),
  primary key (listing_id, fingerprint)
);
alter table public.removed_reviews enable row level security;
revoke all on public.removed_reviews from anon, authenticated;

create or replace function public.review_fingerprints(p_name text, p_text text)
returns text[] language sql immutable set search_path = pg_catalog as $$
  select array_remove(array[
    case when n <> '' then 'n:' || encode(sha256(convert_to(n, 'UTF8')), 'hex') end,
    case when length(t) >= 40 then 't:' || encode(sha256(convert_to(t, 'UTF8')), 'hex') end
  ], null)
  from (select
    regexp_replace(lower(regexp_replace(coalesce(p_name, ''), '\(.*?\)', '', 'g')), '[^a-z0-9]', '', 'g') as n,
    left(regexp_replace(lower(coalesce(p_text, '')), '[^a-z0-9]', '', 'g'), 80) as t) s
$$;

-- Skips the row quietly, so a batch that includes a removed review still saves the others.
create or replace function public.skip_removed_reviews()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
begin
  if exists (select 1 from public.removed_reviews r
             where r.listing_id = new.listing_id
               and r.fingerprint = any (public.review_fingerprints(new.reviewer_name, new.review_text))) then
    return null;
  end if;
  return new;
end $$;

drop trigger if exists skip_removed_reviews on public.review_snippets;
create trigger skip_removed_reviews before insert on public.review_snippets
  for each row execute function public.skip_removed_reviews();
