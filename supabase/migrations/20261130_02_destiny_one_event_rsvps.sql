-- Destiny One: RSVPs on church events (the Church tab, V1).
--
-- Events live in ChurchSuite, not here, so an RSVP is keyed by the event's
-- series key plus the start time of the occurrence someone answered for
-- (the series' next one at the time). event_name is a copy for the leader
-- view and the data export, so neither needs ChurchSuite.
--
-- Who sees what (decided 2026-11-30): every member sees the counts and their
-- own answer; only leaders and admins see names. That rule lives in the API
-- (lib/destinyOne/rsvp.server.ts); the table itself is service-role only.
--
-- Erasure: rows go when the member is erased (status -> 'deleted', see the
-- trigger below), and with the member row itself (on delete cascade).
-- Past events: rows are removed 30 days after the event starts
-- (d1_purge_past_rsvps, called by the API).

create table if not exists public.d1_event_rsvps (
  series_key text not null check (char_length(series_key) between 1 and 200),
  starts_at timestamptz not null,
  member_id uuid not null references public.d1_members (id) on delete cascade,
  status text not null check (status in ('going', 'maybe')),
  event_name text not null check (char_length(event_name) between 1 and 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (series_key, starts_at, member_id)
);

create index if not exists d1_event_rsvps_member_idx on public.d1_event_rsvps (member_id);
create index if not exists d1_event_rsvps_starts_idx on public.d1_event_rsvps (starts_at);

alter table public.d1_event_rsvps enable row level security;
revoke all on table public.d1_event_rsvps from public, anon, authenticated;
grant all on table public.d1_event_rsvps to service_role;

-- An erased member's RSVPs go with the rest of their personal data.
create or replace function public.d1_event_rsvps_on_erase()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.d1_event_rsvps where member_id = new.id;
  return new;
end;
$$;

revoke all on function public.d1_event_rsvps_on_erase() from public, anon, authenticated;

drop trigger if exists d1_event_rsvps_on_erase on public.d1_members;
create trigger d1_event_rsvps_on_erase
  after update of status on public.d1_members
  for each row
  when (new.status = 'deleted' and old.status is distinct from 'deleted')
  execute function public.d1_event_rsvps_on_erase();

-- Clears answers for events that started more than 30 days ago.
create or replace function public.d1_purge_past_rsvps()
returns integer
language sql
security definer
set search_path = ''
as $$
  with gone as (
    delete from public.d1_event_rsvps where starts_at < now() - interval '30 days' returning 1
  )
  select count(*)::integer from gone;
$$;

revoke all on function public.d1_purge_past_rsvps() from public, anon, authenticated;
grant execute on function public.d1_purge_past_rsvps() to service_role;
