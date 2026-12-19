// Destiny One — DestinyAI composed layouts: the server side of the safety foundation.
//
// Three jobs, none of which turn anything on:
//   • composedLayoutAccess(): may this member be shown a composed layout at
//     all? (master flag, DestinyAI on, age rule, adult opt-out, under-18 opt-in);
//   • screenLayout(): validate what the model produced and store the result
//     with the message, accepted or rejected, sealed like a message body;
//   • layoutsForMessages(): read them back for the safeguarding transcript.
//
// Used by the answer path (assistant.server.ts), the message list (chat.server.ts)
// and the member's own choice (/api/app/v1/one/composed-layouts). Everything
// stays dark while the master switch is off. See docs/destiny-ai-v2-plan.md.

import "server-only";
import {
  LAYOUT_SCHEMA_VERSION,
  layoutAccess,
  canViewLayout,
  validateLayout,
  type D1ComposedLayout,
  type LayoutAccess,
  type LayoutAudience,
  type LayoutContext,
  type LayoutResult,
  type D1ComposedLayoutPrefs,
  type LayoutTranscriptEntry,
} from "@destiny/shared";
import { createServiceClient } from "@/utils/supabase/service";
import { openBody, sealBody } from "@/lib/destinyOne/crypto.server";
import { getSettings } from "@/lib/destinyOne/settings.server";
import { OneError } from "@/lib/destinyOne/http";
import type { Caller } from "@/lib/destinyOne/auth.server";

async function readPrefs(memberId: string): Promise<{ adultOptedOut: boolean; minorOptInBy: "self" | "guardian" | null } | null> {
  const { data, error } = await createServiceClient()
    .from("d1_composed_layout_prefs")
    .select("adult_opted_out, minor_opt_in_by")
    .eq("member_id", memberId)
    .maybeSingle();
  if (error) return null;
  const by = data?.minor_opt_in_by;
  return { adultOptedOut: data?.adult_opted_out === true, minorOptInBy: by === "self" || by === "guardian" ? by : null };
}

/** May this member be shown composed layouts, and which subset? Everything fails closed. */
export async function composedLayoutAccess(caller: Caller, opts: { inGroup: boolean }): Promise<LayoutAccess> {
  const settings = await getSettings();
  if (!settings.composedLayoutsEnabled) return { allowed: false, reason: "off" };
  const prefs = await readPrefs(caller.member.id);
  // If the choice can't be read, nobody is shown a composed layout.
  if (!prefs) return { allowed: false, reason: "off" };
  return layoutAccess({
    enabled: settings.composedLayoutsEnabled,
    assistantEnabled: settings.assistantEnabled,
    isAdult: caller.policy.isAdult,
    age: null, // under-13s cannot hold an account (minimum age 13), so there is no age to pass
    adultOptedOut: prefs.adultOptedOut,
    minorOptIn: prefs.minorOptInBy,
    minorRule: settings.composedLayoutsMinorConsent,
    inGroup: opts.inGroup,
  });
}

/** The member's own choice, for the settings screen. */
export async function getComposedLayoutPrefs(caller: Caller): Promise<D1ComposedLayoutPrefs> {
  const settings = await getSettings();
  const isAdult = caller.policy.isAdult;
  const rule = settings.composedLayoutsMinorConsent;
  const master = settings.composedLayoutsEnabled && settings.assistantEnabled;
  const access = await composedLayoutAccess(caller, { inGroup: false });
  return {
    available: master && (isAdult || rule !== null),
    enabled: access.allowed,
    isAdult,
    needsGuardian: !isAdult && rule === "guardian",
  };
}

/**
 * Turns composed layouts on or off for this member. Adults opt out; under-18s opt
 * in themselves, if the church's rule lets them (a parent or guardian only: they can't).
 */
export async function setComposedLayoutPrefs(caller: Caller, enabled: boolean): Promise<D1ComposedLayoutPrefs> {
  const settings = await getSettings();
  const row: Record<string, unknown> = { member_id: caller.member.id, updated_at: new Date().toISOString() };
  if (caller.policy.isAdult) {
    row.adult_opted_out = !enabled;
  } else {
    const rule = settings.composedLayoutsMinorConsent;
    if (enabled && rule !== "self" && rule !== "either") {
      throw new OneError("rule_violation", rule === "guardian" ? "A parent or guardian needs to turn this on for you." : "This isn't available yet.");
    }
    row.minor_opt_in_by = enabled ? "self" : null;
    row.minor_opt_in_at = enabled ? new Date().toISOString() : null;
  }
  const { error } = await createServiceClient().from("d1_composed_layout_prefs").upsert(row, { onConflict: "member_id" });
  if (error) throw new OneError("unavailable", "Couldn't save that. Please try again.");
  return getComposedLayoutPrefs(caller);
}

/** One try by the model, as validated. Kept so every attempt, good or bad, reaches the transcript. */
export interface LayoutAttempt {
  raw: unknown;
  result: LayoutResult;
}

/** Validates the model's try. Pure: nothing is stored until the answer is posted (storeLayoutAttempts). */
export function attemptLayout(raw: unknown, context: LayoutContext): LayoutAttempt {
  return { raw, result: validateLayout(raw, context) };
}

/**
 * Records every attempt against the posted message, for the safeguarding
 * transcript (guardrail 8). `cards` are the server-built snapshots stored with
 * the accepted one, so the transcript shows what members saw.
 */
export async function storeLayoutAttempts(args: {
  caller: Caller;
  groupId: string;
  messageId: number;
  audience: LayoutAudience;
  attempts: LayoutAttempt[];
  cards: D1ComposedLayout["cards"];
}): Promise<boolean> {
  if (!args.attempts.length) return true;
  const rows = args.attempts.map((a) => {
    let stored: string;
    try {
      stored = a.result.ok ? JSON.stringify({ spec: a.result.spec, cards: args.cards }) : typeof a.raw === "string" ? a.raw : JSON.stringify(a.raw);
    } catch {
      stored = "(not plain JSON)";
    }
    return {
      message_id: args.messageId,
      group_id: args.groupId,
      asker_id: args.caller.member.id,
      schema_version: LAYOUT_SCHEMA_VERSION,
      accepted: a.result.ok,
      audience: args.audience,
      // Capped before sealing so a huge rejected attempt can't fail the insert.
      spec: sealBody(stored.slice(0, 20_000), args.groupId),
      reasons: a.result.ok ? [] : a.result.reasons,
    };
  });
  const { error } = await createServiceClient().from("d1_composed_layouts").insert(rows);
  if (error) console.error("⚠️ Couldn't store a composed layout:", error.message);
  return !error;
}

/**
 * The accepted layouts for these messages, for the app. Empty while the master
 * switch is off (the kill switch needs no app release: answers just show as text).
 */
export async function layoutsForApp(rows: { id: number; group_id: string }[], viewer: Caller | null): Promise<Map<number, D1ComposedLayout>> {
  const out = new Map<number, D1ComposedLayout>();
  // No known reader (a background job), or one who may not see layouts: plain text.
  if (!rows.length || !viewer) return out;
  const access = await composedLayoutAccess(viewer, { inGroup: true });
  if (!access.allowed) return out;
  const groupOf = new Map(rows.map((r) => [r.id, r.group_id]));
  const { data } = await createServiceClient()
    .from("d1_composed_layouts")
    .select("id, message_id, spec, audience")
    .in("message_id", [...groupOf.keys()])
    .eq("accepted", true)
    .order("id");
  for (const r of data ?? []) {
    const id = r.message_id as number;
    if (!canViewLayout(access, viewer.policy.isAdult, r.audience as string)) continue;
    try {
      const parsed = JSON.parse(openBody(r.spec as string, groupOf.get(id) as string) ?? "") as D1ComposedLayout;
      // Stored specs are checked again on the way out: an older or edited row can never reach the app unchecked.
      const refs = { event: new Set<string>(), sermon: new Set<string>() };
      for (const [ref, card] of Object.entries(parsed.cards ?? {})) refs[card.kind].add(ref);
      const again = validateLayout(parsed.spec, { audience: r.audience === "restricted" ? "restricted" : "full", knownRefs: refs, askedAboutGiving: true });
      if (again.ok) out.set(id, { spec: again.spec, cards: parsed.cards });
    } catch {
      /* unreadable: shown as plain text */
    }
  }
  return out;
}

/** Composed layouts attached to these messages, opened for the audited transcript reader. */
export async function layoutsForMessages(groupId: string, messageIds: number[]): Promise<Map<number, LayoutTranscriptEntry[]>> {
  const out = new Map<number, LayoutTranscriptEntry[]>();
  if (!messageIds.length) return out;
  const { data } = await createServiceClient()
    .from("d1_composed_layouts")
    .select("message_id, schema_version, accepted, audience, spec, reasons, created_at")
    .eq("group_id", groupId)
    .in("message_id", messageIds)
    .order("id");
  for (const r of data ?? []) {
    const text = openBody(r.spec as string, groupId);
    let spec: unknown = text;
    try {
      spec = text ? JSON.parse(text) : null;
    } catch {
      /* a rejected attempt may not be JSON: show it as text */
    }
    const entry: LayoutTranscriptEntry = {
      messageId: r.message_id as number,
      accepted: r.accepted as boolean,
      schemaVersion: r.schema_version as number,
      spec,
      reasons: (r.reasons as string[]) ?? [],
      audience: r.audience as LayoutAudience,
      createdAt: r.created_at as string,
    };
    out.set(entry.messageId as number, [...(out.get(entry.messageId as number) ?? []), entry]);
  }
  return out;
}
