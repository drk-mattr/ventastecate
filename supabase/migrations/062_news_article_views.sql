-- 062: View counts on news articles (user decision 2026-11-17).
--
-- News + avisos (both are listing_type = 'news') count one view
-- per viewer per day, counted on the article detail page only.
-- listings.views_count is the display number; listing_views is the
-- dedupe ledger (one row per viewer per day per listing) so a
-- refresh or a re-read never inflates the count. Counts start at
-- zero for every existing post, and the article only shows the
-- count once it is above 100.
alter table public.listings
  add column if not exists views_count integer not null default 0;

create table if not exists public.listing_views (
  id uuid default gen_random_uuid() primary key,
  listing_id uuid not null references public.listings (id) on delete cascade,
  viewer_hash text not null,
  viewed_date date not null,
  viewed_at timestamptz not null default now(),
  unique (listing_id, viewer_hash, viewed_date)
);
create index if not exists listing_views_listing_id_idx
  on public.listing_views (listing_id);

-- Viewer hashes are pseudonymous IPs: lock the ledger down.
-- No SELECT/INSERT policy — only the service role, through the
-- security-definer function below, ever touches this table.
alter table public.listing_views enable row level security;

-- Record one view: insert the dedupe row, and only when it is new
-- bump the display counter. Returns true when a view was counted,
-- false when this viewer already counted for this listing today.
create or replace function public.record_listing_view(
  p_listing_id uuid,
  p_viewer_hash text,
  p_viewed_date date
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  inserted_row boolean := false;
begin
  insert into public.listing_views (listing_id, viewer_hash, viewed_date)
  values (p_listing_id, p_viewer_hash, p_viewed_date)
  on conflict (listing_id, viewer_hash, viewed_date) do nothing
  returning true into inserted_row;

  if inserted_row then
    update public.listings
    set views_count = views_count + 1
    where id = p_listing_id;
    return true;
  end if;
  return false;
end;
$$;

notify pgrst, 'reload schema';
