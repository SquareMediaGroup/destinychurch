-- Chats linked to Connect Groups and ministries (migration 20261223_01_destiny_one_chat_links.sql).
-- Run with: scripts/test-sql.sh destiny-one-chat-links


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

-- ── Fixture ─────────────────────────────────────────────────────────────────
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'lead@example.org'),
  ('00000000-0000-0000-0000-00000000000b', 'adult2@example.org'),
  ('00000000-0000-0000-0000-00000000000c', 'adult3@example.org'),
  ('00000000-0000-0000-0000-00000000000d', 'minor1@example.org'),
  ('00000000-0000-0000-0000-00000000000e', 'adult4@example.org'),
  ('00000000-0000-0000-0000-00000000000f', 'outsider@example.org');

insert into public.d1_members (id, auth_user_id, display_name, adult_on, status, roles, verified_at, verification_source) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'Lead Adult',   '1990-01-01', 'active', '{senior_leader}', now(), 'admin'),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'Second Adult', '1985-06-01', 'active', '{}', now(), 'admin'),
  ('10000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000c', 'Third Adult',  '1980-03-03', 'active', '{}', now(), 'admin'),
  ('10000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-00000000000d', 'Minor One',    current_date + 400, 'active', '{}', now(), 'admin'),
  ('10000000-0000-0000-0000-00000000000e', '00000000-0000-0000-0000-00000000000e', 'Fourth Adult', '1979-03-03', 'active', '{}', now(), 'admin'),
  ('10000000-0000-0000-0000-00000000000f', '00000000-0000-0000-0000-00000000000f', 'Outsider',     '1970-03-03', 'active', '{}', now(), 'admin');

\set lead     '''10000000-0000-0000-0000-00000000000a'''
\set adult2   '''10000000-0000-0000-0000-00000000000b'''
\set adult3   '''10000000-0000-0000-0000-00000000000c'''
\set minor1   '''10000000-0000-0000-0000-00000000000d'''
\set adult4   '''10000000-0000-0000-0000-00000000000e'''
\set outsider '''10000000-0000-0000-0000-00000000000f'''

create temp table ids (k text primary key, v uuid);
insert into ids select 'community', public.d1_create_community(:lead::uuid, 'Destiny Church', 'Everyone');
insert into ids select 'announce', id from public.d1_groups
  where community_id = (select v from ids where k = 'community') and kind = 'announcements';
select public.d1_add_community_members(:lead::uuid, (select v from ids where k = 'community'),
  array[:adult2, :adult3, :minor1, :adult4]::uuid[]);
insert into ids select 'group', public.d1_create_group(:lead::uuid, (select v from ids where k = 'community'),
  'Tuesday Life Group', null, null, array[:adult2, :adult3]::uuid[]);
select pg_temp.check((select state from public.d1_groups where id = (select v from ids where k = 'group')) = 'active', 'fixture: an active group of three adults');
insert into ids select 'other', public.d1_create_group(:lead::uuid, (select v from ids where k = 'community'),
  'Sound Crew', ' production ', null, array[:adult2, :adult3]::uuid[]);

-- ── Browser keys get nothing ────────────────────────────────────────────────
set role authenticated;
select pg_temp.expect_error('select * from public.d1_ministries', 'permission denied');
select pg_temp.expect_error('select public.d1_join_linked_chat(gen_random_uuid(), 7)', 'permission denied');
reset role;

-- ── Ministries ──────────────────────────────────────────────────────────────
select pg_temp.check((select department from public.d1_groups where id = (select v from ids where k = 'other')) = 'Production'
  and (select ministry_id from public.d1_groups where id = (select v from ids where k = 'other')) = (select id from public.d1_ministries where name = 'Production'),
  'a department typed in an older app finds its ministry');
update public.d1_ministries set name = 'Production Team' where name = 'Production';
select pg_temp.check((select department from public.d1_groups where id = (select v from ids where k = 'other')) = 'Production Team'
  and (select ministry_id from public.d1_groups where id = (select v from ids where k = 'other')) is not null, 'renaming a ministry renames it on its chats');
update public.d1_groups set ministry_id = (select id from public.d1_ministries where name = 'Worship') where id = (select v from ids where k = 'other');
select pg_temp.check((select department from public.d1_groups where id = (select v from ids where k = 'other')) = 'Worship', 'picking another ministry changes the department');
update public.d1_groups set ministry_id = null where id = (select v from ids where k = 'other');
select pg_temp.check((select department from public.d1_groups where id = (select v from ids where k = 'other')) is null, 'unlinking clears the department');
update public.d1_groups set department = 'Car park' where id = (select v from ids where k = 'other');
select pg_temp.check((select department = 'Car park' and ministry_id is null from public.d1_groups where id = (select v from ids where k = 'other')), 'an unknown department from an older app is kept as text');
select pg_temp.expect_error('insert into public.d1_ministries (name) values (''WORSHIP'')', 'duplicate key');

-- ── One link, one chat ──────────────────────────────────────────────────────
update public.d1_groups set connect_group_id = 7, connect_group_name = 'Tuesday Group', ministry_id = null where id = (select v from ids where k = 'group');
update public.d1_groups set department = 'Worship' where id = (select v from ids where k = 'group');
select pg_temp.check((select connect_group_id = 7 and department is null and ministry_id is null from public.d1_groups where id = (select v from ids where k = 'group')), 'an older app can''t undo a Connect Group link');
select pg_temp.expect_error(format('update public.d1_groups set ministry_id = %L where id = %L', (select id from public.d1_ministries where name = 'Worship'), (select v from ids where k = 'group')), 'd1_groups_one_link');
select pg_temp.expect_error(format('update public.d1_groups set connect_group_id = 7, connect_group_name = ''x'' where id = %L', (select v from ids where k = 'other')), 'duplicate key');
select pg_temp.expect_error(format('update public.d1_groups set connect_group_id = 8, connect_group_name = ''x'' where id = %L', (select v from ids where k = 'announce')), 'd1_groups_one_link');

-- ── Joining ─────────────────────────────────────────────────────────────────
select pg_temp.check(public.d1_linked_chat_state(:adult2::uuid, (select v from ids where k = 'group')) = 'in', 'already in');
select pg_temp.check(public.d1_linked_chat_state(:adult4::uuid, (select v from ids where k = 'group')) = 'join', 'an adult in the community may join');
select pg_temp.check(public.d1_linked_chat_state(:adult4::uuid, (select v from ids where k = 'other')) is null, 'a chat with no Connect Group offers nothing');
select pg_temp.check(public.d1_join_linked_chat(:adult4::uuid, 7) = (select v from ids where k = 'group'), 'joining returns the chat');
select pg_temp.check((select role = 'member' and left_at is null from public.d1_group_members where group_id = (select v from ids where k = 'group') and member_id = :adult4::uuid), 'they are in it, as a member');
select pg_temp.expect_error(format('select public.d1_join_linked_chat(%L, 7)', :outsider), 'Ask a leader');
select pg_temp.expect_error(format('select public.d1_join_linked_chat(%L, 99)', :adult4), 'doesn''t have a chat');

select pg_temp.expect_error(format('select public.d1_join_linked_chat(%L, 7)', :minor1), 'Ask a leader');
select public.d1_set_u18_suitable((select v from ids where k = 'group'), true, null);
select pg_temp.check(public.d1_linked_chat_state(:minor1::uuid, (select v from ids where k = 'group')) = 'join', 'an under-18 may join once the group is marked suitable');

-- ── Left, or taken out ──────────────────────────────────────────────────────
select public.d1_remove_group_member(:adult4::uuid, (select v from ids where k = 'group'), :adult4::uuid);
select pg_temp.check(public.d1_linked_chat_state(:adult4::uuid, (select v from ids where k = 'group')) = 'join', 'someone who left may come back');
select public.d1_join_linked_chat(:adult4::uuid, 7);
select public.d1_remove_group_member(:lead::uuid, (select v from ids where k = 'group'), :adult4::uuid);
select pg_temp.expect_error(format('select public.d1_join_linked_chat(%L, 7)', :adult4), 'Ask a leader');
select public.d1_add_group_members(:lead::uuid, (select v from ids where k = 'group'), array[:adult4]::uuid[]);
select public.d1_remove_group_member(:adult4::uuid, (select v from ids where k = 'group'), :adult4::uuid);
select pg_temp.check(public.d1_linked_chat_state(:adult4::uuid, (select v from ids where k = 'group')) = 'join', 'a leader adding them back clears it');
select public.d1_join_linked_chat(:adult4::uuid, 7);
select public.d1_admin_remove_group_member((select v from ids where k = 'group'), :adult4::uuid);
select pg_temp.check(public.d1_linked_chat_state(:adult4::uuid, (select v from ids where k = 'group')) = 'ask', 'an admin taking them out counts too');

-- ── Paused and closed ───────────────────────────────────────────────────────
select public.d1_add_group_members(:lead::uuid, (select v from ids where k = 'group'), array[:adult4]::uuid[]);
select public.d1_remove_group_member(:adult4::uuid, (select v from ids where k = 'group'), :adult4::uuid);
select public.d1_remove_group_member(:adult3::uuid, (select v from ids where k = 'group'), :adult3::uuid);
select pg_temp.check((select state from public.d1_groups where id = (select v from ids where k = 'group')) = 'frozen', 'too few people: paused');
select public.d1_join_linked_chat(:adult4::uuid, 7);
select pg_temp.check((select state from public.d1_groups where id = (select v from ids where k = 'group')) = 'active', 'joining reopens it');
update public.d1_groups set state = 'frozen', freeze_kind = 'manual', frozen_reason = 'x', frozen_at = now() where id = (select v from ids where k = 'group');
select pg_temp.expect_error(format('select public.d1_join_linked_chat(%L, 7)', :adult3), 'doesn''t have a chat');
update public.d1_groups set state = 'archived', freeze_kind = null, frozen_reason = null, frozen_at = null where id = (select v from ids where k = 'group');
update public.d1_groups set connect_group_id = 7, connect_group_name = 'Tuesday Group' where id = (select v from ids where k = 'other');
select pg_temp.check(public.d1_linked_chat_state(:adult4::uuid, (select v from ids where k = 'other')) = 'join', 'closing a chat frees its Connect Group for another');
