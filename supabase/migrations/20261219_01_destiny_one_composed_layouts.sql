-- Destiny One: DestinyAI composed layouts, the safety foundation (V2, summer 2027).
-- See docs/destiny-ai-v2-plan.md. Nothing here switches anything on.
--
--   • d1_settings.composed_layouts_enabled: the master switch, OFF by default.
--     DestinyAI itself (assistant_enabled) must also be on.
--   • d1_settings.composed_layouts_minor_consent: who must opt an under-18 in.
--     NULL (default): under-18s never get composed layouts. 'self' = the young
--     person's own opt-in counts, 'guardian' = only a parent or guardian's,
--     'either' = both count. Not yet decided by the church, so it is a setting.
--   • d1_composed_layout_prefs: the member's choice. 18+ is opt-out
--     (adult_opted_out), under-18s are opt-in (minor_opt_in_by).
--   • d1_composed_layouts: the exact layout of each answer (sealed), or what
--     the model attempted when it was rejected, so the safeguarding transcript
--     shows what members saw. Removed with the message by the retention purge.
--
-- All three tables are service-only (RLS on, no policies).

alter table public.d1_settings
  add column if not exists composed_layouts_enabled boolean not null default false,
  add column if not exists composed_layouts_minor_consent text
    check (composed_layouts_minor_consent in ('self', 'guardian', 'either'));

create table if not exists public.d1_composed_layout_prefs (
  member_id uuid primary key references public.d1_members (id) on delete cascade,
  adult_opted_out boolean not null default false,
  minor_opt_in_by text check (minor_opt_in_by in ('self', 'guardian')),
  minor_opt_in_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.d1_composed_layouts (
  id bigint generated always as identity primary key,
  message_id bigint references public.d1_messages (id) on delete cascade,
  group_id uuid not null references public.d1_groups (id) on delete cascade,
  asker_id uuid references public.d1_members (id) on delete set null,
  schema_version int not null,
  accepted boolean not null,
  audience text not null check (audience in ('full', 'restricted')),
  -- JSON, sealed like a message body: the validated spec, or the model's raw output when rejected.
  spec text not null check (char_length(spec) <= 24000),
  reasons text[] not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists d1_composed_layouts_message_idx on public.d1_composed_layouts (message_id);
create index if not exists d1_composed_layouts_group_idx on public.d1_composed_layouts (group_id, id);

comment on table public.d1_composed_layouts is
  'Every layout DestinyAI composed (sealed), accepted or rejected, for the safeguarding transcript.';

alter table public.d1_composed_layout_prefs enable row level security;
alter table public.d1_composed_layouts enable row level security;
revoke all on table public.d1_composed_layout_prefs, public.d1_composed_layouts from public, anon, authenticated;
grant select, insert, update on table public.d1_composed_layout_prefs to service_role;
grant select, insert on table public.d1_composed_layouts to service_role;
