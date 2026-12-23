-- Destiny One: how many chats each member has something unread in, for the
-- number on the app icon. Sent with each push (lib/destinyOne/push.server.ts).
-- Counts the way the Chats tab does: muted and archived chats are left out, as
-- are messages from before you joined, your own, and anyone you've blocked.
-- Read-only and additive: until it is applied, pushes go out without a number.

create or replace function public.d1_unread_chats(p_members uuid[])
returns table (member_id uuid, chats integer)
language sql
stable
security definer
set search_path = ''
as $$
  select gm.member_id, count(*)::integer
    from public.d1_group_members gm
    join public.d1_groups g on g.id = gm.group_id and g.state <> 'archived'
   where gm.member_id = any (p_members)
     and gm.left_at is null
     and gm.archived_at is null
     and (gm.muted_until is null or gm.muted_until <= now())
     and exists (
       select 1 from public.d1_messages m
        where m.group_id = gm.group_id
          and m.id > coalesce(gm.last_read_message_id, 0)
          and m.created_at >= gm.joined_at
          and m.deleted_at is null
          and m.sender_id is distinct from gm.member_id
          and not exists (
            select 1 from public.d1_blocks b
             where b.blocker_id = gm.member_id and b.blocked_id = m.sender_id
          )
     )
   group by gm.member_id;
$$;

revoke all on function public.d1_unread_chats(uuid[]) from public, anon, authenticated;
grant execute on function public.d1_unread_chats(uuid[]) to service_role;
