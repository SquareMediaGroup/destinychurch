// What tapping a church event offers (Upcoming events, Search's Coming up):
// share it to a chat, or open its page on the website.

import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import type { D1EventSummary } from "@destiny/shared";
import { choose } from "@/lib/choose";

/** Share to a chat, or open the event's page. */
export function eventActions(e: D1EventSummary) {
  const share = () => router.push({ pathname: "/send-event", params: { seriesKey: e.seriesKey, slug: e.slug, name: e.name } });
  const details = () => void WebBrowser.openBrowserAsync(e.webUrl);
  choose(e.name, [
    { label: "Share to a chat", run: share },
    { label: "View details", run: details },
  ]);
}
