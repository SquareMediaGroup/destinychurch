-- Destiny One 0.23.1: what a chat is for. A chat can be linked to a Connect
-- Group (a ChurchSuite small group), or to a ministry (Production, Worship...),
-- or to nothing. Never to both.
--
--   * Ministries are a short list kept in Destiny Admin (d1_ministries). Being
--     linked to one is a label: it doesn't change who is in the chat. The free
--     text "department" becomes the ministry's name, kept in step by triggers so
--     app versions before 0.23.1, which only know departments, carry on.
--   * A Connect Group has at most one live chat. People ChurchSuite says are in
--     the group may join its chat themselves, without a leader approving each
--     one (decided by Kai, 2026-12-23). The API asks ChurchSuite; the rest of
--     the rule is HERE, in d1_linked_chat_state():
--       - they must already be in the chat's community;
--       - an under-18 only when a safeguarding admin has marked the group
--         "Suitable for under-18s", as in Discover;
--       - not if a leader took them out of the chat: then a leader adds them back;
--       - never a chat that is closed, or paused by Safeguarding. One paused only
--         for having too few people can be joined, because that's what reopens it.
--     Nobody is added or removed without choosing to be.

-- ── Ministries ──────────────────────────────────────────────────────────────
create table if not exists public.d1_ministries (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 80),
  -- Hidden ones can't be picked any more; chats already linked keep the name.
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists d1_ministries_name_idx on public.d1_ministries (lower(name));

alter table public.d1_ministries enable row level security;
drop policy if exists "service only" on public.d1_ministries;
create policy "service only" on public.d1_ministries using (false) with check (false);
revoke all on public.d1_ministries from anon, authenticated;

-- ── The link ────────────────────────────────────────────────────────────────
alter table public.d1_groups add column if not exists ministry_id uuid references public.d1_ministries (id) on delete set null;
alter table public.d1_groups add column if not exists connect_group_id integer check (connect_group_id > 0);
alter table public.d1_groups add column if not exists connect_group_name text check (char_length(connect_group_name) between 1 and 200);

alter table public.d1_groups drop constraint if exists d1_groups_one_link;
alter table public.d1_groups add constraint d1_groups_one_link check (
  not (ministry_id is not null and connect_group_id is not null)
  and (connect_group_id is null) = (connect_group_name is null)
  and (kind = 'group' or (ministry_id is null and connect_group_id is null))
);
comment on column public.d1_groups.connect_group_id is 'The ChurchSuite small group this chat belongs to. Its members there can join the chat themselves.';
comment on column public.d1_groups.connect_group_name is 'The small group''s name when last seen, so the chat list doesn''t need ChurchSuite.';

create index if not exists d1_groups_ministry_idx on public.d1_groups (ministry_id) where ministry_id is not null;
create unique index if not exists d1_groups_one_chat_per_connect_group on public.d1_groups (connect_group_id) where connect_group_id is not null and state <> 'archived';

-- Keeps department (what older apps read and write) in step with the ministry.
create or replace function public.d1_groups_sync_ministry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.kind <> 'group' then
    return new;
  end if;
  if new.connect_group_id is not null then
    -- An older app typing a department doesn't undo the link.
    if new.ministry_id is null then new.department := null; end if;
  elsif new.ministry_id is not null and (tg_op = 'INSERT' or new.ministry_id is distinct from old.ministry_id) then
    select name into new.department from public.d1_ministries where id = new.ministry_id;
  elsif tg_op = 'UPDATE' and old.ministry_id is not null and new.ministry_id is null then
    new.department := null;
  elsif tg_op = 'INSERT' or new.department is distinct from old.department then
    -- A department typed in an older app: the ministry of that name, if there is one.
    new.ministry_id := (select id from public.d1_ministries where lower(name) = lower(btrim(new.department)));
    if new.ministry_id is not null then
      select name into new.department from public.d1_ministries where id = new.ministry_id;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists d1_groups_sync_ministry on public.d1_groups;
create trigger d1_groups_sync_ministry
  before insert or update of ministry_id, connect_group_id, department on public.d1_groups
  for each row execute function public.d1_groups_sync_ministry();

create or replace function public.d1_ministries_renamed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.d1_groups set department = new.name where ministry_id = new.id;
  return null;
end;
$$;
drop trigger if exists d1_ministries_renamed on public.d1_ministries;
create trigger d1_ministries_renamed
  after update of name on public.d1_ministries
  for each row when (old.name is distinct from new.name) execute function public.d1_ministries_renamed();

-- The list starts with these two and every department already typed in.
insert into public.d1_ministries (name) values ('Production'), ('Worship') on conflict do nothing;
insert into public.d1_ministries (name)
  select min(btrim(department)) from public.d1_groups
   where kind = 'group' and btrim(coalesce(department, '')) <> ''
   group by lower(btrim(department))
  on conflict do nothing;
update public.d1_groups g set ministry_id = m.id
  from public.d1_ministries m
 where g.kind = 'group' and g.ministry_id is null and g.connect_group_id is null and lower(btrim(g.department)) = lower(m.name);

-- ── Taken out by a leader ───────────────────────────────────────────────────
alter table public.d1_group_members add column if not exists removed boolean not null default false;
comment on column public.d1_group_members.removed is
  'Someone else took them out (they didn''t leave). They can''t rejoin through a linked Connect Group; a leader adds them back.';
-- We never recorded who ended a membership, so everyone out today needs a leader to add them back.
update public.d1_group_members set removed = true where left_at is not null;

-- Being back in the group, however it happened, clears it.
create or replace function public.d1_group_members_clear_removed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.left_at is null then new.removed := false; end if;
  return new;
end;
$$;
drop trigger if exists d1_group_members_clear_removed on public.d1_group_members;
create trigger d1_group_members_clear_removed
  before update of left_at on public.d1_group_members
  for each row execute function public.d1_group_members_clear_removed();

-- As before (20260926_01), and notes when it was someone else's doing.
create or replace function public.d1_remove_group_member(p_actor uuid, p_group uuid, p_member uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  k text;
begin
  select kind into k from public.d1_groups where id = p_group;
  if k is null then
    raise exception 'Group not found.' using errcode = 'P0002';
  end if;
  if k = 'announcements' then
    raise exception 'Leave the community to leave its announcements.' using errcode = 'P0001';
  end if;
  if p_actor <> p_member and not public.d1_can_manage_group(p_group, p_actor) then
    raise exception 'You cannot remove people from this group.' using errcode = '42501';
  end if;

  update public.d1_group_members set left_at = now(), removed = (p_actor <> p_member)
    where group_id = p_group and member_id = p_member and left_at is null;

  perform public.d1_emit('d1-member:' || p_member, 'group_left', jsonb_build_object('groupId', p_group));
  perform public.d1_emit('d1-group:' || p_group, 'members_changed', jsonb_build_object('groupId', p_group));
end;
$$;

-- As before (20260927_01), and notes that they were taken out.
create or replace function public.d1_admin_remove_group_member(p_group uuid, p_member uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select kind from public.d1_groups where id = p_group) = 'announcements' then
    raise exception 'Remove them from the community to take them out of its announcements.' using errcode = 'P0001';
  end if;
  update public.d1_group_members set left_at = now(), removed = true
    where group_id = p_group and member_id = p_member and left_at is null;
  perform public.d1_emit('d1-member:' || p_member, 'group_left', jsonb_build_object('groupId', p_group));
  perform public.d1_emit('d1-group:' || p_group, 'members_changed', jsonb_build_object('groupId', p_group));
end;
$$;

-- ── Joining the chat of my Connect Group ────────────────────────────────────
-- 'in'   already in the chat
-- 'join' may join it now
-- 'ask'  there is a chat, but a leader has to add them
-- null   nothing to offer
create or replace function public.d1_linked_chat_state(p_member uuid, p_group uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when gm.member_id is not null and gm.left_at is null then 'in'
    when g.state = 'frozen' and g.freeze_kind = 'manual' then null
    when coalesce(gm.removed, false) then 'ask'
    when not exists (select 1 from public.d1_community_members cm where cm.community_id = g.community_id and cm.member_id = p_member) then 'ask'
    when not (g.u18_suitable or (m.adult_on is not null and m.adult_on <= current_date)) then 'ask'
    else 'join'
  end
    from public.d1_groups g
    join public.d1_members m on m.id = p_member and m.status = 'active'
    left join public.d1_group_members gm on gm.group_id = g.id and gm.member_id = p_member
   where g.id = p_group and g.kind = 'group' and g.state <> 'archived' and g.connect_group_id is not null;
$$;

-- The caller (the API) has just checked with ChurchSuite that p_actor is an
-- active member of p_connect_group. Returns the chat's id.
create or replace function public.d1_join_linked_chat(p_actor uuid, p_connect_group integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  gid uuid;
  s text;
begin
  select id into gid from public.d1_groups where connect_group_id = p_connect_group and state <> 'archived' for update;
  s := public.d1_linked_chat_state(p_actor, gid);
  if s is null then
    raise exception 'This group doesn''t have a chat you can join.' using errcode = 'P0002';
  end if;
  if s = 'ask' then
    raise exception 'Ask a leader of the group to add you to the chat.' using errcode = 'P0001';
  end if;
  if s = 'join' then
    perform public.d1__join_group(gid, array[p_actor], p_actor, 'member');
    -- Any request they'd sent through Discover is settled by this.
    update public.d1_join_requests set status = 'withdrawn', decided_at = now()
     where group_id = gid and member_id = p_actor and status = 'pending';
    if found then
      perform public.d1_emit('d1-group:' || gid, 'join_requests_changed', jsonb_build_object('groupId', gid));
    end if;
  end if;
  return gid;
end;
$$;

revoke all on function public.d1_groups_sync_ministry() from public, anon, authenticated;
revoke all on function public.d1_ministries_renamed() from public, anon, authenticated;
revoke all on function public.d1_group_members_clear_removed() from public, anon, authenticated;
revoke all on function public.d1_linked_chat_state(uuid, uuid) from public, anon, authenticated;
grant execute on function public.d1_linked_chat_state(uuid, uuid) to service_role;
revoke all on function public.d1_join_linked_chat(uuid, integer) from public, anon, authenticated;
grant execute on function public.d1_join_linked_chat(uuid, integer) to service_role;
