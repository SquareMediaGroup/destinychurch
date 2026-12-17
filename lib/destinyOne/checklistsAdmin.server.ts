// Destiny One — website admin for serving-team checklists
// (/admin/destiny-one/checklists, Destiny One Admins). Teams and their leader
// emails, the checklists themselves, and every checklist sent from the app.
// See lib/destinyOne/checklists.server.ts for the app side.

import "server-only";
import { readCounts, readPhases } from "@/lib/destinyOne/checklists";

export const TEAM_COLUMNS = "slug, name, sort, email_to";
export const CHECKLIST_COLUMNS = "slug, team_slug, name, sort, active, rota_match, phases, counts, updated_at";
export const SUBMISSION_COLUMNS =
  "id, checklist_slug, checklist_name, team_name, member_name, service_date, done, not_done, counts, went_well, not_well, improvements, served_with, emailed_to, created_at";

/** Short names a checklist can't have, because the admin API uses them as paths. */
export const RESERVED_SLUGS = new Set(["teams", "sent"]);

export const toAdminTeam = (r: Record<string, unknown>) => ({
  slug: r.slug as string,
  name: r.name as string,
  sort: r.sort as number,
  emailTo: (r.email_to as string[] | null) ?? [],
});

export const toAdminChecklist = (r: Record<string, unknown>) => ({
  slug: r.slug as string,
  teamSlug: r.team_slug as string,
  name: r.name as string,
  sort: r.sort as number,
  active: r.active as boolean,
  rotaMatch: (r.rota_match as string[] | null) ?? [],
  phases: readPhases(r.phases),
  counts: readCounts(r.counts),
  updatedAt: r.updated_at as string,
});

export const toAdminSubmission = (r: Record<string, unknown>) => ({
  id: r.id as string,
  checklistSlug: (r.checklist_slug as string | null) ?? null,
  checklistName: r.checklist_name as string,
  teamName: r.team_name as string,
  memberName: (r.member_name as string | null) ?? null,
  serviceDate: r.service_date as string,
  done: (r.done as string[] | null) ?? [],
  notDone: (r.not_done as string[] | null) ?? [],
  counts: (r.counts as Record<string, number> | null) ?? {},
  wentWell: (r.went_well as string | null) ?? null,
  notWell: (r.not_well as string | null) ?? null,
  improvements: (r.improvements as string | null) ?? null,
  servedWith: (r.served_with as string[] | null) ?? [],
  emailedTo: (r.emailed_to as number | null) ?? 0,
  createdAt: r.created_at as string,
});
