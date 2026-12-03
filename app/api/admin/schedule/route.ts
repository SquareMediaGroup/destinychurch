import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { createServiceClient } from "@/utils/supabase/service";
import { AUDIT_ACTOR_HEADERS } from "@/lib/audit";
import { COURSE_EVENT_TYPES_SQL } from "@/lib/courseEvents";
import { blockLabel } from "@/lib/linkPages/types";
import { entriesFor, type ScheduleEntry, type ScheduleWindowRow } from "@/lib/adminSchedule";

export const dynamic = "force-dynamic";

// GET /api/admin/schedule?from=ISO&to=ISO
//
// Everything set to go live or come down between from and to (lib/adminSchedule).
// Open to every admin in OPEN_PATHS, like /api/admin/dashboard, but each
// source is only read if the caller holds its role, taken from the
// x-dc-actor-roles header middleware sets (and overwrites).
//
// `failed` lists the sources that couldn't be read, so the page can say
// "Couldn't load posts" instead of showing a quieter week than the real one.

const MAX_RANGE_DAYS = 62;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const from = new Date(url.searchParams.get("from") ?? "");
  const to = new Date(url.searchParams.get("to") ?? "");
  if (
    Number.isNaN(from.getTime()) ||
    Number.isNaN(to.getTime()) ||
    to <= from ||
    to.getTime() - from.getTime() > MAX_RANGE_DAYS * 86_400_000
  ) {
    return NextResponse.json({ error: "from and to must be a range of up to 62 days." }, { status: 400 });
  }

  const h = await headers();
  const held = new Set((h.get(AUDIT_ACTOR_HEADERS.roles) ?? "").split(",").filter(Boolean));
  const su = held.has("super_admin");
  const may = {
    posts: su || held.has("site_admin"),
    banner: su,
    popup: su || held.has("event_admin"),
    links: su || held.has("event_admin"),
  };

  const db = createServiceClient();
  const f = from.toISOString();
  const t = to.toISOString();
  // A window edge inside the range: starts in it, or ends in it.
  const inRange = (start: string, end: string) =>
    `and(${start}.gte.${f},${start}.lt.${t}),and(${end}.gte.${f},${end}.lt.${t})`;

  const entries: ScheduleEntry[] = [];
  const failed: string[] = [];

  await Promise.all([
    may.posts &&
      db
        .from("posts")
        .select("id, title, is_published, publish_from, publish_until")
        .is("deleted_at", null)
        .or(inRange("publish_from", "publish_until"))
        .then(({ data, error }) => {
          if (error) return void failed.push("posts");
          const rows: ScheduleWindowRow[] = (data ?? []).map((p) => ({
            id: p.id,
            title: p.title || "Untitled post",
            href: `/admin/posts?open=${p.id}`,
            active: Boolean(p.is_published),
            starts_at: p.publish_from,
            ends_at: p.publish_until,
          }));
          entries.push(...entriesFor("post", rows, from, to));
        }),
    may.banner &&
      db
        .from("site_banner")
        .select("id, message, active, starts_at, ends_at")
        .not("type", "in", COURSE_EVENT_TYPES_SQL)
        .or(inRange("starts_at", "ends_at"))
        .then(({ data, error }) => {
          if (error) return void failed.push("the banner");
          const rows: ScheduleWindowRow[] = (data ?? []).map((b) => ({
            id: b.id,
            title: b.message || "Sitewide banner",
            href: "/admin/banner",
            active: Boolean(b.active),
            starts_at: b.starts_at,
            ends_at: b.ends_at,
          }));
          entries.push(...entriesFor("banner", rows, from, to));
        }),
    may.popup &&
      db
        .from("site_popup")
        .select("id, title, active, starts_at, ends_at")
        .or(inRange("starts_at", "ends_at"))
        .then(({ data, error }) => {
          if (error) return void failed.push("the popup");
          const rows: ScheduleWindowRow[] = (data ?? []).map((p) => ({
            id: p.id,
            title: p.title || "Popup",
            href: "/admin/popup",
            active: Boolean(p.active),
            starts_at: p.starts_at,
            ends_at: p.ends_at,
          }));
          entries.push(...entriesFor("popup", rows, from, to));
        }),
    may.links &&
      db
        .from("link_blocks")
        .select("id, page_id, type, data, active, starts_at, ends_at, page:link_pages(title, slug)")
        .or(inRange("starts_at", "ends_at"))
        .then(({ data, error }) => {
          if (error) return void failed.push("links pages");
          const rows: ScheduleWindowRow[] = (data ?? []).map((b) => {
            const page = (Array.isArray(b.page) ? b.page[0] : b.page) as
              | { title: string; slug: string }
              | null;
            const label = blockLabel({ type: b.type, data: (b.data ?? {}) as Record<string, unknown> });
            return {
              id: b.id,
              title: page ? `${label} on /links/${page.slug}` : label,
              href: `/admin/links/${b.page_id}`,
              active: Boolean(b.active),
              starts_at: b.starts_at,
              ends_at: b.ends_at,
            };
          });
          entries.push(...entriesFor("link", rows, from, to));
        }),
  ]);

  entries.sort((a, b) => a.at.localeCompare(b.at));
  return NextResponse.json({ entries, failed });
}
