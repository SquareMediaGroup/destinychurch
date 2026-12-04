-- Event RSVPs (migration 20261130_02_destiny_one_event_rsvps.sql).
-- Run with: scripts/test-sql.sh destiny-one-rsvps

\set ON_ERROR_STOP on
set client_min_messages = warning;

create or replace function pg_temp.expect_error(stmt text, fragment text)
returns void language plpgsql as $$
begin
  execute stmt;
  raise exception 'EXPECTED FAILURE did not happen: %', stmt;
exception when others then
  if sqlerrm like 'EXPECTED FAILURE%' then raise; end if;
  if position(fragment in sqlerrm) = 0 then
    raise exception 'Wrong error for %: got "%", wanted "%"', stmt, sqlerrm, fragment;
  end if;
end;
$$;

create or replace function pg_temp.check(ok boolean, label text)
returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then
    raise exception 'FAILED: %', label;
  end if;
  raise notice 'ok - %', label;
end;
$$;

set client_min_messages = notice;

insert into auth.users (id, email, phone) values
  ('00000000-0000-0000-0000-00000000000a', 'adult@example.org', null),
  ('00000000-0000-0000-0000-00000000000b', 'young@example.org', null);

insert into public.d1_members (id, auth_user_id, display_name, adult_on, status, roles, verified_at, verification_source) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'An Adult', '1990-01-01', 'active', '{}', now(), 'admin'),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'A Young Person', '2040-01-01', 'active', '{}', now(), 'admin');

insert into public.d1_event_rsvps (series_key, starts_at, member_id, status, event_name) values
  ('s1', '2099-12-20 18:00+00', '10000000-0000-0000-0000-00000000000a', 'going', 'Carols'),
  ('s1', '2099-12-20 18:00+00', '10000000-0000-0000-0000-00000000000b', 'maybe', 'Carols'),
  ('old', now() - interval '40 days', '10000000-0000-0000-0000-00000000000a', 'going', 'Summer BBQ'),
  ('recent', now() - interval '5 days', '10000000-0000-0000-0000-00000000000a', 'going', 'Last week');

select pg_temp.expect_error(
  $$insert into public.d1_event_rsvps (series_key, starts_at, member_id, status, event_name)
    values ('s1', '2099-12-20 18:00+00', '10000000-0000-0000-0000-00000000000a', 'maybe', 'Carols')$$,
  'duplicate key');
select pg_temp.check(true, 'one answer per person per occurrence');

select pg_temp.expect_error(
  $$insert into public.d1_event_rsvps (series_key, starts_at, member_id, status, event_name)
    values ('s2', now(), '10000000-0000-0000-0000-00000000000a', 'not going', 'X')$$,
  'check constraint');
select pg_temp.check(true, 'only going or maybe are stored (not going = no row)');

select pg_temp.check(
  (select count(*) from information_schema.role_table_grants
    where table_name = 'd1_event_rsvps' and grantee in ('anon', 'authenticated')) = 0,
  'browser keys have no access to the table');

select pg_temp.check(public.d1_purge_past_rsvps() = 1, 'the purge removes answers for events over 30 days old');
select pg_temp.check(exists (select 1 from public.d1_event_rsvps where series_key = 'recent'), 'answers for last week are kept');

update public.d1_members set display_name = 'Renamed' where id = '10000000-0000-0000-0000-00000000000a';
select pg_temp.check((select count(*) from public.d1_event_rsvps where member_id = '10000000-0000-0000-0000-00000000000a') = 2,
  'other member updates leave answers alone');

select public.d1_erase_member('10000000-0000-0000-0000-00000000000a');
select pg_temp.check(not exists (select 1 from public.d1_event_rsvps where member_id = '10000000-0000-0000-0000-00000000000a'),
  'erasing a member removes their answers');
select pg_temp.check(exists (select 1 from public.d1_event_rsvps where member_id = '10000000-0000-0000-0000-00000000000b'),
  'other people''s answers stay');

delete from public.d1_members where id = '10000000-0000-0000-0000-00000000000b';
select pg_temp.check(not exists (select 1 from public.d1_event_rsvps), 'deleting a member row removes their answers');
