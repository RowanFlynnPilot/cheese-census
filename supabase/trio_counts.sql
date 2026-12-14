-- Click counts for "This week's three" (the weekly trio a local business can
-- buy). Run once in the Supabase project's SQL editor.
--
-- What is kept: one row per day x trio x event, holding a total. No row per
-- reader, no cookie, no id, no address, no user agent. The page calls
-- count_trio() and nothing else; it cannot read the table.
--
-- The four events (web/src/count.ts):
--   seen   the card came into view on a page (detail: catalog | board)
--   pick   a reader opened one of the three (detail: the cheese id)
--   board  a reader started a board with the three (detail: catalog | board)
--   link   a reader followed the business's own link (sold weeks only)
--
-- These are indicative counts: the function is public by design (a static
-- page has no secret to sign with), so a determined person could inflate
-- them. It accepts only the four events and id-shaped text.

create table if not exists public.trio_counts (
  day      date   not null,
  trio_id  text   not null,
  event    text   not null,
  detail   text   not null default '',
  n        bigint not null default 0,
  primary key (day, trio_id, event, detail)
);

-- Row level security on, and no policy: the public key can neither read nor
-- write the table directly.
alter table public.trio_counts enable row level security;

create or replace function public.count_trio(trio text, event text, detail text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if event not in ('seen', 'pick', 'board', 'link') then
    raise exception 'unknown event';
  end if;
  if trio !~ '^[a-z0-9-]{1,80}$' or detail !~ '^[a-z0-9-]{0,160}$' then
    raise exception 'malformed id';
  end if;
  insert into public.trio_counts as t (day, trio_id, event, detail, n)
  values ((now() at time zone 'America/Chicago')::date, trio, event, detail, 1)
  on conflict (day, trio_id, event, detail) do update set n = t.n + 1;
end;
$$;

revoke all on function public.count_trio(text, text, text) from public;
grant execute on function public.count_trio(text, text, text) to anon;

-- The sponsor's report, one line per trio (run in the SQL editor):
--
--   select trio_id,
--          min(day) as first_day, max(day) as last_day,
--          sum(n) filter (where event = 'seen')  as seen,
--          sum(n) filter (where event = 'pick')  as cheeses_opened,
--          sum(n) filter (where event = 'board') as boards_started,
--          sum(n) filter (where event = 'link')  as link_clicks
--   from public.trio_counts
--   group by trio_id
--   order by first_day desc;
