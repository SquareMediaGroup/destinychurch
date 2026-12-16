-- Destiny One: "Try again" never posts a message twice.
--
-- On a bad connection a message can arrive while its reply is lost, so the app
-- shows "not sent" and the person taps Try again. The app now gives every send
-- an id (client_id) and repeats it on a retry. d1_post_message_once posts the
-- first time and hands back the same message after that.
--
-- Safe to apply before or after deploying: the API falls back to
-- d1_post_message while this function doesn't exist.

create table if not exists public.d1_sent_keys (
  member_id uuid not null references public.d1_members(id) on delete cascade,
  client_id uuid not null,
  message_id bigint not null references public.d1_messages(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (member_id, client_id)
);
create index if not exists d1_sent_keys_message_idx on public.d1_sent_keys (message_id);

alter table public.d1_sent_keys enable row level security;
revoke all on public.d1_sent_keys from public, anon, authenticated;
grant select, insert, delete on public.d1_sent_keys to service_role;

create or replace function public.d1_post_message_once(
  p_client_id uuid,
  p_actor uuid,
  p_group uuid,
  p_body text,
  p_reply_to bigint default null,
  p_attachment uuid default null,
  p_content jsonb default null,
  p_terms text[] default null,
  p_mentions uuid[] default null
)
returns table (message_id bigint, created boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  mid bigint;
  in_group uuid;
begin
  -- The first try may still be running: wait for it rather than race it.
  perform pg_advisory_xact_lock(hashtextextended(p_actor::text || ':' || p_client_id::text, 0));

  select m.id, m.group_id into mid, in_group
    from public.d1_sent_keys k
    join public.d1_messages m on m.id = k.message_id
    where k.member_id = p_actor and k.client_id = p_client_id;
  if found then
    if in_group <> p_group then
      raise exception 'That message was already sent to another chat.' using errcode = '22023';
    end if;
    return query select mid, false;
    return;
  end if;

  mid := public.d1_post_message(
    p_actor => p_actor, p_group => p_group, p_body => p_body, p_reply_to => p_reply_to,
    p_attachment => p_attachment, p_content => p_content, p_terms => p_terms, p_mentions => p_mentions);
  insert into public.d1_sent_keys (member_id, client_id, message_id) values (p_actor, p_client_id, mid);
  return query select mid, true;
end;
$$;

revoke all on function public.d1_post_message_once(uuid, uuid, uuid, text, bigint, uuid, jsonb, text[], uuid[]) from public, anon, authenticated;
grant execute on function public.d1_post_message_once(uuid, uuid, uuid, text, bigint, uuid, jsonb, text[], uuid[]) to service_role;
