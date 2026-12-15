-- Ticks: read by everyone (migration 20261215_02_destiny_one_read_ticks.sql).
-- Run with: scripts/test-sql.sh destiny-one-read-ticks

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

-- ── Fixture: one community, a group of three adults ────────────────────────

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'lead@example.org'),
  ('00000000-0000-0000-0000-00000000000b', 'adult2@example.org'),
  ('00000000-0000-0000-0000-00000000000c', 'adult3@example.org');

insert into public.d1_members (id, auth_user_id, display_name, adult_on, status, roles, verified_at, verification_source) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'Lead Adult',   '1990-01-01', 'active', '{senior_leader}', now(), 'admin'),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'Second Adult', '1985-06-01', 'active', '{}', now(), 'admin'),
  ('10000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000c', 'Third Adult',  '1980-03-03', 'active', '{}', now(), 'admin');

\set lead   '''10000000-0000-0000-0000-00000000000a'''
\set second '''10000000-0000-0000-0000-00000000000b'''

create temp table ids (k text primary key, v uuid);
insert into ids select 'community', public.d1_create_community(:lead::uuid, 'Destiny Church', 'Everyone');
select public.d1_add_community_members(:lead::uuid, (select v from ids where k = 'community'),
  array['10000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000c']::uuid[]);
insert into ids select 'group', public.d1_create_group(:lead::uuid, (select v from ids where k = 'community'),
  'Worship', null, null, array['10000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000c']::uuid[]);

\set third  '''10000000-0000-0000-0000-00000000000c'''

-- Everything here runs in one go, so give people and messages spaced-out times.
update public.d1_group_members set joined_at = now() - interval '1 day';

-- (Messages can't normally be changed, so the guard is off for this throwaway database.)
alter table public.d1_messages disable trigger user;

create temp table msgs (k text primary key, id bigint);
create or replace function pg_temp.say(k text, who uuid, at interval)
returns void language plpgsql as $$
declare mid bigint;
begin
  mid := public.d1_post_message(p_actor => who, p_group => (select v from ids where ids.k = 'group'), p_body => 'd1e:v1:' || k);
  update public.d1_messages set created_at = now() - at where id = mid;
  insert into msgs values (k, mid);
end;
$$;
create or replace function pg_temp.mark(who uuid) returns text language sql as $$
  select (select k from msgs where id = r.read_from) || '-' || (select k from msgs where id = r.read_to)
  from public.d1_read_mark(who, (select v from ids where k = 'group')) r;
$$;
-- Who hears about it when `who` reads up to `k`, in name order.
create or replace function pg_temp.reads(who uuid, upto text) returns text language sql as $$
  select string_agg(right(r.member_id::text, 1) || ':' || (select k from msgs where id = r.read_to), ',' order by r.member_id)
  from public.d1_mark_read(who, (select v from ids where k = 'group'), (select id from msgs where k = upto)) r;
$$;

select pg_temp.say('a1', :lead::uuid, '10 hours');
select pg_temp.say('a2', :lead::uuid, '9 hours');

-- ── Orange only once the last person has read it ───────────────────────────

select pg_temp.check(pg_temp.mark(:lead::uuid) is null, 'nothing is read at first');
select pg_temp.check(pg_temp.reads(:second::uuid, 'a2') is null, 'one of two people reading tells nobody');
select pg_temp.check(pg_temp.mark(:lead::uuid) is null, 'and the mark hasn''t moved');
select pg_temp.check(pg_temp.reads(:third::uuid, 'a1') = 'a:a1', 'the last person reading tells the sender, up to what they read');
select pg_temp.check(pg_temp.mark(:lead::uuid) = 'a1-a1', 'the first message is read, the second isn''t');
select pg_temp.check(pg_temp.reads(:third::uuid, 'a1') is null, 'reading it again says nothing');
select pg_temp.check(pg_temp.reads(:third::uuid, 'a2') = 'a:a2', 'then the second');
select pg_temp.check(pg_temp.reads(:third::uuid, 'a1') is null, 'going back says nothing');
select pg_temp.check(pg_temp.mark(:lead::uuid) = 'a1-a2', 'and the marker never goes back');

-- ── Only real messages in this group, and only members ──────────────────────

select pg_temp.check((select count(*) from public.d1_mark_read(:third::uuid, (select v from ids where k = 'group'), 999999)) = 0
  and (select last_read_message_id from public.d1_group_members where member_id = :third::uuid and group_id = (select v from ids where k = 'group')) = (select id from msgs where k = 'a2'),
  'a made-up message id doesn''t move the marker');
select pg_temp.check((select count(*) from public.d1_read_mark(gen_random_uuid(), (select v from ids where k = 'group'))) = 0, 'someone not in the group sees nothing');

-- ── Posting without opening the chat counts as reading ──────────────────────

select pg_temp.say('a3', :lead::uuid, '8 hours');
select pg_temp.reads(:second::uuid, 'a3');
select pg_temp.say('c1', :third::uuid, '7 hours');
select pg_temp.check((select member_id = :lead::uuid and read_to = (select id from msgs where k = 'a3')
  from public.d1_read_news(:third::uuid, (select v from ids where k = 'group'))), 'the sender hears after a reply too');

-- ── Read receipts are reciprocal ────────────────────────────────────────────

update public.d1_members set read_receipts = false where id = :third::uuid;
select pg_temp.say('a4', :lead::uuid, '6 hours');
select pg_temp.check(pg_temp.reads(:third::uuid, 'a4') is null, 'someone with receipts off tells nobody');
select pg_temp.check(pg_temp.mark(:lead::uuid) = 'a1-a3', 'and isn''t counted as having read it');
select pg_temp.check(pg_temp.reads(:second::uuid, 'a4') = 'a:a4', 'nor waited for');
select pg_temp.check(pg_temp.mark(:third::uuid) is null, 'they see no orange ticks of their own');
update public.d1_members set read_receipts = false where id = :second::uuid;
select pg_temp.check(pg_temp.mark(:lead::uuid) is null, 'nobody sharing means nothing is ever read');
update public.d1_members set read_receipts = true;

-- ── People who join later or leave ──────────────────────────────────────────

update public.d1_group_members set joined_at = now() - interval '5 hours', last_read_message_id = null
  where member_id = :third::uuid and group_id = (select v from ids where k = 'group');
select pg_temp.check(pg_temp.mark(:lead::uuid) = 'a1-a4', 'a newcomer doesn''t un-read earlier messages');
select pg_temp.say('a5', :lead::uuid, '4 hours');
select pg_temp.reads(:second::uuid, 'a5');
select pg_temp.check(pg_temp.mark(:lead::uuid) = 'a1-a4', 'but is waited for on new ones');
update public.d1_group_members set left_at = now() where member_id = :third::uuid and group_id = (select v from ids where k = 'group');
select pg_temp.check(pg_temp.mark(:lead::uuid) = 'a1-a5', 'until they leave');
update public.d1_group_members set joined_at = now() - interval '5 hours' where member_id = :second::uuid and group_id = (select v from ids where k = 'group');
select pg_temp.check(pg_temp.mark(:lead::uuid) = 'a5-a5', 'messages from before anyone was there were never read');

-- ── Not reachable from the app's own database key ───────────────────────────

select pg_temp.check(
  not has_function_privilege('authenticated', 'public.d1_read_mark(uuid, uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.d1_read_news(uuid, uuid, bigint)', 'execute')
  and not has_function_privilege('authenticated', 'public.d1_mark_read(uuid, uuid, bigint)', 'execute'),
  'signed-in users can''t call them');

\echo 'All read-tick SQL checks passed.'
