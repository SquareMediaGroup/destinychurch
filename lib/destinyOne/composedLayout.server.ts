// Destiny One — DestinyAI composed layouts: the server side of the safety foundation.
//
// Three jobs, none of which turn anything on:
//   • composedLayoutAccess(): may this member be shown a composed layout at
//     all? (master flag, DestinyAI on, age rule, adult opt-out, under-18 opt-in);
//   • screenLayout(): validate what the model produced and store the result
//     with the message, accepted or rejected, sealed like a message body;
//   • layoutsForMessages(): read them back for the safeguarding transcript.
//
// The answer path (assistant.server.ts) does not call this yet: there is no
// renderer, and the feature flag is off. See docs/destiny-ai-v2-plan.md.

import "server-only";
import {
  LAYOUT_SCHEMA_VERSION,
  layoutAccess,
  validateLayout,
  type LayoutAccess,
  type LayoutAudience,
  type LayoutContext,
  type LayoutResult,
  type LayoutTranscriptEntry,
} from "@destiny/shared";
import { createServiceClient } from "@/utils/supabase/service";
import { openBody, sealBody } from "@/lib/destinyOne/crypto.server";
import { getSettings } from "@/lib/destinyOne/settings.server";
import type { Caller } from "@/lib/destinyOne/auth.server";

/** May this member be shown composed layouts, and which subset? Everything fails closed. */
export async function composedLayoutAccess(caller: Caller, opts: { inGroup: boolean }): Promise<LayoutAccess> {
  const settings = await getSettings();
  if (!settings.composedLayoutsEnabled) return { allowed: false, reason: "off" };
  const { data, error } = await createServiceClient()
    .from("d1_composed_layout_prefs")
    .select("adult_opted_out, minor_opt_in_by")
    .eq("member_id", caller.member.id)
    .maybeSingle();
  // If the choice can't be read, nobody is shown a composed layout.
  if (error) return { allowed: false, reason: "off" };
  const by = data?.minor_opt_in_by;
  return layoutAccess({
    enabled: settings.composedLayoutsEnabled,
    assistantEnabled: settings.assistantEnabled,
    isAdult: caller.policy.isAdult,
    age: null, // under-13s cannot hold an account (minimum age 13), so there is no age to pass
    adultOptedOut: data?.adult_opted_out === true,
    minorOptIn: by === "self" || by === "guardian" ? by : null,
    minorRule: settings.composedLayoutsMinorConsent,
    inGroup: opts.inGroup,
  });
}

/**
 * Validates what the model produced. Always records it for the transcript, and
 * returns either the validated spec or nothing (the caller then falls back to
 * plain text plus the best matching card). Never throws for a bad layout.
 */
export async function screenLayout(args: {
  caller: Caller;
  groupId: string;
  messageId: number | null;
  audience: LayoutAudience;
  context: Omit<LayoutContext, "audience">;
  raw: unknown;
}): Promise<LayoutResult> {
  const result = validateLayout(args.raw, { ...args.context, audience: args.audience });
  let stored: string;
  try {
    stored = typeof args.raw === "string" && !result.ok ? args.raw : JSON.stringify(result.ok ? result.spec : args.raw);
  } catch {
    stored = "(not plain JSON)";
  }
  const { error } = await createServiceClient()
    .from("d1_composed_layouts")
    .insert({
      message_id: args.messageId,
      group_id: args.groupId,
      asker_id: args.caller.member.id,
      schema_version: LAYOUT_SCHEMA_VERSION,
      accepted: result.ok,
      audience: args.audience,
      // Rejected output is capped before sealing so a huge attempt can't fail the insert.
      spec: sealBody(stored.slice(0, 20_000), args.groupId),
      reasons: result.ok ? [] : result.reasons,
    });
  if (error) {
    // Not recorded means not shown: the safeguarding record is part of the guarantee (guardrail 8).
    console.error("⚠️ Couldn't store a composed layout:", error.message);
    return { ok: false, reasons: ["not recorded"] };
  }
  return result;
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
