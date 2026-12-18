import { NextResponse } from "next/server";
import { createServiceClient } from "@/utils/supabase/service";
import { recordAudit } from "@/lib/audit.server";
import { parseBody, requireDestinyOneAdmin } from "@/lib/destinyOne/admin.server";
import { churchSuiteConfigured } from "@/lib/destinyOne/churchsuite.server";
import { adminSettingsSchema } from "@/lib/destinyOne/schemas";
import { getSettings, retentionDays, type D1Settings } from "@/lib/destinyOne/settings.server";
import type { AdminSettings } from "@/lib/destinyOne/adminTypes";

// GET   /api/admin/destiny-one/settings
// PATCH /api/admin/destiny-one/settings  { allowAccessRequests?, inviteExpiryDays?,
//                                          minBuildIos?, minBuildAndroid?,
//                                          forceUpdateMessage?, maintenanceMessage?,
//                                          latestVersion?, latestVersionNotes?,
//                                          assistantEnabled? }
//
// allowAccessRequests off = invite-only: people without an invite are told to
// ask for one instead of seeing the request form. Retention is read-only here
// (D1_MESSAGE_RETENTION_DAYS) because it's a safeguarding-policy decision.
//
// The min builds and messages feed the app's public config
// (/api/app/v1/one/config): raising a minimum sends everyone on an older build
// to the "update the app" screen. latestVersion only offers an update: apps on
// an older X.X see a dismissible prompt once, with latestVersionNotes.
// assistantEnabled switches DestinyAI on or off for everyone (off for V1).
// composedLayoutsEnabled is the master switch for DestinyAI composing its own
// layouts (V2, off by default); composedLayoutsMinorConsent says who consents
// for an under-18 (self by default).

export const dynamic = "force-dynamic";

async function current(): Promise<AdminSettings> {
  const s = await getSettings();
  return { ...s, retentionDays: retentionDays(), churchSuiteConfigured: churchSuiteConfigured() };
}

function auditSummary(before: D1Settings, after: D1Settings): string {
  if (before.allowAccessRequests !== after.allowAccessRequests) {
    return after.allowAccessRequests ? "Opened Destiny One to access requests" : "Made Destiny One invite-only";
  }
  if (before.assistantEnabled !== after.assistantEnabled) {
    return after.assistantEnabled ? "Switched DestinyAI on in Destiny One" : "Switched DestinyAI off in Destiny One";
  }
  if (before.composedLayoutsEnabled !== after.composedLayoutsEnabled) {
    return after.composedLayoutsEnabled ? "Switched DestinyAI composed layouts on in Destiny One" : "Switched DestinyAI composed layouts off in Destiny One";
  }
  if (before.composedLayoutsMinorConsent !== after.composedLayoutsMinorConsent) {
    return `Set who consents to composed layouts for under-18s to: ${after.composedLayoutsMinorConsent ?? "nobody (under-18s excluded)"}`;
  }
  if (before.maintenanceMessage !== after.maintenanceMessage) {
    return after.maintenanceMessage ? "Took the Destiny One app offline for maintenance" : "Brought the Destiny One app back online";
  }
  if (before.minBuildIos !== after.minBuildIos || before.minBuildAndroid !== after.minBuildAndroid) {
    return `Set the minimum Destiny One app build to iOS ${after.minBuildIos}, Android ${after.minBuildAndroid}`;
  }
  if (before.bibleId !== after.bibleId) {
    return `Changed the Destiny One Bible version to YouVersion id ${after.bibleId}`;
  }
  if (before.latestVersion !== after.latestVersion) {
    return after.latestVersion ? `Offered the Destiny One ${after.latestVersion} update to older apps` : "Turned off the Destiny One update prompt";
  }
  return "Changed the Destiny One settings";
}

export async function GET() {
  const admin = await requireDestinyOneAdmin();
  if (admin instanceof NextResponse) return admin;
  return NextResponse.json(await current());
}

export async function PATCH(request: Request) {
  const admin = await requireDestinyOneAdmin();
  if (admin instanceof NextResponse) return admin;
  const body = await parseBody(request, adminSettingsSchema);
  if ("response" in body) return body.response;

  const before = await getSettings();
  const { error } = await createServiceClient()
    .from("d1_settings")
    .update({
      ...(body.data.allowAccessRequests !== undefined ? { allow_access_requests: body.data.allowAccessRequests } : {}),
      ...(body.data.inviteExpiryDays !== undefined ? { invite_expiry_days: body.data.inviteExpiryDays } : {}),
      ...(body.data.minBuildIos !== undefined ? { min_build_ios: body.data.minBuildIos } : {}),
      ...(body.data.minBuildAndroid !== undefined ? { min_build_android: body.data.minBuildAndroid } : {}),
      ...(body.data.forceUpdateMessage !== undefined ? { force_update_message: body.data.forceUpdateMessage } : {}),
      ...(body.data.maintenanceMessage !== undefined ? { maintenance_message: body.data.maintenanceMessage } : {}),
      ...(body.data.latestVersion !== undefined ? { latest_version: body.data.latestVersion } : {}),
      ...(body.data.latestVersionNotes !== undefined ? { latest_version_notes: body.data.latestVersionNotes } : {}),
      ...(body.data.assistantEnabled !== undefined ? { assistant_enabled: body.data.assistantEnabled } : {}),
      ...(body.data.composedLayoutsEnabled !== undefined ? { composed_layouts_enabled: body.data.composedLayoutsEnabled } : {}),
      ...(body.data.composedLayoutsMinorConsent !== undefined ? { composed_layouts_minor_consent: body.data.composedLayoutsMinorConsent } : {}),
      ...(body.data.bibleId !== undefined ? { bible_id: body.data.bibleId } : {}),
      updated_at: new Date().toISOString(),
      updated_by: admin.userId,
    })
    .eq("id", true);
  if (error) return NextResponse.json({ error: "Could not save." }, { status: 500 });

  const after = await getSettings();
  await recordAudit({
    action: "update",
    section: "destiny_one",
    entity: "settings",
    entityLabel: "Destiny One settings",
    summary: auditSummary(before, after),
    before: { ...before },
    after: { ...after },
  });
  return NextResponse.json(await current());
}
