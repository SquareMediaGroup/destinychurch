-- Sending once per client id (migration 20261215_01_destiny_one_send_once.sql).
-- Run with: scripts/test-sql.sh destiny-one-send-once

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

insert into ids select 'other', public.d1_create_group(:lead::uuid, (select v from ids where k = 'community'),
  'Media', null, null, array['10000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000c']::uuid[]);

\set key '''20000000-0000-0000-0000-000000000001'''

-- ── A retry gets the first message back ─────────────────────────────────────

create temp table tries (n int, message_id bigint, created boolean);
insert into tries select 1, * from public.d1_post_message_once(:key::uuid, :lead::uuid, (select v from ids where k = 'group'), 'd1e:v1:hello', p_terms => array[repeat('a', 32)]);
insert into tries select 2, * from public.d1_post_message_once(:key::uuid, :lead::uuid, (select v from ids where k = 'group'), 'd1e:v1:hello', p_terms => array[repeat('a', 32)]);

select pg_temp.check((select created from tries where n = 1) and not (select created from tries where n = 2), 'only the first try creates a message');
select pg_temp.check((select count(distinct message_id) from tries) = 1, 'both tries return the same message');
select pg_temp.check((select count(*) from public.d1_messages where body = 'd1e:v1:hello') = 1, 'there is one message');
select pg_temp.check((select count(*) from public.d1_message_terms where message_id = (select message_id from tries where n = 1)) = 1, 'its search terms are stored');

select pg_temp.expect_error(
  format($$select public.d1_post_message_once(%L, %L, %L, 'd1e:v1:hello')$$, :key, :lead, (select v from ids where k = 'other')),
  'already sent to another chat');

-- ── Ids belong to the sender, and a failed send doesn't use one up ──────────

insert into tries select 3, * from public.d1_post_message_once(:key::uuid, :second::uuid, (select v from ids where k = 'group'), 'd1e:v1:mine');
select pg_temp.check((select created from tries where n = 3), 'the same id from someone else is a different message');

select pg_temp.expect_error(
  format($$select public.d1_post_message_once('20000000-0000-0000-0000-000000000002', %L, %L, 'd1e:v1:nope')$$, :lead, gen_random_uuid()), '');
select pg_temp.check((select count(*) from public.d1_sent_keys) = 2, 'a refused send leaves no id behind');

-- ── Not reachable from the app's own database key ───────────────────────────

select pg_temp.check(
  not has_function_privilege('authenticated', 'public.d1_post_message_once(uuid, uuid, uuid, text, bigint, uuid, jsonb, text[], uuid[])', 'execute')
  and not has_table_privilege('authenticated', 'public.d1_sent_keys', 'select'),
  'signed-in users can''t call it or read the ids');

\echo 'All send-once SQL checks passed.'
