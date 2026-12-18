-- Destiny One: per-person locked chats (like WhatsApp's Lock chat). Opening a
-- locked chat asks for Face ID / the passcode on the phone; here it means the
-- chat's push notifications still arrive but say "New message" instead of who
-- sent what. A flag on your own membership: nobody else sees any change, and
-- it is independent of muting and archiving.

alter table public.d1_group_members
  add column if not exists locked_at timestamptz;
