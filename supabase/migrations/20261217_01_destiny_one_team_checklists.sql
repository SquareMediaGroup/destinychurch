-- Destiny One: serving-team checklists on the Church tab.
--
-- Replaces the separate checklists site (destinytees.uk/checklists, a Flask
-- app on Render): Tech Team, Kids Church and Host Team each have a checklist
-- per role (Sound, Tots, Stewards...). In the app a volunteer ticks items as
-- they go (kept on their phone), answers a few questions, and sends it; the
-- server saves it here and emails the team's leaders, as the old site did.
--
-- "You're serving today" (design B, picked by Kai 2026-12-17): the API reads
-- the ChurchSuite rota and matches the person's rota role, rota or ministry
-- name against d1_checklists.rota_match. If ChurchSuite can't be reached, or
-- they aren't on the rota, the app shows the plain team list instead.
--
-- Editing: Destiny One Admins edit teams, emails and checklists at
-- /admin/destiny-one/checklists. A submission keeps a copy of what was ticked
-- and what wasn't, so later edits to a checklist never change old ones.
--
-- Erasure: an erased member's submissions lose their name and member link
-- (the record of what was done on a Sunday stays). Submissions older than
-- two years are removed (d1_purge_old_checklist_submissions, called by the API).
-- All three tables are service role only; the rules live in the API
-- (lib/destinyOne/checklists.server.ts).

create table if not exists public.d1_serving_teams (
  slug text primary key check (slug ~ '^[a-z0-9-]{1,40}$'),
  name text not null check (char_length(name) between 1 and 80),
  sort integer not null default 0,
  -- Who gets the email when a checklist is sent. Empty = saved, not emailed.
  email_to text[] not null default '{}' check (cardinality(email_to) <= 20),
  updated_at timestamptz not null default now()
);

create table if not exists public.d1_checklists (
  slug text primary key check (slug ~ '^[a-z0-9-]{1,40}$'),
  team_slug text not null references public.d1_serving_teams (slug) on update cascade,
  name text not null check (char_length(name) between 1 and 80),
  sort integer not null default 0,
  active boolean not null default true,
  -- ChurchSuite rota role, rota or ministry names that mean "this checklist".
  rota_match text[] not null default '{}' check (cardinality(rota_match) <= 20),
  -- [{ "name": "Before the service", "items": ["Turn on the desk", ...] }, ...]
  phases jsonb not null default '[]' check (jsonb_typeof(phases) = 'array'),
  -- Numbers asked for when sending: ["Attendance", "Guest packs given out"]
  counts jsonb not null default '[]' check (jsonb_typeof(counts) = 'array'),
  updated_at timestamptz not null default now()
);

create index if not exists d1_checklists_team_idx on public.d1_checklists (team_slug);

create table if not exists public.d1_checklist_submissions (
  id uuid primary key default gen_random_uuid(),
  checklist_slug text references public.d1_checklists (slug) on update cascade on delete set null,
  checklist_name text not null,
  team_name text not null,
  member_id uuid references public.d1_members (id) on delete set null,
  member_name text,
  service_date date not null,
  done text[] not null default '{}',
  not_done text[] not null default '{}',
  -- { "Attendance": 212 }
  counts jsonb not null default '{}' check (jsonb_typeof(counts) = 'object'),
  went_well text check (char_length(went_well) <= 2000),
  not_well text check (char_length(not_well) <= 2000),
  improvements text check (char_length(improvements) <= 2000),
  served_with text[] not null default '{}' check (cardinality(served_with) <= 30),
  emailed_to integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists d1_checklist_submissions_created_idx on public.d1_checklist_submissions (created_at desc);
create index if not exists d1_checklist_submissions_member_idx on public.d1_checklist_submissions (member_id);

alter table public.d1_serving_teams enable row level security;
alter table public.d1_checklists enable row level security;
alter table public.d1_checklist_submissions enable row level security;
revoke all on table public.d1_serving_teams, public.d1_checklists, public.d1_checklist_submissions from public, anon, authenticated;
grant all on table public.d1_serving_teams, public.d1_checklists, public.d1_checklist_submissions to service_role;

-- An erased member's submissions keep what was done, not who did it.
create or replace function public.d1_checklist_submissions_on_erase()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.d1_checklist_submissions
     set member_id = null, member_name = null, served_with = '{}'
   where member_id = new.id;
  return new;
end;
$$;

revoke all on function public.d1_checklist_submissions_on_erase() from public, anon, authenticated;

drop trigger if exists d1_checklist_submissions_on_erase on public.d1_members;
create trigger d1_checklist_submissions_on_erase
  after update of status on public.d1_members
  for each row
  when (new.status = 'deleted' and old.status is distinct from 'deleted')
  execute function public.d1_checklist_submissions_on_erase();

create or replace function public.d1_purge_old_checklist_submissions()
returns integer
language sql
security definer
set search_path = ''
as $$
  with gone as (
    delete from public.d1_checklist_submissions where created_at < now() - interval '2 years' returning 1
  )
  select count(*)::integer from gone;
$$;

revoke all on function public.d1_purge_old_checklist_submissions() from public, anon, authenticated;
grant execute on function public.d1_purge_old_checklist_submissions() to service_role;

-- ── The checklists from the old site (copied 2026-12-17) ────────────────────
-- Hospitality was still "under development" there, so it isn't added. Team
-- emails start empty: set them in admin.

insert into public.d1_serving_teams (slug, name, sort) values
  ('tech', 'Tech Team', 0),
  ('kids', 'Kids Church', 1),
  ('host', 'Host Team', 2)
on conflict (slug) do nothing;

insert into public.d1_checklists (slug, team_slug, name, sort, rota_match, phases, counts) values
  ('sound', 'tech', 'Sound', 0, array['Sound']::text[], $json$[{"name": "Before the service", "items": ["Turn on the sound desk, all speakers, instruments and ensure everything is working", "Get a service sheet so you know what is happening", "Clean the microphones and put batteries in them", "Confirm the battery levels on the wireless mics", "Prepare IEMs and earpieces for Singers", "Do a sound check", "Clean up the in ear mix for the singers", "Check sound in Main Hall, Around the building and Online", "Test any video sound levels", "Sort preachers mic and sound levels", "Make sure guest speakers or facilitators know how to use mics", "Put the front mic out and switched on", "Are all the needed mics switched on?", "Is everything muted/unmuted that should be?", "Once done, unmute the Mac so music is playing in the hall"]}, {"name": "During the service", "items": ["Keep your service sheet handy so that you know the timing when things are happening", "Ensure sound levels do not exceed 95-98dB", "Keep an eye on the front, someone may talk unexpectedly", "Be ready to fix any issues that come up.", "Do any live elements of worship etc.", "Don't forget to coordinate with the team."]}, {"name": "After the service", "items": ["Unmute the Mac for music and mute everything else that needs to me muted", "Collect the Microphones and clean them", "Collect and store IEM earpieces correctly", "Charge batteries in Mics and IEMs", "Clear and clean work station", "Turn off when ready- Turn of the Speakers, Instruments, then the desk", "Put the dust cover on the sound desk"]}]$json$::jsonb, $json$[]$json$::jsonb),
  ('lights', 'tech', 'Lights', 1, array['Lights', 'Lighting']::text[], $json$[{"name": "Before the service", "items": ["Turn on the lights, the desk controller and make sure they are all working", "Get a service sheet so you know what is happening", "Turn on the Haze Machine", "Create a pre/post service light presets", "Create a light scene for the sermon", "Create light cues for worship", "Set up the BSL light", "Prepare lighting scene for communion table (if needed)", "Do your light setting match the theme of the service/ have you cordinated with the screen for images and videos?", "Do your light settings also work for the online service?", "Have you taken note of where the videos are so you can adjust the lights accordingly?", "Have you prepared for any live light requirements?", "Once prepped, have you put on the preservice lights?", "Turn off the main hall lights during the countdown."]}, {"name": "During the service", "items": ["Keep your service sheet handy so that you know when to switch your light settings.", "Keep an eye on when the videos are coming up and activities are changing to adjust the lighting accordingly", "Do not forget to communicate with the team.", "Be ready to switch the post service lights on and the main hall lights."]}, {"name": "After the service", "items": ["Put the post service light on and adjust the main hall lights", "Turn off the Haze Machine and close the CO2 Cylinder", "Clear and clean your work station.", "Turn off when ready - make sure all lights are turned off as well as the desk.", "Don't forget to pop the dust cover back on the desk controller."]}]$json$::jsonb, $json$[]$json$::jsonb),
  ('camera', 'tech', 'Camera', 2, array['Camera', 'Live stream', 'Livestream']::text[], $json$[{"name": "Before the service", "items": ["Get a service sheet so you know what is happening", "Check TV Screens around the building are on and showing (e.g Reception, Balcony)", "Turn on TFT screen for Sign language if needed (Take away if not needed)", "Test internet connection", "Check required images and videos from Pro presenter", "Check Audio coming from the mixer", "Check the live stream set up and integrations", "Update Title and Description for Live stream", "Upload thumbnail for live stream", "Schedule Moments for next steps like Give, Salvation, Connect or custom call to action triggers", "Check and update information on the advertisement screen (PiSignage)", "Start the live stream 10 minutes before the service", "Check any additional requirements"]}, {"name": "During the service", "items": ["Keep your service sheet handy so that you know when to switch between screens/cameras", "Keep an eye on the live stream chats so you can work on any feedback.", "Keep an eye on the front and the recording.", "Check the online sound levels all the time", "Use Scheduled Moments (Give, Salvation, Custom) as required", "Don’t forget to coordinate with the team!"]}, {"name": "After the service", "items": ["Stop the recording and live stream", "Trim and upload podcast and thumbnail for podcast", "Save the recording and audio on the Destiny Server (NAS Drive)", "Clear and clean your work station.", "Turn off when ready - make sure all cameras and projectors are turned off as well as the desk.", "Don't forget to pop the dust cover back on the desk."]}]$json$::jsonb, $json$[]$json$::jsonb),
  ('screen', 'tech', 'Screen', 3, array['Screen', 'Screens', 'ProPresenter']::text[], $json$[{"name": "Before the service", "items": ["Turn on the projectors, back screen and computer on", "Get a service sheet so you know what is happening", "Check the spellings of words in song lyrics are all in British English (e.g Saviour)", "Have you prepared the images for the service and are the pre and post roll ready?", "Have you got any videos required? Are they on stop/loop?", "Check that the content of videos are appropriate", "Check the sound levels of all required videos", "Have you got the sermon slides? Is it ready to go? Have you formatted it and checked spelling etc.?", "If no power point, get the title and key scriptures ready", "Have you put all of the songs into the playlist? Are the lyrics formatted correctly? Have you checked the order of the words? - Are they singing the full song or just part?", "Have you got lower thirds set up?", "Have you got any worship backgrounds required?", "Have you put the actions on the required slides? i.e. screen, timers and stage display settings. Done via action palette.", "Have you checked all of these are working along with the timers?", "Is everything set in the right order?", "Do you have music on (Spotify) and is it unmuted?", "Have you cordinated with the other stations for themes, sound and videos?", "Start the pre roll at the appropriate time"]}, {"name": "During the service", "items": ["Keep your service sheet handy so that you know what is coming up", "Follow along with the service and all the slides/videos etc.", "Make sure you switch the worship slides at the right time.", "Make sure the timers go on - especially remember to start and stop the sermon countdown. (The rest should happen automatically if you've set up the actions).", "Don't forget to coordinate with the team!"]}, {"name": "After the service", "items": ["Put on the post service roll/music", "Delete downloaded files no longer needed", "Clear and clean your work station.", "Turn off when ready - make sure projector, back screen and mac are turned off as well as anything else used", "Collect and Charge all Check-In Tablets", "Check upcoming activities and update the Church news slides for in-house and PiSignage on Canva during the week"]}]$json$::jsonb, $json$[]$json$::jsonb),
  ('balcony', 'kids', 'Balcony', 0, array['Balcony']::text[], $json$[{"name": "Weekday prep", "items": ["Arrive on time (Lead-9:30am)", "Set Up the balcony with chairs", "Get printers out from KS2 classroom", "Get tablets and stands out for both check-in point", "Switch on plug to plug the tablets", "Match tablets to the correct printer", "Switch on printer and tablet", "Insert tablet password", "Click on the new connect app", "Click on Destiny kids to start a session", "Do a test check-in to ensure the printer is working", "Check first timer registration forms", "Check welcome bags and badge", "Bring out toys for the week", "Ensure we have connect cards, pens, offering envelopes, bucket and any flyers for the week", "Check that TV is on and speaker is working"]}, {"name": "Sunday setup", "items": ["Be on the balcony immediately after prayer 10:30am", "Welcome families as they arrive and assist parents/carers with self checkin", "Give new families registration form and check it’s properly completed", "Hand out welcome bag to new families", "Close checkin at 11:15am by switching off the printer", "Collect offering envelopes and connect cards and hand over to the stewards team", "Count the babies and the kids on the balcony", "Count the babies and children in the main service"]}, {"name": "Sunday teardown", "items": ["Have flip chart ready for checkout", "Check out kids at the classroom door", "Check out the kids on the tablet", "Switch off the plug and disconnect printers", "Return tablets, printers and stand back to the KS2 classroom", "Return flip chart to the classroom", "Pack toys into the appropriate box", "Return toys to the room", "Clean the sofas and stack the chairs", "Hoover the balcony, lift area and play area", "Return offering envelope and connect card stands to the check in stand", "Clean and tidy up the check in stand", "Give all new registration forms to Funke", "Feedback debrief with team"]}]$json$::jsonb, $json$["Children on the balcony", "Children in the main service"]$json$::jsonb),
  ('tots', 'kids', 'Tots', 1, array['Tots']::text[], $json$[{"name": "Weekday prep", "items": ["Check your Email", "Read the Lesson", "Decide on Craft and Activities", "Collaborate with other volunteers in your class"]}, {"name": "Sunday setup", "items": ["Arrive on Time (Lead - 9:30am/ Helpers - 10:00am)", "Join Prayer Meeting", "Switch on plugs", "Turn on computer", "Check internet connection", "Switch on Speakers", "Switch on Projector/TV", "Check for Resources (Video, Songs, Craft Items, Snacks, Drinks)", "Welcome and Check in Kids"]}, {"name": "Sunday teardown", "items": ["Hand out take home resources", "Check out kids", "Tidy the class", "Clean up the room", "Shut down the computer", "Switch off Speakers", "Switch off Projector/TV", "Switch off plugs", "Return all Check-In devices to Tech Team for Charging", "Feedback and debrief team"]}]$json$::jsonb, $json$[]$json$::jsonb),
  ('ks1', 'kids', 'Key Stage 1', 2, array['Key Stage 1', 'KS1']::text[], $json$[{"name": "Weekday prep", "items": ["Check your Email", "Read the Lesson", "Decide on Craft and Activities", "Collaborate with other volunteers in your class"]}, {"name": "Sunday setup", "items": ["Arrive on Time (Lead - 9:30am/ Helpers - 10:00am)", "Join Prayer Meeting", "Switch on plugs", "Turn on computer", "Check internet connection", "Switch on Speakers", "Switch on Projector/TV", "Check for Resources (Video, Songs, Craft Items, Snacks, Drinks)", "Welcome and Check in Kids"]}, {"name": "Sunday teardown", "items": ["Hand out take home resources", "Check out kids", "Tidy the class", "Clean up the room", "Shut down the computer", "Switch off Speakers", "Switch off Projector/TV", "Switch off plugs", "Return all Check-In devices to Tech Team for Charging", "Feedback and debrief team"]}]$json$::jsonb, $json$[]$json$::jsonb),
  ('ks2', 'kids', 'Key Stage 2', 3, array['Key Stage 2', 'KS2']::text[], $json$[{"name": "Weekday prep", "items": ["Check your Email", "Read the Lesson", "Decide on Craft and Activities", "Collaborate with other volunteers in your class"]}, {"name": "Sunday setup", "items": ["Arrive on Time (Lead - 9:30am/ Helpers - 10:00am)", "Join Prayer Meeting", "Switch on plugs", "Turn on computer", "Check internet connection", "Switch on Speakers", "Switch on Projector/TV", "Check for Resources (Video, Songs, Craft Items, Snacks, Drinks)", "Welcome and Check in Kids"]}, {"name": "Sunday teardown", "items": ["Hand out take home resources", "Check out kids", "Tidy the class", "Clean up the room", "Shut down the computer", "Switch off Speakers", "Switch off Projector/TV", "Switch off plugs", "Return all Check-In devices to Tech Team for Charging", "Feedback and debrief team"]}]$json$::jsonb, $json$[]$json$::jsonb),
  ('stewards', 'host', 'Stewards', 0, array['Stewards', 'Steward', 'Stewarding']::text[], $json$[{"name": "Before the service", "items": ["Open the side door shutter", "Open the car park gate", "Open car park side door", "Turn on CCTV monitor by fire exit", "Turn off the alarm (code ****)", "Turn on the light of main hall, cafe", "Turn on CCTV monitor in reception", "Turn on the reception TV", "Take signs off entrance doors in reception", "Get the keys from Stewards Room", "Turn on heating in reception", "Turn on water heating in the lady’s toilet", "Turn on heating in the lady's and men’s toilet", "Turn on water heating in the men’s toilet", "Turn off the dehumidifier in men’s toilet", "Check the paper towel in the men’s toilet", "Wrap the extension lid in men's toilet and put it behind counter", "Unlock the back gate(code ****)", "Turn on red room heating", "Pull up the main hall shutter", "Turn on the heating in the balcony and make sure it is hot", "Put the walkie-talkie in their place (office, balcony, steward, head stewards, tech)", "Put the bucket in the main hall", "Check the boxes behind the chairs in the main hall", "Check that all fire exits are clear", "Place Banners outside (in good weather only)", "At 9.45 put a person in the main entrance.", "At 9.45 close the fire exit door in the parking.", "Check all the radiators and make sure they are hot (working)", "At 10.30 after pray meeting put two people in the main entrance.", "At 10.30 put one person at the side door"]}, {"name": "During the service", "items": ["Lock the maintenance door during sermon", "Lock the cleaning room during sermon**", "Ensure that all fire exits are clear", "Keep your service sheet handy so that you know the timing when things are happening"]}, {"name": "After the service", "items": ["Check the boxes behind the chairs in the main hall", "Check and confirm that there is enough stock of printed materials (Giving Envelopes, Connect connect cards)", "Setup extension in the men's toilet for Dehumidifier", "Turn off hot water and lights in toilets", "Turn on Dehumidifier in kitchen", "Return banners to foyer", "Put down the shutters", "Turn off the lights around the building", "Turn off the TV in reception and balcony", "Put signs on entrance doors in reception", "Turn off the heater in the office( five heaters)", "Collect the radios and charge them", "Put the lost property on the small table in the corner", "Turn on the fire alarm", "Lock the gates"]}]$json$::jsonb, $json$["Attendance"]$json$::jsonb),
  ('connect', 'host', 'Connect', 1, array['Connect', 'Connect Team']::text[], $json$[{"name": "Before the service", "items": ["Attend prayer: Please arrive on time to attend pre-service prayer", "Wear Lanyard: Make sure you have the “here to help” lanyard on", "Collect Tablet: Collect the Tablet from the office immediately after prayer (Info Point)", "Check Guest Bags (20 bags): Ensure we have atleast 20 bags ready for the day (Guest Area)", "Check New Believer Packs (10 packs): Ensure we have atleast 10 packs ready for the day (Guest Area)", "Tidy up: Ensure the connect point area is tidy", "Proceed to Connect point: Proceed to connect point immediately after prayer"]}, {"name": "During the service", "items": ["Be aware, stay alert and be ready to help during the service"]}, {"name": "After the service", "items": ["Move to Connect Point during closing song: During the closing song, proceed to the connect point area ready to receive people", "Count remaining guest bags: Count how many bags are remaining to determine how many bags were given out", "Count remaining new believer packs: Count how many new believer packs are remaining to determine how many new believer packs were given", "Tidy up: Clear and clean/wipe the guest area", "Turn off lights: Turn off the lights and side lamps", "Volunteer debrief: Discuss with the team about the day"]}]$json$::jsonb, $json$["Guest packs given out", "New believer packs given out", "People prayed for"]$json$::jsonb)
on conflict (slug) do nothing;
