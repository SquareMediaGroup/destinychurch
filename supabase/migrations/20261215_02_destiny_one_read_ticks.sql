-- Destiny One: ticks under your own messages (grey = sent, orange = read by everyone).
--
-- Built on the read receipts of 20261006_04 and the same rules: only the
-- existing last_read_message_id marker is used, sharing is reciprocal, and no
-- "read at" time is stored. "Everyone" means the people who were in the group
-- when the message was sent, still are, and share read receipts.
--
-- A sender never learns here WHO has read, only how far everyone has.
--
-- Safe to apply before or after deploying: until these functions exist the API
-- keeps moving the marker as before, and ticks stay grey.

create index if not exists d1_messages_group_sender_idx
  on public.d1_messages (group_id, sender_id, id desc);

-- How far everyone has read my messages in one group. Every message of mine
-- from read_from to read_to has been read by everyone. A range is enough: the
-- people a message went to are also among those any later message went to, so
-- once a later one is read by all, so are the ones before it. read_from leaves
-- out messages sent before anyone (who shares receipts) was there to read them.
-- No row: nothing read by everyone yet, or my own receipts are off.
create or replace function public.d1_read_mark(p_actor uuid, p_group uuid)
returns table (read_from bigint, read_to bigint)
language sql
stable
security definer
set search_path = ''
as $$
  with others as (
    select gm.joined_at, coalesce(gm.last_read_message_id, 0) as marker
    from public.d1_group_members gm
    join public.d1_members mb on mb.id = gm.member_id and mb.status = 'active' and mb.read_receipts
    where gm.group_id = p_group and gm.left_at is null and gm.member_id <> p_actor
      and public.d1_is_current_member(p_group, p_actor)
      and (select me.read_receipts from public.d1_members me where me.id = p_actor)
  ),
  first_reader as (select min(joined_at) as at from others),
  newest as (
    select m.id
    from public.d1_messages m
    where m.group_id = p_group and m.sender_id = p_actor
      and m.created_at >= (select at from first_reader)
      and not exists (select 1 from others o where o.joined_at <= m.created_at and o.marker < m.id)
    order by m.id desc
    limit 1
  )
  select
    (select m.id from public.d1_messages m
      where m.group_id = p_group and m.sender_id = p_actor
        and m.created_at >= (select at from first_reader)
      order by m.id
      limit 1),
    n.id
  from newest n;
$$;

-- Whose ticks just turned orange because p_reader has read up to their marker.
-- p_after is where the marker was before. Left null (after a post, which moves
-- the marker itself), it is the reader's own message before the newest one.
-- Nothing for a reader who doesn't share receipts.
create or replace function public.d1_read_news(p_reader uuid, p_group uuid, p_after bigint default null)
returns table (member_id uuid, read_from bigint, read_to bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  marker bigint;
  joined timestamptz;
  since bigint := p_after;
begin
  select gm.last_read_message_id, gm.joined_at into marker, joined
    from public.d1_group_members gm
    join public.d1_members mb on mb.id = gm.member_id and mb.status = 'active' and mb.read_receipts
    where gm.group_id = p_group and gm.member_id = p_reader and gm.left_at is null;
  if not found or marker is null then return; end if;

  if since is null then
    select m.id into since
      from public.d1_messages m
      where m.group_id = p_group and m.sender_id = p_reader and m.id < marker
      order by m.id desc
      limit 1;
  end if;

  return query
    select s.sender_id, r.read_from, r.read_to
    from (
      select distinct m.sender_id
      from public.d1_messages m
      where m.group_id = p_group
        and m.id > coalesce(since, 0) and m.id <= marker
        and m.created_at >= joined
        and m.sender_id <> p_reader
    ) s
    cross join lateral public.d1_read_mark(s.sender_id, p_group) r
    -- Further back than this and it was already orange before this read.
    where r.read_to > coalesce(since, 0);
end;
$$;

-- Moves my read marker forward (never back, and only to a real message in the
-- group), and returns whose ticks that turned orange.
create or replace function public.d1_mark_read(p_actor uuid, p_group uuid, p_message bigint)
returns table (member_id uuid, read_from bigint, read_to bigint)
language plpgsql
security definer
set search_path = ''
as $$
declare
  before bigint;
begin
  if not exists (select 1 from public.d1_messages m where m.id = p_message and m.group_id = p_group) then
    return;
  end if;

  select coalesce(gm.last_read_message_id, 0) into before
    from public.d1_group_members gm
    where gm.group_id = p_group and gm.member_id = p_actor and gm.left_at is null
    for update;
  if not found or before >= p_message then return; end if;

  update public.d1_group_members gm set last_read_message_id = p_message
    where gm.group_id = p_group and gm.member_id = p_actor and gm.left_at is null;

  return query select n.member_id, n.read_from, n.read_to from public.d1_read_news(p_actor, p_group, before) n;
end;
$$;

revoke all on function public.d1_read_mark(uuid, uuid) from public, anon, authenticated;
revoke all on function public.d1_read_news(uuid, uuid, bigint) from public, anon, authenticated;
revoke all on function public.d1_mark_read(uuid, uuid, bigint) from public, anon, authenticated;
grant execute on function public.d1_read_mark(uuid, uuid) to service_role;
grant execute on function public.d1_read_news(uuid, uuid, bigint) to service_role;
grant execute on function public.d1_mark_read(uuid, uuid, bigint) to service_role;
