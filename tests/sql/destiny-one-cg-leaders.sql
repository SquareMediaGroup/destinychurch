-- CG Leaders manage only what they run (migration 20261223_02_destiny_one_cg_leader_scope.sql).
-- Run with: scripts/test-sql.sh destiny-one-cg-leaders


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
  ('00000000-0000-0000-0000-00000000000a', 'a@example.org'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.org'),
  ('00000000-0000-0000-0000-00000000000c', 'c@example.org'),
  ('00000000-0000-0000-0000-00000000000d', 'd@example.org'),
  ('00000000-0000-0000-0000-00000000000e', 'e@example.org');
insert into public.d1_members (id, auth_user_id, display_name, adult_on, status, roles, verified_at, verification_source) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'Senior', '1980-01-01', 'active', '{senior_leader}', now(), 'admin'),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'CG Leader', '1980-01-01', 'active', '{cg_leader}', now(), 'admin'),
  ('10000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000c', 'Admin', '1980-01-01', 'active', '{admin}', now(), 'admin'),
  ('10000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-00000000000d', 'Adult One', '1980-01-01', 'active', '{}', now(), 'admin'),
  ('10000000-0000-0000-0000-00000000000e', '00000000-0000-0000-0000-00000000000e', 'Adult Two', '1980-01-01', 'active', '{}', now(), 'admin');

\set senior '''10000000-0000-0000-0000-00000000000a'''
\set cg     '''10000000-0000-0000-0000-00000000000b'''
\set admin  '''10000000-0000-0000-0000-00000000000c'''
\set one    '''10000000-0000-0000-0000-00000000000d'''
\set two    '''10000000-0000-0000-0000-00000000000e'''

create temp table ids (k text primary key, v uuid);
insert into ids select 'community', public.d1_create_community(:senior::uuid, 'Youth', null);
select public.d1_add_community_members(:senior::uuid, (select v from ids where k = 'community'), array[:one, :two, :admin]::uuid[]);
insert into ids select 'group', public.d1_create_group(:senior::uuid, (select v from ids where k = 'community'),
  'Youth Chat', null, null, array[:one, :two]::uuid[]);

-- ── A CG Leader with no part in it ──────────────────────────────────────────
select pg_temp.check(not public.d1_can_manage_community((select v from ids where k = 'community'), :cg::uuid), 'a CG Leader does not manage a community they do not run');
select pg_temp.check(not public.d1_can_manage_group((select v from ids where k = 'group'), :cg::uuid), 'nor a group in it');
select pg_temp.expect_error(
  format($$select public.d1_add_community_members(%L, %L, array[%L]::uuid[])$$, :cg, (select v from ids where k = 'community'), :cg), 'cannot add people to this community');
select pg_temp.check(true, 'they cannot add themselves to the community');

-- ── A CG Leader who is an ordinary member of the community ──────────────────
select public.d1_add_community_members(:senior::uuid, (select v from ids where k = 'community'), array[:cg]::uuid[]);
select pg_temp.expect_error(
  format($$select public.d1_add_group_members(%L, %L, array[%L]::uuid[], 'admin')$$, :cg, (select v from ids where k = 'group'), :cg), 'cannot add people to this group');
select pg_temp.check(not public.d1_is_current_member((select v from ids where k = 'group'), :cg::uuid), 'they cannot add themselves to one of its groups');
select pg_temp.expect_error(
  format($$select public.d1_remove_group_member(%L, %L, %L)$$, :cg, (select v from ids where k = 'group'), :one), 'cannot remove people');
select pg_temp.check(true, 'or remove anyone from it');

insert into ids select 'own', public.d1_create_group(:cg::uuid, (select v from ids where k = 'community'),
  'Tuesday Group', null, null, array[:one]::uuid[]);
select pg_temp.check(public.d1_can_manage_group((select v from ids where k = 'own'), :cg::uuid), 'they can still create a group, and manage it');
select public.d1_add_group_members(:cg::uuid, (select v from ids where k = 'own'), array[:two]::uuid[]);
select pg_temp.check(public.d1_is_current_member((select v from ids where k = 'own'), :two::uuid), 'including adding people to it');
insert into ids select 'own-community', public.d1_create_community(:cg::uuid, 'Connect Groups', null);
select pg_temp.check(public.d1_can_manage_community((select v from ids where k = 'own-community'), :cg::uuid), 'and create a community and manage it');

-- ── Made an admin of a group ────────────────────────────────────────────────
select public.d1_add_group_members(:senior::uuid, (select v from ids where k = 'group'), array[:cg]::uuid[]);
select pg_temp.check(not public.d1_can_manage_group((select v from ids where k = 'group'), :cg::uuid), 'being in a group is not enough to manage it');
select public.d1_add_group_members(:senior::uuid, (select v from ids where k = 'group'), array[:cg]::uuid[], 'admin');
select pg_temp.check(public.d1_can_manage_group((select v from ids where k = 'group'), :cg::uuid), 'being made its admin is');

-- ── Admins and Senior Leaders ───────────────────────────────────────────────
select pg_temp.check(
  public.d1_can_manage_group((select v from ids where k = 'own'), :senior::uuid)
  and public.d1_can_manage_group((select v from ids where k = 'own'), :admin::uuid)
  and public.d1_can_manage_community((select v from ids where k = 'own-community'), :senior::uuid)
  and public.d1_can_manage_community((select v from ids where k = 'own-community'), :admin::uuid),
  'Admins and Senior Leaders still manage everything');
update public.d1_members set roles = '{cg_leader,senior_leader}' where id = :one::uuid;
select pg_temp.check(public.d1_can_manage_group((select v from ids where k = 'own'), :one::uuid), 'someone who is both keeps the wider access');
update public.d1_members set status = 'suspended' where id = :admin::uuid;
select pg_temp.check(not public.d1_can_manage_group((select v from ids where k = 'own'), :admin::uuid), 'a suspended Admin manages nothing');

set role authenticated;
select pg_temp.expect_error('select public.d1_manages_everything(null)', 'permission denied');
reset role;
select pg_temp.check(true, 'the check is closed to browser keys');
