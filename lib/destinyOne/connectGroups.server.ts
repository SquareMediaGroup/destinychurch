// Destiny One — Connect Groups on the Church tab (ChurchSuite Small Groups).
//
//   GET    /one/connect-groups           every public group, and which are mine
//   GET    /one/connect-groups/<id>      one group, its leaders, and its address if I'm in it
//   POST   /one/connect-groups/<id>/join ask to join: "pending" until the leader accepts in ChurchSuite
//   DELETE /one/connect-groups/<id>/join take back my own request while it's still pending
//   POST   /one/connect-groups/<id>/chat join the group's own chat (linked by a leader: groupLinks.server.ts), for people in the group
//
// Asking to join is for adults: under 18s go through a parent or leader.

import "server-only";
import type { D1ConnectGroupDetail, D1ConnectGroups } from "@destiny/shared";
import { createServiceClient } from "@/utils/supabase/service";
import type { Caller } from "@/lib/destinyOne/auth.server";
import { me } from "@/lib/destinyOne/checklists.server";
import {
  ChurchSuiteRejected,
  ChurchSuiteUnavailable,
  addSmallGroupMember,
  churchSuiteConfigured,
  churchSuiteOrigin,
  deleteSmallGroupMember,
  getContact,
  getGroupMembers,
  getGroupRoles,
} from "@/lib/destinyOne/churchsuite.server";
import { addressOf, membershipsOf, sortGroups, toGroup, type Membership } from "@/lib/destinyOne/connectGroups";
import { OneError, fromDbError } from "@/lib/destinyOne/http";
import { shared } from "@/lib/destinyOne/sharedCache";

const FEED_TTL_MS = 5 * 60 * 1000;
const LEADERS_TTL_MS = 6 * 60 * 60 * 1000;
const DOWN = "We can't reach ChurchSuite right now. Please try again in a minute.";

const feed = () =>
  shared("smallgroups", FEED_TTL_MS, async () => {
    const res = await fetch(`${churchSuiteOrigin()}/embed/smallgroups/json`, { signal: AbortSignal.timeout(8000), cache: "no-store" }).catch(() => null);
    const json = res?.ok ? await res.json().catch(() => null) : null;
    if (!Array.isArray(json)) throw new ChurchSuiteUnavailable("The small groups feed couldn't be read.");
    return json as unknown[];
  });

async function groupsFeed(): Promise<unknown[]> {
  try {
    return await feed();
  } catch (err) {
    if (!(err instanceof ChurchSuiteUnavailable)) throw err;
    throw new OneError("unavailable", DOWN);
  }
}

/** My memberships, or null when ChurchSuite can't say. */
async function mine(caller: Caller): Promise<Map<number, Membership> | null> {
  const person = me(caller);
  if (!person.contactId && !person.childId) return new Map();
  if (!churchSuiteConfigured()) return null;
  try {
    return membershipsOf(await getGroupMembers(person));
  } catch (err) {
    if (!(err instanceof ChurchSuiteUnavailable || err instanceof ChurchSuiteRejected)) throw err;
    console.warn("⚠️ Destiny One Connect Groups: couldn't check memberships:", err.message);
    return null;
  }
}

export async function connectGroups(caller: Caller): Promise<D1ConnectGroups> {
  const [raw, held] = await Promise.all([groupsFeed(), mine(caller)]);
  const groups = raw.map((r) => toGroup(r, held?.get(Number((r as { id?: unknown }).id))?.status ?? null)).filter((g) => g !== null);
  return { groups: sortGroups(groups), mineKnown: held !== null };
}

/** First names of the people whose role in the group is some kind of leader. */
const leadersOf = (groupId: number) =>
  shared(`group-leaders:${groupId}`, LEADERS_TTL_MS, async () => {
    const [members, roles] = await Promise.all([getGroupMembers({ groupId }), shared("group-roles", LEADERS_TTL_MS, getGroupRoles)]);
    const leading = new Set(roles.map((r) => r as { id?: unknown; name?: unknown }).filter((r) => /leader|host/i.test(String(r.name ?? ""))).map((r) => Number(r.id)));
    const ids = members
      .map((m) => m as { contact_id?: unknown; status?: unknown; role_ids?: unknown })
      .filter((m) => m.status === "active" && Array.isArray(m.role_ids) && m.role_ids.some((id) => leading.has(Number(id))))
      .map((m) => Number(m.contact_id))
      .filter((id) => Number.isSafeInteger(id) && id > 0)
      .slice(0, 4);
    const people = await Promise.all(ids.map((id) => getContact(id)));
    return people.flatMap((p) => (p?.displayName ? [p.displayName.split(/\s+/)[0]] : []));
  });

async function find(id: number) {
  const raw = (await groupsFeed()).find((r) => Number((r as { id?: unknown }).id) === id);
  if (!raw) throw new OneError("not_found", "That group isn't listed any more.");
  return raw;
}

export async function connectGroup(caller: Caller, id: number): Promise<D1ConnectGroupDetail> {
  const [raw, held] = await Promise.all([find(id), mine(caller)]);
  const group = toGroup(raw, held?.get(id)?.status ?? null);
  if (!group) throw new OneError("not_found", "That group isn't listed any more.");
  const [leaders, chat] = await Promise.all([leaderNames(id), group.mine === "active" ? linkedChat(caller.member.id, id, group.name) : null]);
  return { ...group, leaders, address: group.mine === "active" ? addressOf(raw) : null, chat };
}

async function leaderNames(id: number): Promise<string[]> {
  if (!churchSuiteConfigured()) return [];
  return leadersOf(id).catch((err) => {
    console.warn("⚠️ Destiny One Connect Groups: couldn't load leaders:", (err as Error).message);
    return [] as string[];
  });
}

/** A Connect Group's chat, for someone in the group. Also picks up a new name from ChurchSuite. */
async function linkedChat(memberId: string, connectGroupId: number, currentName: string): Promise<D1ConnectGroupDetail["chat"]> {
  const db = createServiceClient();
  const { data: g, error } = await db.from("d1_groups").select("id, name, connect_group_name").eq("connect_group_id", connectGroupId).neq("state", "archived").maybeSingle();
  if (error) console.error("⚠️ Destiny One: a Connect Group's chat couldn't be read:", error.message);
  if (!g) return null;
  const name = currentName.slice(0, 200);
  if (g.connect_group_name !== name) await db.from("d1_groups").update({ connect_group_name: name }).eq("id", g.id);
  const { data: state, error: stateError } = await db.rpc("d1_linked_chat_state", { p_member: memberId, p_group: g.id });
  if (stateError) console.error("⚠️ Destiny One: couldn't check a Connect Group's chat:", stateError.message);
  if (state === "ask") return { state };
  return state === "in" || state === "join" ? { state, groupId: g.id as string, name: g.name as string } : null;
}

/** Joins the group's chat. ChurchSuite has to say I'm in the group right now; the database checks the rest. */
export async function joinChat(caller: Caller, id: number): Promise<{ groupId: string; joined: boolean }> {
  const held = await mine(caller);
  if (!held) throw new OneError("unavailable", DOWN);
  if (held.get(id)?.status !== "active") throw new OneError("forbidden", "Only people in this group can join its chat.");
  const db = createServiceClient();
  // Only so the chat's admins aren't told twice about someone who's already in.
  const { data: already } = await db
    .from("d1_group_members")
    .select("group_id, d1_groups!inner(connect_group_id, state)")
    .eq("member_id", caller.member.id)
    .is("left_at", null)
    .eq("d1_groups.connect_group_id", id)
    .neq("d1_groups.state", "archived")
    .maybeSingle();
  const { data, error } = await db.rpc("d1_join_linked_chat", { p_actor: caller.member.id, p_connect_group: id });
  if (error) throw fromDbError(error);
  return { groupId: data as string, joined: !already };
}

/** Every listed group's id and name, for linking a chat to one. */
export async function connectGroupNames(): Promise<{ id: number; name: string }[]> {
  const groups = (await groupsFeed()).map((r) => toGroup(r, null)).filter((g) => g !== null);
  return groups.map((g) => ({ id: g.id, name: g.name })).sort((a, b) => a.name.localeCompare(b.name));
}

export async function askToJoin(caller: Caller, id: number): Promise<void> {
  if (!caller.policy.isAdult) throw new OneError("forbidden", "If you're under 18, ask a parent or one of our leaders to help you join a group.");
  const contactId = caller.member.churchsuite_contact_id;
  if (!contactId) throw new OneError("forbidden", "Your account isn't linked to ChurchSuite yet. Please contact the church office to join a group.");
  const [raw, held] = await Promise.all([find(id), mine(caller)]);
  if (!held) throw new OneError("unavailable", DOWN);
  if (held.has(id)) return; // already asked, or already in it
  const group = toGroup(raw, null);
  if (group?.full) throw new OneError("rule_violation", "This group is full at the moment.");
  if (!group?.open) throw new OneError("rule_violation", "This group isn't taking new people through the app at the moment.");
  try {
    await addSmallGroupMember(id, { type: "addressbook_contact", id: contactId }, "pending");
  } catch (err) {
    throw writeError(err, "We couldn't send your request. Please contact the church office to join this group.");
  }
}

export async function undoRequest(caller: Caller, id: number): Promise<void> {
  const held = await mine(caller);
  if (!held) throw new OneError("unavailable", DOWN);
  const membership = held.get(id);
  if (!membership) return;
  if (membership.status !== "pending") throw new OneError("rule_violation", "You're already in this group. Talk to your leader if you'd like to leave.");
  try {
    await deleteSmallGroupMember(membership.id);
  } catch (err) {
    throw writeError(err, "We couldn't take back your request. Please contact the church office.");
  }
}

function writeError(err: unknown, refused: string): unknown {
  if (err instanceof ChurchSuiteUnavailable) return new OneError("unavailable", DOWN);
  if (err instanceof ChurchSuiteRejected) {
    console.error("⚠️ Destiny One Connect Groups:", err.message);
    return new OneError("unavailable", refused);
  }
  return err;
}
