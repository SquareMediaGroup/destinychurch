-- Destiny One: an on/off switch for DestinyAI, edited at /admin/destiny-one/settings.
--
-- Off by default: DestinyAI is planned for V2 (summer 2027), once the DPIA and
-- the decision about under-18s (messages go to OpenAI in the USA) are signed
-- off. While off, the app hides its chat and "@DestinyAI" suggestions, the
-- server refuses messages in its chat and ignores "@DestinyAI" in groups.
-- Old answers stay where they are.
--
-- d1_settings is already "service only" under RLS, so no policy changes.

alter table public.d1_settings
  add column if not exists assistant_enabled boolean not null default false;
