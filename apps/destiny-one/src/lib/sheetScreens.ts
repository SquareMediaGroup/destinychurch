// Screens the root stack presents over the one before (app/_layout.tsx). iOS
// puts these, and anything pushed on top of them, in a layer above the whole
// app, so the shared buttons along the top (components/TopButtons.tsx) can't
// show on them: they draw their own. A unit test keeps this list in step.

export const SHEET_SCREENS = new Set([
  "accounts",
  "add-account",
  "away",
  "beta",
  "chat-options",
  "church-form",
  "document",
  "feedback",
  "forward",
  "group/[id]/discover-settings",
  "group/[id]/event-picker",
  "group/[id]/poll",
  "group/[id]/prayer",
  "group/[id]/prayer-answer",
  "join-request",
  "message-info",
  "new-group",
  "notes/folder",
  "player",
  "release",
  "report",
  "report-sent",
  "select-text",
  "send-event",
  "share",
  "turn-on-notifications",
  "update-available",
  "verse",
  "video",
  "viewer",
]);

interface Route {
  key: string;
  name: string;
}

/** The page the shared buttons sit over: the top one, or the one under the first sheet. */
export function pageUnder<R extends Route>(routes: R[], index: number): R | null {
  const open = routes.slice(0, index + 1);
  const sheet = open.findIndex((r) => SHEET_SCREENS.has(r.name));
  return (sheet < 0 ? open.at(-1) : open[sheet - 1]) ?? null;
}

/**
 * Whether a page is in the app's own layer, with no sheet under it. While it's
 * being pushed it renders before the stack lists it: it's about to be on top.
 */
export function sitsOnPages(routes: Route[], index: number, page: Route): boolean {
  const at = routes.findIndex((r) => r.key === page.key);
  const below = routes.slice(0, at < 0 ? index + 1 : at);
  return ![...below, page].some((r) => SHEET_SCREENS.has(r.name));
}
