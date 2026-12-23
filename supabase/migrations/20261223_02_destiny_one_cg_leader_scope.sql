-- Destiny One: CG Leaders manage only the groups and communities they run.
--
-- Since 20260928_04 every leader role could manage every group and community,
-- so a CG Leader could add themselves to a community and then to any group in
-- it, including youth groups they have nothing to do with. Decided 2026-12-23:
-- Admins and Senior Leaders still manage everything. A CG Leader manages a group
-- or community only where they are one of its admins, as anybody else would.
--
-- Unchanged: all three roles can still create groups (in a community they are
-- in) and communities, and whoever creates one becomes its admin. So
-- d1_is_leader() and d1_is_senior(), which creating checks, stay as they are.

create or replace function public.d1_manages_everything(p_member uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.d1_members
    where id = p_member and status = 'active'
      and roles && array['admin', 'senior_leader']::text[]
  );
$$;

revoke all on function public.d1_manages_everything(uuid) from public, anon, authenticated;
grant execute on function public.d1_manages_everything(uuid) to service_role;

-- As in 20261009_02, with d1_is_senior() replaced.
create or replace function public.d1_can_manage_group(p_group uuid, p_member uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (select 1 from public.d1_groups where id = p_group and kind = 'assistant')
    and (
      public.d1_manages_everything(p_member)
      or exists (
        select 1 from public.d1_community_members cm
        join public.d1_groups g on g.community_id = cm.community_id
        join public.d1_members m on m.id = cm.member_id
        where g.id = p_group and cm.member_id = p_member and cm.role = 'admin' and m.status = 'active'
      )
      or exists (
        select 1 from public.d1_group_members gm
        join public.d1_members m on m.id = gm.member_id
        where gm.group_id = p_group and gm.member_id = p_member
          and gm.role = 'admin' and gm.left_at is null and m.status = 'active'
      )
    );
$$;

-- As in 20260926_01, with d1_is_senior() replaced.
create or replace function public.d1_can_manage_community(p_community uuid, p_member uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.d1_manages_everything(p_member)
    or exists (
      select 1 from public.d1_community_members cm
      join public.d1_members m on m.id = cm.member_id
      where cm.community_id = p_community and cm.member_id = p_member
        and cm.role = 'admin' and m.status = 'active'
    );
$$;
