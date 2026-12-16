import type { D1AppConfig } from "@destiny/shared";
import { oneJson, oneRoute } from "@/lib/destinyOne/http";
import { getSettings } from "@/lib/destinyOne/settings.server";
import {
  churchSuiteConfigured,
  churchSuiteOrigin,
  churchSuiteSignInEnabled,
  emailSignInPolicy,
  joinUrl,
  welcomeFlow,
} from "@/lib/destinyOne/churchsuite.server";
import { ANDROID_STORE_URL, IOS_STORE_URL } from "@/lib/destinyOne/storeLinks";

// GET /api/app/v1/one/config   (no sign-in needed)
//
// Read by the app on launch and on every return to the foreground, BEFORE
// sign-in, so it still reaches a signed-out or broken build. Builds below
// minBuild see the "update the app" screen; a maintenance message takes the
// whole app offline. Both are edited at /admin/destiny-one/settings, so a bad
// build can be retired without a deploy or an App Store release. latestVersion
// (with its notes) only offers an update: older X.X apps show a dismissible
// prompt once per version.
//
// The settings live in Supabase, so during a Supabase outage they can't be
// read (getSettings falls back to defaults). D1_MAINTENANCE_MESSAGE, set in
// Vercel and redeployed, switches the app off without the database.
//
// Nothing here is about a person, so unlike every other /one route it may sit
// in the CDN, briefly: a raised minimum reaches everyone within about a minute.

export const dynamic = "force-dynamic";

// Store links (D1_IOS_STORE_URL / D1_ANDROID_STORE_URL) are shared with the
// /app page's pre-order buttons: lib/destinyOne/storeLinks.ts.

export const GET = oneRoute(async () => {
  const s = await getSettings();
  const config: D1AppConfig = {
    minBuild: { ios: s.minBuildIos, android: s.minBuildAndroid },
    forceUpdateMessage: s.forceUpdateMessage,
    maintenanceMessage: process.env.D1_MAINTENANCE_MESSAGE || s.maintenanceMessage,
    storeUrl: { ios: IOS_STORE_URL, android: ANDROID_STORE_URL },
    latestVersion: s.latestVersion,
    latestVersionNotes: (s.latestVersionNotes ?? "")
      .split("\n")
      .map((line) => line.replace(/^\s*[-*\u2022]\s*/, "").trim())
      .filter(Boolean)
      .slice(0, 10),
    destinyAI: s.assistantEnabled,
    signIn: {
      churchSuite: churchSuiteSignInEnabled(),
      emailFor: emailSignInPolicy(),
      join: welcomeFlow() && churchSuiteConfigured() ? "flow" : "link",
      joinUrl: joinUrl(),
      myChurchSuiteUrl: `${churchSuiteOrigin()}/my`,
    },
  };
  const res = oneJson(config);
  res.headers.set("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
  return res;
});
