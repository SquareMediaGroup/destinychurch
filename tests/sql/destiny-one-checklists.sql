-- Serving-team checklists (migration 20261217_01_destiny_one_team_checklists.sql).
-- Run with: scripts/test-sql.sh destiny-one-checklists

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

select pg_temp.check((select count(*) from public.d1_serving_teams) = 3, 'three teams seeded');
select pg_temp.check((select count(*) from public.d1_checklists) = 10, 'ten checklists seeded (Hospitality left out)');
select pg_temp.check(
  (select jsonb_array_length(phases) from public.d1_checklists where slug = 'sound') = 3,
  'Sound has its three parts');
select pg_temp.check(
  not exists (select 1 from public.d1_checklists c, jsonb_array_elements(c.phases) p, jsonb_array_elements_text(p->'items') i
              where i ilike 'fill%out%' or i ilike 'send this checklist%' or i = 'Complete checklist'),
  'the old site''s "fill out and send" tasks were not copied');
select pg_temp.check(
  (select counts from public.d1_checklists where slug = 'connect') = '["Guest packs given out", "New believer packs given out", "People prayed for"]'::jsonb,
  'Connect asks for its three numbers');
select pg_temp.check(
  not has_table_privilege('authenticated', 'public.d1_checklist_submissions', 'select'),
  'submissions are not readable by signed-in users directly');

select pg_temp.expect_error($$insert into public.d1_checklists (slug, team_slug, name) values ('Bad Slug', 'tech', 'x')$$, 'check constraint');

insert into auth.users (id, email, phone) values ('00000000-0000-0000-0000-00000000000a', 'adult@example.org', null);
insert into public.d1_members (id, auth_user_id, display_name, adult_on, status, roles, verified_at, verification_source) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'An Adult', '1990-01-01', 'active', '{}', now(), 'admin');

insert into public.d1_checklist_submissions (checklist_slug, checklist_name, team_name, member_id, member_name, service_date, done, not_done, served_with)
values ('sound', 'Sound', 'Tech Team', '10000000-0000-0000-0000-00000000000a', 'An Adult', '2026-12-20', '{a}', '{b}', '{Bernard}');
insert into public.d1_checklist_submissions (checklist_slug, checklist_name, team_name, service_date, created_at)
values ('sound', 'Sound', 'Tech Team', '2024-01-07', now() - interval '3 years');

update public.d1_members set status = 'deleted' where id = '10000000-0000-0000-0000-00000000000a';
select pg_temp.check(
  (select member_id is null and member_name is null and served_with = '{}' and done = '{a}' from public.d1_checklist_submissions where service_date = '2026-12-20'),
  'erasing a member removes their name but keeps what was done');

select pg_temp.check(public.d1_purge_old_checklist_submissions() = 1, 'submissions over two years old are purged');
select pg_temp.check((select count(*) from public.d1_checklist_submissions) = 1, 'recent ones stay');
