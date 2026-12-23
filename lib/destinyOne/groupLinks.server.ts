// Destiny One — what a chat is for: a ministry (Production, Worship...), a
// ChurchSuite Connect Group, or neither. Never both. The rules, and who may
// join a Connect Group's chat, are in 20261223_01_destiny_one_chat_links.sql.

import "server-only";
import { NextResponse } from "next/server";
import type { D1GroupLink, D1GroupLinkInput, D1MinistryOption } from "@destiny/shared";
import { createServiceClient } from "@/utils/supabase/service";
import { connectGroupNames } from "@/lib/destinyOne/connectGroups.server";
import { OneError, fromDbError } from "@/lib/destinyOne/http";

const TAKEN = "That Connect Group already has a chat.";
const ONE_CHAT_INDEX = "d1_groups_one_chat_per_connect_group";

/** Each chat's link. Read on its own, so an API ahead of the migration still serves chats. */
export async function linksFor(groupIds: string[]): Promise<Map<string, D1GroupLink>> {
  const links = new Map<string, D1GroupLink>();
  if (!groupIds.length) return links;
  const { data, error } = await createServiceClient()
    .from("d1_groups")
    .select("id, connect_group_id, connect_group_name, d1_ministries(id, name)")
    .in("id", groupIds)
    .or("ministry_id.not.is.null,connect_group_id.not.is.null");
  if (error) console.error("⚠️ Destiny One chat links couldn't be read:", error.message);
  for (const g of data ?? []) {
    const ministry = g.d1_ministries as unknown as D1MinistryOption | null;
    if (g.connect_group_id) links.set(g.id as string, { kind: "connect", id: g.connect_group_id as number, name: g.connect_group_name as string });
    else if (ministry) links.set(g.id as string, { kind: "ministry", id: ministry.id, name: ministry.name });
  }
  return links;
}

/** The ministries a chat can be linked to now. */
export async function listMinistries(): Promise<D1MinistryOption[]> {
  const { data, error } = await createServiceClient().from("d1_ministries").select("id, name").eq("active", true).order("name");
  if (error) throw fromDbError(error);
  return data as D1MinistryOption[];
}

/** Turns what was picked into a link that can be saved, or says why it can't. `groupId` is the chat it's for, once it exists. */
export async function resolveLink(input: D1GroupLinkInput, groupId?: string): Promise<D1GroupLink | null> {
  if (!input) return null;
  const db = createServiceClient();
  if (input.kind === "ministry") {
    const { data, error } = await db.from("d1_ministries").select("id, name").eq("id", input.id).eq("active", true).maybeSingle();
    if (error) throw fromDbError(error);
    if (!data) throw new OneError("invalid", "That ministry isn't on the list any more.");
    return { kind: "ministry", id: data.id as string, name: data.name as string };
  }
  const [names, { data: held, error }] = await Promise.all([
    connectGroupNames(),
    db.from("d1_groups").select("id").eq("connect_group_id", input.id).neq("state", "archived").maybeSingle(),
  ]);
  if (error) throw fromDbError(error);
  if (held && held.id !== groupId) throw new OneError("rule_violation", TAKEN);
  const found = names.find((g) => g.id === input.id);
  if (!found) throw new OneError("invalid", "That Connect Group isn't listed in ChurchSuite any more.");
  return { kind: "connect", id: found.id, name: found.name.slice(0, 200) };
}

/** Always every column, so changing one kind of link for the other clears the old one. */
export function linkColumns(link: D1GroupLink | null) {
  return {
    ministry_id: link?.kind === "ministry" ? link.id : null,
    connect_group_id: link?.kind === "connect" ? link.id : null,
    connect_group_name: link?.kind === "connect" ? link.name : null,
  };
}

/** Links a group that has just been made. It exists either way, so a failure here is logged, not shown as "couldn't create". */
export async function saveLink(groupId: string, link: D1GroupLink): Promise<void> {
  const { error } = await createServiceClient().from("d1_groups").update(linkColumns(link)).eq("id", groupId);
  if (error) console.error("⚠️ Destiny One: a new group was made but not linked:", error.message);
}

/** Two leaders linking the same Connect Group at once: the database lets one through. */
export function linkDbError(error: { code?: string; message: string }): OneError | null {
  return error.code === "23505" && error.message.includes(ONE_CHAT_INDEX) ? new OneError("rule_violation", TAKEN) : null;
}

/** For the admin routes, which answer `{ error }`. */
export function linkFailure(err: unknown): NextResponse {
  if (!(err instanceof OneError)) throw err;
  return NextResponse.json({ error: err.message }, { status: err.code === "unavailable" ? 503 : 422 });
}
