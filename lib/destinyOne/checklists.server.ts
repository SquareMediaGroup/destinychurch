// Destiny One — serving-team checklists on the Church tab (design B, "Today's
// shift", picked by Kai 2026-12-17).
//
//   GET  /one/checklists          my rota slots this week + every team's checklists
//   GET  /one/checklists/<slug>   one checklist, with who's on the rota with me
//   POST /one/checklists/<slug>   send it: saved, then emailed to the team's leaders
//
// Rotas come from ChurchSuite (read-only, its own token: churchsuite.server.ts
// getRotaWeek). If ChurchSuite can't be read, `upcoming` is null and the app
// shows the plain team list (Kai, 2026-12-17: "If churchsuite is down allow
// them to use A1"). Ticks live on the phone until sent; nothing is saved here
// before that. Tables: 20261217_01_destiny_one_team_checklists.sql.

import "server-only";
import type { D1Checklist, D1ChecklistSubmitInput, D1ChecklistSubmitResult, D1Serving, D1ServingTeam } from "@destiny/shared";
import { createServiceClient } from "@/utils/supabase/service";
import { sendEmailCard } from "@/lib/emailCard";
import type { Caller } from "@/lib/destinyOne/auth.server";
import { ChurchSuiteUnavailable, churchSuiteConfigured, getRotaWeek } from "@/lib/destinyOne/churchsuite.server";
import { emailRows, readCounts, readPhases, score, serviceDay, taskCount } from "@/lib/destinyOne/checklists";
import { OneError, fromDbError } from "@/lib/destinyOne/http";
import { londonDate, servingWithFor, slotsFor, type ChecklistMatcher, type RotaWeekRaw } from "@/lib/destinyOne/rota";

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://destinytees.uk";

interface TeamRow {
  slug: string;
  name: string;
  sort: number;
  email_to: string[];
}

interface ChecklistRow {
  slug: string;
  team_slug: string;
  name: string;
  sort: number;
  active: boolean;
  rota_match: string[];
  phases: unknown;
  counts: unknown;
}

async function load(): Promise<{ teams: TeamRow[]; checklists: ChecklistRow[] }> {
  const db = createServiceClient();
  const [teams, checklists] = await Promise.all([
    db.from("d1_serving_teams").select("slug, name, sort, email_to").order("sort").order("name"),
    db.from("d1_checklists").select("slug, team_slug, name, sort, active, rota_match, phases, counts").eq("active", true).order("sort").order("name"),
  ]);
  if (teams.error) throw fromDbError(teams.error);
  if (checklists.error) throw fromDbError(checklists.error);
  return { teams: (teams.data ?? []) as TeamRow[], checklists: (checklists.data ?? []) as ChecklistRow[] };
}

function matchers(teams: TeamRow[], checklists: ChecklistRow[]): ChecklistMatcher[] {
  const teamName = new Map(teams.map((t) => [t.slug, t.name]));
  return checklists.map((c) => ({ slug: c.slug, name: c.name, teamName: teamName.get(c.team_slug) ?? "", rotaMatch: c.rota_match ?? [] }));
}

// ── The week's rota, shared by everyone for 10 minutes ──────────────────────

const ROTA_TTL_MS = 10 * 60 * 1000;
const ROTA_FAIL_TTL_MS = 60 * 1000;
let rotaCache: { from: string; at: number; raw: RotaWeekRaw | null } | null = null;

export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** This week's rota (today + 6 days), or null when ChurchSuite can't be read. */
export async function rotaWeek(today: string): Promise<RotaWeekRaw | null> {
  if (!churchSuiteConfigured()) return null;
  const fresh = rotaCache && rotaCache.from === today && Date.now() - rotaCache.at < (rotaCache.raw ? ROTA_TTL_MS : ROTA_FAIL_TTL_MS);
  if (fresh) return rotaCache!.raw;
  let raw: RotaWeekRaw | null = null;
  try {
    raw = await getRotaWeek(today, addDays(today, 6));
  } catch (err) {
    if (!(err instanceof ChurchSuiteUnavailable)) throw err;
    console.warn("⚠️ Destiny One checklists: ChurchSuite rotas unavailable, showing the team list:", err.message);
  }
  rotaCache = { from: today, at: Date.now(), raw };
  return raw;
}

export const me = (caller: Caller) => ({ contactId: caller.member.churchsuite_contact_id, childId: caller.member.churchsuite_child_id });

// ── App reads ───────────────────────────────────────────────────────────────

export async function serving(caller: Caller): Promise<D1Serving> {
  const { teams, checklists } = await load();
  const today = londonDate(Date.now());
  const raw = await rotaWeek(today);
  const out: D1ServingTeam[] = teams
    .map((t) => ({
      slug: t.slug,
      name: t.name,
      checklists: checklists
        .filter((c) => c.team_slug === t.slug)
        .map((c) => ({ slug: c.slug, name: c.name, taskCount: taskCount(readPhases(c.phases)) }))
        .filter((c) => c.taskCount > 0),
    }))
    .filter((t) => t.checklists.length);
  return { upcoming: raw ? slotsFor(raw, me(caller), matchers(teams, checklists), today) : null, teams: out };
}

export async function checklist(caller: Caller, slug: string, date: string | null): Promise<D1Checklist> {
  const { teams, checklists } = await load();
  const row = checklists.find((c) => c.slug === slug);
  if (!row) throw new OneError("not_found", "That checklist isn't available any more.");
  const phases = readPhases(row.phases);
  const all = matchers(teams, checklists);
  const today = londonDate(Date.now());
  const day = date && date >= today && date <= addDays(today, 6) ? date : today;
  const raw = await rotaWeek(today);
  return {
    slug: row.slug,
    name: row.name,
    teamName: teams.find((t) => t.slug === row.team_slug)?.name ?? "",
    phases,
    counts: readCounts(row.counts),
    servingWith: raw ? servingWithFor(raw, me(caller), all.find((m) => m.slug === slug)!, day, all) : [],
  };
}

// ── Sending ─────────────────────────────────────────────────────────────────

/**
 * Saves a sent checklist and returns what to tell the person, plus the email
 * to send afterwards (the route runs it in `after()`, so a slow or failing
 * email never fails the send: the admin page has every submission).
 */
export async function submit(
  caller: Caller,
  slug: string,
  input: D1ChecklistSubmitInput,
): Promise<{ result: D1ChecklistSubmitResult; email: () => Promise<void> }> {
  const { teams, checklists } = await load();
  const row = checklists.find((c) => c.slug === slug);
  if (!row) throw new OneError("not_found", "That checklist isn't available any more.");
  const team = teams.find((t) => t.slug === row.team_slug);
  const today = londonDate(Date.now());
  if (input.serviceDate < addDays(today, -7) || input.serviceDate > addDays(today, 7)) {
    throw new OneError("invalid", "Checklists can only be sent for this week's services.");
  }

  const phases = readPhases(row.phases);
  const countLabels = readCounts(row.counts);
  const missing = countLabels.filter((l) => input.counts[l] === undefined);
  if (missing.length) throw new OneError("invalid", `Please fill in: ${missing.join(", ")}.`);
  const counts = Object.fromEntries(countLabels.map((l) => [l, input.counts[l]]));
  const { done, notDone } = score(phases, input.done);
  const servedWith = [...new Set(input.servedWith.map((n) => n.trim()).filter(Boolean))];
  const recipients = [...new Set((team?.email_to ?? []).map((e) => e.trim().toLowerCase()).filter(Boolean))];

  const db = createServiceClient();
  const { error } = await db.from("d1_checklist_submissions").insert({
    checklist_slug: row.slug,
    checklist_name: row.name,
    team_name: team?.name ?? "",
    member_id: caller.member.id,
    member_name: caller.member.display_name,
    service_date: input.serviceDate,
    done,
    not_done: notDone,
    counts,
    went_well: input.wentWell?.trim() || null,
    not_well: input.notWell?.trim() || null,
    improvements: input.improvements?.trim() || null,
    served_with: servedWith,
    emailed_to: recipients.length,
  });
  if (error) throw fromDbError(error);

  // Housekeeping, never blocks the send.
  void db.rpc("d1_purge_old_checklist_submissions").then(({ error: e }) => {
    if (e) console.error("⚠️ Checklist purge failed:", e.message);
  });

  const email = async () => {
    if (!recipients.length) {
      console.warn(`⚠️ Destiny One: ${row.name} checklist sent, but ${team?.name ?? "its team"} has no email addresses. Saved for admins only.`);
      return;
    }
    try {
      await sendEmailCard({
        to: recipients,
        subject: `${row.name} checklist, ${serviceDay(input.serviceDate)}, from ${caller.member.display_name}`,
        badge: team?.name ?? "Checklist",
        heading: `${row.name} checklist`,
        intro: notDone.length
          ? `${caller.member.display_name} sent the ${row.name} checklist from Destiny One. ${notDone.length} ${notDone.length === 1 ? "task wasn't" : "tasks weren't"} ticked: see below.`
          : `${caller.member.display_name} sent the ${row.name} checklist from Destiny One, with every task ticked.`,
        rows: emailRows({
          checklistName: row.name,
          teamName: team?.name ?? "",
          memberName: caller.member.display_name,
          serviceDate: input.serviceDate,
          done,
          notDone,
          counts,
          countLabels,
          wentWell: input.wentWell,
          notWell: input.notWell,
          improvements: input.improvements,
          servedWith,
        }),
        ctaHref: `${SITE}/admin/destiny-one/checklists?tab=sent`,
        ctaLabel: "See all checklists sent",
      });
      console.log(`📨 ${row.name} checklist emailed to ${recipients.length} leader(s)`);
    } catch (err) {
      console.error("⚠️ Checklist email failed:", err);
    }
  };

  return { result: { done: done.length, total: done.length + notDone.length, notDone, emailedTo: recipients.length }, email };
}
